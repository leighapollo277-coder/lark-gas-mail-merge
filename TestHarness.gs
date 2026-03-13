/**
 * ==========================================
 * TEST HARNESS FOR DIAGNOSTICS & DEBUGGING
 * ==========================================
 * 
 * Run these functions directly from the Google Apps Script editor (Cmd+Enter or Ctrl+Enter)
 * to verify your configurations and test the generation explicitly.
 * Open Execution Log to view the outputs.
 */

function debugFetchOneRecord() {
  console.log("--- Executing debugFetchOneRecord ---");
  var token = LarkAPI.getTenantAccessToken();
  if (!token) {
    console.error("❌ Cannot fetch Token. Check LARK_APP_ID and LARK_APP_SECRET in Config.gs.");
    return;
  }
  
  var url = "https://open.larksuite.com/open-apis/bitable/v1/apps/" +
            CONFIG.LARK_BASE_TOKEN + "/tables/" +
            CONFIG.LARK_TABLE_ID + "/records?page_size=1";

  var options = {
    "method": "get",
    "headers": { "Authorization": "Bearer " + token },
    "muteHttpExceptions": true
  };

  try {
    var response = UrlFetchApp.fetch(url, options);
    var json = JSON.parse(response.getContentText());

    if (json.data && json.data.items && json.data.items.length > 0) {
      console.log("✅ Successfully fetched 1 record! Below are the exact Lark Column Names:");
      var fields = json.data.items[0].fields;
      console.log(JSON.stringify(fields, null, 2));
    } else {
      console.error("❌ No data found or error: " + JSON.stringify(json));
    }
  } catch (e) {
    console.error("❌ Exception in debugFetchOneRecord: " + e);
  }
}

function testFullGenerationFlow() {
  console.log("--- Executing testFullGenerationFlow ---");
  
  // REPLACE this with a real value from your target Identifier Column (e.g., 'ref no')
  var testIdentifier = "LF721-65754894-251010-IY"; 
  console.log("Fetching record for Identifier (" + CONFIG.LARK_IDENTIFIER_COLUMN + "): " + testIdentifier);
  
  var record = LarkAPI.fetchRecordByIdentifier(testIdentifier);
  if (record) {
    console.log("✅ Record found! Passing to Document Generator...");
    try {
      var url = Generator.generateReport(record);
      if (url) {
        console.log("✅ SUCCESS! Document generation complete.");
        console.log("📄 Link: " + url);
      }
    } catch (e) {
      console.error("❌ Exception during Document Generation: " + e.message);
    }
  } else {
    console.error("❌ FAILED. Could not fetch record. Please ensure your Identifier is correct and exists in Lark.");
  }
}

