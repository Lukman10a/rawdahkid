# Google Sheets: save every registration to a spreadsheet

Every successful enrolment (`POST /api/register`) is also appended as a row to a
Google Sheet, through a small Google Apps Script web app that you own.
The website code is in `lib/sheets/appendRow.ts`. If the sheet is down or not
configured, registrations still work: the sync never blocks or fails a signup.

## 1. Create the spreadsheet and script (about 5 minutes)

1. Open Google Drive and create a new **Google Sheet**, e.g. "Rawdah Registrations".
2. In the sheet: **Extensions → Apps Script**.
3. Delete what is in `Code.gs` and paste the script below. Save.
4. In the Apps Script editor: **Project Settings (gear icon) → Script properties → Add script property**
   - Property: `SECRET`
   - Value: a long random string (for example 40 random letters and numbers). Keep it; you need it in step 3.

```javascript
// Rawdah website → Google Sheets. Appends one row per registration.
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var data = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty("SECRET");
    if (!secret || data.secret !== secret) return reply({ ok: false, error: "unauthorized" });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(data.sheet) || ss.insertSheet(data.sheet);

    // First run: write the header row.
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(data.columns);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, data.columns.length).setFontWeight("bold");
    }

    // Match values to the header row by name, adding any new columns at the end.
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    data.columns.forEach(function (col) {
      if (headers.indexOf(col) === -1) {
        headers.push(col);
        sheet.getRange(1, headers.length).setValue(col).setFontWeight("bold");
      }
    });
    var row = headers.map(function (h) {
      var v = data.row[h];
      if (v === undefined || v === null) return "";
      // Keep phone numbers like +234... as text, not formulas or numbers.
      return /^[+=\-@]/.test(String(v)) ? "'" + v : v;
    });
    sheet.appendRow(row);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
```

## 2. Deploy it as a web app

1. **Deploy → New deployment → gear icon → Web app**.
2. Description: `Rawdah website`. **Execute as: Me**. **Who has access: Anyone**.
   (Anyone can call the URL, but rows are only written when the secret matches.)
3. Click **Deploy**, approve the Google permissions prompt, and copy the **Web app URL**
   (it ends in `/exec`).

If you change the script later, use **Deploy → Manage deployments → Edit → Version: New version**
so the URL stays the same.

## 3. Connect the website

Add these to `.env.local` and to the hosting provider's environment variables (e.g. Vercel → Settings → Environment Variables), then redeploy:

```
GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/XXXXXXXX/exec
GOOGLE_SHEETS_SECRET=the-same-secret-you-put-in-script-properties
```

## 4. Test it

Submit the enrolment form on the site. A tab called **Registrations** appears in the sheet
with a header row and your test entry. If nothing appears, check the server logs for lines
starting with `[sheets]`; `unauthorized` means the two secrets don't match.

## Columns

Timestamp, Parent Name, Email, Phone, City / Country, Child Name, Child Age, Programme,
Class Format, Courses, Additional Info, Plan, Language.
