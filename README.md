# pluck-x402-mcp-starter

A dependency-free Node.js starter for **Pluck** — an ecommerce API surface that turns any product URL into a grounded, interactive 9:16 AI shopping host, and scores TikTok Shop opening hooks on a 0-3 "Jev" scale.

Two things live behind one host: sixteen pay-per-call endpoints on the **x402 v2** rail (Base USDC) or **MPP** (Tempo), and an official **Streamable HTTP MCP server**. This repo wires both up, runs them for real, and records what actually came back.

- Product: <https://plucklive.com>
- Agent/API overview: <https://plucklive.com/agents>
- Interactive demo: <https://plucklive.com/tools/tiktok-hook-scorer>

> Built as an open-source example for a Pluck Taskmarket bounty.

## Quick start

```bash
git clone <this repo> && cd pluck-x402-mcp-starter
node --version   # >= 20 (uses global fetch-free, dependency-free https)
npm run demo     # 3 live hook scores + one 402 challenge inspection
npm run mcp:print
```

There are **no dependencies**. `npm install` is not required.

## The MCP server (one line)

```bash
claude mcp add --transport http pluck https://plucklive.com/api/mcp
```

Equivalent config for Claude Desktop / Cursor:

```json
{
  "mcpServers": {
    "pluck": {
      "type": "http",
      "url": "https://plucklive.com/api/mcp"
    }
  }
}
```

Server name registered by the vendor: `com.plucklive/pluck`. Once connected, an agent can call the same sixteen tools conversationally instead of hand-rolling HTTP.

## Three rails, and when each one is right

| Rail | Path | Auth | Cost | Use it for |
| --- | --- | --- | --- | --- |
| Browser scorer | `POST /api/tools/score-hook` | none | free | Judging a single hook while writing copy |
| Free preview | `GET /api/v1/<tool>` | none | free, **5 calls/day/IP** | Building and dry-running the integration |
| Pay-per-call | `GET /api/x402/<tool>` | `x-pluck-key`, or x402 payment | $0.002–$0.05 per call | Production volume, no rate limit |

Money moves in two currencies: **Base USDC** (x402 v2, `eip155:8453`) and **Tempo OUSD / USDC.e** (MPP). The paid rail answers **HTTP 402** with a machine-readable challenge instead of a human error; that is the expected reply, not a bug.

## The sixteen tools

| Group | Endpoint | What it returns |
| --- | --- | --- |
| Product data | `/api/x402/shopify-extract` | Price, currency, variants, images from a Shopify or generic product URL |
| | `/api/x402/product-pack` | Grounded viral hooks, buyer questions, objections for one product |
| | `/api/x402/competitor-audit` | CRO audit, checkout blockers, fixes for a competitor product page |
| | `/api/x402/url-markdown` | Clean Markdown, headings, price, links, JSON-LD from any page |
| Content | `/api/x402/score-hook` | One hook scored 0-3 with a viral verdict |
| | `/api/x402/score-hooks-batch` | Up to 10 hooks ranked in one Jev pass |
| | `/api/x402/tiktok-script` | 3 opening hooks plus a timed 30s shot-by-shot script |
| | `/api/x402/objection-replies` | 5 grounded EN+FR replies to buyer objections |
| | `/api/x402/tiktok-compliance` | Banned-claim audit for a TikTok Shop or UGC script |
| Trust | `/api/x402/email-verify` | RFC syntax, live DNS MX, disposable/role checks |
| | `/api/x402/domain-intel` | DNS, MX, SPF, DMARC, NS, HTTPS security |
| | `/api/x402/github-repo` | Repo metrics, license, topics, latest release |
| | `/api/x402/reddit-thread` | Thread post plus top 15 comments as JSON |
| | `/api/x402/store-tech-stack` | Shopify/Woo/Webflow detection, pixels, payment rails |
| | `/api/x402/seo-meta-audit` | 0-100 technical SEO plus AI/GEO readiness |
| Intent | `/api/x402/classify-intent` | Buying intent and urgency for a shopper comment or DM |

Studio endpoints (`POST /api/studio/ingest`, `POST /api/drops/{idOrSlug}/ask`, `POST /api/billing/checkout`) turn a URL into a live host and drive checkout; they are documented in <https://plucklive.com/api/openapi.json>.

## Real output, captured from this repo

Run on 9 December 2026 against production, edge-pinned to `76.76.21.241` (see *Limitations*), raw responses kept in [`samples/`](samples):

```text
$ PLUCK_EDGE_IP=76.76.21.241 node scripts/run-demo.mjs
score {"product":"Snail Mucin 96% Repair Essence","status":200,"score":2.43,"verdict":"viral","engine":"gemini-decision-1","latencyMs":159}
score {"product":"8-in-1 Kitchen Gadget","status":200,"score":2.28,"verdict":"strong","engine":"gemini-decision-1","latencyMs":172}
score {"product":"Linen Wide-Leg Trousers","status":200,"score":2.14,"verdict":"strong","engine":"gemini-decision-1","latencyMs":163}
preview url-markdown {"status":429,"limit":"Free /api/v1 preview limit (5 calls/day) reached."}
x402 challenge {"status":402,"options":1,"network":"eip155:8453","amountAtomic":"5000","payTo":"0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228"}
```

Read that literally — it is the honest shape of the API:

- `score-hook` is genuinely free and keyless, and returns a **0-3** score, not a percentage. 2.43 means "2.43 of 3", verdict `viral`; 2.14 is still `strong`.
- The preview mirror is capped at **5 calls/day/IP**, and that cap is per IP, not per key: once spent, even a correct request gets `429` with the paid endpoint named in the body. A starter that pretends otherwise would fail on first contact.
- `shopify-extract` costs **0.005 USDC** on Base (`amountAtomic: "5000"`, 6 decimals) and names the payee in the 402 body, so an agent can price a call before paying for it.

`samples/hook-scores.json` also carries the engine name and per-call latency, which is what you actually need to size a batch job.

## Code map

```text
src/pluck.mjs              preview() / paid() / scoreHook() + MCP wiring, no dependencies
scripts/run-demo.mjs       3 live hook scores, 1 preview, 1 402 challenge, writes samples/
scripts/print-mcp-config.mjs  prints the CLI, JSON and raw endpoint forms
samples/                   untouched 200 / 402 / 429 responses from the run above
```

`paid()` deliberately does **not** sign a payment. Implementing x402 settlement means choosing a payer, a budget and a key store; this starter stops at the challenge and prints it, so no secret or spend is baked into an example repo.

## Limitations and rough edges found while building this

1. **Free preview is a 5-call budget per IP per day.** Five calls is enough to confirm a shape and not enough to build against. Plan on an `x-pluck-key` ($5 one-time "pass") or the paid rail for anything iterative.
2. **Domain resolution can be unreachable while the service is fine.** From one build machine, `plucklive.com` accepted TCP to its usual edge but timed out on another Vercel edge IP; pinning to `76.76.21.241` with SNI and `Host` intact worked. That is what `PLUCK_EDGE_IP` exists for. It is a network workaround, not a documented vendor feature.
3. **Preview output quality depends on the page being server-rendered.** `url-markdown` on `https://plucklive.com/pricing` returned `wordCount: 7` because that page ships mostly client-side. Point it at a real Shopify product page for representative output.
4. **No published per-endpoint price list.** The 402 body carries the price ($0.002–$0.05 in the brief); the README can only quote what a live call showed (0.005 USDC for `shopify-extract`).
5. **Two currency rails, one host.** MPP/Tempo is documented but not exercised here; a production integration should test both, because settlement and refunds differ.

## License

MIT — see [LICENSE](LICENSE).
