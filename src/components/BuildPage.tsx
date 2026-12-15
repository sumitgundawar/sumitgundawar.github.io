import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { Masthead, PageHeader, SiteFooter } from "./primitives";
import { NewsletterPrompt } from "./NewsletterPrompt";
import { PlanMap } from "./PlanMap";
import { trackClick, usePageDwell, usePageMeta } from "@/lib/hooks";
import { readDescriptionRemotely } from "@/lib/api";
import { grounded, merge, readDescription } from "@/data/buildParse";
import {
  PRICES_CHECKED,
  decode,
  encode,
  fieldById,
  fields,
  labelOf,
  money,
  plan,
  toMarkdown,
  worthAsking,
  type Answers,
  type Component,
  type Plan,
} from "@/data/build";

const EXAMPLES: { name: string; text: string }[] = [
  {
    name: "A bakery taking orders",
    text: "I run a bakery. I want a website where local customers order cakes for collection, pay online and upload a photo of the design they want. About 800 people visit a month. My nephew will build it and I care about the cost.",
  },
  {
    name: "A clinic with video calls",
    text: "Patients book video consultations with clinicians, message them and see their test results. Clinicians, admins and patients need different permissions. We expect 5,000 patients in the first year on a monthly subscription. An AI assistant drafts visit summaries. We have three engineers.",
  },
  {
    name: "Sensors with live dashboards",
    text: "20,000 devices each send a reading every 10 seconds, and operators watch live dashboards and get alerts. It must not go down. We have a platform team.",
  },
  {
    name: "A personal blog",
    text: "A personal blog. No accounts, no comments, no payments. Around 2,000 readers a month and it is just me.",
  },
];

interface Memory {
  text: string;
  read: Answers;
  quotes: Record<string, string>;
  unclear: string[];
  chose: string[];
}

const EMPTY: Memory = { text: "", read: {}, quotes: {}, unclear: [], chose: [] };
const STORE = "sg-build-v2";

function recall(): Memory {
  try {
    const m = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as Memory | null;
    return m && typeof m.text === "string" ? { ...EMPTY, ...m } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function keep(m: Memory) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(m));
  } catch {
    return;
  }
}

function difference(before: Plan, after: Plan): { text: string; count: number } {
  const was = new Map(before.components.map((c) => [c.id, c]));
  const is = new Map(after.components.map((c) => [c.id, c]));
  const added = after.components.filter((c) => !was.has(c.id)).map((c) => c.name.toLowerCase());
  const removed = before.components.filter((c) => !is.has(c.id)).map((c) => c.name.toLowerCase());
  const changed = after.components.filter((c) => was.has(c.id) && was.get(c.id)?.pick !== c.pick).map((c) => c.name.toLowerCase());
  const part = (verb: string, xs: string[]) => (xs.length ? `${verb} ${xs.slice(0, 4).join(", ")}${xs.length > 4 ? ` and ${xs.length - 4} more` : ""}` : "");
  const bits = [part("added", added), part("removed", removed), part("changed", changed)].filter(Boolean);
  const cost = money(before.cost) === money(after.cost) ? "" : `Now ${money(after.cost)} a month.`;
  const body = bits.length ? bits.join("; ") : "no parts changed";
  return { text: `${body.charAt(0).toUpperCase()}${body.slice(1)}. ${cost}`.trim(), count: added.length + removed.length + changed.length };
}

