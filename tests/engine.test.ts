import { describe, expect, it } from "vitest";
import { analyze, applyReply, mergeAi } from "../src/engine/analyze";
import { lockQuote } from "../src/engine/quoteLock";
import { SAMPLES, SAMPLE_REPLIES } from "../src/engine/samples";
import { FIXTURES } from "./fixtures";

const byLabel = (a: ReturnType<typeof analyze>, status: string) => a.items.filter((i) => i.status === status).map((i) => i.label.toLowerCase());

describe("Quote-Lock", () => {
  it("accepts exact quotes and maps them to original offsets", () => {
    const src = "Hi bhai,  hamare “coaching”   website chahiye.";
    const r = lockQuote(src, 'hamare "coaching" website');
    expect(r.ok).toBe(true);
    expect(src.slice(r.quote!.start, r.quote!.end)).toBe(r.quote!.text);
  });
  it("rejects invented quotes", () => {
    expect(lockQuote("Build a modern website quickly.", "a 5-page responsive website").ok).toBe(false);
    expect(lockQuote("Build a modern website quickly.", "contact form").ok).toBe(false);
  });
  it("tolerates a small slip in a long quote", () => {
    expect(lockQuote("Content hum WhatsApp pe bhej denge.", "content hum whatsapp pe bhej dengey").ok).toBe(true);
  });
});

describe("invariants on every sample and fixture", () => {
  const all = [...SAMPLES.map((s) => s.text), ...FIXTURES.map((f) => f.text)];
  for (const text of all) {
    it(`no quote, no fact: ${text.slice(0, 40)}`, () => {
      const a = analyze(text);
      for (const i of a.items) {
        if (i.status === "confirmed") {
          expect(i.quote, i.label).toBeDefined();
          expect(text.slice(i.quote!.start, i.quote!.end)).toBe(i.quote!.text);
        }
        if (i.status === "missing") expect(i.quote).toBeUndefined();
      }
      // brief only from confirmed items
      for (const f of a.brief) {
        if (f.source === "tbc") expect(f.value).toBe("To be confirmed");
        else expect(a.items.some((i) => i.status === "confirmed" && i.slot === f.slot)).toBe(true);
      }
      expect(a.readiness).toBeGreaterThanOrEqual(0);
      expect(a.readiness).toBeLessThanOrEqual(100);
    });
  }
});

describe("the problem statement's example", () => {
  const a = analyze("Build a modern website quickly");
  it("confirms only the website", () => {
    expect(byLabel(a, "confirmed")).toEqual(["website"]);
  });
  it("flags modern and quickly", () => {
    const terms = a.items.filter((i) => i.vague).map((i) => i.term?.toLowerCase());
    expect(terms).toContain("modern");
    expect(terms).toContain("quickly");
  });
  it("lists pages, content, budget as missing and never invents them", () => {
    const missing = a.items.filter((i) => i.status === "missing").map((i) => i.slot);
    expect(missing).toEqual(expect.arrayContaining(["pages", "content", "budget", "features"]));
    expect(a.brief.find((b) => b.slot === "pages")!.value).toBe("To be confirmed");
  });
});

describe("labelled fixtures", () => {
  for (const f of FIXTURES) {
    it(f.name, () => {
      const a = analyze(f.text);
      if (f.type) expect(a.projectType).toBe(f.type);
      const st = (slot: string) => a.items.some((i) => i.slot === slot && i.status === "confirmed") ? "confirmed" : a.items.some((i) => i.slot === slot && i.status === "unclear") ? "unclear" : "missing";
      for (const [slot, want] of Object.entries(f.expect)) expect(`${slot}:${st(slot)}`).toBe(`${slot}:${want}`);
      for (const term of f.vague ?? []) expect(a.items.some((i) => i.vague && i.term?.toLowerCase() === term)).toBe(true);
    });
  }
});

describe("Client Reply Loop", () => {
  it("upgrades open fields with quotes from the reply", () => {
    const a = analyze(SAMPLES[0].text);
    const r = applyReply(a, SAMPLE_REPLIES.coaching);
    expect(r.analysis.readiness).toBeGreaterThan(a.readiness);
    const deadline = r.analysis.items.find((i) => i.slot === "deadline" && i.status === "confirmed")!;
    expect(deadline.source).toBe("reply");
    expect(SAMPLE_REPLIES.coaching.slice(deadline.quote!.start, deadline.quote!.end)).toBe(deadline.quote!.text);
  });
});

describe("AI merge", () => {
  it("drops AI items whose quote isn't in the request", () => {
    const a = analyze("Build a modern website quickly");
    const r = mergeAi(a, [
      { slot: "pages", status: "confirmed", label: "5 pages", quote: "five pages with a blog" },
      { slot: "features", status: "confirmed", label: "Contact form", quote: "contact form" },
    ]);
    expect(r.kept).toBe(0);
    expect(r.rejected).toBe(2);
    expect(r.analysis.items.some((i) => i.source === "ai")).toBe(false);
  });
});
