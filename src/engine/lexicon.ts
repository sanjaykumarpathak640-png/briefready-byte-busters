// Desi Vague-Radar: vague words and phrases in English and Hinglish.
// Each entry says WHY it is vague and WHAT to ask. Data, not code, so the
// list can grow without touching the engine.

import type { SlotId } from "./types";

export interface VagueTerm {
  /** Regex source, matched case-insensitively on word boundaries. */
  pattern: string;
  slot: SlotId;
  reason: string;
  en: string;
  hi: string;
  lang: "en" | "hi";
}

const style = (pattern: string, lang: "en" | "hi" = "en"): VagueTerm => ({
  pattern, slot: "style", lang,
  reason: "Describes a feeling, not a design. Two people picture different things.",
  en: "Could you share 2-3 websites or apps whose look you like?",
  hi: "2-3 website ya app bhejiye jinka look aapko pasand hai.",
});
const time = (pattern: string, lang: "en" | "hi" = "en"): VagueTerm => ({
  pattern, slot: "deadline", lang,
  reason: "Not a date. It could mean days or weeks.",
  en: "What is the exact date you need it live, and is that date fixed?",
  hi: "Exact kis date tak live chahiye, aur kya woh date fixed hai?",
});
const money = (pattern: string, lang: "en" | "hi" = "en"): VagueTerm => ({
  pattern, slot: "budget", lang,
  reason: "Signals a limit but gives no amount to plan against.",
  en: "What budget range should we plan for?",
  hi: "Kitne budget range mein plan karein?",
});
const scope = (pattern: string, lang: "en" | "hi" = "en"): VagueTerm => ({
  pattern, slot: "features", lang,
  reason: "Open-ended scope. It doesn't say which features are included.",
  en: "Could you list the exact features you need at launch?",
  hi: "Launch ke liye exact kaun-kaun se features chahiye, list bata dijiye?",
});
const quality = (pattern: string, slot: SlotId, reason: string, en: string, hi: string, lang: "en" | "hi" = "en"): VagueTerm =>
  ({ pattern, slot, reason, en, hi, lang });

