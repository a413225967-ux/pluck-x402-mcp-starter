// Runs real calls against plucklive.com and saves the untouched responses to samples/.
//
// Design notes:
//  - POST /api/tools/score-hook is the free, no-key scorer the website itself uses.
//  - GET /api/v1/<tool> is a free preview mirror with a hard 5 calls/day/IP budget, so this
//    script treats 429 as an ordinary outcome and records it instead of crashing.
//  - GET /api/x402/<tool> without a key answers 402 with a payment challenge. That is the
//    contract, not a failure: the script prints the challenge so you can see what a call costs.
import fs from "node:fs";
import path from "node:path";
import { preview, paid, scoreHook, MCP } from "../src/pluck.mjs";

const out = path.join(import.meta.dirname, "..", "samples");
fs.mkdirSync(out, { recursive: true });
const save = (name, obj) => fs.writeFileSync(path.join(out, name), JSON.stringify(obj, null, 2) + "\n");
const startedAt = new Date().toISOString();

console.log("pluck base: https://plucklive.com | edge pin:", process.env.PLUCK_EDGE_IP || "(dns)");

// 1) Free hook scoring on the 0-3 Jev scale.
const hooks = [
  ["Snail Mucin 96% Repair Essence", "I put snail mucin on half my face for 14 nights and filmed it, so you can see the difference before you spend anything."],
  ["8-in-1 Kitchen Gadget", "This one kitchen tool replaced seven things in my drawer, and it costs less than the coffee I bought this morning."],
  ["Linen Wide-Leg Trousers", "I am 5 foot 3 and these trousers fit without a tailor, so here is the exact size I ordered and why."],
];
const results = [];
for (const [product, hook] of hooks) {
  const r = await scoreHook(product, hook);
  results.push({ product, hook, status: r.status, response: r.body });
  console.log("score", JSON.stringify({ product, status: r.status, score: r.body?.score, verdict: r.body?.verdict, engine: r.body?.engine, latencyMs: r.body?.latencyMs }));
}
save("hook-scores.json", { capturedAt: startedAt, endpoint: "POST /api/tools/score-hook", results });

// 2) Free preview mirror; 429 means the 5 calls/day budget is spent.
const md = await preview("url-markdown", { url: "https://plucklive.com/pricing" });
console.log("preview url-markdown", JSON.stringify({ status: md.status, title: md.body?.title, wordCount: md.body?.wordCount, limit: md.body?.error || null }));
save(md.status === 200 ? "url-markdown.preview.json" : "rate-limit.429.json", { capturedAt: startedAt, endpoint: "GET /api/v1/url-markdown", status: md.status, response: md.body });

// 3) Paid rail with no key: the 402 tells you the price, the rail and the payee.
const challenge = await paid("shopify-extract", { url: "https://plucklive.com/pricing" });
const first = challenge.payment?.options?.[0];
console.log("x402 challenge", JSON.stringify({ status: challenge.status, options: challenge.payment?.options?.length, network: first?.network, amountAtomic: first?.amountAtomic, payTo: first?.payTo }));
save("x402-challenge.json", { capturedAt: startedAt, endpoint: "GET /api/x402/shopify-extract", status: challenge.status, payment: challenge.payment, raw: challenge.body });

console.log("\nMCP wiring: " + MCP.claudeCli);
console.log("samples written to ./samples");
