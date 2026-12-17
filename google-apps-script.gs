// Paste into Google Sheet -> Extensions -> Apps Script
// Match SECRET with SHEET_SECRET in your server environment variables.
const SECRET = "YOUR_SHEET_SECRET";
// Optional: set Spreadsheet ID if deploying as a standalone Apps Script project.
// Leave empty when bound directly to your Google Sheet.
const SPREADSHEET_ID = "";
const SHEET_NAME = "Leads";

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: "Empty request body" });
    }

    const data = JSON.parse(e.postData.contents);
    if (!data || typeof data.secret !== "string" || data.secret !== SECRET) {
      return jsonResponse({ ok: false, error: "Unauthorized" });
    }

    const name = String(data.name || "").trim();
    const phone = String(data.phone || "").trim();
    const location = String(data.location || "").trim();

    if (!name || !/^[6-9]\d{9}$/.test(phone) || !location) {
      return jsonResponse({ ok: false, error: "Invalid lead details" });
    }

    lock.waitLock(5000);

    const spreadsheet = SPREADSHEET_ID
      ? SpreadsheetApp.openById(SPREADSHEET_ID)
      : SpreadsheetApp.getActiveSpreadsheet();

    if (!spreadsheet) {
      return jsonResponse({ ok: false, error: "Spreadsheet not configured" });
    }

    let sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(SHEET_NAME);
    }

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Date", "Name", "Contact Number", "Location"]);
      sheet.getRange("C:C").setNumberFormat("@");
    }

    const nextRow = sheet.getLastRow() + 1;
    // Format Contact Number cell as plain text (@) before inserting data
    sheet.getRange(nextRow, 3).setNumberFormat("@");
    sheet.getRange(nextRow, 1, 1, 4).setValues([[new Date(), name, phone, location]]);

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error("doPost error:", err && err.message ? err.message : err);
    return jsonResponse({ ok: false, error: "Failed to save lead" });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {
      // Lock was not acquired
    }
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
