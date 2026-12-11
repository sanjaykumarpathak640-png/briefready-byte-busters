// Rules extractor. Finds what the client explicitly stated and what they said vaguely.
// Every item carries an exact quote (start/end offsets into the source text).
// Nothing here invents a value: if a value isn't written, the item isn't created.

import type { Item, ProjectType, Quote, SlotId, Status } from "./types";
import { compiledTerms, REFERENCE_INFO, REFERENCE_PATTERNS } from "./lexicon";
import { clauseAround, joinList, titleCase, trimRange, uid } from "./text";

export type Mode = "request" | "reply";

export interface ExtractResult {
  items: Item[];
  typeScores: Record<ProjectType, number>;
}

interface Ctx {
  text: string;
  mode: Mode;
  replyIndex?: number;
  items: Item[];
}

function q(ctx: Ctx, s: number, e: number): Quote {
  [s, e] = trimRange(ctx.text, s, e);
  return { text: ctx.text.slice(s, e), start: s, end: e, from: ctx.mode, replyIndex: ctx.replyIndex, verified: true };
}

function add(ctx: Ctx, slot: SlotId, status: Status, label: string, s: number, e: number, extra: Partial<Item> = {}) {
  const quote = q(ctx, s, e);
  if (!quote.text) return;
  // de-duplicate: same slot + same label
  const dup = ctx.items.find((it) => it.slot === slot && it.label.toLowerCase() === label.toLowerCase() && it.vague === extra.vague);
  if (dup) return;
  ctx.items.push({ id: uid(), slot, status, label, quote, source: ctx.mode === "reply" ? "reply" : "client", ...extra });
}

function* matches(text: string, re: RegExp) {
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = r.exec(text))) {
    if (m[0].length === 0) { r.lastIndex++; continue; }
    yield m;
  }
}

/** Sentence containing [s,e). */
function sentence(text: string, s: number, e: number): string {
  let a = s, b = e;
  while (a > 0 && !/[.!?\n]/.test(text[a - 1])) a--;
  while (b < text.length && !/[.!?\n]/.test(text[b])) b++;
  return text.slice(a, b);
}

const HEDGE = /\b(toh best|to best|if possible|ideally|preferably|try (?:to|karna)|koshish|hopefully|chalega|ho sake toh|accha hai|achha hai|acha hai|accha rahega|best rahega|badhiya rahega|around|approx(?:imately)?|maybe|shayad)\b/i;
const DEADLINE_CUE = /\b(by|before|deadline|launch|live|deliver|ready|tak|pehle|until|till|due|complete|finish|fixed|final|chahiye)\b/i;

// ---------------------------------------------------------------- project type
const TYPE_RULES: { type: ProjectType; re: RegExp; label: string }[] = [
  { type: "ecommerce", re: /\b(online (?:store|shop|dukaan|dukan)|e-?commerce(?: (?:site|website|store|app))?|shopify store|d2c (?:site|website|store|brand)|sell(?:ing)? (?:our |my )?products? online|products? online (?:bechna|bechne|sell))\b/gi, label: "Online store" },
  { type: "app", re: /\b((?:mobile|android|ios|flutter|react native|iphone)\s+app(?:lication)?|app (?:chahiye|banana|banani|bana do|for (?:android|ios))|play ?store app|an app|ek app)\b/gi, label: "Mobile app" },
  { type: "branding", re: /\b(logo(?: design)?|brand(?:ing)? identity|brand kit|visiting cards?|business cards?|packaging design|branding)\b/gi, label: "Logo / branding" },
  { type: "website", re: /\b(landing page|web ?site|webpage|web page|web portal|portfolio site|site)\b/gi, label: "Website" },
];

