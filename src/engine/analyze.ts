// Orchestration: extract -> Quote-Lock -> classification guard -> Missing engine
// -> brief/checklist (Confirmed only) -> ranked questions -> readiness.

import type { Analysis, BriefField, ChecklistEntry, Item, ProjectType, Question, ReplyChange, SlotId, Status } from "./types";
import { extract } from "./extract";
import { CHECKLISTS, SLOT_META, slotQuestion } from "./checklists";
import { isQuoteValid, lockQuote } from "./quoteLock";
import { joinList, uid } from "./text";

const SLOT_ORDER: SlotId[] = ["deliverable", "pages", "features", "payments", "content", "style", "deadline", "budget", "platform", "hosting", "audience", "language", "assets", "done", "revisions", "maintenance"];

function sourceText(a: Pick<Analysis, "request" | "replies">, it: Item): string {
  if (!it.quote) return "";
  return it.quote.from === "reply" ? a.replies[it.quote.replyIndex ?? 0]?.text ?? "" : a.request;
}

/** Classification guard: enforce "no quote, no fact" in code, whatever produced the item. */
export function guard(a: Pick<Analysis, "request" | "replies">, items: Item[]): Item[] {
  return items.map((it) => {
    if (it.status === "missing") return it;
    if (it.source === "user") return it;
    if (!it.quote || !isQuoteValid(sourceText(a, it), it.quote)) {
      // no valid quote -> can never be Confirmed or Unclear-with-quote
      return { ...it, status: "unclear" as Status, quote: undefined, reason: it.reason ?? "Could not be matched to the client's words." };
    }
    if (it.status === "confirmed" && (!it.value || !it.value.trim())) return { ...it, status: "unclear" as Status };
    return it;
  });
}

export function detectType(scores: Record<ProjectType, number>): ProjectType {
  if (scores.ecommerce > 0) return "ecommerce";
  if (scores.app > 0 && scores.app >= scores.website) return "app";
  if (scores.branding > 0 && scores.website === 0) return "branding";
  if (scores.website > 0) return "website";
  if (scores.app > 0) return "app";
  if (scores.branding > 0) return "branding";
  return "other";
}

export function slotStatus(items: Item[], slot: SlotId): Status {
  const s = items.filter((i) => i.slot === slot && i.status !== "missing");
  if (s.some((i) => i.status === "confirmed")) return "confirmed";
  if (s.length) return "unclear";
  return "missing";
}

function splitList(v: string): string[] {
  return v.split(/,| and /).map((x) => x.trim()).filter(Boolean);
}

