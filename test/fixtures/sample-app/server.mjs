// A stand-in for an app the agents will build. Used only in tests.
// LABEL says which version this is; SLOW_MS makes every delivery take that long.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const label = process.env.LABEL ?? "unlabelled";
const slowMs = Number(process.env.SLOW_MS ?? 0);

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/health") return res.end("ok");
  if (url.pathname === "/data-dir") return res.end(process.env.APP_DATA_DIR ?? "");
  if (url.pathname === "/env") return res.end(JSON.stringify(Object.keys(process.env).sort()));
  if (url.pathname === "/try-read") {
    try {
      readFileSync(url.searchParams.get("path"));
      return res.end("read");
    } catch (e) {
      return res.end(e.code ?? "error");
    }
  }
  if (url.pathname === "/deliver") {
    await new Promise((r) => setTimeout(r, slowMs));
    return res.end(JSON.stringify({ status: "handled", summary: `served by ${label}` }));
  }
  res.statusCode = 404;
  res.end();
}).listen(Number(process.env.PORT), "127.0.0.1");
