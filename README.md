# A4Station – Business Brochure Lead Capture

Lightweight, zero-dependency lead capture experience built with Node.js built-in modules (`http`, `fs`, `path`), HTML, CSS, and Vanilla JavaScript.

**Flow:** Shared URL (with Open Graph metadata) → Promotional landing card → **Open Form** modal → Save lead to Google Sheets → Open gated PDF (`/brochure.pdf`).

---

## Project Structure

```text
a4station-lead-form/
├── package.json
├── server.js
├── .env                  # Local environment variables (git-ignored, never commit)
├── .env.example          # Template environment variables
├── .gitignore
├── google-apps-script.gs # Google Apps Script Web App handler
├── README.md
├── public/
│   ├── cover-banner.jpg  # Promotional hero & og:image banner
│   └── index.html        # Mobile-first landing page + modal lead form
└── private/
    └── a4station-brochure.pdf
```

---

## Prerequisites

- **Node.js 20.6+** (required for `--env-file` and built-in `fetch`)
- A Google account with a Google Sheet for storing leads

---

## 1. Google Sheets & Apps Script Setup

1. Create a new Google Sheet (or open an existing one).
2. Open **Extensions → Apps Script**.
3. Copy the contents of [`google-apps-script.gs`](./google-apps-script.gs) into `Code.gs`.
4. Set `SECRET` to a strong random string.
   - Leave `SPREADSHEET_ID` empty when bound directly to the sheet (or set it if standalone).
5. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
6. Authorize permissions and click **Deploy**.
7. Copy the generated **Web app URL** (`https://script.google.com/macros/s/.../exec`).

> **Note:** Whenever you edit `google-apps-script.gs`, deploy a new version via **Deploy → Manage deployments → Edit → Version: New version**.

---

## 2. Local Setup & Run

1. Copy `.env.example` to `.env` (if `.env` does not exist yet):
   ```bash
   cp .env.example .env
   ```
2. Update `.env`:
   ```env
   PORT=3000
   GOOGLE_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
   SHEET_SECRET=your-matching-secret-string
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000`.

---

## 3. Hosting & Open Graph Notes

- **Stateless leads:** Leads are saved directly to Google Sheets; no database is required.
- **Start command on hosting platforms:** Since `.env` is excluded from Git via `.gitignore`, set your platform's **Start Command** to `node server.js` and configure `PORT`, `GOOGLE_SCRIPT_URL`, and `SHEET_SECRET` in the host's environment settings.
- **Open Graph (`og:title`, `og:description`, `og:image`):** `server.js` injects the request origin (or `PUBLIC_BASE_URL` if set) into `og:image` (`/cover-banner.jpg`) and `og:url`. Social platforms and messaging apps such as Instagram DM generate link previews only where their crawler supports and fetches Open Graph metadata from a publicly reachable HTTPS URL—a normal website cannot force a custom native Instagram DM button/card outside standard link previews.
