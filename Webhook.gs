/**
 * Handles inbound GET requests (Webhooks) from simple Lark "Open Link" Buttons.
 */
function doGet(e) {
  try {
    var payload = e.parameter;
    
    // Security check: Verify webhook token matches config
    if (payload.secret !== CONFIG.WEBHOOK_SECRET) {
      return HtmlService.createHtmlOutput(
        "<div style='font-family: sans-serif; padding: 40px; text-align: center; color: #d32f2f;'>" +
        "<h2>🚫 Unauthorized</h2><p>Invalid secret token.</p></div>"
      );
    }
    
    var action = payload.action; 
    
    if (action === "single") {
      var identifier = payload.record_id || payload[CONFIG.LARK_IDENTIFIER_COLUMN] || payload.ref_no || payload.case_no;
      if (!identifier) {
        return HtmlService.createHtmlOutput(
          "<div style='font-family: sans-serif; padding: 40px; text-align: center; color: #d32f2f;'>" +
          "<h2>⚠️ Error</h2><p>Missing record identifier parameter in URL.</p></div>"
        );
      }
      
      // Make it synchronous to return the URL directly
      var record = LarkAPI.fetchRecordByIdentifier(identifier);
      if (!record) {
          return HtmlService.createHtmlOutput(
            "<div style='font-family: sans-serif; padding: 40px; text-align: center; color: #d32f2f;'>" +
            "<h2>⚠️ Error</h2><p>Could not find record for identifier: " + identifier + "</p></div>"
          );
      }
      
      var docUrl = Generator.generateReport(record);
      
      return HtmlService.createHtmlOutput(
        "<div style='font-family: sans-serif; padding: 40px; text-align: center; color: #2e7d32;'>" +
        "<h2>✅ Report Generated Successfully!</h2>" +
        "<p>Generated Google Doc for <strong>" + identifier + "</strong></p>" +
        "<p style='margin-top: 20px;'><a href='" + docUrl + "' target='_blank' style='padding: 10px 20px; background: #1976d2; color: #fff; text-decoration: none; border-radius: 5px;'>Open Google Doc</a></p>" +
        "</div>"
      );
      
    } else if (action === "batch") {
      cacheAndTriggerJob("batch", payload);
      return HtmlService.createHtmlOutput("<h2>✅ Batch Report Generation Started in background</h2>");
    } else {
      return HtmlService.createHtmlOutput("<h2>⚠️ Unknown action type.</h2>");
    }
    
  } catch (err) {
    return HtmlService.createHtmlOutput(
      "<div style='font-family: sans-serif; padding: 40px; text-align: center; color: #d32f2f;'>" +
      "<h2>❌ Error</h2><p>" + err.message + "</p></div>"
    );
  }
}

/**
 * Handles inbound POST requests (Webhooks) from Lark Automation or Buttons.
 */
function doPost(e) {
  try {
    console.log("=== doPost INCOMING WEBHOOK ===");
    var payloadStr = e.postData.contents;
    console.log("Raw Payload String: " + payloadStr);
    
    var payload = JSON.parse(payloadStr);
    console.log("Parsed Payload: " + JSON.stringify(payload));
    
    // Security check: Verify webhook token matches config
    if (payload.secret !== CONFIG.WEBHOOK_SECRET) {
      console.error("❌ Unauthorized: Secret token mismatch.");
      return ContentService.createTextOutput(JSON.stringify({
        "code": 401,
        "msg": "Unauthorized: Invalid secret token."
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var action = payload.action; 
    console.log("Action type requested: " + action);
    
    if (action === "single") {
      // Look for any standard identifier field passed via Lark Button Webhook parameters
      var identifier = payload.record_id || payload[CONFIG.LARK_IDENTIFIER_COLUMN] || payload.ref_no || payload.case_no;
      console.log("Extracted Identifier (Record ID / Ref No): " + identifier);
      
      if (!identifier) {
        console.error("❌ Missing record_id in the payload body!");
        throw new Error("Missing record identifier parameter in payload body.");
      }
      
      // Inject identifying parameter back into the caching wrapper so async execution finds it
      payload._resolved_identifier = identifier; 
      
      console.log("Scheduling background job for document generation...");
      cacheAndTriggerJob("single", payload);
      console.log("✅ Background job scheduled successfully!");
      
    } else if (action === "batch") {
      console.log("Scheduling batch background job...");
      cacheAndTriggerJob("batch", payload);
      
    } else {
      console.error("❌ Unknown action type: " + action);
      throw new Error("Unknown action type: " + action + ".");
    }
    
    // Return 200 OK immediately
    return ContentService.createTextOutput(JSON.stringify({
      "code": 0,
      "msg": "Webhook received successfully."
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (err) {
    console.error("❌ Fatal Webhook Error: " + err.message);
    return ContentService.createTextOutput(JSON.stringify({
      "code": 500,
      "msg": "Webhook Error: " + err.message
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Stores the job payload securely in CacheService and schedules a 1-minute time trigger.
 */
function cacheAndTriggerJob(type, payload) {
  var cache = CacheService.getScriptCache();
  var timestamp = new Date().getTime();
  var jobId = "webhookjob_" + type + "_" + Math.floor(Math.random() * 1000000) + "_" + timestamp;
  
  // Cache the payload for 10 minutes maximum
  cache.put(jobId, JSON.stringify(payload), 600);
  
  // Google Apps Script trigger
  ScriptApp.newTrigger('processScheduledWebhookJobs')
           .timeBased()
           .after(1)
           .create();
           
  var props = PropertiesService.getScriptProperties();
  var pending = props.getProperty('PENDING_WEBHOOK_JOBS');
  var jobsArr = pending ? JSON.parse(pending) : [];
  jobsArr.push(jobId);
  props.setProperty('PENDING_WEBHOOK_JOBS', JSON.stringify(jobsArr));
}

/**
 * Triggered asynchronously by Google App Scripts out-of-band to prevent Lark Webhook timeout.
 */
function processScheduledWebhookJobs() {
  // Clean up old triggers immediately
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'processScheduledWebhookJobs') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  var props = PropertiesService.getScriptProperties();
  var pending = props.getProperty('PENDING_WEBHOOK_JOBS');
  if (!pending) return;
  
  var jobsArr = JSON.parse(pending);
  if (jobsArr.length === 0) return;
  
  var jobId = jobsArr.shift();
  props.setProperty('PENDING_WEBHOOK_JOBS', JSON.stringify(jobsArr));
  
  var cache = CacheService.getScriptCache();
  var payloadStr = cache.get(jobId);
  if (!payloadStr) return; // Expired or already processed
  
  var payload = JSON.parse(payloadStr);
  
  try {
    if (payload.action === "single") {
      var record = LarkAPI.fetchRecordByIdentifier(payload._resolved_identifier);
      if (record) {
        console.log("✅ Fetched Target Record ID Successfully: " + payload._resolved_identifier);
        var resUrl = Generator.generateReport(record);
        console.log("📄 Generation finished. URL: " + resUrl);
      } else {
        console.error("❌ CRITICAL: Could not find Lark record matching identifier: " + payload._resolved_identifier);
        throw new Error("Lark record matching identifier not found");
      }
    } else if (payload.action === "batch") {
      var records = LarkAPI.fetchAllRecords();
      records.forEach(function(rec) {
        Generator.generateReport(rec);
      });
    }
  } catch(e) {
    console.error("❌ Scheduled Webhook Job (" + jobId + ") failed: " + e.message);
    throw e; // Rethrow to force Google Apps Script Execution log to register RED (Failed status)
  }
}
