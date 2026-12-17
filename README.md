# A4Station – Business Brochure Lead Capture

Lightweight, zero-dependency lead capture experience built with Node.js built-in modules (`http`, `fs`, `path`), HTML, CSS, and Vanilla JavaScript. Ready for both local Node.js runs and **Vercel** serverless deployment.

**Flow:** Shared URL (with Open Graph metadata) → Promotional landing card → **Open Form** modal → Save lead to Google Sheets → Open gated PDF (`/brochure.pdf`).

---

## Project Structure

```text
a4_form/
├── api/
│   └── index.js          # Vercel Serverless Function entry point
├── private/
│   └── a4station-brochure.pdf
├── public/
│   └── cover-banner.jpg  # Static cover banner & og:image
├── views/
│   └── index.html        # Mobile-first landing page + modal lead form
├── .env                  # Local environment variables (git-ignored, never commit)
├── .env.example          # Template environment variables
├── .gitignore
├── .vercelignore
├── google-apps-script.gs # Google Apps Script Web App handler
├── package.json
├── README.md
├── server.js             # Local HTTP server + shared request handler
└── vercel.json           # Vercel rewrites & function asset bundling
```

---

## Prerequisites

- **Node.js 20.6+**
- A Google account with a Google Sheet for storing leads

---

## 1. Google Sheets & Apps Script Setup

1. Create a new Google Sheet (or open an existing one).
2. Open **Extensions → Apps Script**.
3. Copy the contents of [`google-apps-script.gs`](./google-apps-script.gs) into `Code.gs`.
4. Replace `YOUR_SHEET_SECRET` with a strong random string (keep `SPREADSHEET_ID` empty if bound to the sheet, or set your sheet ID if standalone).
5. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
6. Authorize permissions, deploy, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

> **Note:** Whenever you edit `google-apps-script.gs`, publish a new version via **Deploy → Manage deployments → Edit → Version: New version**.

---

## 2. Local Setup & Run

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in `GOOGLE_SCRIPT_URL` and `SHEET_SECRET` in `.env`.
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000`.

---

## 3. Deploy on Vercel (from GitHub)

1. Push this repository to GitHub (`.env` is ignored automatically).
2. In **Vercel → Add New… → Project**, import your GitHub repository.
3. Keep **Framework Preset** as **Other** (no build step is needed; `vercel.json` handles routing and bundling `views/` + `private/`).
4. Under **Environment Variables**, add:
   - `GOOGLE_SCRIPT_URL` = your Google Apps Script Web App URL (`https://script.google.com/macros/s/.../exec`)
   - `SHEET_SECRET` = your matching secret from `google-apps-script.gs`
5. Click **Deploy**.
6. Once live, your Vercel HTTPS URL automatically powers `og:image` (`/cover-banner.jpg`) and `og:url` for rich previews when shared.
