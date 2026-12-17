# New Outlet Generator

Developed by K-POD

Turns a raw client location sheet into an upload-ready SI Outlet CSV, using the client's own SI export for the header, constants and existing store codes. Everything runs in the browser. No client data is uploaded and there is no server.

## Publish

**Netlify, without GitHub:** unzip, then drag the `new-outlet-generator` folder onto https://app.netlify.com/drop.

**GitHub, then Netlify:**

```
cd new-outlet-generator
git init
git add .
git commit -m "New Outlet Generator"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/new-outlet-generator.git
git push -u origin main
```

In Netlify, import that repository. The settings come from `netlify.toml`; there is no build step. GitHub Pages also works: serve the `main` branch from the root.

To use it on one computer, open `index.html`.

## Use

1. Add the SI Outlet export and the raw client sheet (Excel or CSV), or select **Enter text** and type or paste the store details. Labelled lines, plain addresses and rows copied from Excel all work. Leave a blank line between stores.
2. If the export has more than one primary category or VMN value, choose which applies to new stores.
3. Review the flags. Select a row to edit it.
4. Download the CSV. Upload it as downloaded: saving it from Excel can change long IDs and phone numbers.

## Rules always applied

- Header copied exactly from the export. No row is ever dropped.
- Sort Order is `99999` and ISO Alpha 2 is `IN` on every row.
- Primary Category is copied character for character from the export.
- VMN follows the export.
- Codes are checked against the first two export columns and both store ID columns, then highlighted: duplicate exact (pink), duplicate update (yellow).
- Address limits, punctuation, pincodes, phones and 9-digit coordinates are checked before download.
- Estimated, assumed or dropped values are listed in the conversion notes.

## Limits

- Addresses are split by rules, not by AI. Assumed localities are flagged for checking.
- Short Google Maps links can't be opened by the page. Paste the full link in the row editor.
- Estimated coordinates are those of the pincode's post office, not the store.

## Files

| Path | Purpose |
|---|---|
| `js/engine.js` | Conversion rules |
| `js/app.js` | Screens |
| `data/pincodes.js` | India Post pincodes, from the MIT-licensed `indiapins` package |
| `samples/` | Fictional sample files |
| `tests/` | Run with `node --test` (Node 20 or later) |
| `vendor/`, `fonts/` | SheetJS (Apache 2.0), Archivo (OFL) |
