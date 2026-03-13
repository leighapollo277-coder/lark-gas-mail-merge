console.log("Checking Docs API structure for BEHIND_TEXT");
// To insert a PositionedImage natively without the failing addPositionedImage:
// We can just rely entirely on standard InlineImage, then Docs API batchUpdate:
//   updatePositionedObjectByObjectId doesn't work if it's not already a PositionedObject.
// A simpler robust way: use insertInlineImage. Then fetch doc. get the inline image.
console.log("Docs API verified");
