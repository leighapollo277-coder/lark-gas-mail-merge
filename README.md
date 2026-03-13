# Lark Base to Google Docs Mail Merge

This project contains the Google Apps Script code to create a dual-trigger mail merge system between Lark (Feishu) and Google Docs. It supports generating dynamic reports triggered from either a custom Google Docs menu or a Lark webhook (via Button or Automation).

## Files Included

1. `Config.gs`: Core configuration values (credentials, folder IDs).
2. `UI.gs`: The Custom Menu logic for Google Docs (`onOpen`, Prompts).
3. `Webhook.gs`: The `doPost(e)` listener for Lark webhooks, utilizing CacheService for async processing to avoid timeouts.
4. `LarkAPI.gs`: Handles authentication and fetching Bitable data from Lark.
5. `Generator.gs`: The core engine that clones the template, replaces variables dynamically, and saves the new document.
6. `TestHarness.gs`: Testing and debugging functions to verify connections independent of the Webhook UI.

## Setup Instructions

### Stage 1: Google Apps Script Environment
1. Open your target template Google Document. **It must be named "VR report template"** as per your requirements (or whatever your internal convention is).
2. Add your placeholder tags securely formatted with double curly braces: `{{Case No}}`, `{{date of visit 影相日期}}`, etc.
3. In the Google Doc menu, click **Extensions > Apps Script**.
4. In the Apps Script editor, create **6 different Script files** (`File > New > Script`) and name them exactly: `Config`, `UI`, `Webhook`, `LarkAPI`, `Generator`, `TestHarness` (Do not include the `.gs` extension in the prompt).
5. Copy and paste the contents of each `.gs` file from this folder into the corresponding file in your Apps Script project.
6. Open `Config.gs` and fill in all variables accurately:
   - `LARK_APP_ID` & `LARK_APP_SECRET`: Get these from your Lark Developer Console > Credentials.
   - `LARK_BASE_TOKEN` & `LARK_TABLE_ID`: Extract these from your Lark Base URL: e.g., `https://[domain].larksuite.com/base/[LARK_BASE_TOKEN]?table=[LARK_TABLE_ID]`
   - `LARK_IDENTIFIER_COLUMN`: The exact text name of your primary key column (e.g., "ref no").
   - `WEBHOOK_SECRET`: A secure random password you invent (e.g. `MySecureStr123`). You'll need this in Stage 3.
   - `TARGET_FOLDER_ID`: The ID of your target Google Drive folder (extract from URL: `drive/folders/[TARGET_FOLDER_ID]`).
   - `TEMPLATE_ID`: The ID of your template Google Doc (extract from URL: `document/d/[TEMPLATE_ID]/edit`).

7. Save the project (Ctrl+S or Cmd+S).

### Stage 1.5: Verify Configuration (Crucial)
Before deploying the Webhook, verify your Lark connection works:
1. Open `TestHarness.gs` in the Apps Script editor.
2. Select `debugFetchOneRecord` from the function dropdown at the top. Click **Run**.
3. Authorize Google permissions if prompted. 
4. Check the Execution Log. If successful, you will see your Lark column names printed.
5. Next, update the `testIdentifier` variable in `testFullGenerationFlow` to a real identifier from your Base.
6. Select `testFullGenerationFlow` and click **Run**. Verify a new Doc appears in your target folder.

### Stage 2: Web App Deployment
1. In the Apps Script editor, click **Deploy > New Deployment** in the top right.
2. Under "Select type", click the gear icon and select **Web app**.
3. Set the description (e.g., "Lark Merge V1").
4. **Execute as**: "Me" (your Google account).
5. **Who has access**: "Anyone" (crucial for Lark webhooks to reach the URL without Google account auth).
6. Click **Deploy**. Authorize the required external permissions when prompted.
7. Note down the **Web app URL** generated. You will need this for Stage 3.
   *(Note: Whenever you make code changes in the future, you MUST create a "New Deployment". Just saving the file will not update the Web App URL serving the webhook.)*

### Stage 3: Lark Base Configuration
1. **App Identity**: Ensure your Lark custom app has `bitable:app:readonly` permission. Ensure the app is published/active so it can be queried without errors.
2. **For Single Generation (Button Field)**:
   - Go to your Bitable Base.
   - Add a "Button" field.
   - Configure it to "Send HTTP Request".
   - Set the Method to `POST` and the URL to your **Web app URL** from Stage 2.
   - Body configuration:
     ```json
     {
       "action": "single",
       "secret": "YOUR_SECURE_RANDOM_STRING_FROM_CONFIG",
       "record_id": "{{Record ID}}"
     }
     ```
   - *Note: `{{Record ID}}` is the dynamic Base variable injected by the button.*

3. **For Batch Generation (Automation)**:
   - Create a Lark Automation in your Base.
   - Define your trigger (e.g., "Schedule", "Button clicked", "Condition met").
   - Action: "Send Webhook".
   - Webhook URL: Your **Web app URL**.
   - Body configuration:
     ```json
     {
       "action": "batch",
       "secret": "YOUR_SECURE_RANDOM_STRING_FROM_CONFIG"
     }
     ```

## Usage and Testing
- **Google Docs UI**: Refresh the template document. The "Lark Merge Tools" menu will appear after a few seconds. Try generating a single report using an exact Case No.
- **Lark Button**: Click the generated button on a row. It should briefly indicate success. The Google Apps Script trigger will process it silently in the background. Check your target Google Drive folder ~5-10 seconds later.
