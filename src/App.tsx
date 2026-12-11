import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis, Item, ProjectType, ReplyChange, Status } from "./engine/types";
import { analyze, applyReply, derive, mergeAi, setType } from "./engine/analyze";
import { SAMPLES, SAMPLE_REPLIES } from "./engine/samples";
import { TYPE_LABEL, SLOT_META } from "./engine/checklists";
import { briefMarkdown, questionsText, type Lang } from "./engine/export";
import { uid } from "./engine/text";

const REPO_URL = (import.meta.env.VITE_REPO_URL as string | undefined) || "https://github.com/sanjaykumarpathak640-png/briefready-byte-busters";
const STORE_KEY = "briefready:bytebusters:v1";
// Static hosting (GitHub Pages) has no server functions: hide the optional AI button there.
const HAS_FUNCTIONS = typeof location !== "undefined" && !location.hostname.endsWith("github.io");
type Tab = "review" | "brief" | "checklist" | "questions" | "reply" | "export";
type AiState = { s: "idle" } | { s: "loading" } | { s: "done"; kept: number; rejected: number; model?: string } | { s: "off"; msg: string };

function load(): { text: string; analysis: Analysis } | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function save(v: { text: string; analysis: Analysis }) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch { /* storage may be blocked */ }
}

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch { return false; }
  }
}

const STATUS_TAG: Record<Status, { cls: string; text: string }> = {
  confirmed: { cls: "C", text: "Confirmed" },
  unclear: { cls: "U", text: "Unclear" },
  missing: { cls: "M", text: "Missing" },
};

function sourceBadge(src: string) {
  if (src === "reply") return <span className="badge V">from client reply</span>;
  if (src === "ai") return <span className="badge A">AI-suggested, quote verified</span>;
  if (src === "user") return <span className="badge V">added by you</span>;
  return null;
}

