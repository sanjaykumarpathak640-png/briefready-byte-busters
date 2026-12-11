// Vercel Edge Function: same public API as netlify/functions/review.mts
import { analyze, applyReply } from "../src/engine/analyze";
import type { ProjectType } from "../src/engine/types";

export const config = { runtime: "edge" };
const TYPES = ["website", "ecommerce", "app", "branding", "other"];

export default async function handler(req: Request): Promise<Response> {
  if (req.method === "GET") {
    return Response.json({
      name: "BriefReady review API",
      usage: "POST JSON { request: string, type?: website|ecommerce|app|branding|other, reply?: string }",
      returns: "items (each with status and a verified quote), questions, brief, checklist, readiness",
    });
  }
  if (req.method !== "POST") return Response.json({ error: "Use POST." }, { status: 405 });
  let body: { request?: unknown; type?: unknown; reply?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: "Body must be JSON." }, { status: 400 }); }
  const request = typeof body.request === "string" ? body.request : "";
  if (!request.trim()) return Response.json({ error: "Field 'request' is required." }, { status: 400 });
  if (request.length > 8000) return Response.json({ error: "Request is too long (max 8000 characters)." }, { status: 413 });
  const type = typeof body.type === "string" && TYPES.includes(body.type) ? (body.type as ProjectType) : undefined;
  let a = analyze(request, { type });
  let changes = undefined;
  if (typeof body.reply === "string" && body.reply.trim()) {
    const r = applyReply(a, body.reply.slice(0, 8000));
    a = r.analysis; changes = r.changes;
  }
  return Response.json({
    projectType: a.projectType,
    readiness: a.readiness,
    stats: a.stats,
    confirmed: a.items.filter((i) => i.status === "confirmed").map(({ slot, label, value, quote, source }) => ({ slot, label, value, quote, source })),
    unclear: a.items.filter((i) => i.status === "unclear").map(({ slot, label, quote, reason, term }) => ({ slot, label, quote, reason, term })),
    missing: a.items.filter((i) => i.status === "missing").map(({ slot, label, reason }) => ({ slot, label, reason })),
    brief: a.brief.map(({ title, value, source }) => ({ title, value, source })),
    checklist: a.checklist.map(({ text, source }) => ({ text, source })),
    questions: a.questions.filter((q) => q.include).map(({ en, hi, slot, reason }) => ({ en, hi, slot, reason })),
    changes,
  });
}
