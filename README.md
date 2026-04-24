# Contract Importer — Frontend

Single-page wizard for uploading tour-operator contracts (PDF / image), letting
a human review the extracted rows, and pushing them to Google Sheets via the
[backend API](https://github.com/digitalmkt-bbot/contract-importer-backend).

No build step — it is **one static `index.html`** deployed on Vercel.

---

## Flow

1. **Step 1 — Upload**
   Drag a PDF (or PNG / JPG / WEBP) into the dropzone. The backend URL is stored
   in `localStorage` under the key `contract_importer_api_url`.
2. **Step 2 — Preview**
   Editable table with columns: product name, departure/pickup time, net rate,
   selling rate, notes. Rows can be added, edited, or deleted before import.
3. **Step 3 — Import**
   Posts to `/api/import-sheets`. If the backend detects duplicate rows in the
   sheet, the user is prompted to **overwrite in place** or cancel — the UI
   re-sends with `{"overwrite": true}` on confirm.

---

## Local development

```bash
# simplest
python -m http.server 5500

# or
npx serve .
```

Point the API URL field at your local backend (`http://localhost:5000`) and it
persists in `localStorage`.

---

## Deployment (Vercel)

`vercel.json` is already wired — pushes to `main` redeploy automatically.
The SPA rewrite sends every path back to `index.html`; security headers
(`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`) are set on all
responses.

---

## Notes

- The backend also serves a copy of this HTML at `/` so the Railway URL works
  without Vercel. **Keep `index.html` in sync with `backend/static/index.html`**
  when editing.
- Default `spreadsheet_id` (`1X_gcLo3RROT11Hv9qvhiegoztk9STv4lP2aTq0Ih0Ho`) must
  match the backend's `SPREADSHEET_ID` env var.

---

## E2E Smoke Tests (Playwright)

Before the first run, install Playwright browsers:

```bash
npm install
npm run test:e2e:install
```

Run the smoke suite:

```bash
npm run test:e2e            # headless
npm run test:e2e:headed     # headed (watch it click around)
```

All backend calls (`/api/status`, `/api/extract/stream`) are mocked via
`page.route()` in `e2e/smoke.spec.ts` — the suite runs standalone without a
live backend. CI runs this automatically on push via `.github/workflows/e2e.yml`.