/* ----------------------------------------------------------- highlighted text */
function Highlighted({ text, items, from, replyIndex, selId, onPick }: {
  text: string; items: Item[]; from: "request" | "reply"; replyIndex?: number; selId: string | null; onPick: (id: string) => void;
}) {
  const segs = useMemo(() => {
    const spans = items.filter((i) => i.quote && i.quote.from === from && (from === "request" || i.quote.replyIndex === replyIndex))
      .sort((a, b) => (b.quote!.end - b.quote!.start) - (a.quote!.end - a.quote!.start));
    const owner: (Item | null)[] = new Array(text.length).fill(null);
    for (const it of spans) for (let k = it.quote!.start; k < it.quote!.end; k++) {
      // the shorter (more specific) span wins where quotes overlap
      const cur = owner[k];
      if (!cur || (cur.quote!.end - cur.quote!.start) >= (it.quote!.end - it.quote!.start)) owner[k] = it;
    }
    const out: { t: string; it: Item | null }[] = [];
    for (let k = 0; k < text.length; k++) {
      const last = out[out.length - 1];
      if (last && last.it === owner[k]) last.t += text[k];
      else out.push({ t: text[k], it: owner[k] });
    }
    return out;
  }, [text, items, from, replyIndex]);
  return (
    <div className="orig">
      {segs.map((s, i) => s.it ? (
        <mark key={i} data-id={s.it.id} className={`${s.it.source === "ai" ? "ai" : s.it.status === "confirmed" ? "c" : "u"} ${selId === s.it.id ? "sel" : ""}`}
          title={`${STATUS_TAG[s.it.status].text}: ${s.it.label}`} onClick={() => onPick(s.it!.id)}>{s.t}</mark>
      ) : <span key={i}>{s.t}</span>)}
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const r = 31, c = 2 * Math.PI * r;
  const col = value >= 75 ? "#137a3a" : value >= 45 ? "#f2a516" : "#b42323";
  return (
    <div className="ring" aria-label={`Brief readiness ${value} percent`}>
      <svg width="74" height="74"><circle cx="37" cy="37" r={r} fill="none" stroke="#eeedf6" strokeWidth="8" />
        <circle cx="37" cy="37" r={r} fill="none" stroke={col} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(c * value) / 100} ${c}`} style={{ transition: "stroke-dasharray .5s" }} /></svg>
      <div className="v">{value}%</div>
    </div>
  );
}

/* ----------------------------------------------------------- app */
export default function App() {
  const saved = useMemo(load, []);
  const [text, setText] = useState(saved?.text ?? SAMPLES[0].text);
  const [a, setA] = useState<Analysis>(() => saved?.analysis ?? analyze(SAMPLES[0].text));
  const [tab, setTab] = useState<Tab>("review");
  const [lang, setLang] = useState<Lang>("en");
  const [selId, setSelId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [changes, setChanges] = useState<{ list: ReplyChange[]; before: number; after: number; vague: Item[] } | null>(null);
  const [ai, setAi] = useState<AiState>({ s: "idle" });
  const [activeSample, setActiveSample] = useState<string | null>(saved ? null : SAMPLES[0].id);
  const workRef = useRef<HTMLDivElement>(null);

  useEffect(() => { save({ text, analysis: a }); }, [text, a]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2200); return () => clearTimeout(t); }, [toast]);

  const run = (t = text, sampleId: string | null = null) => {
    if (!t.trim()) { setToast("Paste a client request first"); return; }
    const next = analyze(t);
    setA(next); setSelId(null); setChanges(null); setAi({ s: "idle" }); setReply(""); setTab("review");
    setActiveSample(sampleId);
    setTimeout(() => workRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const pickSample = (id: string) => {
    const s = SAMPLES.find((x) => x.id === id)!;
    setText(s.text); run(s.text, id);
  };

  const pick = (id: string, fromText = false) => {
    setSelId(id);
    if (fromText) {
      setTab("review");
      setTimeout(() => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 30);
    } else {
      document.querySelector(`mark[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const update = (next: Analysis) => setA(derive(next, next));

  const runAi = async () => {
    setAi({ s: "loading" });
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 20000);
      const res = await fetch("/api/ai-review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ request: a.request }), signal: ctl.signal });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.available) { setAi({ s: "off", msg: data.error || "AI check isn't available right now. The rules engine result above is complete on its own." }); return; }
      const { analysis, kept, rejected } = mergeAi(a, data.items ?? []);
      setA(analysis);
      setAi({ s: "done", kept, rejected, model: data.model });
    } catch {
      setAi({ s: "off", msg: "AI check timed out. The rules engine result above is complete on its own." });
    }
  };

  const doReply = () => {
    if (!reply.trim()) { setToast("Paste the client's reply first"); return; }
    const before = a.readiness;
    const r = applyReply(a, reply);
    setA(r.analysis);
    setChanges({ list: r.changes, before, after: r.analysis.readiness, vague: r.newVague });
    setReply("");
  };

  const real = a.items.filter((i) => i.status !== "missing");
  const groups: Record<Status, Item[]> = {
    confirmed: a.items.filter((i) => i.status === "confirmed"),
    unclear: a.items.filter((i) => i.status === "unclear"),
    missing: a.items.filter((i) => i.status === "missing"),
  };
  const included = a.questions.filter((q) => q.include).length;

  return (
    <>
      <header className="top">
        <div className="in">
          <a className="logo" href="#top"><span className="mark">✓</span><span>Brief<b>Ready</b></span></a>
          <span className="pill" style={{ background: "rgba(255,255,255,.1)", color: "#cfcbea" }}>No quote, no fact</span>
          <nav>
            <a href="#how">How it works</a>
            <a href="#api">API</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          </nav>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="in">
          <div>
            <h1>Paste a client request.<br />Get a brief where <em>every fact has proof.</em></h1>
            <p className="sub">BriefReady separates what the client actually said from what's vague and what's missing, quotes their exact words, and writes the questions to send back. Built for freelancers and small teams in India.</p>
            <div className="rule">The AI suggests, <span>the code verifies.</span></div>
            <div className="pillars">
              <div className="pillar"><b>Quote-Lock</b>Nothing is Confirmed unless its exact words are found in the request.</div>
              <div className="pillar"><b>Desi Vague-Radar</b>Catches "ASAP" and "modern", plus "jaldi", "ekdum premium", "X jaisa".</div>
              <div className="pillar"><b>Client Reply Loop</b>Paste the client's answers and open fields upgrade, with proof.</div>
            </div>
          </div>
          <div className="composer">
            <label htmlFor="req">Client request</label>
            <textarea id="req" value={text} onChange={(e) => { setText(e.target.value); setActiveSample(null); }}
              placeholder="Paste the message exactly as the client sent it (WhatsApp, email, DM)..."
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(); }} />
            <div className="samples">
              <span className="lbl">Try a sample:</span>
              {SAMPLES.map((s) => (
                <button key={s.id} className={`chip ${activeSample === s.id ? "on" : ""}`} onClick={() => pickSample(s.id)}>{s.title}<small>{s.tag}</small></button>
              ))}
            </div>
            <div className="row">
              <button className="btn primary" onClick={() => run()}>Review request →</button>
              <button className="btn ghost sm" onClick={() => { setText(""); document.getElementById("req")?.focus(); }}>Clear</button>
              <span className="hint">Ctrl + Enter · runs in your browser · nothing is stored on a server</span>
            </div>
          </div>
        </div>
      </section>

      <main className="wrap" ref={workRef} style={{ scrollMarginTop: 60 }}>
        <div className="summary">
          <Ring value={a.readiness} />
          <div className="sumtext">
            <h2>Brief readiness</h2>
            <p>Key decisions the client has confirmed.</p>
          </div>
          <div className="counts">
            <span className="count C"><b>{groups.confirmed.length}</b>Confirmed</span>
            <span className="count U"><b>{groups.unclear.length}</b>Unclear</span>
            <span className="count M"><b>{groups.missing.length}</b>Missing</span>
            <span className="count V"><b>{a.stats.vague}</b>Vague words</span>
          </div>
          <div className="right">
            <label className="sr-only" htmlFor="ptype">Project type</label>
            <select id="ptype" className="type" value={a.projectType} onChange={(e) => setA(setType(a, e.target.value as ProjectType))}>
              {(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}{t === a.detectedType ? " (detected)" : ""}</option>)}
            </select>
            {HAS_FUNCTIONS && <button className="btn sm" onClick={runAi} disabled={ai.s === "loading"} title="Ask an AI model for anything the rules missed. Every AI item must pass Quote-Lock.">
              {ai.s === "loading" ? "Checking…" : "✦ AI second look"}
            </button>}
          </div>
        </div>
        {ai.s === "done" && <div className="note ai" style={{ marginTop: 10 }}>AI second look{ai.model ? ` (${ai.model})` : ""}: <b>{ai.kept}</b> new item{ai.kept === 1 ? "" : "s"} added, <b>{ai.rejected}</b> rejected by Quote-Lock because the quoted words weren't in the request.</div>}
        {ai.s === "off" && <div className="note" style={{ marginTop: 10 }}>{ai.msg}</div>}

        <div className="work">
          <aside className="panel sticky">
            <div className="hd"><h3>Original request</h3><span className="hint" style={{ marginLeft: "auto" }}>click a highlight</span></div>
            <div className="bd">
              <Highlighted text={a.request} items={real} from="request" selId={selId} onPick={(id) => pick(id, true)} />
              <div className="legend">
                <span><i style={{ background: "var(--cgh)" }} />Confirmed</span>
                <span><i style={{ background: "var(--uah)" }} />Unclear / vague</span>
                <span><i style={{ background: "#bfe3fa" }} />AI-suggested</span>
              </div>
              {a.replies.map((r, i) => (
                <div className="replyblock" key={i}>
                  <div className="t">Client reply {i + 1}</div>
                  <Highlighted text={r.text} items={real} from="reply" replyIndex={i} selId={selId} onPick={(id) => pick(id, true)} />
                </div>
              ))}
            </div>
          </aside>

          <section className="panel">
            <div className="tabs" role="tablist">
              {([
                ["review", "Review", real.length + groups.missing.length],
                ["brief", "Brief", null],
                ["checklist", "Checklist", a.checklist.length],
                ["questions", "Questions", included],
                ["reply", "Client reply", a.replies.length || null],
                ["export", "Copy & export", null],
              ] as [Tab, string, number | null][]).map(([id, label, n]) => (
                <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}{n !== null && <span className="n">{n}</span>}</button>
              ))}
            </div>
            <div className="bd">
              {tab === "review" && <ReviewTab groups={groups} selId={selId} onPick={(id) => pick(id)} type={a.projectType} />}
              {tab === "brief" && <BriefTab a={a} onChange={update} />}
              {tab === "checklist" && <ChecklistTab a={a} onChange={update} />}
              {tab === "questions" && <QuestionsTab a={a} lang={lang} setLang={setLang} onChange={setA} onCopy={async (t) => setToast((await copy(t)) ? "Copied. Paste it into WhatsApp or email" : "Copy failed")} />}
              {tab === "reply" && (
                <ReplyTab reply={reply} setReply={setReply} onApply={doReply} changes={changes} sample={activeSample ? SAMPLE_REPLIES[activeSample] : undefined} replies={a.replies.length} />
              )}
              {tab === "export" && <ExportTab a={a} lang={lang} onToast={setToast} />}
            </div>
          </section>
        </div>
      </main>

      <section className="info" id="how">
        <h2>How BriefReady works</h2>
        <div className="steps">
          <div className="step"><b>1 · Instant scan</b>Rules find deliverables, pages, features, dates, budget and responsibilities, each with the exact words used.</div>
          <div className="step"><b>2 · Desi Vague-Radar</b>110+ vague words and phrases in English and Hinglish, each with a reason and a question.</div>
          <div className="step dark"><b>3 · Quote-Lock + guard</b>Every quote is checked against the original text. No match → it can never be Confirmed. This also applies to AI suggestions.</div>
          <div className="step"><b>4 · Missing engine</b>A checklist of key decisions per project type finds what the request never mentions.</div>
          <div className="step"><b>5 · Brief from facts only</b>The brief and checklist are filled by code from Confirmed items. Everything else says "To be confirmed".</div>
          <div className="step"><b>6 · Ranked questions</b>Unclear and missing decisions become short questions, most blocking first, in English or Hinglish.</div>
          <div className="step"><b>7 · Client Reply Loop</b>Paste the answer; open fields upgrade with a quote from the reply, and readiness goes up.</div>
          <div className="step"><b>8 · Human decides</b>Edit everything. Nothing is sent to the client automatically. Fields you type are labelled "added by you".</div>
        </div>
        <h2 id="api">For developers: the same review as an API</h2>
        <p className="hint" style={{ fontSize: 14 }}>Send a request, get structured JSON back: items with verified quotes, missing decisions, brief, checklist, questions and readiness. Useful for AI coding agents that should ask before they build. The API ships in the repo as a serverless function for Netlify (<code>netlify/functions/review.mts</code>) and Vercel (<code>api/review.ts</code>); this demo page is static, so deploy the repo to either host to use it.</p>
        <div className="code">{`curl -X POST ${HAS_FUNCTIONS && typeof location !== "undefined" ? location.origin : "https://<your-deployment>"}/api/review \\
  -H "content-type: application/json" \\
  -d '{"request": "Build a modern website quickly", "type": "website"}'`}</div>
      </section>
      <footer>
        BriefReady · Built by <b>Team Byte Busters</b> (Ayush Kumar, Nikita Anand, Shristy Kumari, Gunjan Gupta) for the CodeEncoders Hackathon, Round 2. Drafts are saved only in your browser.
      </footer>
      <div className="print-only"><pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 12 }}>{briefMarkdown(a, lang)}</pre></div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

