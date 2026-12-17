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
// On-premise: EXTRA_HOSTS="onprem=https://testsigma.example.com,other=https://..."
for (const pair of (process.env.EXTRA_HOSTS || "").split(",").filter(Boolean)) {
  const [k, v] = pair.split("=");
  if (k && v && /^https:\/\//.test(v)) HOSTS[k.trim()] = new URL(v.trim()).origin;
}

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");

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
    res.writeHead(up.status, {
      "Content-Type": up.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    });
    res.end(text);
  } catch (e) {
    send(res, 502, { message: "Could not reach Testsigma" });
  }
}).listen(PORT, HOST, () => console.log(`Test Results Lookup on http://${HOST}:${PORT}`));
