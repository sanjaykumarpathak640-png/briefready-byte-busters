# BriefReady

**Paste a client request. Get a brief where every fact has proof.**

BriefReady turns one vague project request (WhatsApp, email, DM) into a draft brief. It separates what the client actually said (**Confirmed**) from vague wording (**Unclear**) and decisions nobody made (**Missing**). Every Confirmed and Unclear item quotes the client's exact words. You also get a deliverables checklist and ranked questions to send back. Everything can be edited and copied.

Team **Byte Busters**, CodeEncoders Hackathon, Round 2 (The Build).

- **Live app:** https://sanjaykumarpathak640-png.github.io/briefready-byte-busters/
- Public API: `POST /api/review`, shipped as a serverless function for Netlify and Vercel (see below). The live demo is static hosting, so the API and the optional AI second look are not active there; the full review runs in the browser.

## The rule: "the AI suggests, the code verifies"

| Layer | What it does |
|---|---|
| Rules engine | Finds deliverables, pages, features, dates, budget, responsibilities, platform, language, revisions. Instant, in the browser. |
| **Desi Vague-Radar** | 110+ vague words and phrases in English and Hinglish ("ASAP", "modern", "jaldi", "ekdum premium", "budget kam hai", "Amazon jaisa"). Each has a reason and a question. |
| **Quote-Lock** | Every quote must be found in the source text (exact match after normalising case, quote marks, dashes and spaces; strict fuzzy match ≥ 0.88 for small slips). If it isn't found, the item can never be Confirmed. Also applies to AI suggestions. |
| Classification guard | Runs on every item. No verified quote → not Confirmed. A Confirmed item needs a concrete value. |
| Missing engine | A checklist of key decisions for each project type (website, online store, app, branding, other). Anything not covered is Missing. |
| Brief and checklist | Filled in by code from Confirmed items only. Everything else says *To be confirmed*. Fields you edit are labelled "added by you". |
| Questions | Unclear and missing decisions become short questions, ranked by how much they block the work, in English or Hinglish. |
| **Client Reply Loop** | Paste the client's answer. Open fields upgrade to Confirmed with a quote from the reply, and readiness goes up. A change list shows what moved. |
| AI second look (optional) | A Gemini model proposes extra items through Netlify AI Gateway. The browser runs them through Quote-Lock and the guard. Invented quotes are rejected and counted. |

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 43 tests: Quote-Lock, invariants, 15 hand-labelled fixtures, Reply Loop, AI merge
npm run build
```

The AI second look and `/api/*` endpoints run as Netlify Functions (`netlify dev` locally) or Vercel Edge Functions (`api/`). The core product works without them. GitHub Pages deploys automatically from `main` via `.github/workflows/pages.yml` (tests must pass first).

## API

```bash
curl -X POST https://<your-netlify-or-vercel-deployment>/api/review \
  -H "content-type: application/json" \
  -d '{"request": "Build a modern website quickly", "type": "website"}'
```

Returns `confirmed` (each with a verified quote and character offsets), `unclear`, `missing`, `brief`, `checklist`, `questions` and `readiness`. Optional `reply` runs the Client Reply Loop.

## Project structure

```
src/engine/        pure TypeScript, shared by UI, tests and API
  extract.ts       rules extractor (quotes with offsets)
  lexicon.ts       Desi Vague-Radar word list (data)
  quoteLock.ts     quote verification
  checklists.ts    decision checklists per project type
  analyze.ts       guard, Missing engine, brief, checklist, questions, readiness, Reply Loop, AI merge
  export.ts        WhatsApp / email / Markdown output
src/App.tsx        the interface
netlify/functions  review.mts (public API), ai-review.mts (AI second look)
tests/             vitest suite + hand-labelled fixtures
```

## Privacy

No accounts and no database. The review runs in the browser. Drafts are saved only in your browser's local storage. Only the optional AI second look sends the request text to a model, through Netlify AI Gateway, which doesn't store prompts or outputs.

## Team

| Member | Role |
|---|---|
| Ayush Kumar (team leader) | Architecture, rules engine and Quote-Lock, API, deployment |
| Nikita Anand | Interface and UX: split view, highlighting, editing, copy/export |
| Shristy Kumari | Desi Vague-Radar word list, decision checklists, question wording |
| Gunjan Gupta | Test fixtures and labels, testing, documentation |

## Disclosures

- Built from scratch during the Round 2 build window (from 10 Dec 2026, 10:00 IST). No earlier code or template was reused apart from the standard `create-vite` React + TypeScript starter.
- AI assistance: significant parts of the code and documentation were written with an AI coding assistant (Claude, by Anthropic) under the team's direction. The team reviewed, tested and is responsible for all of it.
- Libraries: React, Vite, TypeScript, Vitest, @google/genai, @netlify/functions, @fontsource (Inter, Poppins). All open source.
- Services: GitHub Pages (live demo hosting). Netlify (functions, AI Gateway with a Gemini model) and Vercel are supported for the API.
- Sample requests and fixtures were written by the team; business names are invented.
