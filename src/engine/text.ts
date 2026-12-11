// Text helpers: normalisation with an offset map back to the original,
// and clause extraction so every quote is a real, exact substring.

export interface NormText {
  norm: string;
  /** map[i] = index in the original string of norm[i] */
  map: number[];
}

const CHAR_FOLD: Record<string, string> = {
  "‘": "'", "’": "'", "‚": "'", "‛": "'",
  "“": '"', "”": '"', "„": '"', "″": '"',
  "–": "-", "—": "-", "−": "-", " ": " ",
};

export function normalize(input: string): NormText {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < input.length; i++) {
    let ch = CHAR_FOLD[input[i]] ?? input[i];
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    norm += ch.toLowerCase();
    map.push(i);
  }
  // trim trailing space
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

/** Map a [start,end) range in normalised text back to the original text. */
export function toOriginal(nt: NormText, start: number, end: number): [number, number] {
  const s = nt.map[start] ?? 0;
  const e = (nt.map[end - 1] ?? s) + 1;
  return [s, e];
}

const HARD_BREAK = /[.!?\n;|]/;
const SOFT_BREAK = /[,:()]/;

/**
 * Expand a match to the clause it lives in. Prefers the sentence; if the sentence is long,
 * narrows to the comma-separated part. Result is always an exact substring of `text`.
 */
export function clauseAround(text: string, start: number, end: number, maxLen = 110): [number, number] {
  let s = start;
  while (s > 0 && !HARD_BREAK.test(text[s - 1])) s--;
  let e = end;
  while (e < text.length && !HARD_BREAK.test(text[e])) e++;
  if (e - s > maxLen) {
    let s2 = start;
    while (s2 > s && !SOFT_BREAK.test(text[s2 - 1])) s2--;
    let e2 = end;
    while (e2 < e && !SOFT_BREAK.test(text[e2])) e2++;
    s = s2;
    e = e2;
  }
  if (e - s > maxLen + 40) {
    // still too long: keep a window around the match, cut on word boundaries
    s = Math.max(s, start - 45);
    e = Math.min(e, end + 45);
    while (s > 0 && s < start && /\S/.test(text[s - 1])) s++;
    while (e < text.length && e > end && /\S/.test(text[e])) e--;
  }
  return trimRange(text, s, e);
}

export function trimRange(text: string, s: number, e: number): [number, number] {
  while (s < e && /[\s,"'\-]/.test(text[s])) s++;
  while (e > s && /[\s,"'\-]/.test(text[e - 1])) e--;
  return [s, e];
}

export function titleCase(s: string): string {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function uid(prefix = "i"): string {
  return prefix + "-" + Math.random().toString(36).slice(2, 9);
}

export function joinList(parts: string[]): string {
  const p = [...new Set(parts.map((x) => x.trim()).filter(Boolean))];
  if (p.length <= 1) return p.join("");
  return p.slice(0, -1).join(", ") + " and " + p[p.length - 1];
}
