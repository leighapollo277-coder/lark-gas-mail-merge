const CONFIG = {
  // Lark Developer App Credentials (from Developer Console)
  LARK_APP_ID: "cli_a8f631fb1cf85010",
  LARK_APP_SECRET: "uQmevWCVeFCowcZ1fOHSSenAb0XcqGEh",
  
  // Lark Base Information
  LARK_BASE_TOKEN: "M7iKbhoeBakxtYs75DVlmOlZg5g",
  LARK_TABLE_ID: "tblGoTR6i1FnVASj",
  
  // Primary Identifier Column Name in Lark for filtering (e.g., "ref no" or "Case No")
  LARK_IDENTIFIER_COLUMN: "ref no",
  
  // Security Token for Webhooks from Lark to GAS
  // Must match the secret you configure in your Lark Automation / Button HTTP Request
  WEBHOOK_SECRET: "VR_SECURE_RANDOM_STRING", // Please set this to a random secret
  
  // Google Drive & Docs Configuration
  // Used to store cloned documents safely
  TARGET_FOLDER_ID: "1yEXKo5VF3pUXjikRDdjcPVOg8Vlvb0_d",
  
  // Usable page dimensions in points (A4 with standard margins)
  PAGE_HEIGHT_PT: 700,
  PAGE_WIDTH_PT: 430,   // max image width; reduce if images are clipped on the right

  // Template document ID (Using a hardcoded ID ensures webhook triggers don't
  // fail due to lack of an Active Document context)
  TEMPLATE_ID: "1n6CxZ2VxYp4dOtvC_AkJJ9wqVQJkE6SI57_WvDfX1Go"
};
