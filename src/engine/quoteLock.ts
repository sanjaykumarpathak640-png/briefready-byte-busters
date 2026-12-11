// Quote-Lock: a quote is only accepted if it really exists in the source text.
// Exact match after normalisation (case, quote marks, dashes, spaces), then a
// strict fuzzy match that tolerates small punctuation/spelling slips.

import type { Quote } from "./types";
import { normalize, toOriginal, trimRange } from "./text";

export const FUZZY_THRESHOLD = 0.88;

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

export function similarity(a: string, b: string): number {
  const L = Math.max(a.length, b.length) || 1;
  return 1 - levenshtein(a, b) / L;
}

export interface LockResult {
  ok: boolean;
  quote?: Quote;
  method?: "exact" | "fuzzy";
  score?: number;
}

/** Verify `claimed` against `source`. On success, returns the quote as it appears in the source. */
export function lockQuote(source: string, claimed: string, from: Quote["from"] = "request"): LockResult {
  const q = normalize(claimed).norm.replace(/^["'\s]+|["'\s.]+$/g, "");
  if (q.length < 2) return { ok: false };
  const src = normalize(source);

  const idx = src.norm.indexOf(q);
  if (idx >= 0) {
    const [s, e] = toOriginal(src, idx, idx + q.length);
    return { ok: true, method: "exact", score: 1, quote: { text: source.slice(s, e), start: s, end: e, from, verified: true } };
  }
  if (q.length < 12) return { ok: false };

  // Fuzzy: compare against windows that start on word boundaries.
  let best = { score: 0, i: -1, len: 0 };
  const starts: number[] = [0];
  for (let i = 1; i < src.norm.length; i++) if (src.norm[i - 1] === " ") starts.push(i);
  const lens = [q.length - 3, q.length - 1, q.length, q.length + 1, q.length + 3];
  for (const i of starts) {
    for (const len of lens) {
      if (len <= 0 || i + len > src.norm.length) continue;
      const sc = similarity(q, src.norm.slice(i, i + len));
      if (sc > best.score) best = { score: sc, i, len };
    }
  }
  if (best.score >= FUZZY_THRESHOLD) {
    let [s, e] = toOriginal(src, best.i, best.i + best.len);
    [s, e] = trimRange(source, s, e);
    return { ok: true, method: "fuzzy", score: best.score, quote: { text: source.slice(s, e), start: s, end: e, from, verified: true } };
  }
  return { ok: false, score: best.score };
}

/** Re-check a quote we already hold (used as an invariant before export). */
export function isQuoteValid(source: string, q: Quote): boolean {
  return source.slice(q.start, q.end) === q.text && q.text.length > 0;
}