export const VAGUE_TERMS: VagueTerm[] = [
  // ---- look & feel (English)
  style("modern"), style("sleek"), style("clean look"), style("clean design"), style("attractive"),
  style("beautiful"), style("premium"), style("classy"), style("stylish"), style("trendy"),
  style("eye[- ]catching"), style("catchy"), style("cool"), style("fancy"), style("elegant"),
  style("minimal(?:ist|istic)?"), style("aesthetic"), style("good[- ]looking"), style("professional[- ]looking"),
  style("world[- ]class"), style("unique"), style("creative"), style("vibrant"), style("next[- ]level"), style("wow"),
  // ---- look & feel (Hinglish)
  style("ekdum (?:modern|premium|mast|badhiya|zabardast|classy)", "hi"), style("mast", "hi"), style("badhiya", "hi"),
  style("accha sa", "hi"), style("achha sa", "hi"), style("sundar", "hi"), style("zabardast", "hi"),
  style("dhamakedar", "hi"), style("jhakaas", "hi"), style("solid", "en"), style("bindaas", "hi"),
  style("killer", "en"), style("top[- ]class", "en"), style("hatke", "hi"),
  // ---- time
  time("asap"), time("a\\.s\\.a\\.p"), time("as soon as possible"), time("urgent(?:ly)?"), time("quickly"),
  time("quick"), time("soon"), time("fast"), time("in a few days"), time("next week"), time("this week"),
  time("end of (?:the )?month"), time("this month"), time("by tomorrow"), time("immediately"), time("right away"),
  time("jaldi(?: se)?", "hi"), time("jald se jald", "hi"), time("turant", "hi"), time("kuch din(?:on)? mein", "hi"),
  time("agle hafte", "hi"), time("is hafte", "hi"), time("is mahine", "hi"), time("mahine ke end tak", "hi"),
  time("jitna jaldi ho sake", "hi"), time("fatafat", "hi"), time("before diwali", "en"), time("diwali (?:se pehle|tak)", "hi"),
  // ---- money
  money("budget (?:is )?(?:a bit |very |quite )?(?:tight|low|limited)"), money("low budget"), money("tight budget"),
  money("cheap"), money("affordable"), money("reasonable (?:price|cost|budget)"), money("budget[- ]friendly"),
  money("not too expensive"), money("minimum cost"), money("best price"),
  money("budget (?:thoda |bahut )?(?:tight|kam|limited) (?:hai|h)", "hi"), money("kam (?:budget|paise|paisa)", "hi"),
  money("sasta", "hi"), money("sasti", "hi"), money("jitna kam ho sake", "hi"), money("paisa (?:zyada )?nahi hai", "hi"),
  // ---- open scope
  scope("etc\\.?"), scope("and so on"), scope("and more"), scope("everything"), scope("all (?:the )?features"),
  scope("fully functional"), scope("full[- ]fledged"), scope("complete solution"), scope("advanced features"),
  scope("smart features"), scope("some features"), scope("a few (?:features|pages|things)"),
  scope("sab kuch", "hi"), scope("baaki sab", "hi"), scope("aur bhi (?:features|cheezein|kuch)", "hi"),
  scope("jo bhi (?:chahiye|lagta hai)", "hi"), scope("aap dekh lo", "hi"), scope("apne hisaab se", "hi"),
  quality("simple(?: sa| si)?", "features",
    "\"Simple\" can mean fewer features, an easy design, or a low price.",
    "When you say simple, do you mean fewer pages and features, a clean design, or a lower cost?",
    "Simple se aapka matlab kam pages/features hai, clean design hai, ya kam cost?"),
  quality("basic", "features",
    "\"Basic\" doesn't say which features are in or out.",
    "Which features count as basic for you, and which can wait?",
    "Basic mein kaun se features chahiye, aur kaun se baad mein?"),
  quality("user[- ]friendly", "done",
    "Everyone wants user-friendly; it isn't testable as written.",
    "Who will use it most, and what should they be able to do in a few clicks?",
    "Ise sabse zyada kaun use karega, aur unhe kya-kya jaldi kar paana chahiye?"),
  quality("responsive", "platform",
    "Usually means mobile-friendly, but which devices matter most isn't stated.",
    "Should it work equally well on phones, tablets and desktops, or mainly phones?",
    "Phone, tablet aur laptop sab par chahiye, ya mainly phone par?"),
  quality("seo[- ]friendly", "features",
    "SEO work ranges from basic tags to ongoing content. Scope is unclear.",
    "Is basic on-page SEO enough, or do you expect ranking work after launch?",
    "Basic SEO setup kaafi hai, ya launch ke baad ranking ka kaam bhi chahiye?"),
  quality("scalable", "platform",
    "No numbers for how many users, products or visits it must handle.",
    "Roughly how many visitors, users or products do you expect in the first year?",
    "Pehle saal mein lagbhag kitne visitors, users ya products expect karte hain?"),
  quality("secure", "platform",
    "Security needs depend on what data is stored (payments, personal data).",
    "Will the site store payments or personal data that need special protection?",
    "Kya site payment ya personal data store karegi jise protect karna hoga?"),
  quality("high[- ]quality", "style",
    "Quality bar isn't defined.",
    "What would make you say the work is high quality? Any example to match?",
    "High quality aap kise kahenge? Koi example hai jaisa chahiye?"),
  quality("proper", "features",
    "\"Proper\" assumes a shared standard that isn't written down.",
    "What does a proper version include for you?",
    "Proper version mein aapke hisaab se kya-kya hona chahiye?", "hi"),
  quality("normal(?: sa| si)?", "features",
    "\"Normal\" assumes a standard that isn't defined.",
    "Which features does a normal version include for you?",
    "Normal version mein kaun se features hone chahiye?", "hi"),
  quality("dynamic", "features",
    "Could mean animations, editable content, or live data.",
    "By dynamic, do you mean animations, content you can edit yourself, or live data?",
    "Dynamic se matlab animations, khud edit karne wala content, ya live data?"),
];

/** Reference-style vagueness: "Amazon jaisa", "like Swiggy", "similar to xyz.com". */
export const REFERENCE_PATTERNS: { re: RegExp; lang: "en" | "hi" }[] = [
  { re: /\b((?:[A-Z][\w.&'-]*|[a-z][\w-]*\.(?:com|in|io|co))(?:\s(?:[A-Z][\w.&'-]*))?|[Bb]ade [a-z]+|[Dd]usr[eio] [a-z]+|[Ii]n [a-z]+|[Uu]n [a-z]+)\s+([Jj]aisa|[Jj]aisi|[Jj]aise|ki tarah|type ka|type ki)\b/g, lang: "hi" },
  { re: /(?<!\b(?:would|I|we|you|they|also|really|d)\s)\b(?:just like|similar to|same as|inspired by|like)\s+((?:[A-Z][\w&'-]*(?:\s[A-Z][\w&'-]*)?)|[a-z][\w-]*\.(?:com|in|io|co))/g, lang: "en" },
];

export const REFERENCE_INFO = {
  slot: "style" as SlotId,
  reason: "A reference to another product. It's unclear which part to copy: design, features, or both.",
  en: (ref: string) => `What exactly do you like about ${ref}: the design, specific features, or both?`,
  hi: (ref: string) => `${ref} mein aapko exactly kya pasand hai: design, koi feature, ya dono?`,
};

let compiled: { term: VagueTerm; re: RegExp }[] | null = null;
export function compiledTerms() {
  if (!compiled) {
    compiled = [...VAGUE_TERMS].sort((a, b) => b.pattern.length - a.pattern.length).map((term) => ({
      term,
      re: new RegExp(`(?<![\\w-])(?:${term.pattern})(?![\\w-])`, "gi"),
    }));
  }
  return compiled;
}
