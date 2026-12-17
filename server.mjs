// Read-only relay + static host for the Test Results Lookup page.
// - Serves index.html.
// - Forwards GET /relay/<region>/api/... to the matching Testsigma host.
// - Allowlisted hosts only; path must start with /api/; GET only.
// - The caller's Authorization header is passed through and never stored or logged.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8791);
const HOST = process.env.BIND || "127.0.0.1";

const HOSTS = {
  us: "https://app.testsigma.com",
  eu: "https://app-eu.testsigma.com",
  in: "https://app-in.testsigma.com",
};
// On-premise: EXTRA_HOSTS="onprem=https://testsigma.example.com,other=http://10.0.0.5:8080"
// (set by whoever runs the relay, so internal http hosts are allowed here). For a self-signed
// certificate, start Node with NODE_EXTRA_CA_CERTS=/path/to/ca.pem.
for (const pair of (process.env.EXTRA_HOSTS || "").split(",").filter(Boolean)) {
  const i = pair.indexOf("="), k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
  if (k && /^[a-z0-9_-]+$/i.test(k) && /^https?:\/\//.test(v)) HOSTS[k] = new URL(v).origin;
}

const send = (res, code, body, type = "application/json") => {
  res.setHeader("Content-Type", type); res.setHeader("Cache-Control", "no-store");
  res.writeHead(code);
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

// Cross-origin use (for example the page on GitHub Pages and this relay on another host):
// ALLOW_ORIGIN="https://yourname.github.io"   (comma-separated list; never use * in production)
const ALLOWED = (process.env.ALLOW_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean);

// Simple per-IP limit so a public relay can't be used as a free proxy engine.
const LIMIT_PER_MIN = Number(process.env.RATE_LIMIT_PER_MIN || 3000);
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
const tooMany = ip => { const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > LIMIT_PER_MIN; };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");

    const origin = req.headers.origin;
    if (origin && ALLOWED.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") { res.writeHead(origin && ALLOWED.includes(origin) ? 204 : 403); return res.end(); }
    if (url.pathname.startsWith("/relay/") && origin && !ALLOWED.includes(origin) && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
      return send(res, 403, { message: "This origin is not allowed to use the relay" });
    }
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();
    if (url.pathname.startsWith("/relay/") && tooMany(ip)) return send(res, 429, { message: "Too many requests. Wait a minute and retry." });

    if (url.pathname === "/health") return send(res, 200, { ok: true });

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return send(res, 200, await readFile(path.join(dir, "index.html")), "text/html; charset=utf-8");
    }
    if (url.pathname === "/regions") {
      return send(res, 200, Object.keys(HOSTS));
    }

    const m = url.pathname.match(/^\/relay\/([a-z0-9_-]+)(\/api\/.*)$/i);
    if (!m) return send(res, 404, { message: "Not found" });
    if (req.method !== "GET") return send(res, 405, { message: "Read-only: only GET is allowed" });
    const target = HOSTS[m[1]];
    if (!target) return send(res, 400, { message: "Unknown region" });
    if (m[2].includes("..")) return send(res, 400, { message: "Bad path" });
    const auth = req.headers["authorization"];
    if (!auth) return send(res, 401, { message: "Missing API key" });

    const up = await fetch(target + m[2] + url.search, {
      method: "GET",
      headers: { Authorization: auth, Accept: "application/json" },
      redirect: "manual",
    });
    // Report downloads answer with a redirect to a short-lived link: hand it back as JSON.
    if (up.status >= 300 && up.status < 400) {
      const loc = up.headers.get("location");
      return send(res, 200, { redirect: loc ? new URL(loc, target).href : null });
    }
    const text = await up.text();
    res.setHeader("Content-Type", up.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(up.status);
    res.end(text);
  } catch (e) {
    send(res, 502, { message: "Could not reach Testsigma" });
  }
}).listen(PORT, HOST, () => console.log(`Test Results Lookup on http://${HOST}:${PORT}`));
