import http from "node:http";
import fs from "node:fs";
import crypto from "node:crypto";
import { Readable } from "node:stream";

const PORT = Number(process.env.PORT || 8080);
let upstream = process.env.UPSTREAM_BASE_URL || "http://freellmapi:3001/v1";
while (upstream.endsWith("/")) upstream = upstream.slice(0, -1);
const UPSTREAM = upstream;
const UPSTREAM_KEY_FILE = process.env.UPSTREAM_KEY_FILE || "/run/secrets/upstream_api_key";
const MAX_BODY = 10 * 1024 * 1024;

const GATEWAY_TOKEN_FILE = process.env.GATEWAY_TOKEN_FILE || "/run/secrets/gateway_token";
const gatewayToken = fs.readFileSync(GATEWAY_TOKEN_FILE, "utf8").trim();
if (!gatewayToken) throw new Error("Gateway token secret is empty");

const upstreamKey = fs.readFileSync(UPSTREAM_KEY_FILE, "utf8").trim();
if (!upstreamKey) throw new Error("Upstream API key is empty");

function authorized(header) {
  const value = typeof header === "string" ? header : "";
  let separator = 0;
  while (separator < value.length && value[separator].trim() !== "") separator++;

  let tokenStart = separator;
  while (tokenStart < value.length && value[tokenStart].trim() === "") tokenStart++;

  const supplied = value.slice(0, separator).toLowerCase() === "bearer"
    ? value.slice(tokenStart).trim()
    : "";
  if (!supplied) return false;

  const a = Buffer.from(supplied);
  const b = Buffer.from(gatewayToken);

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function send(res, status, message) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "https://gateway.local");
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ status: "ok", service: "nova-model-gateway" }));
  }

  const allowed =
    (req.method === "GET" && pathname === "/v1/models") ||
    (req.method === "POST" && pathname === "/v1/chat/completions");

  if (!allowed) {
    console.warn("Rejected endpoint request");
    return send(res, 404, "Endpoint not allowed");
  }
  if (!authorized(req.headers.authorization)) return send(res, 401, "Unauthorized");

  try {
    let body;

    if (req.method === "POST") {
      const chunks = [];
      let size = 0;

      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) {
          return send(res, 413, "Request body too large");
        }
        chunks.push(chunk);
      }

      body = Buffer.concat(chunks);

      if (!/^application\/json(?:\s*;|\s*$)/i.test(req.headers["content-type"] || "")) {
        return send(res, 415, "Only application/json is accepted");
      }

      let payload;
      try {
        payload = JSON.parse(body.toString("utf8"));
      } catch {
        return send(res, 400, "Invalid JSON request body");
      }

      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        payload.model !== "claude-sonnet-4-5"
      ) {
        return send(res, 403, "Model is not permitted by NOVA gateway policy");
      }
    }

    const target = `${UPSTREAM}${pathname.slice(3)}${url.search}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15 * 60 * 1000);
    const abortOnDisconnect = () => controller.abort();
    req.on("aborted", abortOnDisconnect);
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamResponse = await fetch(target, {
        method: req.method,
        headers: {
          authorization: `Bearer ${upstreamKey}`,
          ...(req.headers["content-type"]
            ? { "content-type": req.headers["content-type"] }
            : {}),
          ...(req.headers.accept ? { accept: req.headers.accept } : {})
        },
        body,
        signal: controller.signal
      });

      res.writeHead(upstreamResponse.status, {
        "content-type": upstreamResponse.headers.get("content-type") || "application/json",
        ...(upstreamResponse.headers.get("cache-control")
          ? { "cache-control": upstreamResponse.headers.get("cache-control") }
          : {})
      });

      if (upstreamResponse.body) {
        await new Promise((resolve, reject) => {
          const stream = Readable.fromWeb(upstreamResponse.body);
          stream.on("error", reject);
          res.on("error", reject);
          res.on("finish", resolve);
          stream.pipe(res);
        });
      } else {
        res.end();
      }

      console.log(`${req.method} ${pathname} -> ${upstreamResponse.status}`);
    } finally {
      clearTimeout(timeout);
      req.off("aborted", abortOnDisconnect);
    }
  } catch (error) {
    console.error("Gateway request failed:", error.message);
    if (!res.headersSent) send(res, 502, "Upstream request failed");
    else res.destroy();
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`NOVA model gateway listening on ${PORT}`);
});
