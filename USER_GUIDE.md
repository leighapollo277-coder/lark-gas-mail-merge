# User Guide: Generating Reports from Lark to Google Docs

Welcome to your Automated Document Generator! 

This system acts as a super-powered Mail Merge. You can build a normal-looking Google Document, put placeholders where you want information to naturally show up, and click a button in Lark to automatically generate exactly that PDF for your client!

Here is your easy 2-step setup process.

---

## 📄 Step 1: Write your Google Doc Template

Open your Master Google Document. Write your document exactly as you want it to finally appear.

Whenever you want to pull live data from your Lark Base table into the document, you simply surround the exact Lark Column name inside **double curly brackets.**

### Simple Text Examples
If your Lark Base column is named **Client Name**, simply type `{{Client Name}}` exactly where you want their name to display.
* **In your Doc:** `Dear {{Client Name}}, please review your invoice.`
* **Completed Result:** `Dear Jane Doe, please review your invoice.`

### Numbers & Dates Styles
You don't need complex formulas in your base! You can force dates and numbers into professional formats automatically by inserting a **pipe symbol `|`** after the name.

* **Dates:** `{{Arrival Date | MMM dd, yyyy}}` ⇨ "Jan 05, 2026"
* **Currency:** `{{Price | $#,##0.00}}` ⇨ "$1,500.00"
* **Percentage:** `{{Conversion Rate | 0.00%}}` ⇨ If the value in Lark is `0.5`, it outputs "50.00%"

### Auto-Images & Keeping Photos Together!
If you have a column filled with uploaded photos, you can just write `{{Attachments}}` and it will securely grab those photos and stitch them seamlessly down the page.

**The Same-Page Strategy:**
Do you have many large photos cutting off halfway down the page or printing across page lines? Put them inside **samepage** walls! You can decide what percentage size the picture should take up!
```text
{{#samepage | height:100%}}
   This is the product photo:
   {{Front Picture | 50%}}
   This is the defect receipt:
   {{Defect Image | 50%}}
{{/samepage}}
```

*(Once testing finishes, confirm with your Admin that they pasted this specific Google Document ID into your system).* 

---

## 🔗 Step 2: Trigger it out of Lark!

You're done designing! Now, tell Lark when to fire the generator. 

1. From inside your Lark Base table, press **Automations** at the top right.
2. Under "Trigger", decide what tells it to launch (*Trigger: When Record is added, or Button clicked*).
3. Under "Action", add an action and pick **Send HTTP request** (Your Admin will provide the specific URL to paste into the box). 
4. Pick the method **POST**.

### The Webhook JSON Box:
Switch testing format to **Raw**. Your webhook must be configured properly so the script knows precisely WHICH record you clicked. Paste this:

```json
{
  "action": "single",
  "secret": "PASSWORD_FROM_YOUR_ADMIN",
  "record_id": "{{Record ID}}"
}
```

### 🛑 CRITICAL ADVICE!
You **MUST NOT** type out `"{{Record ID}}"` with your keyboard! 

1. Look below the text box. Find the native "Insert Variable" dropdown (or the small **[+]** button inside settings).
2. Hover backwards, highlighting `"{{Record ID}}"` completely and delete what you typed, keeping only the quotes `""`.
3. With your cursor blinking between the quotes `""`, select **Record ID** inside the Lark variable dropdown.
4. It will natively become a dynamic blue or grey bubble!

**✅ Save and publish your automation!**
Head back to your table. Click the button, and watch what happens inside your designated Team Drive—your new document will render magically with perfect layout!