function Part({ c, known, swap, onSwap }: { c: Component; known: (f: string) => string; swap?: number; onSwap: (i?: number) => void }) {
  return (
    <article id={`part-${c.id}`} className="bp-part" tabIndex={-1}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-16 gap-y-4">
        <h3 className="text-t1 font-medium text-text-hi">
          {c.name}: {c.pick}
        </h3>
        <span className="text-t3 tnum text-text-mid">{money(c.cost)} a month</span>
      </div>
      <p className="text-t2 text-text-mid mt-12 measure-wide">{c.why}</p>
      <p className="text-t3 text-text-mid mt-12 measure-wide">{c.run}</p>
      <div className="bp-because mt-12">
        <span>Here because of:</span>
        {c.because.map((f) => (
          <span key={f} className="text-text-mid">
            {`${fieldById.get(f)?.name}: ${known(f)}`}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-x-24">
        {c.alternatives.length > 0 && (
          <details className="bp-more" open={swap !== undefined || undefined}>
            <summary>{c.alternatives.length === 1 ? "One other option" : `${c.alternatives.length} other options`}</summary>
            <div className="mt-4">
              {c.alternatives.map((x, i) => (
                <div key={x.name} className="bp-swap">
                  <div>
                    <p className="text-t3 text-text-hi">{x.name}</p>
                    <p className="text-t3 text-text-mid">{x.when}</p>
                  </div>
                  <button type="button" className="bp-btn" aria-pressed={swap === i} onClick={() => onSwap(swap === i ? undefined : i)}>
                    {swap === i ? "Use the suggestion" : "Use this"}
                  </button>
                </div>
              ))}
            </div>
          </details>
        )}
        {c.learn && (
          <Link to={`/learn/${c.learn}`} className="inline-flex items-center min-h-[44px] text-t3 text-text-mid link-underline">
            How this works
          </Link>
        )}
      </div>
    </article>
  );
}

export function BuildPage() {
  usePageDwell("/build");
  usePageMeta("Build a system", "Describe what you want to build in your own words and get an architecture, a monthly cost, and the reason for every part of it.");

  const [params, setParams] = useSearchParams();
  const code = params.get("a");
  const started = code !== null;
  const { known, swaps } = useMemo(() => decode(code), [code]);
  const p = useMemo(() => plan(known, swaps), [known, swaps]);
  const asks = useMemo(() => (started ? worthAsking(known, 3) : []), [started, known]);

  const [memory, setMemory] = useState<Memory>(recall);
  const [draft, setDraft] = useState(memory.text);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState("");
  const [bar, setBar] = useState("");
  const [copied, setCopied] = useState(false);
  const [wide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1100px)").matches);
  const top = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const run = useRef(0);
  const arriving = useRef(false);

  const broken = started && Object.keys(known).length === 0 && code !== "";

  useEffect(() => {
    if (!bar) return;
    const id = window.setTimeout(() => setBar(""), 12_000);
    return () => window.clearTimeout(id);
  }, [bar]);

  const go = useCallback(
    (next: Answers, nextSwaps: Record<string, number> = {}) => {
      setParams({ a: encode(next, nextSwaps) }, { preventScrollReset: true });
    },
    [setParams],
  );

  useEffect(() => {
    if (!started || !arriving.current) return;
    arriving.current = false;
    window.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, [started, code]);

  const begin = (next: Answers, m: Memory) => {
    setMemory(m);
    keep(m);
    setBar("");
    arriving.current = true;
    go(next);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (text.length < 10) {
      setProblem("Write a sentence or two about what it does and who uses it, or pick the closest match below.");
      box.current?.focus();
      return;
    }
    setProblem("");
    setReading(true);
    const mine = ++run.current;
    const local = readDescription(text);
    const remote = grounded(text, await readDescriptionRemotely(text));
    if (mine !== run.current) return;
    setReading(false);
    const r = merge(local, remote);
    if (!Object.keys(r.answers).length) {
      setProblem("I could not tell what this is from that. Say what it does and who uses it, for example: a website where customers book appointments and pay online.");
      box.current?.focus();
      return;
    }
    trackClick("build_describe", { target: r.answers.kind ?? "unclear" });
    begin(r.answers, { text, read: r.answers, quotes: r.quotes, unclear: r.unclear, chose: [] });
  };

  const set = (field: string, option: string) => {
    const next = { ...known, [field]: option };
    const after = plan(next, swaps);
    setBar(`${fieldById.get(field)?.name}: ${labelOf(field, option).toLowerCase()}. ${difference(p, after).text}`);
    trackClick("build_answer", { target: `${field}:${option}` });
    const m = { ...memory, unclear: memory.unclear.filter((x) => x !== field), chose: [...memory.chose.filter((x) => x !== field), field] };
    setMemory(m);
    keep(m);
    go(next, swaps);
  };

  const swap = (id: string, i?: number) => {
    const next = { ...swaps };
    if (i === undefined) delete next[id];
    else next[id] = i;
    const after = plan(known, next);
    setBar(`${after.components.find((c) => c.id === id)?.name}: ${after.components.find((c) => c.id === id)?.pick}. ${money(p.cost) === money(after.cost) ? "The cost is about the same." : `Now ${money(after.cost)} a month.`}`);
    trackClick("build_swap", { target: id });
    go(known, next);
  };

  const open = (id: string) => {
    const el = document.getElementById(`part-${id}`);
    el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    el?.focus({ preventScroll: true });
  };

  const describeAgain = () => {
    setDraft(memory.text);
    setBar("");
    setParams({});
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      box.current?.focus();
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
      trackClick("build_share", {});
    } catch {
      setBar("This browser would not let me copy. The link is in the address bar.");
    }
  };

  const download = () => {
    const described = Object.keys(memory.read).length > 0 ? memory.text : "";
    const url = URL.createObjectURL(new Blob([toMarkdown(p, described, window.location.href)], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "architecture-plan.md";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    trackClick("build_download", {});
  };

  const assumed = fields.filter((f) => !(f.id in known));
  const guessing = Object.keys(known).length <= 3;
  const bills = p.components.filter((c) => c.cost[1] > 0).sort((x, y) => y.cost[1] - x.cost[1]);
  const unclear = memory.unclear.filter((f) => f in known && known[f] === memory.read[f]);
  const ask = unclear[0] ?? asks[0]?.field;
  const askField = ask ? fieldById.get(ask) : undefined;
  const label = (f: string) => labelOf(f, p.answers[f]);

  return (
    <>
      <Masthead />
      <main id="content" className="min-h-[100dvh]">
        <div className="shell pb-96">
          {!started || broken ? (
            <>
              <PageHeader
                title="Build a system"
                standfirst="Say what you want to make, in your own words. You get the parts it needs, what they cost each month, and the reason for each one. You can change anything."
              />
              {broken && (
                <p className="bp-note text-t3 text-text-mid mb-24" role="status">
                  That link did not contain a plan I could read, so this is a fresh start.
                </p>
              )}
              <form onSubmit={(e) => void submit(e)} className="max-w-[760px]">
                <label htmlFor="bp-describe" className="block text-t1 font-medium text-text-hi mb-12">
                  What do you want to build?
                </label>
                <textarea
                  id="bp-describe"
                  ref={box}
                  className="bp-text"
                  value={draft}
                  maxLength={1500}
                  disabled={reading}
                  aria-describedby="bp-hint"
                  aria-invalid={problem ? true : undefined}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
                  }}
                  placeholder="A website where people book a table, pay a deposit and get a reminder. Maybe 2,000 customers a month. Two of us are building it."
                />
                <p id="bp-hint" className="text-t3 text-text-lo mt-12">
                  It helps to mention who uses it, roughly how many, whether they pay, and who is building it. An AI model reads this once to fill in the form. It is not stored, but leave out names and private details.
                </p>
                {problem && (
                  <p className="text-t3 mt-12" style={{ color: "var(--warn)" }} role="alert">
                    {problem}
                  </p>
                )}
                <div className="mt-16 flex flex-wrap items-center gap-16">
                  <button type="submit" className="bp-btn" data-main="" disabled={reading}>
                    {reading ? "Reading it" : "Make my plan"}
                  </button>
                  {reading && (
                    <span className="text-t3 text-text-mid" role="status">
                      A few seconds. If the model is slow I carry on without it.
                    </span>
                  )}
                </div>
              </form>

              <h2 className="text-t1 font-medium text-text-hi mt-48 mb-12">Or start from an example</h2>
              <div className="flex flex-wrap gap-8">
                {EXAMPLES.map((x) => (
                  <button
                    key={x.name}
                    type="button"
                    className="bp-btn"
                    disabled={reading}
                    onClick={() => {
                      setDraft(x.text);
                      setProblem("");
                      box.current?.focus();
                      box.current?.scrollIntoView({ block: "center" });
                    }}
                  >
                    {x.name}
                  </button>
                ))}
              </div>

              <h2 className="text-t1 font-medium text-text-hi mt-48 mb-12">Or pick the closest match</h2>
              <div className="bp-choices">
                {fieldById.get("kind")?.options.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="bp-choice"
                    disabled={reading}
                    onClick={() => {
                      trackClick("build_pick", { target: o.id });
                      begin({ kind: o.id }, { ...EMPTY, chose: ["kind"] });
                    }}
                  >
                    {o.label}
                    {o.hint && <small>{o.hint}</small>}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="bp-head pt-32 md:pt-48 pb-40">
                <div className="min-w-0">
                <h1 ref={top} tabIndex={-1} className="pagetitle display outline-none" data-display>
                  Your plan
                </h1>
                <p className="text-t1 text-text-hi mt-24">{p.headline}</p>
                {p.buy && (
                  <p className="text-t2 text-text-mid mt-16 measure-wide">
                    <span className="text-text-hi">Try {p.buy.name} first.</span> {p.buy.why}
                  </p>
                )}
                {guessing && (
                  <p className="bp-note text-t2 text-text-mid mt-24 max-w-[760px]" data-warn="">
                    <span className="text-text-hi">Most of this is a guess.</span> I know {Object.keys(known).length} of {fields.length} things about it, so treat the plan and the cost as a rough sketch. Answering the question below will help more than anything else.
                  </p>
                )}
                </div>
                <div className="min-w-0">
                <p className="text-t1 tnum text-text-hi">{money(p.cost)} a month{guessing ? ", if my guesses are right" : " to run"}</p>
                <p className="text-t3 text-text-mid mt-4">
                  An estimate in US dollars, which is how most of these companies charge. In pounds it is a little less. Prices checked {PRICES_CHECKED}.
                  {p.usage.length > 0 && ` On top of that: ${p.usage.join("; ")}.`}
                </p>
                {bills.length > 1 && (
                  <details className="bp-more max-w-[560px]">
                    <summary>Where that money goes</summary>
                    <dl className="mt-4">
                      {bills.map((c) => (
                        <div key={c.id} className="flex justify-between gap-16 py-8 border-t border-rule-2 text-t3">
                          <dt className="text-text-mid">
                            {c.name}, {c.pickShort ?? c.pick}
                          </dt>
                          <dd className="tnum text-text-hi shrink-0">{money(c.cost)}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="text-t3 text-text-mid mt-8">Expect to start near the low end. The high end is what it costs once free plans run out and it is busy. Building it costs far more than running it.</p>
                  </details>
                )}
                <div className="mt-24 flex flex-wrap gap-8">
                  <button type="button" className="bp-btn" onClick={describeAgain}>
                    {memory.text ? "Edit my description" : "Start again"}
                  </button>
                  <button type="button" className="bp-btn" onClick={() => void copy()}>
                    {copied ? "Link copied" : "Copy link"}
                  </button>
                  <button type="button" className="bp-btn" onClick={download}>
                    Download the plan
                  </button>
                </div>
                </div>
              </div>

              <div className="bp-layout">
                <aside className="bp-side" aria-label="What the plan is based on">
                  <details className="bp-brief" open={wide || undefined}>
                    <summary>
                      <span className="text-t2 font-medium text-text-hi">What this is based on</span>
                      <span className="text-t3 text-text-mid shrink-0">{assumed.length ? `${assumed.length} assumed` : "All set"}</span>
                    </summary>
                    <div className="bp-fields">
                      {fields.map((f) => {
                        const isKnown = f.id in known;
                        const quote = isKnown && memory.read[f.id] === known[f.id] ? memory.quotes[f.id] : undefined;
                        return (
                          <div key={f.id} className="bp-field">
                            <label htmlFor={`bp-${f.id}`}>{f.name}</label>
                            <select
                              id={`bp-${f.id}`}
                              className="bp-select"
                              value={p.answers[f.id]}
                              data-assumed={isKnown ? undefined : ""}
                              onChange={(e) => set(f.id, e.target.value)}
                            >
                              {f.options.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                            <p className="bp-from" data-said={isKnown ? "" : undefined}>
                              {quote ? `You wrote: "${quote}"` : isKnown ? (memory.chose.includes(f.id) ? "You chose this" : "Set in this link") : "My assumption"}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                </aside>

                <div className="min-w-0">
                  {askField && (
                    <section className="bp-note mb-24" aria-labelledby="bp-ask">
                      <h2 id="bp-ask" className="text-t1 font-medium text-text-hi">
                        {askField.prompt}
                      </h2>
                      <p className="text-t3 text-text-mid mt-4">
                        {unclear.includes(askField.id)
                          ? `I read this as "${label(askField.id).toLowerCase()}" and was not certain. Please confirm it.`
                          : `I assumed "${label(askField.id).toLowerCase()}". This answer could change up to ${asks[0]?.changes} ${asks[0]?.changes === 1 ? "part" : "parts"} of the plan.`}
                        {askField.help ? ` ${askField.help}` : ""}
                      </p>
                      <div className="bp-choices mt-16">
                        {askField.options.map((o) => (
                          <button key={o.id} type="button" className="bp-choice" onClick={() => set(askField.id, o.id)}>
                            {o.label}
                            {o.hint && <small>{o.hint}</small>}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {p.conflicts.length > 0 && (
                    <section className="bp-note mb-24" data-warn="">
                      <h2 className="text-t1 font-medium text-text-hi">{p.conflicts.length === 1 ? "One thing to check" : "Things to check"}</h2>
                      <ul className="mt-12 grid gap-12">
                        {p.conflicts.map((x) => (
                          <li key={x.text} className="text-t2 text-text-mid">
                            {x.text}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <section aria-labelledby="bp-map-h">
                    <h2 id="bp-map-h" className="text-t1 font-medium text-text-hi mt-32">
                      How it fits together
                    </h2>
                    <p className="text-t3 text-text-mid mt-4">Choose a part to jump to the reason for it.</p>
                    <div className="mt-16">
                      <PlanMap components={p.components} swaps={swaps} onOpen={open} />
                    </div>
                  </section>

                  <section aria-labelledby="bp-parts-h" className="mt-48">
                    <h2 id="bp-parts-h" className="text-t1 font-medium text-text-hi mb-16">
                      Every part, and why
                    </h2>
                    {p.components.map((c) => (
                      <Part key={c.id} c={c} known={label} swap={swaps[c.id]} onSwap={(i) => swap(c.id, i)} />
                    ))}
                  </section>

                  {p.duties.length > 0 && (
                    <section className="mt-48">
                      <h2 className="text-t1 font-medium text-text-hi">Rules that apply to you</h2>
                      <ul className="mt-16 grid gap-16">
                        {p.duties.map((d) => (
                          <li key={d.text} className="text-t2 text-text-mid measure-wide">
                            {d.text}
                            {d.url && (
                              <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex w-fit items-center min-h-[44px] text-t3 text-text-hi link-underline">
                                Read it at {d.source}
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                      <p className="text-t3 text-text-lo mt-12">Written for the UK. If you are elsewhere, use your own regulator and choose a region near your users. A starting point and not legal advice.</p>
                    </section>
                  )}

                  <section className="mt-48">
                    <h2 className="text-t1 font-medium text-text-hi">Build it in this order</h2>
                    <ol className="mt-16 grid gap-12 list-decimal pl-24">
                      {p.steps.map((s) => (
                        <li key={s} className="text-t2 text-text-mid pl-4 measure-wide">
                          {s}
                        </li>
                      ))}
                    </ol>
                  </section>

                  <section className="mt-48">
                    <h2 className="text-t1 font-medium text-text-hi">Left out on purpose</h2>
                    <ul className="mt-16 grid gap-12">
                      {p.later.map((l) => (
                        <li key={l.name} className="text-t2 text-text-mid measure-wide">
                          <span className="text-text-hi">{l.name}.</span> Wait until {l.when}.
                        </li>
                      ))}
                    </ul>
                  </section>

                  <NewsletterPrompt
                    context="build"
                    line="If this was useful, I write about the decisions behind architectures like this one: what broke in production and what the fix cost. Sent when there is something worth sending."
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </main>
      {bar &&
        createPortal(
          <div className="bp-bar" role="status">
            <p>{bar}</p>
            <button type="button" onClick={() => setBar("")}>
              Close
            </button>
          </div>,
          document.body,
        )}
      <SiteFooter />
    </>
  );
}
