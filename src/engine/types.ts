// Core data model shared by the UI, the tests and the public API.

export type Status = "confirmed" | "unclear" | "missing";
export type Source = "client" | "reply" | "user" | "ai";
export type ProjectType = "website" | "ecommerce" | "app" | "branding" | "other";

/** A decision every brief needs. Missing decisions are found by comparing items against these slots. */
export type SlotId =
  | "deliverable"
  | "pages"
  | "features"
  | "content"
  | "style"
  | "deadline"
  | "budget"
  | "hosting"
  | "platform"
  | "audience"
  | "language"
  | "payments"
  | "done"
  | "revisions"
  | "maintenance"
  | "assets";

export interface Quote {
  /** Exact text as it appears in the source message. */
  text: string;
  start: number;
  end: number;
  /** Which message the quote points into. */
  from: "request" | "reply";
  /** Index of the client reply, when from === "reply". */
  replyIndex?: number;
  /** Set by Quote-Lock. Unverified quotes never reach the UI as Confirmed. */
  verified: boolean;
}

export interface Item {
  id: string;
  slot: SlotId;
  status: Status;
  /** Short human label, e.g. "Admission enquiry form". */
  label: string;
  /** Value used to fill the brief, e.g. "Courses, Faculty, Results". */
  value?: string;
  quote?: Quote;
  /** Why this is unclear / missing, in plain words. */
  reason?: string;
  source: Source;
  /** For vague-term items: the term that triggered the flag. */
  term?: string;
  /** True for vague-word flags (Desi Vague-Radar). */
  vague?: boolean;
}

export interface Question {
  id: string;
  slot: SlotId;
  en: string;
  hi: string;
  priority: number;
  include: boolean;
  reason: string;
}

export interface BriefField {
  slot: SlotId;
  title: string;
  value: string;
  /** "tbc" = To be confirmed. */
  source: Source | "tbc";
  quote?: Quote;
}

export interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
  source: Source | "tbc";
}

export interface Reply {
  text: string;
  at: string;
}

export interface ReplyChange {
  slot: SlotId;
  title: string;
  before: Status;
  after: Status;
  value: string;
  quote?: Quote;
}

export interface Analysis {
  request: string;
  replies: Reply[];
  projectType: ProjectType;
  detectedType: ProjectType;
  items: Item[];
  questions: Question[];
  brief: BriefField[];
  checklist: ChecklistEntry[];
  readiness: number;
  stats: { confirmed: number; unclear: number; missing: number; vague: number; ms: number };
}
