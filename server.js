import http from "node:http";
import fs from "node:fs";
import path from "node:path";

function resolveRootDir() {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "views", "index.html"))) return cwd;
  return import.meta.dirname ?? cwd;
}

function loadLocalEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const ROOT_DIR = resolveRootDir();
loadLocalEnv(path.join(ROOT_DIR, ".env"));

const INDEX_PATH = path.join(ROOT_DIR, "views", "index.html");
const COVER_PATH = path.join(ROOT_DIR, "public", "cover-banner.jpg");
const PDF_PATH = path.join(ROOT_DIR, "private", "a4station-brochure.pdf");

const PORT = Number(process.env.PORT) || 3000;
const GOOGLE_SCRIPT_URL = (process.env.GOOGLE_SCRIPT_URL || "").trim();
const SHEET_SECRET = (process.env.SHEET_SECRET || "").trim();
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
const PDF_REDIRECT_URL = (process.env.PDF_REDIRECT_URL || "").trim();

const PHONE_REGEX = /^[6-9]\d{9}$/;
const MAX_BODY_BYTES = 16_384;

const BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

function sendText(res, statusCode, body, contentType = "text/plain; charset=utf-8", extraHeaders = {}) {
  res.writeHead(statusCode, { ...BASE_HEADERS, "Content-Type": contentType, ...extraHeaders });
  res.end(body);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  sendText(res, statusCode, JSON.stringify(payload), "application/json; charset=utf-8", extraHeaders);
}

function getBaseUrl(req) {
  if (PUBLIC_BASE_URL) return PUBLIC_BASE_URL;
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`)
    .split(",")[0]
    .trim();
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader);
  const proto = forwardedProto || (isLocal ? "http" : "https");
  return `${proto}://${hostHeader}`;
}

function isHttpsRequest(req) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return forwardedProto === "https" || Boolean(req.socket?.encrypted);
}

function readJsonBody(req) {
  // Handle runtimes (e.g. Vercel Node.js) that pre-parse JSON into req.body
  if (req.body !== undefined) {
    if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
      return Promise.resolve(req.body);
    }
    if (typeof req.body === "string") {
      try {
        const parsed = JSON.parse(req.body);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return Promise.resolve(parsed);
        }
      } catch {
        // Fall through to invalid JSON rejection
      }
    }
    const err = new Error("Invalid JSON object");
    err.statusCode = 400;
    return Promise.reject(err);
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error("Payload too large");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          const err = new Error("Invalid JSON object");
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error("Invalid JSON");
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on("error", (err) => reject(err));
  });
}

function validateLead(body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";

  if (!name || name.length > 100) {
    return { ok: false, error: "Please enter your full name." };
  }
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, error: "Please enter a valid 10-digit Indian mobile number." };
  }
  if (!location || location.length > 120) {
    return { ok: false, error: "Please enter your city or location." };
  }

  return { ok: true, data: { name, phone, location } };
}

async function forwardToGoogleSheet(lead) {
  if (!GOOGLE_SCRIPT_URL || !SHEET_SECRET) {
    console.error("[lead] Missing GOOGLE_SCRIPT_URL or SHEET_SECRET configuration.");
    return { ok: false, statusCode: 503, error: "Lead capture service is not configured yet." };
  }

  try {
    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        secret: SHEET_SECRET,
        name: lead.name,
        phone: lead.phone,
        location: lead.location,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const rawText = await response.text();
    let result = null;
    try {
      result = JSON.parse(rawText);
    } catch {
      result = null;
    }

    if (!response.ok || !result || result.ok !== true) {
      console.error(
        "[lead] Google Apps Script request failed:",
        response.status,
        result?.error || rawText.slice(0, 200)
      );
      return { ok: false, statusCode: 502, error: "Unable to save your details right now. Please try again." };
    }

    return { ok: true };
  } catch (err) {
    console.error("[lead] Error contacting Google Apps Script:", err.message);
    return { ok: false, statusCode: 502, error: "Unable to save your details right now. Please try again." };
  }
}