function detectDeliverables(ctx: Ctx, scores: Record<ProjectType, number>) {
  for (const rule of TYPE_RULES) {
    for (const m of matches(ctx.text, rule.re)) {
      scores[rule.type] += rule.type === "website" && /^site$/i.test(m[0]) ? 1 : 3;
      if (ctx.mode === "reply") continue;
      let s = m.index, e = m.index + m[0].length;
      let label = rule.type === "website" && /landing/i.test(m[0]) ? "Landing page" : rule.type === "branding" ? titleCase(m[0].toLowerCase()) : rule.label;
      if (rule.type === "website" && /portfolio/i.test(m[0])) label = "Portfolio website";
      // "for our coaching institute" / "hamare coaching institute ke liye"
      const before = ctx.text.slice(Math.max(0, s - 60), s);
      const after = ctx.text.slice(e, e + 60);
      const hiRaw = before.match(/((?:[A-Za-z]+\s+){0,2}[A-Za-z]+)\s+ke\s+liye\s+(?:ek\s+|a\s+)?(?:[a-z]+\s+){0,2}$/i);
      let hi: RegExpMatchArray | null = null;
      if (hiRaw) {
        const words = hiRaw[1].split(/\s+/);
        while (words.length && /^(hamare|hamari|hamara|mere|meri|mera|apne|apni|apna|ko|ka|ki|ke|sahab|our|my|the|ek|liye|bhi)$/i.test(words[0])) words.shift();
        if (words.length) {
          const phrase = words.join(" ");
          const off = (hiRaw.index ?? 0) + hiRaw[1].lastIndexOf(phrase);
          hi = Object.assign([hiRaw[0], phrase], { index: off }) as unknown as RegExpMatchArray;
        }
      }
      const en = after.match(/^\s+for\s+(?:our|my|a|an|the)?\s*([a-zA-Z][a-zA-Z' ]{2,35}?)(?=[,.!?\n]|\s+(?:which|that|with|where|and|so|in|by|to)\b|$)/i);
      if (hi && !/\b(?:website|app|site)\b/i.test(hi[1])) {
        label += ` for ${hi[1].trim()}`;
        s = s - before.length + (hi.index ?? 0);
      } else if (en) {
        label += ` for ${en[1].trim()}`;
        e = e + en[0].length;
      }
      add(ctx, "deliverable", "confirmed", label, s, e, { value: label });
    }
  }
}

// ---------------------------------------------------------------- pages
const PAGE_NAMES = [
  "home ?page", "home", "about(?: us)?", "contact(?: us)?", "services", "service", "products?", "courses?", "faculty", "results?",
  "gallery", "blog", "pricing", "faqs?", "testimonials", "team", "portfolio", "careers?", "admissions?", "menu",
  "events?", "shop", "doctors?", "fees?", "schedule", "timings", "reviews", "projects", "clients", "location", "notices?",
  "toppers", "batches", "study material", "downloads",
];
const PAGE_RE = new RegExp(`\\b(${PAGE_NAMES.join("|")})\\b`, "gi");

function detectPages(ctx: Ctx) {
  // page/section words, then collect page names in the same clause
  for (const m of matches(ctx.text, /\b(pages?|sections?|tabs?|screens?|panne|panna)\b/gi)) {
    const [cs, ce] = clauseAround(ctx.text, m.index, m.index + m[0].length, 140);
    const clause = ctx.text.slice(cs, ce);
    const names: { n: string; s: number; e: number }[] = [];
    for (const pm of matches(clause, PAGE_RE)) {
      if (/^\s+(?:enquiry|inquiry|form|booking|book|kar|download)/i.test(clause.slice(pm.index + pm[0].length, pm.index + pm[0].length + 12))) continue;
      names.push({ n: pm[0], s: cs + pm.index, e: cs + pm.index + pm[0].length });
    }
    // explicit list: "pages: home, menu, contact" / "screens - login, booking aur profile"
    const lm = clause.match(/\b(?:pages?|screens?|sections?)\s*(?::|-|like|such as|jaise)\s*([^.!?\n]+)/i);
    if (lm && !names.length) {
      const listStart = cs + (lm.index ?? 0) + lm[0].length - lm[1].length;
      for (const part of matches(lm[1], /[A-Za-z][A-Za-z ]{1,30}?(?=\s*(?:,|\band\b|\baur\b|$))/g)) {
        const w = part[0].trim().replace(/^(?:and|aur)\s+/i, "");
        if (!w || /^(and|aur|etc|bhi|chahiye|hai)$/i.test(w) || w.split(" ").length > 4) continue;
        const off = part[0].indexOf(w);
        names.push({ n: w, s: listStart + part.index + off, e: listStart + part.index + off + w.length });
      }
    }
    const num = clause.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|paanch|panch)[- ](?:pages?|page|screens?)\b/i);
    if (names.length) {
      const s = Math.min(...names.map((x) => x.s), m.index);
      const e = Math.max(...names.map((x) => x.e), m.index + m[0].length);
      const list = names.map((x) => titleCase(x.n.toLowerCase().replace(/ ?page$/, "")));
      add(ctx, "pages", "confirmed", `Pages: ${joinList(list)}`, s, e, { value: joinList(list) });
    }
    if (num) {
      const s = cs + (num.index ?? 0);
      const pre = ctx.text.slice(cs, s);
      if (/\d\s*(?:-|–|to|or|ya)\s*$/i.test(pre) || /\b(maybe|around|approx\w*|lagbhag|about|roughly|shayad|kuch)\s*(?:\d+\s*(?:-|–|to|or|ya)\s*)?$/i.test(pre)) {
        const rs = s - (pre.match(/(?:\b(?:maybe|around|approx\w*|lagbhag|about|roughly|shayad|kuch)\s*)?(?:\d+\s*(?:-|–|to|or|ya)\s*)?$/i)?.[0].length ?? 0);
        add(ctx, "pages", "unclear", "Number of pages is a rough guess", rs, s + num[0].length, { reason: "A rough number of pages, and no page names. Which pages exactly?" });
      } else add(ctx, "pages", "confirmed", `${num[0].replace(/-/g, " ")}`, s, s + num[0].length, { value: num[0].replace(/-/g, " ") });
    }
    if (!names.length && !num && ctx.mode === "request") {
      const vagueCount = /\b(few|some|kuch|multiple|many|several|zyada|2-3|3-4|4-5)\b/i.test(clause);
      if (vagueCount) add(ctx, "pages", "unclear", "Number of pages not fixed", cs, ce, { reason: "Pages are mentioned without saying which or how many." });
    }
  }
  // "about us page", "a contact page" without the clause scan above catching it
  for (const m of matches(ctx.text, new RegExp(`\\b(${PAGE_NAMES.join("|")})\\s+page\\b`, "gi"))) {
    const name = titleCase(m[1].toLowerCase());
    const exists = ctx.items.some((it) => it.slot === "pages" && it.value?.toLowerCase().includes(name.toLowerCase()));
    if (!exists) add(ctx, "pages", "confirmed", `Pages: ${name}`, m.index, m.index + m[0].length, { value: name });
  }
}

// ---------------------------------------------------------------- features
const FEATURES: { re: RegExp; label: string; slot?: SlotId }[] = [
  { re: /\b(?:(?:[a-z]+)\s)?(?:contact|enquiry|inquiry|query|feedback|registration|admission|booking|lead|quote|order)\s(?:us\s)?(?:enquiry\s|inquiry\s)?form\b/gi, label: "" },
  { re: /\b(?:student |user |customer |parent |member )?(?:log ?in|sign ?up|sign ?in|login\/signup|user accounts?)\b/gi, label: "User login / sign-up" },
  { re: /\b(payment gateway|online payments?|pay online|upi(?: payments?)?|razorpay|paytm|phonepe|stripe(?!\.\w)|card payments?|cash on delivery|cod|online fees?(?: payment)?|fees? payment|fee collection)\b/gi, label: "", slot: "payments" },
  { re: /\bpay(?:ments?)?\s+(?:with|via|by|through|using)\s+((?:upi|cards?|credit cards?|debit cards?|net ?banking|wallets?|cash on delivery|cod|paytm|gpay|phonepe)(?:(?:\s*,\s*|\s+(?:and|or|aur)\s+)(?:upi|cards?|credit cards?|debit cards?|net ?banking|wallets?|cash on delivery|cod|paytm|gpay|phonepe))*)/gi, label: "", slot: "payments" },
  { re: /\b(appointments?\s+book(?:ing)?|(?:reports?|prescriptions?|bills?|invoices?|notes|results?)\s+download)\b/gi, label: "" },
  { re: /\b(appointment booking|online booking|book(?:ing)? (?:a )?(?:slot|table|demo|class|appointment)s?|appointments?|reservations?|slot booking)\b/gi, label: "" },
  { re: /\b(add to cart|shopping cart|cart|checkout)\b/gi, label: "Cart and checkout" },
  { re: /\b(\d+\+?\s+products|product (?:catalog(?:ue)?|listing|pages?)|catalog(?:ue)?)\b/gi, label: "" },
  { re: /\b(admin (?:panel|dashboard)|dashboard|cms|(?:khud|ourselves|myself) (?:update|edit) (?:kar|karenge|kar sakein|it|content)|update (?:it|content|results) (?:ourselves|myself|khud))\b/gi, label: "Admin panel / self-editing" },
  { re: /\b(search (?:bar|box|function|feature)|filters?)\b/gi, label: "Search and filters" },
  { re: /\b(whatsapp (?:button|chat|integration|link)|chat (?:button|widget)|live chat|chatbot|ai chatbot)\b/gi, label: "" },
  { re: /\b(newsletter|email (?:list|signup|subscription))\b/gi, label: "Newsletter signup" },
  { re: /\b(google maps?|location map|map (?:of|with|showing))\b/gi, label: "Map / location" },
  { re: /\b(push notifications?|notifications?|sms alerts?|otp(?: login| verification)?|email alerts?)\b/gi, label: "" },
  { re: /\b(order tracking|track (?:orders?|delivery|deliveries)|delivery tracking)\b/gi, label: "Order tracking" },
  { re: /\b(coupons?|discount codes?|promo codes?)\b/gi, label: "Coupons / discounts" },
  { re: /\b(live classes|online classes|video lectures|recorded lectures|test series|mock tests?|online tests?|quiz(?:zes)?)\b/gi, label: "" },
  { re: /\b(download (?:brochure|pdf|notes)|brochure download|downloadable (?:notes|pdfs?))\b/gi, label: "" },
  { re: /\b(reviews? (?:and|&) ratings?|customer reviews?|ratings?)\b/gi, label: "Reviews and ratings" },
  { re: /\b(google analytics|analytics|tracking pixel|meta pixel)\b/gi, label: "Analytics" },
  { re: /\b(multi[- ]?vendor|wishlist|inventory(?: management)?|invoice generation|gst invoices?)\b/gi, label: "" },
  { re: /\b(video (?:background|banner|section)|image slider|slider|carousel|animations?)\b/gi, label: "" },
];

function detectFeatures(ctx: Ctx) {
  for (const f of FEATURES) {
    for (const m of matches(ctx.text, f.re)) {
      let label = f.label;
      let s = m.index;
      const e = m.index + m[0].length;
      let text = m[0];
      // drop leading filler words
      const lead = text.match(/^(ek|a|an|the|one|our|ek\s+acha|bhi)\s+/i);
      if (lead) { s += lead[0].length; text = text.slice(lead[0].length); }
      if (/^pay/i.test(text)) { label = "Payments: " + text.replace(/^pay(?:ments?)?\s+(?:with|via|by|through|using)\s+/i, "").replace(/\bupi\b/gi, "UPI").replace(/\bcod\b/gi, "COD"); }
      else if (/^appointments?\s+book/i.test(text)) label = "Appointment booking";
      else if (/download$/i.test(text)) label = "Download " + text.replace(/\s+download$/i, "").toLowerCase();
      else if (/^\d+\+?\s+products/i.test(text)) label = `Catalogue of ${text.toLowerCase()}`;
      if (!label) label = titleCase(text.toLowerCase().replace(/\bupi\b/, "UPI").replace(/\bcod\b/, "COD").replace(/\botp\b/, "OTP").replace(/\bcms\b/, "CMS")).replace(/Upi/g, "UPI").replace(/Otp/g, "OTP").replace(/Cod\b/g, "COD").replace(/Cms/g, "CMS");
      // generic word "dashboard" inside "admin dashboard" handled by dedupe on label
      add(ctx, f.slot ?? "features", "confirmed", label, s, e, { value: label });
    }
  }
}

// ---------------------------------------------------------------- deadline
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

function detectDeadline(ctx: Ctx) {
  const full = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH})\\b(?:\\s*,?\\s*(20\\d{2}))?|\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(20\\d{2}))?|\\b(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\b|\\b\\d{1,2}-\\d{1,2}-(?:20)?\\d{2}\\b`, "gi");
  const covered: [number, number][] = [];
  for (const m of matches(ctx.text, full)) {
    if (m[7] && (Number(m[8]) > 12 || Number(m[7]) > 31)) continue;
    const sent = sentence(ctx.text, m.index, m.index + m[0].length);
    const s = m.index, e = m.index + m[0].length;
    covered.push([s, e]);
    const [cs, ce] = clauseAround(ctx.text, s, e, 80);
    const cueOk = DEADLINE_CUE.test(sent) || ctx.mode === "reply";
    const hedged = HEDGE.test(sent);
    if (cueOk && !hedged) add(ctx, "deadline", "confirmed", `Deadline: ${m[0]}`, cs, ce, { value: m[0] });
    else add(ctx, "deadline", "unclear", hedged ? "Date given as a preference" : "Date mentioned, purpose unclear", cs, ce,
      { reason: hedged ? "The wording makes this date sound preferred, not fixed." : "A date is mentioned, but it isn't clear it's the deadline." });
  }
  // "15 tareekh", "by the 15th" -> no month
  for (const m of matches(ctx.text, /\b(?:by\s+the\s+|before\s+the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s*(?:tareekh|tarikh|tarik|date)\b|\b(?:by|before|on|till|until)\s+the\s+(\d{1,2})(?:st|nd|rd|th)\b/gi)) {
    if (covered.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
    const [cs, ce] = clauseAround(ctx.text, m.index, m.index + m[0].length, 80);
    const day = m[1] || m[2];
    if (ctx.mode === "reply" && /\b(fixed|final|pakka|confirm)/i.test(sentence(ctx.text, m.index, m.index + 1)))
      add(ctx, "deadline", "confirmed", `Deadline: the ${day}th`, cs, ce, { value: `${day}th (month as discussed)` });
    else add(ctx, "deadline", "unclear", `Day ${day} given without a month`, cs, ce, { reason: "Only the day is given. Which month, and is it fixed?" });
  }
  // weekdays
  for (const m of matches(ctx.text, /\b(?:by|before|on|till|until|next|this)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:tak|se pehle|ko)\b/gi)) {
    const [cs, ce] = clauseAround(ctx.text, m.index, m.index + m[0].length, 80);
    add(ctx, "deadline", "unclear", "Weekday without a date", cs, ce, { reason: "A weekday, but which week? Give a calendar date." });
  }
  // durations: "in 2 weeks", "10 din mein"
  for (const m of matches(ctx.text, /\b(?:in|within|under)\s+(\d+|one|two|three|four|five|six|a|an)\s+(days?|weeks?|months?)\b|\b(\d+|ek|do|teen|char|paanch|das)\s+(din|dino|hafte|hafton|mahine|mahino|days?|weeks?|months?)\s+(?:mein|me|ke andar)\b/gi)) {
    const sent = sentence(ctx.text, m.index, m.index + 1);
    const [cs, ce] = clauseAround(ctx.text, m.index, m.index + m[0].length, 80);
    if (HEDGE.test(sent)) add(ctx, "deadline", "unclear", `Timeline "${m[0]}" given as a preference`, cs, ce, { reason: "Duration is a preference, and the start date isn't set." });
    else add(ctx, "deadline", "confirmed", `Timeline: ${m[0]}`, cs, ce, { value: `${m[0]} (start date to be agreed)` });
  }
}

// ---------------------------------------------------------------- budget
function detectBudget(ctx: Ctx) {
  const re = /(?:₹|rs\.?|inr|\$)\s?\d(?:[\d,]*\d)?(?:\.\d+)?\s?(?:k|thousand|lakh|lakhs|lac|l)?(?:\s?(?:-|to)\s?(?:₹|rs\.?)?\s?\d(?:[\d,]*\d)?\s?(?:k|thousand|lakh|lac)?)?|\b\d(?:[\d,]*\d)?(?:\.\d+)?(?:\s?(?:-|to)\s?\d(?:[\d,]*\d)?)?\s?(?:k|thousand|hazaar|hazar|lakh|lakhs|lac|rupees|rupaye|rs)\b/gi;
  for (const m of matches(ctx.text, re)) {
    const sent = sentence(ctx.text, m.index, m.index + 1);
    const hasCurrency = /₹|rs|inr|\$|rupees|rupaye/i.test(m[0]);
    if (!hasCurrency && !/\b(budget|cost|price|pay|paisa|paise|charge|quote|kharcha|fees?|amount|afford)\b/i.test(sent)) continue;
    if (/\b(followers|users|visitors|students|products|subscribers|downloads|views)\b/i.test(ctx.text.slice(m.index + m[0].length, m.index + m[0].length + 14))) continue;
    const [cs, ce] = clauseAround(ctx.text, m.index, m.index + m[0].length, 80);
    add(ctx, "budget", "confirmed", `Budget: ${m[0].trim()}`, cs, ce, { value: (/\b(around|approx|lagbhag|max|maximum|upto|up to|under)\b/i.test(sent) ? "around " : "") + m[0].trim() });
  }
}

// ---------------------------------------------------------------- responsibilities, hosting, platform, language, audience, revisions
function detectOthers(ctx: Ctx) {
  const t = ctx.text;
  // client provides content
  for (const m of matches(t, /\b(?:(?:content|text|photos?|images?|pictures|logo|details|data|product photos|matter|information|info)\b[^.!?\n]{0,25}?\b(?:hum|we|i|main|mai|client|humari team)\b[^.!?\n]{0,25}?\b(?:will\s+|'ll\s+)?(?:provide|send|give|share|de denge|de dunga|bhej denge|bhej dunga|denge|bhejenge|dunga|de dege|de deinge)|(?:we|i|hum|main|mai)(?:\s+will|'ll)?\s+(?:provide|send|give|share|de denge|bhej denge|bhejenge|denge)\s+(?:all\s+)?(?:the\s+|our\s+)?(?:[a-z]+\s+){0,2}(?:content|text|photos?|images?|logo|details|pictures|descriptions))\b/gi)) {
    const what = joinList((m[0].match(/content|text|photos?|images?|pictures|logo|details|data|matter|descriptions/gi) ?? ["content"]).map((x) => x.toLowerCase()));
    add(ctx, "content", "confirmed", `Client provides ${what}`, m.index, m.index + m[0].length, { value: `Provided by client (${what})` });
  }
  for (const m of matches(t, /\b(?:you|aap|tum|aapko)\s+(?:will\s+|should\s+|have to\s+|please\s+)?(?:write|create|arrange|likh|bana|banana)\w*\s+(?:the\s+|all\s+)?(?:content|text|copy)\b|\b(?:content|text|copy)\s+(?:bhi\s+)?(?:aap|tum|you)\s+(?:hi\s+)?(?:likh|bana|write|create)\w*/gi)) {
    add(ctx, "content", "confirmed", "Builder writes the content", m.index, m.index + m[0].length, { value: "Written by builder" });
  }
  for (const m of matches(t, /\b[Bb]rand name\s*(?:is|:|hai|will be|rahega)?\s*(?:final\s*[:-]?\s*)?([A-Z][\w']*(?:\s[A-Z][\w']*){0,3})/g)) {
    add(ctx, "content", "confirmed", `Brand name: ${m[1]}`, m.index, m.index + m[0].length, { value: `Brand name: ${m[1]}` });
  }
  // hosting / domain
  for (const m of matches(t, /\b(domain|hosting|server)\b/gi)) {
    const sent = sentence(t, m.index, m.index + 1);
    const [cs, ce] = clauseAround(t, m.index, m.index + m[0].length, 90);
    const asked = /\?/.test(t.slice(m.index, m.index + 80).split(/[.!\n]/)[0]);
    if (asked) add(ctx, "hosting", "unclear", `${titleCase(m[0].toLowerCase())}: asked as a question`, cs, ce, { reason: "The client asked about it, but nothing is agreed yet." });
    else if (/\b(already|have|hai|le liya|liya hai|bought|purchased|own|paas hai|registered)\b/i.test(sent) && !/\b(you|aap)\s+(arrange|buy|kharid)/i.test(sent))
      add(ctx, "hosting", "confirmed", `Client already has ${m[0].toLowerCase()}`, cs, ce, { value: `Client already has ${m[0].toLowerCase()}` });
    else if (/\b(you|aap|tum)\b[^.]{0,20}\b(arrange|buy|kharid|le lo|setup|set up|handle)\b/i.test(sent))
      add(ctx, "hosting", "confirmed", `Builder arranges ${m[0].toLowerCase()}`, cs, ce, { value: `Arranged by builder` });
    else add(ctx, "hosting", "unclear", `${titleCase(m[0].toLowerCase())} mentioned, ownership unclear`, cs, ce, { reason: "It isn't clear who buys, owns and pays for it." });
  }
  // platform
  const plats: string[] = [];
  let ps = -1, pe = -1;
  for (const m of matches(t, /\b(wordpress|shopify|wix|webflow|react native|react|next\.?js|flutter|android|ios|iphone|php|laravel|django|node\.?js|html\/css|figma|canva)\b/gi)) {
    const name = m[0].toLowerCase() === "ios" || m[0].toLowerCase() === "iphone" ? "iOS" : m[0].toLowerCase() === "php" ? "PHP" : titleCase(m[0].toLowerCase()).replace("Wordpress", "WordPress").replace("Nextjs", "Next.js").replace("Next.js", "Next.js");
    plats.push(name);
    if (ps < 0) ps = m.index;
    pe = m.index + m[0].length;
    let pcs = m.index, pce = m.index + m[0].length;
    while (pcs > 0 && !/[,.!?\n;]/.test(t[pcs - 1])) pcs--;
    while (pce < t.length && !/[,.!?\n;]/.test(t[pce])) pce++;
    [pcs, pce] = trimRange(t, pcs, pce);
    if (/\b(baad mein|later|phase 2|future|abhi nahi|not now|next phase|eventually)\b/i.test(t.slice(pcs, pce)))
      add(ctx, "platform", "unclear", `${name} mentioned for later`, pcs, pce, { reason: "Mentioned for a later stage. Is it part of this project or not?" });
    else add(ctx, "platform", "confirmed", `Platform: ${name}`, m.index, m.index + m[0].length, { value: name });
  }
  void plats; void ps; void pe;
  // language
  for (const m of matches(t, /\b(hindi|english|bilingual|both languages|dono languages?|marathi|tamil|telugu|bengali|bangla|gujarati|kannada|malayalam|punjabi|odia)\b/gi)) {
    const sent = sentence(t, m.index, m.index + 1);
    if (!/\b(site|website|app|page|content|language|bhasha|version|me|mein|in)\b/i.test(sent)) continue;
    const [cs, ce] = clauseAround(t, m.index, m.index + m[0].length, 80);
    add(ctx, "language", "confirmed", `Language: ${titleCase(m[0].toLowerCase())}`, cs, ce, { value: titleCase(m[0].toLowerCase()) });
  }
  // audience
  for (const m of matches(t, /\b(?:for|targeting|target(?:ed at)?|aimed at)\s+((?:school |college |working |young |local )?(?:students|parents|customers|patients|kids|children|women|youth|businesses|small businesses|farmers|doctors|teachers|tourists|professionals))\b|\b((?:students|parents|patients|customers|teachers|farmers)\s+(?:ke liye|use karenge|will use))\b/gi)) {
    const who = (m[1] || m[2]).replace(/\s+(ke liye|use karenge|will use)$/i, "");
    add(ctx, "audience", "confirmed", `Users: ${who}`, m.index, m.index + m[0].length, { value: titleCase(who) });
  }
  // revisions
  for (const m of matches(t, /\b(\d+|one|two|three|four|five|unlimited|ek|do|teen)\s+(?:rounds?\s+(?:of\s+)?)?(?:revisions?|changes|iterations|corrections)\b/gi)) {
    add(ctx, "revisions", "confirmed", `Revisions: ${m[0]}`, m.index, m.index + m[0].length, { value: m[0] });
  }
  // maintenance
  for (const m of matches(t, /\b(maintenance|amc|ongoing support|monthly support|after launch support|support after launch|(?:we|hum|khud)\s+(?:will\s+)?update\s+(?:it|content|karenge|kar lenge)|baad mein update)\b/gi)) {
    const sent = sentence(t, m.index, m.index + 1);
    const [cs, ce] = clauseAround(t, m.index, m.index + m[0].length, 80);
    if (/\b(we|hum|khud|ourselves|myself)\b/i.test(m[0] + " " + sent) && /update/i.test(m[0] + sent)) add(ctx, "maintenance", "confirmed", "Client updates content after launch", cs, ce, { value: "Client updates content" });
    else if (/\b(\d+\s*(?:months?|mahine|year|saal)|monthly|amc)\b/i.test(sent)) add(ctx, "maintenance", "confirmed", "Ongoing support requested", cs, ce, { value: ctx.text.slice(cs, ce) });
    else add(ctx, "maintenance", "unclear", "Support mentioned without terms", cs, ce, { reason: "Support is mentioned but not for how long or what it covers." });
  }
  // assets / formats
  for (const m of matches(t, /\b(png|svg|jpe?g|pdf|ai files?|source files?|figma files?|print[- ]ready(?: files?)?|social media (?:posts?|kit|creatives)|letterhead|brand guidelines?|style guide)\b/gi)) {
    add(ctx, "assets", "confirmed", `Deliver: ${m[0].toUpperCase().length <= 4 ? m[0].toUpperCase() : titleCase(m[0].toLowerCase())}`, m.index, m.index + m[0].length, { value: m[0] });
  }
  // definition of done
  for (const m of matches(t, /\b(?:should|must|needs? to)\s+(?:load|work|open|run)\s+(?:in|on|within|under|fast on)\s+[^.,!?\n]{2,30}|\b(?:go live|approve|approval|sign[- ]off)\s+(?:when|after|once)\s+[^.,!?\n]{3,40}/gi)) {
    add(ctx, "done", "confirmed", `Acceptance: ${m[0]}`, m.index, m.index + m[0].length, { value: m[0] });
  }
}

// ---------------------------------------------------------------- vague words (Desi Vague-Radar)
function detectVague(ctx: Ctx) {
  const taken: [number, number][] = [];
  const overlap = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a);
  for (const { term, re } of compiledTerms()) {
    for (const m of matches(ctx.text, re)) {
      const s = m.index, e = m.index + m[0].length;
      if (overlap(s, e)) continue;
      // skip obvious non-vague uses
      if (/^(fast|quick)$/i.test(m[0]) && /\b(fast|quick)\s+(food|delivery service)/i.test(ctx.text.slice(s, e + 15))) continue;
      if (/^solid$/i.test(m[0]) && !/\bsolid\s+(website|design|app|look)/i.test(ctx.text.slice(s, e + 10))) continue;
      taken.push([s, e]);
      // quote: the term with up to two neighbouring words, inside its clause
      const [cs, ce] = clauseAround(ctx.text, s, e, 70);
      let qs = s, qe = e;
      for (let w = 0; w < 1 && qs > cs; w++) { qs--; while (qs > cs && /\S/.test(ctx.text[qs - 1])) qs--; }
      for (let w = 0; w < 1 && qe < ce; w++) { qe++; while (qe < ce && /\S/.test(ctx.text[qe])) qe++; }
      let slot = term.slot, reason = term.reason, val = term.en + "|" + term.hi;
      if (slot === "features" && /^\s+(?:design|look|ui|layout|theme)\b/i.test(ctx.text.slice(e, e + 10))) {
        slot = "style"; reason = "Describes a feeling, not a design. Two people picture different things.";
        val = "Could you share 2-3 websites or apps whose look you like?|2-3 website ya app bhejiye jinka look aapko pasand hai.";
      }
      add(ctx, slot, "unclear", `"${m[0]}"`, qs, qe, { vague: true, term: m[0], reason, value: val });
    }
  }
  for (const { re } of REFERENCE_PATTERNS) {
    for (const m of matches(ctx.text, re)) {
      const ref = (m[1] || "").trim();
      if (!ref || /^(this|that|the|a|an|to|it|we|i)$/i.test(ref)) continue;
      const s = m.index, e = m.index + m[0].length;
      if (overlap(s, e)) continue;
      taken.push([s, e]);
      if (ctx.mode === "reply") {
        if (/\.(?:com|in|io|co|org|net)\b/i.test(ref)) continue;
        add(ctx, "style", "confirmed", `Style reference: ${ref}`, s, e, { value: `Reference: ${ref}` });
      } else {
        add(ctx, "style", "unclear", `"${m[0].trim()}"`, s, e, { vague: true, term: m[0].trim(), reason: REFERENCE_INFO.reason, value: REFERENCE_INFO.en(ref) + "|" + REFERENCE_INFO.hi(ref) });
      }
    }
  }
}

/** In a reply, plain answers like "Home, About, Contact chahiye" or "budget 25000" count. */
function detectReplyStyle(ctx: Ctx) {
  if (ctx.mode !== "reply") return;
  for (const m of matches(ctx.text, /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|in|io|co|org|net)(?:\/[^\s]*)?/gi)) {
    add(ctx, "style", "confirmed", `Style reference: ${m[0]}`, m.index, m.index + m[0].length, { value: `Reference: ${m[0]}` });
  }
  // standalone page lists in replies: "Home, About, Contact bhi chahiye"
  const names: { n: string; s: number; e: number }[] = [];
  for (const pm of matches(ctx.text, PAGE_RE)) names.push({ n: pm[0], s: pm.index, e: pm.index + pm[0].length });
  if (names.length >= 2 && !ctx.items.some((i) => i.slot === "pages")) {
    const list = names.map((x) => titleCase(x.n.toLowerCase()));
    add(ctx, "pages", "confirmed", `Pages: ${joinList(list)}`, Math.min(...names.map((x) => x.s)), Math.max(...names.map((x) => x.e)), { value: joinList(list) });
  }
  // email / whatsapp destination for forms
  for (const m of matches(ctx.text, /\b(?:enquir(?:y|ies)|forms?|leads?|messages?)\b[^.!?\n]{0,40}\b(email|e-mail|mail|whatsapp|google sheets?|sheet|sms)\b/gi)) {
    add(ctx, "features", "confirmed", `Form submissions go to ${m[1].toLowerCase()}`, m.index, m.index + m[0].length, { value: `Form submissions sent to ${m[1].toLowerCase()}` });
  }
}

export function extract(text: string, mode: Mode = "request", replyIndex?: number): ExtractResult {
  const ctx: Ctx = { text, mode, replyIndex, items: [] };
  const typeScores: Record<ProjectType, number> = { website: 0, ecommerce: 0, app: 0, branding: 0, other: 0 };
  detectDeliverables(ctx, typeScores);
  detectPages(ctx);
  detectFeatures(ctx);
  detectDeadline(ctx);
  detectBudget(ctx);
  detectOthers(ctx);
  detectReplyStyle(ctx);
  detectVague(ctx);
  // the word "dashboard" alone duplicates "admin dashboard"
  ctx.items = ctx.items.filter((it, i, all) => !all.some((o, j) => j !== i && o.slot === it.slot && o.status === it.status && !!o.quote && !!it.quote && o.quote.start <= it.quote.start && o.quote.end >= it.quote.end && (o.quote.end - o.quote.start) > (it.quote.end - it.quote.start) && !it.vague && !o.vague && it.slot !== "pages"));
  return { items: ctx.items, typeScores };
}
