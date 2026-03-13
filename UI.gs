/**
 * Adds a custom menu to the active document on open.
 * (Ensures the user can still trigger via UI alongside Webhooks).
 */
function onOpen() {
  var ui = DocumentApp.getUi();
  ui.createMenu('Lark Merge Tools')
      .addItem('Generate Single Report', 'promptSingleReport')
      // .addItem('Generate Batch Reports', 'confirmBatchReports')
      .addToUi();
}

/**
 * Prompts the user for their configured Identifier to generate a single report.
 */
function promptSingleReport() {
  var ui = DocumentApp.getUi();
  var result = ui.prompt(
      'Generate Single Report',
      'Please enter the ' + CONFIG.LARK_IDENTIFIER_COLUMN + ' (or Record ID):',
      ui.ButtonSet.OK_CANCEL);

  var button = result.getSelectedButton();
  var text = result.getResponseText();

  if (button == ui.Button.OK) {
    if (text) {
      ui.alert('Status', 'Generating report for: ' + text + '... please wait.', ui.ButtonSet.OK);
      try {
        var record = LarkAPI.fetchRecordByIdentifier(text);
        if (!record) {
          ui.alert('Error', 'Record not found for: ' + text, ui.ButtonSet.OK);
          return;
        }
        var docUrl = Generator.generateReport(record);
        ui.alert('Success', 'Report generated successfully!\n\nURL: ' + docUrl, ui.ButtonSet.OK);
      } catch (e) {
        ui.alert('Error', e.message, ui.ButtonSet.OK);
      }
    }
  }
}

/**
 * Prompts the user to confirm batch report generation.
 */
function confirmBatchReports() {
  var ui = DocumentApp.getUi();
  var response = ui.alert('Confirm Batch', 'Are you sure you want to generate reports for all rows in the Base?', ui.ButtonSet.YES_NO);
  if (response == ui.Button.YES) {
    try {
      ui.alert('Status', 'Batch generation started. The UI will block until finished. Please wait.', ui.ButtonSet.OK);
      var records = LarkAPI.fetchAllRecords();
      var count = 0;
      records.forEach(function(rec) {
        Generator.generateReport(rec);
        count++;
      });
      ui.alert('Success', 'Batch processed ' + count + ' records successfully.', ui.ButtonSet.OK);
    } catch(e) {
      ui.alert('Error', 'Batch process failed: ' + e.message, ui.ButtonSet.OK);
    }
  }
}