export async function handleRequest(req, res) {
  const [rawPath, rawQuery = ""] = (req.url || "/").split("?");
  const queryParams = new URLSearchParams(rawQuery);
  const urlPath = queryParams.get("route") || rawPath;

  if (req.method === "GET" && (urlPath === "/" || urlPath === "/index.html")) {
    try {
      const template = await fs.promises.readFile(INDEX_PATH, "utf8");
      const baseUrl = getBaseUrl(req);
      const html = template.replaceAll("__OG_BASE_URL__", baseUrl);
      return sendText(res, 200, html, "text/html; charset=utf-8");
    } catch (err) {
      console.error("[server] Failed to read views/index.html:", err.message);
      return sendText(res, 500, "Internal Server Error");
    }
  }

  if (req.method === "GET" && urlPath === "/cover-banner.jpg") {
    try {
      const stat = await fs.promises.stat(COVER_PATH);
      res.writeHead(200, {
        ...BASE_HEADERS,
        "Content-Type": "image/jpeg",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
      });
      return fs.createReadStream(COVER_PATH).pipe(res);
    } catch (err) {
      console.error("[server] Cover banner not found:", err.message);
      return sendText(res, 404, "Not Found");
    }
  }

  if (req.method === "GET" && urlPath === "/health") {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && urlPath === "/api/lead") {
    console.log(`[lead] Incoming POST /api/lead from ${req.headers.host || "unknown"}`);
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const status = err.statusCode || 400;
      console.error("[lead] Body parse error:", err.message);
      return sendJson(res, status, {
        ok: false,
        error: status === 413 ? "Request payload is too large." : "Invalid request payload.",
      });
    }

    const validation = validateLead(body);
    if (!validation.ok) {
      console.warn("[lead] Validation failed:", validation.error);
      return sendJson(res, 400, { ok: false, error: validation.error });
    }

    const sheetResult = await forwardToGoogleSheet(validation.data);
    if (!sheetResult.ok) {
      return sendJson(res, sheetResult.statusCode, { ok: false, error: sheetResult.error });
    }

    console.log(`[lead] Saved lead to Google Sheets for ${validation.data.name} (${validation.data.location}).`);

    const secureFlag = isHttpsRequest(req) ? "; Secure" : "";
    const targetPdf = PDF_REDIRECT_URL || "/brochure.pdf";

    return sendJson(
      res,
      200,
      {
        ok: true,
        message: "Thank you! Opening your A4Station Business Brochure...",
        redirectUrl: targetPdf,
      },
      {
        "Set-Cookie": `lead=1; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${secureFlag}`,
      }
    );
  }

  if (req.method === "GET" && urlPath === "/brochure.pdf") {
    if (!/(^|;\s*)lead=1/.test(req.headers.cookie || "")) {
      res.writeHead(302, { ...BASE_HEADERS, Location: "/" });
      return res.end();
    }

    if (PDF_REDIRECT_URL && /^https?:\/\//i.test(PDF_REDIRECT_URL)) {
      res.writeHead(302, { ...BASE_HEADERS, Location: PDF_REDIRECT_URL });
      return res.end();
    }

    try {
      const stat = await fs.promises.stat(PDF_PATH);
      res.writeHead(200, {
        ...BASE_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Length": stat.size,
        "Content-Disposition": 'inline; filename="A4Station-Business-Brochure.pdf"',
        "Cache-Control": "private, no-store",
      });
      return fs.createReadStream(PDF_PATH).pipe(res);
    } catch (err) {
      console.error("[server] Brochure PDF missing:", err.message);
      return sendText(res, 404, "Brochure PDF not found");
    }
  }

  return sendText(res, 404, "Not Found");
}

if (!process.env.VERCEL) {
  http.createServer(handleRequest).listen(PORT, () => {
    console.log(`A4Station lead capture server running on http://localhost:${PORT}`);
  });
}