export function derive(a: Omit<Analysis, "questions" | "brief" | "checklist" | "readiness" | "stats"> & { stats?: Analysis["stats"] }, prev?: Analysis): Analysis {
  const type = a.projectType;
  const weights = CHECKLISTS[type];
  const real = a.items.filter((i) => i.status !== "missing");

  // Missing engine
  const missing: Item[] = [];
  for (const slot of Object.keys(weights) as SlotId[]) {
    if (slotStatus(real, slot) === "missing") {
      const sq = slotQuestion(slot, type);
      missing.push({ id: `m-${slot}`, slot, status: "missing", label: sq.title, reason: SLOT_META[slot].missingReason, source: "client" });
    }
  }
  const items = [...real, ...missing];

  // Questions (ranked)
  const qs: Question[] = [];
  const bySlot = new Map<SlotId, Item[]>();
  for (const it of real.filter((i) => i.status === "unclear")) bySlot.set(it.slot, [...(bySlot.get(it.slot) ?? []), it]);
  for (const [slot, its] of bySlot) {
    const w = weights[slot] ?? 4;
    const confirmedToo = slotStatus(real, slot) === "confirmed";
    const v = its.find((i) => i.vague && i.value);
    let en: string, hi: string;
    if (v?.value) [en, hi] = v.value.split("|");
    else ({ en, hi } = slotQuestion(slot, type));
    const terms = its.filter((i) => i.vague).map((i) => i.term).filter(Boolean);
    qs.push({
      id: `q-${slot}`, slot, en, hi, include: true,
      priority: confirmedToo ? w - 3 : w + 3,
      reason: terms.length ? `Vague: ${joinList(terms.map((t) => `"${t}"`))}` : its[0].reason ?? "Unclear wording",
    });
  }
  for (const m of missing) {
    const sq = slotQuestion(m.slot, type);
    qs.push({ id: `q-${m.slot}`, slot: m.slot, en: sq.en, hi: sq.hi, include: true, priority: weights[m.slot] ?? 3, reason: "Missing decision" });
  }
  qs.sort((x, y) => y.priority - x.priority);
  qs.forEach((q, i) => (q.include = i < 7));
  // keep user edits of questions when re-deriving
  if (prev) for (const q of qs) { const old = prev.questions.find((p) => p.id === q.id); if (old) { q.en = old.en; q.hi = old.hi; q.include = old.include; } }

  // Brief from Confirmed only
  const slots = SLOT_ORDER.filter((s) => s in weights || real.some((i) => i.slot === s && i.status === "confirmed"));
  const brief: BriefField[] = slots.map((slot) => {
    const conf = real.filter((i) => i.slot === slot && i.status === "confirmed");
    const title = slotQuestion(slot, type).title;
    const old = prev?.brief.find((b) => b.slot === slot);
    if (old && old.source === "user") return { ...old, title };
    if (!conf.length) return { slot, title, value: "To be confirmed", source: "tbc" };
    let vals = conf.map((i) => i.value ?? i.label);
    if (slot === "pages") vals = [joinList(vals.flatMap(splitList))];
    const src = conf.some((i) => i.source === "client") ? "client" : conf[0].source;
    return { slot, title, value: joinList(vals), source: src, quote: conf[0].quote };
  });

  // Deliverables checklist from Confirmed only; unresolved decisions marked TBC
  const cl: ChecklistEntry[] = [];
  const push = (text: string, source: ChecklistEntry["source"]) => {
    if (!cl.some((c) => c.text.toLowerCase() === text.toLowerCase())) cl.push({ id: uid("c"), text, done: false, source });
  };
  for (const it of real.filter((i) => i.status === "confirmed")) {
    const src = it.source;
    switch (it.slot) {
      case "deliverable": push(`Build: ${it.value ?? it.label}`, src); break;
      case "pages": for (const p of splitList(it.value ?? "")) push(/^\w+\s+pages?$/i.test(p) ? `Pages: ${p}` : `Page: ${p}`, src); break;
      case "features": push(`Feature: ${it.value ?? it.label}`, src); break;
      case "payments": push(`Payments: ${it.value ?? it.label}`, src); break;
      case "content": push(`Content: ${it.value ?? it.label}`, src); break;
      case "assets": push(`Deliver file: ${it.value ?? it.label}`, src); break;
      case "platform": push(`Platform: ${it.value ?? it.label}`, src); break;
      case "language": push(`Language: ${it.value ?? it.label}`, src); break;
      case "deadline": push(`Deliver by: ${it.value ?? it.label}`, src); break;
      default: break;
    }
  }
  for (const slot of Object.keys(weights) as SlotId[]) {
    const st = slotStatus(real, slot);
    if (st !== "confirmed") push(`${slotQuestion(slot, type).title}: To be confirmed`, "tbc");
  }
  if (prev) {
    // carry over ticks and user-added rows
    for (const c of cl) { const o = prev.checklist.find((p) => p.text === c.text); if (o) c.done = o.done; }
    for (const o of prev.checklist) if (o.source === "user" && !cl.some((c) => c.text === o.text)) cl.push(o);
  }

  // Readiness = weighted share of decisions that are Confirmed (or set by the user)
  let total = 0, got = 0;
  for (const [slot, w] of Object.entries(weights) as [SlotId, number][]) {
    total += w;
    const userSet = brief.find((b) => b.slot === slot)?.source === "user";
    if (slotStatus(real, slot) === "confirmed" || userSet) got += w;
  }
  const readiness = total ? Math.round((100 * got) / total) : 0;

  const stats = {
    confirmed: real.filter((i) => i.status === "confirmed").length,
    unclear: real.filter((i) => i.status === "unclear").length,
    missing: missing.length,
    vague: real.filter((i) => i.vague).length,
    ms: a.stats?.ms ?? 0,
  };
  return { ...a, items, questions: qs, brief, checklist: cl, readiness, stats };
}