/* ----------------------------------------------------------- tabs */
function ReviewTab({ groups, selId, onPick, type }: { groups: Record<Status, Item[]>; selId: string | null; onPick: (id: string) => void; type: ProjectType }) {
  const blurb: Record<Status, string> = {
    confirmed: "Stated clearly by the client. Each one quotes their words.",
    unclear: "Mentioned, but too vague to build from. Quoted so you can see why.",
    missing: `Decisions every ${TYPE_LABEL[type].toLowerCase()} needs that the request never mentions.`,
  };
  return (
    <>
      {(["confirmed", "unclear", "missing"] as Status[]).map((st) => (
        <div className="group" key={st}>
          <h4><span className={`tag ${STATUS_TAG[st].cls}`}>{STATUS_TAG[st].text} · {groups[st].length}</span><span className="hint" style={{ fontWeight: 400 }}>{blurb[st]}</span></h4>
          {groups[st].length === 0 && <div className="hint" style={{ padding: "4px 2px 8px" }}>None.</div>}
          {groups[st].map((it) => (
            <div key={it.id} id={`item-${it.id}`} className={`item ${selId === it.id ? "sel" : ""}`} onClick={() => it.quote && onPick(it.id)} role={it.quote ? "button" : undefined} tabIndex={it.quote ? 0 : undefined}
              onKeyDown={(e) => { if (e.key === "Enter" && it.quote) onPick(it.id); }}>
              <div className="lab">{it.label}{it.vague && <span className="badge V">Vague-Radar</span>}{sourceBadge(it.source)}</div>
              <div className="slot">{SLOT_META[it.slot].title}</div>
              {it.quote && <div className="quote"><q>{it.quote.text}</q><span className="lock" title="Quote-Lock: these exact words were found in the client's message">✓ verified</span></div>}
              {it.reason && st !== "confirmed" && <div className="why">{it.reason}</div>}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

function BriefTab({ a, onChange }: { a: Analysis; onChange: (a: Analysis) => void }) {
  const set = (i: number, value: string) => {
    const brief = a.brief.map((f, k) => k === i ? { ...f, value, source: "user" as const, quote: undefined } : f);
    onChange({ ...a, brief });
  };
  const reset = (i: number) => {
    const brief = a.brief.map((f, k) => k === i ? { ...f, source: "client" as const } : f);
    onChange({ ...a, brief });
  };
  return (
    <>
      <div className="note" style={{ marginBottom: 8 }}>Built <b>only</b> from Confirmed items. Anything else says <i>To be confirmed</i>. Edit any field; your edits are labelled so they're never mistaken for the client's words.</div>
      {a.brief.map((f, i) => (
        <div className="field" key={f.slot}>
          <div className="t">{f.title}</div>
          <div>
            <textarea aria-label={f.title} className={f.source === "tbc" ? "tbc" : ""} rows={Math.max(1, Math.ceil(f.value.length / 60))} value={f.value}
              onFocus={(e) => { if (f.source === "tbc") e.currentTarget.select(); }}
              onChange={(e) => set(i, e.target.value)} />
            <div className="src">
              {f.source === "tbc" && <span className="tag M">To be confirmed</span>}
              {f.source === "client" && <span className="tag C">Client quote</span>}
              {f.source === "reply" && <span className="tag V">Client reply</span>}
              {f.source === "ai" && <span className="tag A">AI-suggested · verified</span>}
              {f.source === "user" && <><span className="tag V">Added by you, not from client</span><button className="btn sm ghost" onClick={() => reset(i)}>Undo</button></>}
              {f.quote && <span>“{f.quote.text}”</span>}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function ChecklistTab({ a, onChange }: { a: Analysis; onChange: (a: Analysis) => void }) {
  const [newRow, setNewRow] = useState("");
  const set = (id: string, patch: Partial<Analysis["checklist"][number]>) => onChange({ ...a, checklist: a.checklist.map((c) => c.id === id ? { ...c, ...patch } : c) });
  const del = (id: string) => onChange({ ...a, checklist: a.checklist.filter((c) => c.id !== id) });
  const add = () => { if (!newRow.trim()) return; onChange({ ...a, checklist: [...a.checklist, { id: uid("c"), text: newRow.trim(), done: false, source: "user" }] }); setNewRow(""); };
  const done = a.checklist.filter((c) => c.source !== "tbc");
  const tbc = a.checklist.filter((c) => c.source === "tbc");
  const row = (c: Analysis["checklist"][number]) => (
    <li key={c.id} className={`${c.source === "tbc" ? "tbc" : ""} ${c.done ? "done" : ""}`}>
      <input type="checkbox" checked={c.done} onChange={(e) => set(c.id, { done: e.target.checked })} aria-label="Mark done" />
      <input type="text" value={c.text} onChange={(e) => set(c.id, { text: e.target.value, source: c.source === "tbc" ? "tbc" : "user" })} aria-label="Checklist item" />
      {c.source === "reply" && <span className="badge V">reply</span>}
      {c.source === "user" && <span className="badge V">you</span>}
      <button className="x" onClick={() => del(c.id)} aria-label="Remove">×</button>
    </li>
  );
  return (
    <>
      <h4 style={{ fontSize: 13.5, marginBottom: 6 }}>Deliverables (confirmed)</h4>
      <ul className="cl">{done.map(row)}</ul>
      <div className="row" style={{ margin: "10px 0 16px" }}>
        <input type="text" value={newRow} onChange={(e) => setNewRow(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add your own item…" style={{ flex: 1, border: "1px solid var(--line)", borderRadius: 8, padding: "7px 10px" }} />
        <button className="btn sm" onClick={add}>Add</button>
      </div>
      <h4 style={{ fontSize: 13.5, marginBottom: 6 }}>To be confirmed before work starts</h4>
      <ul className="cl">{tbc.map(row)}</ul>
    </>
  );
}

function QuestionsTab({ a, lang, setLang, onChange, onCopy }: { a: Analysis; lang: Lang; setLang: (l: Lang) => void; onChange: (a: Analysis) => void; onCopy: (t: string) => void }) {
  const setQ = (i: number, patch: Partial<Analysis["questions"][number]>) => onChange({ ...a, questions: a.questions.map((q, k) => k === i ? { ...q, ...patch } : q) });
  const move = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= a.questions.length) return;
    const qs = [...a.questions];[qs[i], qs[j]] = [qs[j], qs[i]];
    onChange({ ...a, questions: qs });
  };
  let n = 0;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <div className="seg" role="group" aria-label="Language">
          <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
          <button aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>Hinglish</button>
        </div>
        <div className="row">
          <button className="btn sm primary" onClick={() => onCopy(questionsText(a.questions, lang, "whatsapp"))}>Copy for WhatsApp</button>
          <button className="btn sm" onClick={() => onCopy(questionsText(a.questions, lang, "email"))}>Copy as email</button>
        </div>
      </div>
      <p className="hint" style={{ margin: "4px 0 6px" }}>Ranked by how much each answer blocks the work. Untick, reorder or rewrite any question.</p>
      {a.questions.length === 0 && <div className="empty">Nothing left to ask. This brief is ready.</div>}
      {a.questions.map((q, i) => {
        if (q.include) n++;
        return (
          <div className={`qrow ${q.include ? "" : "off"}`} key={q.id}>
            <div className="row" style={{ gap: 6, alignItems: "flex-start" }}>
              <input type="checkbox" checked={q.include} onChange={(e) => setQ(i, { include: e.target.checked })} aria-label="Include question" style={{ marginTop: 9 }} />
              <span className="qnum">{q.include ? n : "–"}</span>
            </div>
            <div>
              <textarea aria-label="Question" rows={Math.max(1, Math.ceil((lang === "hi" ? q.hi : q.en).length / 70))} value={lang === "hi" ? q.hi : q.en} onChange={(e) => setQ(i, lang === "hi" ? { hi: e.target.value } : { en: e.target.value })} />
              <div className="meta">{SLOT_META[q.slot].title} · {q.reason}</div>
            </div>
            <div className="updown"><button onClick={() => move(i, -1)} aria-label="Move up">▲</button><button onClick={() => move(i, 1)} aria-label="Move down">▼</button></div>
          </div>
        );
      })}
    </>
  );
}

function ReplyTab({ reply, setReply, onApply, changes, sample, replies }: {
  reply: string; setReply: (s: string) => void; onApply: () => void; sample?: string; replies: number;
  changes: { list: ReplyChange[]; before: number; after: number; vague: Item[] } | null;
}) {
  return (
    <>
      <div className="note" style={{ marginBottom: 10 }}>When the client answers, paste their reply here. BriefReady reads it the same way, verifies every quote against the reply, and upgrades open decisions from <i>To be confirmed</i> to Confirmed.</div>
      <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Paste the client's reply…" style={{ width: "100%", minHeight: 110, border: "1.5px solid var(--line)", borderRadius: 12, padding: 12, background: "var(--soft)" }} />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn primary" onClick={onApply}>Update brief from reply</button>
        {sample && <button className="btn sm" onClick={() => setReply(sample)}>Use a sample reply</button>}
        {replies > 0 && <span className="hint">{replies} repl{replies === 1 ? "y" : "ies"} applied</span>}
      </div>
      {changes && (
        <div style={{ marginTop: 16 }}>
          <h4 style={{ fontSize: 14, marginBottom: 6 }}>What changed · readiness {changes.before}% → <span style={{ color: "var(--cg)" }}>{changes.after}%</span></h4>
          {changes.list.length === 0 && <div className="hint">No open decisions were answered in this reply.</div>}
          {changes.list.map((c, i) => (
            <div className="change" key={i}>
              <b>{c.title}</b>
              <span className="arrow">{c.before === c.after ? <span className="tag V">Added</span> : <><span className={`tag ${STATUS_TAG[c.before].cls}`}>{STATUS_TAG[c.before].text}</span>→<span className={`tag ${STATUS_TAG[c.after].cls}`}>{STATUS_TAG[c.after].text}</span></>}</span>
              <span>{c.value}{c.quote && <span className="hint"> · “{c.quote.text}”</span>}</span>
            </div>
          ))}
          {changes.vague.length > 0 && <div className="note" style={{ marginTop: 10 }}>New vague wording in the reply: {changes.vague.map((v) => `"${v.term}"`).join(", ")}. These stay Unclear.</div>}
        </div>
      )}
    </>
  );
}

function ExportTab({ a, lang, onToast }: { a: Analysis; lang: Lang; onToast: (s: string) => void }) {
  const md = briefMarkdown(a, lang);
  const download = () => {
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a"); el.href = url; el.download = "project-brief.md"; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn primary sm" onClick={async () => onToast((await copy(md)) ? "Full brief copied (Markdown)" : "Copy failed")}>Copy full brief</button>
        <button className="btn sm" onClick={async () => onToast((await copy(questionsText(a.questions, lang, "whatsapp"))) ? "Questions copied" : "Copy failed")}>Copy questions only</button>
        <button className="btn sm" onClick={download}>Download .md</button>
        <button className="btn sm" onClick={() => window.print()}>Print / save as PDF</button>
        <button className="btn sm" onClick={async () => onToast((await copy(JSON.stringify(a, null, 2))) ? "JSON copied" : "Copy failed")}>Copy JSON</button>
      </div>
      <pre className="preview" style={{ maxHeight: 460 }}>{md}</pre>
    </>
  );
}
