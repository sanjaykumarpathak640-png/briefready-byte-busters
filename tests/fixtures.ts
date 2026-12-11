// Hand-labelled test requests written by the team (English, Hinglish, mixed).
// `expect` gives the correct status of each decision, judged by a person reading the message.
// Business names are invented.

export interface Fixture {
  name: string;
  text: string;
  type?: "website" | "ecommerce" | "app" | "branding" | "other";
  expect: Record<string, "confirmed" | "unclear" | "missing">;
  vague?: string[];
}

export const FIXTURES: Fixture[] = [
  {
    name: "EN restaurant site with date and budget",
    text: "We need a website for our restaurant Spice Route. Pages: Home, Menu, Gallery and Contact. Customers should be able to book a table online. We will provide the photos and menu. Deadline is 20 February. Budget Rs 30,000.",
    type: "website",
    expect: { deliverable: "confirmed", pages: "confirmed", features: "confirmed", content: "confirmed", deadline: "confirmed", budget: "confirmed", hosting: "missing", style: "missing" },
  },
  {
    name: "HI gym site vague everything",
    text: "Bhai gym ke liye ek mast website bana do, jaldi chahiye. Sab kuch hona chahiye, budget kam hai.",
    type: "website",
    expect: { deliverable: "confirmed", style: "unclear", deadline: "unclear", features: "unclear", budget: "unclear", pages: "missing", content: "missing" },
    vague: ["mast", "jaldi", "sab kuch", "budget kam hai"],
  },
  {
    name: "EN SaaS landing page",
    text: "Looking for a landing page for our new SaaS tool. It should be clean and minimal with a signup form. We already have the domain. Need it ASAP.",
    type: "website",
    expect: { deliverable: "confirmed", style: "unclear", features: "confirmed", hosting: "confirmed", deadline: "unclear", budget: "missing" },
    vague: ["minimal", "asap"],
  },
  {
    name: "Mixed e-commerce kurtis",
    text: "Mujhe apne kurti business ke liye online store chahiye, Amazon jaisa. Around 200 products honge. Payment UPI aur COD dono chahiye. Shopify pe banana hai. 2 weeks mein live karna hai.",
    type: "ecommerce",
    expect: { deliverable: "confirmed", style: "unclear", features: "confirmed", payments: "confirmed", platform: "confirmed", deadline: "confirmed", budget: "missing", content: "missing" },
  },
  {
    name: "EN mobile app for tutors",
    text: "We want an Android app where parents can find home tutors and book a demo class. Login with OTP. Budget is 1.5 lakh. Should be ready by 31 March.",
    type: "app",
    expect: { deliverable: "confirmed", platform: "confirmed", features: "confirmed", budget: "confirmed", deadline: "confirmed", pages: "missing", hosting: "missing" },
  },
  {
    name: "HI logo for sweets shop",
    text: "Hamari mithai ki dukaan ke liye logo chahiye, ekdum premium. PNG aur SVG dono chahiye. 3 revisions. Budget 3000 rupees.",
    type: "branding",
    expect: { deliverable: "confirmed", style: "unclear", assets: "confirmed", revisions: "confirmed", budget: "confirmed", deadline: "missing" },
    vague: ["ekdum premium"],
  },
  {
    name: "EN portfolio for photographer",
    text: "I'm a wedding photographer and want a portfolio site that looks elegant. I will send all the photos. Maybe 4-5 pages. Can you also handle hosting?",
    type: "website",
    expect: { deliverable: "confirmed", style: "unclear", content: "confirmed", pages: "unclear", hosting: "unclear", deadline: "missing", budget: "missing" },
    vague: ["elegant"],
  },
  {
    name: "EN NGO site bilingual",
    text: "Our NGO needs a website in Hindi and English with a donate button and an events page. Content will be written by you. We'd like it by 15 August.",
    type: "website",
    expect: { deliverable: "confirmed", language: "confirmed", pages: "confirmed", deadline: "confirmed", budget: "missing" },
  },
  {
    name: "HI clinic site weekday deadline",
    text: "Clinic ki website chahiye, doctors aur timings ka page, aur appointment booking. Friday tak ho jaye.",
    type: "website",
    expect: { deliverable: "confirmed", pages: "confirmed", features: "confirmed", deadline: "unclear", budget: "missing" },
  },
  {
    name: "EN only vague",
    text: "Make me something cool and user-friendly, fast.",
    expect: { style: "unclear", deadline: "unclear", deliverable: "missing", budget: "missing" },
    vague: ["cool", "user-friendly", "fast"],
  },
  {
    name: "EN dashboard internal tool",
    text: "We need a web portal with an admin dashboard to track orders. Should be built in React. Budget around $2000.",
    type: "website",
    expect: { deliverable: "confirmed", features: "confirmed", platform: "confirmed", budget: "confirmed", deadline: "missing" },
  },
  {
    name: "HI coaching app later iOS",
    text: "Coaching ke liye app banana hai jisme test series aur live classes ho. Android pehle, iOS baad mein. Content hum denge.",
    type: "app",
    expect: { deliverable: "confirmed", features: "confirmed", platform: "confirmed", content: "confirmed", deadline: "missing", budget: "missing" },
  },
  {
    name: "EN reference only",
    text: "Build us a site similar to Airbnb for renting farm stays. Budget is flexible.",
    type: "website",
    expect: { deliverable: "confirmed", style: "unclear", budget: "missing" },
  },
  {
    name: "Mixed date preference",
    text: "Website for my bakery, 3 pages. 10 March tak ho jaye toh best hai. Rs 15k budget.",
    type: "website",
    expect: { deliverable: "confirmed", pages: "confirmed", deadline: "unclear", budget: "confirmed" },
  },
  {
    name: "EN visiting cards only",
    text: "Need visiting cards and a letterhead for my law firm. Something classy. Print-ready PDF please. By next week.",
    type: "branding",
    expect: { deliverable: "confirmed", style: "unclear", assets: "confirmed", deadline: "unclear", budget: "missing" },
    vague: ["classy", "next week"],
  },
];
