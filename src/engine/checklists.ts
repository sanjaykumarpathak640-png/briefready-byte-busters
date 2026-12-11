// Decision checklists per project type. A decision is Missing when no Confirmed
// or Unclear item covers it. Weights drive the readiness score and question order.

import type { ProjectType, SlotId } from "./types";

export interface SlotMeta {
  title: string;
  missingReason: string;
  en: string;
  hi: string;
}

export const SLOT_META: Record<SlotId, SlotMeta> = {
  deliverable: {
    title: "Project / deliverable",
    missingReason: "The request never says what is being built.",
    en: "What exactly should we deliver: a website, an app, or something else?",
    hi: "Exactly kya banana hai: website, app ya kuch aur?",
  },
  pages: {
    title: "Pages",
    missingReason: "No pages are named, so the size of the job is unknown.",
    en: "Which pages do you need? (for example Home, About, Services, Contact)",
    hi: "Kaun-kaun se pages chahiye? (jaise Home, About, Services, Contact)",
  },
  features: {
    title: "Features",
    missingReason: "No functionality is stated beyond the deliverable itself.",
    en: "Which features must work on day one (forms, login, payments, booking, etc.)?",
    hi: "Launch ke din kaun se features zaroori hain (form, login, payment, booking...)?",
  },
  content: {
    title: "Content and materials",
    missingReason: "Nobody is named as responsible for text, photos or logo.",
    en: "Who will provide the text, photos and logo, and by when?",
    hi: "Text, photos aur logo kaun dega, aur kab tak?",
  },
  style: {
    title: "Look and feel",
    missingReason: "No visual direction or reference is given.",
    en: "Could you share 2-3 websites or apps whose look you like?",
    hi: "2-3 website ya app bhejiye jinka look aapko pasand hai.",
  },
  deadline: {
    title: "Deadline",
    missingReason: "No date is given for launch or delivery.",
    en: "What is the exact launch date, and is it fixed or flexible?",
    hi: "Exact launch date kya hai, aur woh fixed hai ya flexible?",
  },
  budget: {
    title: "Budget",
    missingReason: "No budget or price range is mentioned.",
    en: "What budget range should we plan for?",
    hi: "Kitne budget range mein plan karein?",
  },
  hosting: {
    title: "Domain and hosting",
    missingReason: "It isn't said who owns or pays for the domain and hosting.",
    en: "Do you already own a domain and hosting, or should we arrange them?",
    hi: "Domain aur hosting aapke paas hai, ya hum arrange karein?",
  },
  platform: {
    title: "Platform / technology",
    missingReason: "No platform or technology preference is stated.",
    en: "Do you have a preferred platform (WordPress, Shopify, custom code)?",
    hi: "Koi platform pasand hai (WordPress, Shopify, custom code)?",
  },
  audience: {
    title: "Target users",
    missingReason: "The request doesn't say who the users or customers are.",
    en: "Who are the main users or customers?",
    hi: "Main users ya customers kaun hain?",
  },
  language: {
    title: "Language",
    missingReason: "The language of the product isn't stated.",
    en: "Should it be in English, Hindi, or both?",
    hi: "English mein chahiye, Hindi mein, ya dono?",
  },
  payments: {
    title: "Payments",
    missingReason: "An online store needs payment methods, which aren't mentioned.",
    en: "Which payment methods do you need (UPI, cards, cash on delivery)?",
    hi: "Kaun se payment options chahiye (UPI, card, COD)?",
  },
  done: {
    title: "Definition of done",
    missingReason: "There is no description of what 'finished' means.",
    en: "How will we know it's finished? What must work for you to approve it?",
    hi: "Kaam complete kab maana jayega? Approve karne ke liye kya-kya chalna chahiye?",
  },
  revisions: {
    title: "Revisions",
    missingReason: "The number of change rounds isn't agreed.",
    en: "How many rounds of changes should be included?",
    hi: "Kitne rounds ke changes include hone chahiye?",
  },
  maintenance: {
    title: "After launch",
    missingReason: "It isn't said who updates or maintains it after launch.",
    en: "Who will update the content after launch? Do you need ongoing support?",
    hi: "Launch ke baad content update kaun karega? Kya support chahiye?",
  },
  assets: {
    title: "Files and assets",
    missingReason: "Final file formats or source files aren't specified.",
    en: "Which final files and formats do you need delivered?",
    hi: "Final files kaun se formats mein chahiye?",
  },
};

type Weights = Partial<Record<SlotId, number>>;

export const CHECKLISTS: Record<ProjectType, Weights> = {
  website: { deliverable: 10, pages: 9, features: 8, content: 8, deadline: 10, budget: 9, style: 6, hosting: 6, done: 7, revisions: 5, maintenance: 4, language: 3 },
  ecommerce: { deliverable: 10, pages: 7, features: 8, payments: 9, content: 8, deadline: 10, budget: 9, style: 6, platform: 6, hosting: 6, done: 7, maintenance: 5 },
  app: { deliverable: 10, platform: 9, pages: 8, features: 9, content: 6, deadline: 10, budget: 9, style: 6, hosting: 6, audience: 5, done: 7, maintenance: 5 },
  branding: { deliverable: 10, assets: 8, style: 9, content: 6, audience: 5, deadline: 10, budget: 9, revisions: 7, done: 6 },
  other: { deliverable: 10, features: 8, content: 6, deadline: 10, budget: 9, done: 7, revisions: 5 },
};

export const TYPE_LABEL: Record<ProjectType, string> = {
  website: "Website",
  ecommerce: "Online store",
  app: "Mobile app",
  branding: "Logo / branding",
  other: "Other project",
};

/** Small wording tweaks per type (e.g. apps have screens, not pages). */
export function slotQuestion(slot: SlotId, type: ProjectType): { en: string; hi: string; title: string } {
  const m = SLOT_META[slot];
  if (type === "app" && slot === "pages")
    return { title: "Screens", en: "Which main screens does the app need (login, home, profile, etc.)?", hi: "App mein kaun-kaun si main screens chahiye (login, home, profile...)?" };
  if (type === "app" && slot === "platform")
    return { title: "Platform", en: "Should the app be on Android, iOS, or both?", hi: "App Android pe chahiye, iOS pe, ya dono?" };
  if (type === "app" && slot === "hosting")
    return { title: "Accounts and hosting", en: "Who will own the Play Store / App Store accounts and the server?", hi: "Play Store / App Store account aur server kiske naam pe honge?" };
  if (type === "branding" && slot === "content")
    return { title: "Brand name and text", en: "What is the exact brand name and tagline to use?", hi: "Exact brand name aur tagline kya rahega?" };
  if (type === "branding" && slot === "assets")
    return { title: "Files and formats", en: "Which formats do you need (PNG, SVG, print-ready PDF, social media sizes)?", hi: "Kaun se formats chahiye (PNG, SVG, print PDF, social media sizes)?" };
  return { title: m.title, en: m.en, hi: m.hi };
}
