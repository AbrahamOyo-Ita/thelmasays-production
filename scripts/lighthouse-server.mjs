#!/usr/bin/env node
/**
 * Lighthouse CI server (D-074). Production is served over HTTPS and HTTP/2 (one multiplexed connection); `next start`
 * is plain HTTP/1.1, which Lighthouse's simulation models as six slow parallel connections. So CI measures the
 * production protocol: `next start` on 3200, behind a local HTTP/2 TLS proxy on 3443 with a throwaway certificate.
 * Prints "HTTP/2 proxy up" once both are listening (lighthouserc startServerReadyPattern).
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import http2 from "node:http2";
import { tmpdir } from "node:os";
import { join } from "node:path";

const UPSTREAM = 3200;
const PORT = 3443;
const HOP = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "host", "http2-settings"]);

const dir = mkdtempSync(join(tmpdir(), "lh-cert-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost",
  "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem")], { stdio: "ignore" });

const next = spawn("pnpm", ["start", "-p", String(UPSTREAM)], { stdio: ["ignore", "pipe", "inherit"] });
const stop = () => next.kill("SIGTERM");
process.on("SIGTERM", () => { stop(); process.exit(0); });
process.on("SIGINT", () => { stop(); process.exit(0); });
next.on("exit", (code) => process.exit(code ?? 1));

const server = http2.createSecureServer({ key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")), allowHTTP1: true });
server.on("request", (req, res) => {
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!k.startsWith(":") && !HOP.has(k)) headers[k] = v;
  headers.host = `localhost:${PORT}`;
  headers["x-forwarded-proto"] = "https";
  const up = http.request({ host: "127.0.0.1", port: UPSTREAM, method: req.method, path: req.url, headers }, (r) => {
    const out = {};
    for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k)) out[k] = v;
    res.writeHead(r.statusCode ?? 502, out);
    r.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(up);
});

next.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  if (String(chunk).includes("Ready")) server.listen(PORT, () => console.log(`HTTP/2 proxy up on https://localhost:${PORT}`));
});
