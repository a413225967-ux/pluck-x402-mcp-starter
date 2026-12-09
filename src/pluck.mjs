// Minimal, dependency-free client for Pluck's public HTTP surface.
// Docs: https://plucklive.com/agents   OpenAPI: https://plucklive.com/api/openapi.json
//
// Two rails are exposed by the same host:
//   /api/v1/<tool>   free preview mirror (rate limited) - use this to build and test
//   /api/x402/<tool> paid call: answers 402 Payment Required with an x402 v2 challenge
//                    (Base USDC) or accepts an x-pluck-key header, and MPP on Tempo.
import https from "node:https";

const HOST = new URL(process.env.PLUCK_BASE_URL || "https://plucklive.com").hostname;
// Optional: pin TCP to an edge IP when the domain's A record is unreachable on your network.
// TLS SNI and the Host header still carry the real hostname, so certificates stay valid.
const EDGE_IP = process.env.PLUCK_EDGE_IP || null;

function request(path, { method = "GET", body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const opts = {
      method,
      port: 443,
      path,
      headers: {
        host: HOST,
        accept: "application/json",
        "user-agent": "pluck-x402-mcp-starter/1.0",
        ...headers,
      },
    };
    if (EDGE_IP) {
      opts.host = EDGE_IP;       // connect here...
      opts.servername = HOST;    // ...but negotiate TLS for the real hostname
    } else {
      opts.host = HOST;
    }
    const req = https.request(opts, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        let parsed;
        try { parsed = JSON.parse(data); } catch { parsed = { raw: data }; }
        resolve({ status: res.statusCode, payment: parseX402(res, parsed), body: parsed });
      });
    });
    req.setTimeout(30_000, () => req.destroy(new Error("timeout after 30s")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// A 402 from this host is a normal, expected answer: it describes what the call costs.
function parseX402(res, body) {
  if (res.statusCode !== 402) return null;
  const accepts = body?.accepts || body?.paymentRequirements?.accepts || [];
  return {
    scheme: body?.x402Version ? `x402 v2` : "unknown",
    options: accepts.map((a) => ({
      network: a.network,
      asset: a.asset,
      amountAtomic: a.maxAmountRequired || a.amount,
      payTo: a.payTo,
      resource: a.resource,
    })),
    hint: body?.error || null,
  };
}

const qs = (params) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v != null) u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
};

/** Free preview call: /api/v1/<tool>. Same response shape as the paid rail, rate limited. */
export function preview(tool, params) {
  return request(`/api/v1/${tool}${qs(params)}`);
}

/** Paid rail. Without a key you get a 402 challenge - inspect it, do not treat it as an error. */
export function paid(tool, params, apiKey = process.env.PLUCK_API_KEY) {
  return request(`/api/x402/${tool}${qs(params)}`, {
    headers: apiKey ? { "x-pluck-key": apiKey } : {},
  });
}

/** The free browser-facing scorer. POST {productTitle, hook} -> Jev score on a 0-3 scale. */
export function scoreHook(productTitle, hook) {
  const body = JSON.stringify({ productTitle, hook });
  return request("/api/tools/score-hook", {
    method: "POST",
    body,
    headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) },
  });
}

/** The exact MCP wiring for the official Streamable HTTP server. */
export const MCP = {
  name: "pluck",
  url: "https://plucklive.com/api/mcp",
  claudeCli: "claude mcp add --transport http pluck https://plucklive.com/api/mcp",
  json: { mcpServers: { pluck: { type: "http", url: "https://plucklive.com/api/mcp" } } },
};
