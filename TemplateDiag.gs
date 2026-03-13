/**
 * Diagnostic: dumps the full structure of the template document.
 * Run this function from the GAS editor to see the element hierarchy.
 */
function inspectTemplate() {
  var doc = DocumentApp.openById(CONFIG.TEMPLATE_ID);
  var body = doc.getBody();

  // Page dimensions
  var pageW = body.getPageWidth();
  var pageH = body.getPageHeight();
  var mL = body.getMarginLeft();
  var mR = body.getMarginRight();
  var mT = body.getMarginTop();
  var mB = body.getMarginBottom();
  var contentW = pageW - mL - mR;

  console.log("=== TEMPLATE STRUCTURE DIAGNOSTIC ===");
  console.log("Page: " + pageW + " x " + pageH + " pt");
  console.log("Margins: L=" + mL + " R=" + mR + " T=" + mT + " B=" + mB);
  console.log("Content width: " + contentW + " pt");
  console.log("=====================================");

  var numChildren = body.getNumChildren();
  for (var i = 0; i < numChildren; i++) {
    dumpElement(body.getChild(i), 0, i);
  }
  console.log("=== END ===");
}

function dumpElement(el, depth, index) {
  var indent = "";
  for (var d = 0; d < depth; d++) indent += "  ";

  var type = el.getType().toString();
  var textSnippet = "";

  // Get text content preview
  if (el.asText) {
    try {
      var t = el.asText().getText();
      if (t) textSnippet = t.substring(0, 120).replace(/\n/g, "\\n");
    } catch(e) {}
  } else if (el.getText) {
    try {
      var t2 = el.getText();
      if (t2) textSnippet = t2.substring(0, 120).replace(/\n/g, "\\n");
    } catch(e) {}
  }

  // Check for tags
  var tags = "";
  if (textSnippet) {
    var found = textSnippet.match(/\{\{[^{}]+\}\}/g);
    if (found) tags = " TAGS=" + JSON.stringify(found);
  }

  // For inline images, show dimensions
  var imgInfo = "";
  if (type === "INLINE_IMAGE") {
    try {
      imgInfo = " [" + el.getWidth() + "x" + el.getHeight() + "px]";
    } catch(e) {}
  }

  // For tables, show row x col
  var tableInfo = "";
  if (type === "TABLE") {
    try {
      var nRows = el.getNumRows();
      var nCols = el.getRow(0).getNumCells();
      tableInfo = " [" + nRows + " rows x " + nCols + " cols]";
    } catch(e) {}
  }

  // Width attributes for table cells
  var cellInfo = "";
  if (type === "TABLE_CELL") {
    try {
      var attrs = el.getAttributes();
      if (attrs && attrs.WIDTH) cellInfo = " [width=" + attrs.WIDTH + "pt]";
    } catch(e) {}
  }

  console.log(indent + "[" + index + "] " + type + tableInfo + cellInfo + imgInfo + (textSnippet ? ' "' + textSnippet + '"' : '') + tags);

  // Recurse into children
  if (el.getNumChildren) {
    try {
      var nc = el.getNumChildren();
      for (var c = 0; c < nc; c++) {
        dumpElement(el.getChild(c), depth + 1, c);
      }
    } catch(e) {}
  }
}
