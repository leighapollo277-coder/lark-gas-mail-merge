/**
 * Engine to handle formatting record data and injecting it into the Google Doc Template.
 */
var Generator = (function() {
  
  // Computed at runtime from the actual document dimensions
  var contentWidth_ = 430; // safe default, overwritten in generateReport
  
  // =====================================================
  //  FORMAT HINT ENGINES
  //  Supports {{field | format}} syntax in template tags.
  // =====================================================

  /**
   * Month name arrays for MMM / MMMM date tokens.
   */
  var MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var MONTH_LONG  = ['January','February','March','April','May','June',
                     'July','August','September','October','November','December'];

  /**
   * Formats a Date object using a pattern string.
   * Supported tokens: yyyy, yy, MM, M, dd, d, HH, H, mm, m, ss, s, MMM, MMMM
   * Any other characters (including literal text like 年月日, /, -, etc.) are kept as-is.
   */
  function formatDate(date, pattern) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return "N/A";

    var y    = date.getFullYear();
    var mon  = date.getMonth();      // 0-based
    var d    = date.getDate();
    var h    = date.getHours();
    var min  = date.getMinutes();
    var sec  = date.getSeconds();

    // Ordinal suffix helper (1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 23rd, etc.)
    function ordinal(n) {
      var s = ['th','st','nd','rd'];
      var v = n % 100;
      return n + (s[(v - 20) % 10] || s[v] || s[0]);
    }

    // Two-pass approach: replace tokens with unique placeholders first,
    // then swap placeholders for final values. This prevents replaced text
    // (e.g. "December") from being corrupted by later token matches (e.g. "mm").
    var tokens = [
      [/yyyy/g, String(y)],
      [/yy/g,   String(y).slice(-2)],
      [/MMMM/g, MONTH_LONG[mon]],
      [/MMM/g,  MONTH_SHORT[mon]],
      [/MM/g,   String(mon + 1).padStart(2, '0')],
      [/Do/g,   ordinal(d)],
      [/dd/g,   String(d).padStart(2, '0')],
      [/HH/g,   String(h).padStart(2, '0')],
      [/mm/g,   String(min).padStart(2, '0')],
      [/ss/g,   String(sec).padStart(2, '0')]
    ];

    var result = pattern;
    var replacements = [];

    // Pass 1: replace each token with a unique placeholder \x00N\x00
    for (var ti = 0; ti < tokens.length; ti++) {
      var value = tokens[ti][1];
      var placeholder = '\x00' + ti + '\x00';
      result = result.replace(tokens[ti][0], placeholder);
      replacements.push([placeholder, value]);
    }

    // Pass 2: swap placeholders for actual values
    for (var ri = 0; ri < replacements.length; ri++) {
      result = result.split(replacements[ri][0]).join(replacements[ri][1]);
    }
    return result;
  }

  /**
   * Formats a number using a pattern string.
   * Supported patterns:
   *   Currency:   $#,##0.00  ¥#,##0  $0.00  etc.
   *   Percent:    0%  0.00%
   *   Thousands:  #,##0  #,##0.00
   *   Decimals:   0.00  0.0  0
   */
  function formatNumber(value, pattern) {
    if (typeof value !== 'number' || isNaN(value)) return String(value);

    var prefix = '';
    var suffix = '';
    var workPattern = pattern;

    // Extract currency prefix ($, ¥, or any leading non-digit, non-# chars)
    var prefixMatch = workPattern.match(/^([^0#,%.]+)/);
    if (prefixMatch) {
      prefix = prefixMatch[1];
      workPattern = workPattern.substring(prefix.length);
    }

    // Handle percentage
    var isPercent = workPattern.indexOf('%') !== -1;
    if (isPercent) {
      value = value * 100;
      workPattern = workPattern.replace(/%/g, '');
      suffix = '%';
    }

    // Determine decimal places from pattern
    var decimalPlaces = 0;
    var dotIndex = workPattern.indexOf('.');
    if (dotIndex !== -1) {
      decimalPlaces = workPattern.length - dotIndex - 1;
    }

    // Determine if thousands separator is needed
    var useThousands = workPattern.indexOf(',') !== -1;

    // Round and split
    var rounded = value.toFixed(decimalPlaces);
    var parts = rounded.split('.');
    var intPart = parts[0];
    var decPart = parts[1] || '';

    // Handle negative
    var negative = '';
    if (intPart.charAt(0) === '-') {
      negative = '-';
      intPart = intPart.substring(1);
    }

    // Add thousands separators
    if (useThousands) {
      var formatted = '';
      for (var i = intPart.length - 1, count = 0; i >= 0; i--, count++) {
        if (count > 0 && count % 3 === 0) formatted = ',' + formatted;
        formatted = intPart.charAt(i) + formatted;
      }
      intPart = formatted;
    }

    var result = negative + prefix + intPart;
    if (decimalPlaces > 0) result += '.' + decPart;
    result += suffix;
    return result;
  }

  /**
   * Detects whether a value looks like a Lark timestamp (13-digit ms epoch).
   */
  function isTimestamp(val) {
    return typeof val === 'number' && val.toString().length === 13;
  }

  /**
   * Detects whether a format hint looks like a date pattern.
   */
  function isDateFormat(fmt) {
    return /[yMdHhms]/.test(fmt) && !/[#0]/.test(fmt);
  }

  /**
   * Extracts text intelligently from Lark Bitable's arrays and objects.
   * Accepts an optional formatHint (e.g. "dd/MM/yyyy", "#,##0.00") from the template tag.
   */
  function formatLarkValue(val, formatHint) {
    if (val === null || val === undefined || val === "") return "N/A";

    // 1. Handle timestamps (Lark usually returns 13-digit millisecond integers)
    if (isTimestamp(val)) {
      var date = new Date(val);
      if (formatHint) {
        return formatDate(date, formatHint);
      }
      // Default: yyyy-MM-dd (original behaviour)
      return date.getFullYear() + '-' +
             String(date.getMonth() + 1).padStart(2, '0') + '-' +
             String(date.getDate()).padStart(2, '0');
    }

    // 2. Handle numbers (or numeric strings) with a format hint
    if (formatHint && !isDateFormat(formatHint)) {
      var numVal = val;
      // Lark may return numbers as strings, or inside objects with .value
      if (typeof numVal === 'string') numVal = parseFloat(numVal);
      if (typeof numVal === 'object' && numVal !== null && numVal.value !== undefined) numVal = parseFloat(numVal.value);
      if (typeof numVal === 'number' && !isNaN(numVal)) {
        return formatNumber(numVal, formatHint);
      }
    }

    // 3. Handle Arrays (Lark often returns text fields and links as arrays of objects)
    if (Array.isArray(val)) {
      if (val.length === 0) return "N/A";

      // Array of objects
      if (typeof val[0] === 'object' && val[0] !== null) {
        var extractedValues = val.map(function(item) {
          if (item.text) return item.text;     // Text fields or Linked records
          if (item.name) return item.name;     // Attachments or Users
          if (item.value) return item.value;   // Formulas or specific options
          return JSON.stringify(item);         
        });
        return val[0].name ? extractedValues.join(", ") : extractedValues.join("");
      }
      // Simple array of strings/numbers
      return val.join(", ");
    }

    // 4. Handle Single Objects
    if (typeof val === 'object' && val !== null) {
      if (val.text) return val.text;
      if (val.name) return val.name;
      if (val.value) return String(val.value);
      return JSON.stringify(val); 
    }

    // 5. Fallback for strings, numbers, booleans
    return String(val);
  }

  /**
   * Converts text to lowercase and strips all spaces/whitespace to normalize mapping comparisons.
   */
  function normalizeKey(str) {
    if (!str) return "";
    return String(str).toLowerCase().replace(/[\s\u3000]+/g, '');
  }

  /**
   * Safely handles brackets and special characters in tags like {{odometer reading (km)}}.
   */
  function escapeRegExp(text) {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  }

  /**
   * Replaces a specific tag within a container with inline images.
   */
  function replaceTagWithImages(container, fullTag, attachmentArray, recordId) {
    if (!container) return;
    
    var searchPattern = escapeRegExp(fullTag);
    var foundObj = container.findText(searchPattern);
    
    while (foundObj) {
      var textElement = foundObj.getElement().asText();
      var startOffset = foundObj.getStartOffset();
      var endOffset = foundObj.getEndOffsetInclusive();
      
      var parent = textElement.getParent();
      var parentType = parent.getType();
      
      if (parentType === DocumentApp.ElementType.PARAGRAPH || 
          parentType === DocumentApp.ElementType.LIST_ITEM) {
        
        var imgParent = parentType === DocumentApp.ElementType.LIST_ITEM ? parent.asListItem() : parent.asParagraph();
        var childIndex = imgParent.getChildIndex(textElement);
        
        // Remove the original tag
        textElement.deleteText(startOffset, endOffset);
        
        var insertIndex = childIndex + 1;
        
        // Loop through all attachments
        for (var j = 0; j < attachmentArray.length; j++) {
            var file = attachmentArray[j];
            var isImage = false;
            if (file.type && file.type.indexOf('image/') === 0) {
                isImage = true;
            } else if (file.name && (file.name.toLowerCase().match(/\.(jpg|jpeg|png|gif|heic|webp)$/))) {
                isImage = true;
            }
            
            var fileUrl = file.url || file.tmp_url || file.file_token;
            
            if (isImage && fileUrl) {
                var blob = LarkAPI.downloadAttachment(fileUrl, recordId);
                if (blob) {
                    var img = imgParent.insertInlineImage(insertIndex, blob);
                    // Determine max width: detect if inside a table cell
                    var maxWidth = contentWidth_;
                    var ancestor = imgParent.getParent();
                    if (ancestor && ancestor.getType() === DocumentApp.ElementType.TABLE_CELL) {
                      try {
                        var row = ancestor.getParent(); // TableRow
                        var numCols = row ? row.getNumCells() : 1;
                        if (numCols === 1) {
                          // Single-column table: widen cell to full page width for images
                          var widenAttrs = {};
                          widenAttrs[DocumentApp.Attribute.WIDTH] = contentWidth_;
                          ancestor.setAttributes(widenAttrs);
                          maxWidth = contentWidth_;
                        } else {
                          // Multi-column table: respect actual cell width
                          var cellAttrs = ancestor.getAttributes();
                          var cellWidth = cellAttrs[DocumentApp.Attribute.WIDTH];
                          if (cellWidth && cellWidth > 0) {
                            maxWidth = cellWidth;
                          } else {
                            maxWidth = Math.floor(contentWidth_ / numCols);
                          }
                        }
                      } catch(e) {
                        // Fallback: use full content width
                      }
                    }
                    console.log("DEBUG image maxWidth=" + maxWidth + " (contentWidth=" + contentWidth_ + ")");
                    
                    var width = img.getWidth();
                    var height = img.getHeight();
                    if (width > 0) {
                        var targetWidth = maxWidth;
                        img.setWidth(targetWidth);
                        img.setHeight(height * (targetWidth / width));
                    }
                    insertIndex++; 
                    // Add a newline "one line space" between photos if this is not the last one
                    if (j < attachmentArray.length - 1) {
                        imgParent.insertText(insertIndex, "\n\n");
                        insertIndex++;
                    }
                }
            } else {
                 // Not an image, just append its name at the end of the paragraph
                 imgParent.appendText(" 📎 " + (file.name || "File") + " ");
            }
        }
        
        // Cleanup if the original text element became empty string
        if (textElement.getText() === "" && imgParent.getNumChildren() > 1) {
             textElement.removeFromParent();
        }
      }
      // Find the next occurrence
      foundObj = container.findText(searchPattern, foundObj);
    }
  }

  /**
   * Parses a tag like "{{field name | dd/MM/yyyy}}" into { fieldName, formatHint }.
   * If no pipe is present, formatHint will be null.
   */
  function parseTag(fullTag) {
    var innerText = fullTag.substring(2, fullTag.length - 2); // strip {{ }}
    var pipeIndex = innerText.indexOf('|');
    if (pipeIndex !== -1) {
      return {
        fieldName: innerText.substring(0, pipeIndex).trim(),
        formatHint: innerText.substring(pipeIndex + 1).trim()
      };
    }
    return { fieldName: innerText.trim(), formatHint: null };
  }

  /**
   * Perform replacements against a compiled target tags list inside a document element.
   * Supports format hints via pipe syntax: {{field | format}}
   */
  function replaceInElement(element, tags, dataMap, recordId) {
    if (!element) return;
    
    // We already passed unique tags found in the document text
    for (var i = 0; i < tags.length; i++) {
      var fullTag = tags[i]; // e.g. {{ref no}} or {{date | dd/MM/yyyy}}
      
      var parsed = parseTag(fullTag);
      var normalizedTag = normalizeKey(parsed.fieldName);
      var formatHint = parsed.formatHint;
      
      // Check if this normalized tag exists in our Lark row data
      if (dataMap.hasOwnProperty(normalizedTag)) {
        var rawValue = dataMap[normalizedTag];
        
        var isAttachment = false;
        if (Array.isArray(rawValue) && rawValue.length > 0 && typeof rawValue[0] === 'object' && (rawValue[0].url || rawValue[0].file_token)) {
            isAttachment = true;
        }
        
        if (isAttachment) {
            replaceTagWithImages(element, fullTag, rawValue, recordId);
        } else {
            var cleanValue = formatLarkValue(rawValue, formatHint);
            var searchPattern = escapeRegExp(fullTag);
            element.replaceText(searchPattern, cleanValue);
        }
      }
    }
  }

  /**
   * Processes {{#samepage ...}} ... {{/samepage}} blocks to group images on a single page.
   * Modifies the document inline.
   * Support format: {{#samepage | height:80%}}
   *   {{photo1 | 30%}}
   *   {{photo2 | 50%}}
   * {{/samepage}}
   * All images inside the block will share the height allocated by the block's percentage
   * of CONFIG.PAGE_HEIGHT_PT. If per-image percentages are given, they use exactly that
   * percentage of the block's height budget (no normalization). Otherwise, they share equally.
   */
  function processSamepageBlocks(body, dataMap, recordId) {
    if (!body) return;

    console.log("=== processSamepageBlocks START ===");
    console.log("DEBUG dataMap keys: " + Object.keys(dataMap).join(", "));

    var fullText = body.getText();
    console.log("DEBUG fullText length: " + fullText.length);
    console.log("DEBUG fullText snippet: " + fullText.substring(0, 500));
    // Regex matches the start tag (group 1), extracts height % (group 2), captures inner content (group 3), and end tag (group 4).
    var blockRegex = /(\{\{#samepage\s*(?:\|\s*height:([0-9.]+)\s*%?\s*)?\}\})([\s\S]*?)(\{\{\/samepage\}\})/g;
    
    var match;
    var blocksToProcess = [];
    while ((match = blockRegex.exec(fullText)) !== null) {
      console.log("DEBUG Found block! startMarker=" + match[1]);
      console.log("DEBUG innerContent=" + JSON.stringify(match[3]).substring(0, 300));
      blocksToProcess.push({
        startMarkerTag: match[1],
        heightPctStr: match[2],
        innerContent: match[3],
        endMarkerTag: match[4]
      });
    }
    console.log("DEBUG Total blocks found: " + blocksToProcess.length);

    for (var i = 0; i < blocksToProcess.length; i++) {
      var blockData = blocksToProcess[i];
      
      // 1. Determine block height budget
      var blockHeightPct = 100;
      if (blockData.heightPctStr) {
        blockHeightPct = parseFloat(blockData.heightPctStr);
        if (isNaN(blockHeightPct)) blockHeightPct = 100;
      }
      var blockBudget = CONFIG.PAGE_HEIGHT_PT * (blockHeightPct / 100);
      console.log("DEBUG blockBudget: " + blockBudget);

      // 2. Parse tags inside the block
      var innerTagsRegex = /\{\{([^}]+)\}\}/g;
      var tagMatch;
      var imageMetas = []; // Array of { tagString, normalizedKey, requestedPct }
      
      while ((tagMatch = innerTagsRegex.exec(blockData.innerContent)) !== null) {
        var innerText = tagMatch[1].trim();
        var pipeIndex = innerText.indexOf('|');
        var fieldName = innerText;
        var requestedPct = null;
        
        if (pipeIndex !== -1) {
          fieldName = innerText.substring(0, pipeIndex).trim();
          var pctStr = innerText.substring(pipeIndex + 1).replace('%', '').trim();
          var parsedPct = parseFloat(pctStr);
          if (!isNaN(parsedPct)) {
            requestedPct = parsedPct;
          }
        }
        
        var normalizedKey = normalizeKey(fieldName);
        console.log("DEBUG tag found: tagString=" + tagMatch[0] + ", fieldName=" + fieldName + ", normalizedKey=" + normalizedKey + ", inDataMap=" + dataMap.hasOwnProperty(normalizedKey));
        imageMetas.push({
          tagString: tagMatch[0],
          normalizedKey: normalizedKey,
          requestedPct: requestedPct
        });
      }
      console.log("DEBUG imageMetas count: " + imageMetas.length);

      // 3. Gather all images and compute heights uniformly for the block
      var allImagesToInsert = [];
      
      for (var metaIdx = 0; metaIdx < imageMetas.length; metaIdx++) {
        var meta = imageMetas[metaIdx];
        if (dataMap.hasOwnProperty(meta.normalizedKey)) {
          var rawValue = dataMap[meta.normalizedKey];
          console.log("DEBUG rawValue type for key '" + meta.normalizedKey + "': " + typeof rawValue + ", isArray=" + Array.isArray(rawValue));
          var attachmentArray = [];
          
          if (Array.isArray(rawValue)) {
            attachmentArray = rawValue;
          } else if (typeof rawValue === 'object' && rawValue !== null) {
            attachmentArray = [rawValue];
          }
          console.log("DEBUG attachmentArray length: " + attachmentArray.length);

          for (var attIdx = 0; attIdx < attachmentArray.length; attIdx++) {
            var file = attachmentArray[attIdx];
            var isImage = false;
            if (file.type && file.type.indexOf('image/') === 0) {
              isImage = true;
            } else if (file.name && (file.name.toLowerCase().match(/\.(jpg|jpeg|png|gif|heic|webp)$/))) {
              isImage = true;
            }

            var fileUrl = file.url || file.tmp_url || file.file_token;
            console.log("DEBUG file: name=" + (file.name || "?") + ", type=" + (file.type || "?") + ", isImage=" + isImage + ", fileUrl=" + (fileUrl ? "YES" : "NO"));
            if (isImage && fileUrl) {
              var blob = LarkAPI.downloadAttachment(fileUrl, recordId);
              console.log("DEBUG blob downloaded: " + (blob ? "YES (" + blob.getBytes().length + " bytes)" : "NO/null"));
              if (blob) {
                allImagesToInsert.push({
                   meta: meta,
                   blob: blob,
                   targetHeight: 0
                });
              }
            }
          }
        } else {
          console.log("DEBUG key '" + meta.normalizedKey + "' NOT found in dataMap");
        }
      }
      
      console.log("DEBUG allImagesToInsert count: " + allImagesToInsert.length);
      
      // Calculate heights
      var totalImages = allImagesToInsert.length;
      if (totalImages > 0) {
        var defaultPct = 100 / totalImages;
        for (var imgIdx = 0; imgIdx < allImagesToInsert.length; imgIdx++) {
          var imgMeta = allImagesToInsert[imgIdx];
          var pctToUse = imgMeta.meta.requestedPct !== null ? imgMeta.meta.requestedPct : defaultPct;
          imgMeta.targetHeight = blockBudget * (pctToUse / 100);
          console.log("DEBUG image " + imgIdx + " targetHeight: " + imgMeta.targetHeight);
        }
      }
      
      // Group prepared images by tag string so we can efficiently replace them in the doc
      var imagesByTag = {};
      for (var imgIdx2 = 0; imgIdx2 < allImagesToInsert.length; imgIdx2++) {
         var item = allImagesToInsert[imgIdx2];
         var tString = item.meta.tagString;
         if (!imagesByTag[tString]) imagesByTag[tString] = [];
         imagesByTag[tString].push(item);
      }
      
      // 4. Inline replacement of tags with scaled images
      for (var tagString in imagesByTag) {
        if (!imagesByTag.hasOwnProperty(tagString)) continue;
        
        var imgDataArray = imagesByTag[tagString];
        var searchPattern = escapeRegExp(tagString);
        var foundObj = body.findText(searchPattern);
        
        while (foundObj) {
          var textElement = foundObj.getElement().asText();
          var startOffset = foundObj.getStartOffset();
          var endOffset = foundObj.getEndOffsetInclusive();
          
          var parent = textElement.getParent();
          var parentType = parent.getType();
          
          if (parentType === DocumentApp.ElementType.PARAGRAPH || 
              parentType === DocumentApp.ElementType.LIST_ITEM) {
            
            var imgParent = parentType === DocumentApp.ElementType.LIST_ITEM ? parent.asListItem() : parent.asParagraph();
            var childIndex = imgParent.getChildIndex(textElement);
            
            // Remove the original tag
            textElement.deleteText(startOffset, endOffset);
            
            var insertIndex = childIndex + 1;
            
            for (var imgArrIdx = 0; imgArrIdx < imgDataArray.length; imgArrIdx++) {
               var imgData = imgDataArray[imgArrIdx];
               var inlineImg = imgParent.insertInlineImage(insertIndex, imgData.blob);
               
               var origW = inlineImg.getWidth();
               var origH = inlineImg.getHeight();
               
               if (origW > 0 && origH > 0) {
                 var ratio = origW / origH;
                 var w = imgData.targetHeight * ratio;
                 var h = imgData.targetHeight;
                 
                 // Constrain width to page max
                 if (w > contentWidth_) {
                    w = contentWidth_;
                    h = contentWidth_ / ratio;
                 }
                 
                 inlineImg.setWidth(w);
                 inlineImg.setHeight(h);
               }
               
               insertIndex++;
               // Add a newline "one line space" between photos if this is not the last one
               if (imgArrIdx < imgDataArray.length - 1) {
                 imgParent.insertText(insertIndex, "\n\n");
                 insertIndex++;
               }
            }
            
            if (textElement.getText() === "" && imgParent.getNumChildren() > 1) {
                 textElement.removeFromParent();
            }
          }
          foundObj = body.findText(searchPattern, foundObj);
        }
      }
      
      // 5. Cleanup the block markers from the document
      body.replaceText(escapeRegExp(blockData.startMarkerTag), "");
      body.replaceText(escapeRegExp(blockData.endMarkerTag), "");
    }
  }



  /**
   * Clones template, scans document for {{tags}}, normalizes them, and injects Lark data.
   */
  function generateReport(record) {
    if (!record || !record.fields) {
      console.error("Invalid record data provided to Generator.");
      return null;
    }
    
    var fields = record.fields;
    
    // Create a normalized map of the Lark data for highly robust key lookups
    var dataMap = {};
    for (var k in fields) {
      dataMap[normalizeKey(k)] = fields[k];
    }
    
    // Fall back through various possible names to name the final generated file
    var identifierKey = normalizeKey(CONFIG.LARK_IDENTIFIER_COLUMN);
    var refNo = formatLarkValue(dataMap[identifierKey]);
    if (refNo === "N/A" || !refNo) refNo = record.record_id || "Unknown_Case";
    
    var newFileName = "VR Report - " + refNo;
    
    // Google Drive operations
    var templateId = CONFIG.TEMPLATE_ID;
    if (!templateId || templateId.indexOf("YOUR_") !== -1) {
        throw new Error("TEMPLATE_ID missing in Configuration.");
    }

    var templateFile = DriveApp.getFileById(templateId);
    // Create copy in user's root temporarily to avoid early access
    var newFile = templateFile.makeCopy(newFileName);
    
    var newDocId = newFile.getId();
    var doc = DocumentApp.openById(newDocId);
    var body = doc.getBody();
    var header = doc.getHeader();
    var footer = doc.getFooter();
    
    // Compute actual content width from the document's page dimensions
    try {
      var pageW = body.getPageWidth();
      var mL = body.getMarginLeft();
      var mR = body.getMarginRight();
      contentWidth_ = pageW - mL - mR;
      console.log("DEBUG contentWidth computed: " + contentWidth_ + "pt (page=" + pageW + ", marginL=" + mL + ", marginR=" + mR + ")");
    } catch(e) {
      contentWidth_ = CONFIG.PAGE_WIDTH_PT || 430;
      console.log("DEBUG contentWidth fallback: " + contentWidth_ + "pt");
    }
    
    // Grab all explicit strings inside brackets across the whole document
    // This allows us to only iterate variables that actually exist in the file.
    var fullText = "";
    if (body) fullText += body.getText() + "\n";
    if (header) fullText += header.getText() + "\n";
    if (footer) fullText += footer.getText() + "\n";
    
    // Process Samepage Blocks before general variable replacement
    if (body) {
       processSamepageBlocks(body, dataMap, record.record_id);
       // Refresh fullText because body might have changed
       fullText = "";
       fullText += body.getText() + "\n";
       if (header) fullText += header.getText() + "\n";
       if (footer) fullText += footer.getText() + "\n";
    }

    var matches = fullText.match(/\{\{[^{}]+\}\}/g);
    if (matches) {
        // Collect unique strings only
        var uniqueTags = [];
        for (var i = 0; i < matches.length; i++) {
            if (uniqueTags.indexOf(matches[i]) === -1) {
                uniqueTags.push(matches[i]);
            }
        }
        
        replaceInElement(body, uniqueTags, dataMap, record.record_id);
        replaceInElement(header, uniqueTags, dataMap, record.record_id);
        replaceInElement(footer, uniqueTags, dataMap, record.record_id);
    }
    
    // Explicitly commit changes to the actual target file
    doc.saveAndClose();
    
    // Move the completed file to the destination folder
    var targetFolder = DriveApp.getFolderById(CONFIG.TARGET_FOLDER_ID);
    newFile.moveTo(targetFolder);

    return newFile.getUrl();
  }
  
  return {
    generateReport: generateReport,
    normalizeKey: normalizeKey,
    formatLarkValue: formatLarkValue
  };
})();
