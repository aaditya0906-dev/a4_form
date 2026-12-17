# A4Station – Business Brochure Lead Capture

Zero-dependency lead capture experience built with Node.js built-in modules (`http`, `fs`, `path`), HTML, CSS, and Vanilla JavaScript, configured for **Vercel** deployment.

## Project Structure

```text
a4_form/
├── api/
│   └── index.js          # Vercel Serverless Function entry point
├── assets/
│   ├── a4station-brochure.pdf
│   └── index.html        # Mobile-first landing page + modal lead form
├── public/
│   └── cover-banner.jpg  # Promotional cover banner & og:image
├── .gitignore
├── package.json
├── README.md
├── server.js             # Request handler & local HTTP server
└── vercel.json           # Vercel rewrites & function asset bundling
```

## Deploy on Vercel

1. Import this GitHub repository in **Vercel → Add New… → Project**.
2. Keep **Framework Preset** as **Other** (or **Node.js**, since `server.js` also exports the default handler).
3. Add these **Environment Variables** in Vercel:
   - `GOOGLE_SCRIPT_URL`: Deployed Google Apps Script Web App URL (`https://script.google.com/macros/s/.../exec`)
   - `SHEET_SECRET`: Matching shared secret expected by your Apps Script `doPost`
4. Click **Deploy**.

## Local Run

```bash
GOOGLE_SCRIPT_URL="https://script.google.com/macros/s/.../exec" SHEET_SECRET="your-secret" npm start
```