export function analyze(request: string, opts: { type?: ProjectType } = {}): Analysis {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { items, typeScores } = extract(request, "request");
  const detectedType = detectType(typeScores);
  const base = { request, replies: [], projectType: opts.type ?? detectedType, detectedType, items: guard({ request, replies: [] }, items) };
  const out = derive(base);
  out.stats.ms = Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10;
  return out;
}

export function setType(a: Analysis, type: ProjectType): Analysis {
  return derive({ ...a, projectType: type }, a);
}

/** Client Reply Loop: read the client's answer and upgrade open decisions. */
export function applyReply(a: Analysis, replyText: string): { analysis: Analysis; changes: ReplyChange[]; newVague: Item[] } {
  const replyIndex = a.replies.length;
  const replies = [...a.replies, { text: replyText, at: new Date().toISOString() }];
  const { items: got } = extract(replyText, "reply", replyIndex);
  const before = new Map<SlotId, Status>();
  const real = a.items.filter((i) => i.status !== "missing");
  const allSlots = new Set<SlotId>([...Object.keys(CHECKLISTS[a.projectType]) as SlotId[], ...got.map((g) => g.slot)]);
  for (const s of allSlots) before.set(s, slotStatus(a.items, s));

  const accepted: Item[] = [];
  const newVague: Item[] = [];
  for (const g of got) {
    if (g.vague) { newVague.push(g); accepted.push(g); continue; }
    // only accept reply facts for slots that are open, or that add new pages/features
    const open = before.get(g.slot) !== "confirmed";
    const adds = (g.slot === "pages" || g.slot === "features" || g.slot === "style") && !real.some((r) => r.slot === g.slot && r.label === g.label);
    if (open || adds) accepted.push(g);
  }
  // Re-verify every reply quote against the reply text (Quote-Lock)
  const locked = accepted.filter((g) => g.quote && lockQuote(replyText, g.quote.text, "reply").ok);
  const items = guard({ request: a.request, replies }, [...real, ...locked]);
  // When a slot becomes confirmed, earlier "unclear" items for that slot are resolved
  const resolved = items.filter((i) => !(i.status === "unclear" && i.quote?.from === "request" && items.some((o) => o.slot === i.slot && o.status === "confirmed" && o.source === "reply")));
  const next = derive({ ...a, replies, items: resolved }, a);
  // any brief field the reply now fills replaces a TBC
  const changes: ReplyChange[] = [];
  for (const s of allSlots) {
    const after = slotStatus(next.items, s);
    const b = before.get(s) ?? "missing";
    if (after !== b || locked.some((l) => l.slot === s && !l.vague)) {
      const src = locked.find((l) => l.slot === s && l.status === "confirmed");
      if (!src && after === b) continue;
      changes.push({ slot: s, title: slotQuestion(s, a.projectType).title, before: b, after, value: src?.value ?? src?.label ?? "", quote: src?.quote });
    }
  }
  return { analysis: next, changes, newVague };
}

/** Merge AI-suggested items after Quote-Lock. Returns kept and rejected counts. */
export function mergeAi(a: Analysis, raw: { slot: string; status: string; label: string; value?: string; quote: string; reason?: string }[]) {
  let kept = 0, rejected = 0;
  const real = a.items.filter((i) => i.status !== "missing");
  const add: Item[] = [];
  for (const r of raw) {
    const slot = r.slot as SlotId;
    if (!(slot in SLOT_META) || !r.quote) { rejected++; continue; }
    const lock = lockQuote(a.request, r.quote, "request");
    if (!lock.ok || !lock.quote) { rejected++; continue; }
    const overlaps = real.concat(add).some((i) => i.slot === slot && i.quote && lock.quote!.start < i.quote.end && lock.quote!.end > i.quote.start);
    if (overlaps) continue;
    const status: Status = r.status === "confirmed" ? "confirmed" : "unclear";
    add.push({ id: uid("ai"), slot, status, label: r.label, value: r.value || (status === "confirmed" ? r.label : undefined), quote: lock.quote, reason: r.reason, source: "ai" });
    kept++;
  }
  const items = guard(a, [...real, ...add]);
  return { analysis: derive({ ...a, items }, a), kept, rejected };
}
