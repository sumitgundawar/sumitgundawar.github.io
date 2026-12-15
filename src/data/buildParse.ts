import { isValid, type Answers } from "./buildFields";

export interface Finding {
  option: string;
  quote: string;
  doubt?: boolean;
}

export type Findings = Record<string, Finding>;

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
};

const CURLY = new RegExp(`[${String.fromCharCode(8216, 8217)}]`, "g");

const NUM = "(\\d[\\d,]*(?:\\.\\d+)?|" + Object.keys(WORDS).join("|") + ")\\s*(k|m|thousand|million|hundred)?\\b";

function amount(raw: string, unit?: string): number {
  const n = WORDS[raw] ?? Number(raw.replace(/,/g, ""));
  const mult = unit === "k" || unit === "thousand" ? 1e3 : unit === "m" || unit === "million" ? 1e6 : unit === "hundred" ? 100 : 1;
  return n * mult;
}

const NEGATION = /\b(no|not|non|without|never|don'?t|doesn'?t|won'?t|isn'?t|aren'?t|zero|nor)\b(?!\s+(only|sure|just))/;
const UNSURE = /\b(not sure|unsure|maybe|might|possibly|no idea|don'?t know)\b/;

const RULES: Record<string, [string, RegExp][]> = {
  accounts: [
    ["sso", /\b(sso|single sign[- ]?on|okta|entra|active directory|azure ad|google workspace|(microsoft|google|office 365|teams) (work )?(accounts?|log-?ins?)|(log|sign) ?in with (their |our )?(microsoft|google workspace|office)|company log-?ins?|work (accounts?|log-?ins?)|corporate log-?ins?)\b/],
    ["teams", /\b(roles?|permissions?|admins?|teams? (accounts?|members?|workspaces?)|different access|workspaces?|clinicians? and|doctors? and patients?|teachers? and|managers? and)\b/],
    ["simple", /\b(log ?-?ins?|log in|logs? in|sign ?-?in|sign up|accounts?|profiles?|members? area|register)\b/],
  ],
  payments: [
    ["split", /\b(commission|payouts?|pay (the )?(sellers?|hosts?|tutors?|drivers?|freelancers?|vendors?)|sellers? (get|are) paid|split payments?|take a cut|take a percentage)\b/],
    ["subs", /\b(subscriptions?|monthly (fee|plan|payment|price)|memberships?|recurring (payments?|billing)|paid plans?|per seat|per month plan)\b/],
    ["oneoff", /\b(pay(ing|s)? (online|by card|upfront|on the site|in the app)|take payments?|card payments?|payments?|check ?out|donations?|donate|sell(ing|s)?|buy(ing|s)?|purchases?|deposits?|tickets?)\b/],
  ],
  media: [
    ["video", /\b(upload(ed|ing|s)? (their |a |short )?videos?|video (uploads?|courses?|lessons?|library|streaming|clips?)|videos|podcasts?|recordings?|stream(ing)? (video|music|audio)|audio files?)\b/],
    ["images", /\b(photos?|images?|pictures?|pdfs?|documents?|files?|attachments?|upload(s|ed|ing)?|gallery|galleries|scanned (documents?|copies)|receipts?|cvs?)\b/],
  ],
  realtime: [
    ["collab", /\b(chat(ting)?|messag(e|es|ing)|collaborat(e|es|ion|ive)|edit(ing)? together|same time|whiteboard|multiplayer|shared editing|co-?edit)\b/],
    ["notify", /\b(notifications?|notify|alerts?|live (auctions?|bidding|events?|dashboards?|updates?|figures?|scores?|tracking|map|stock|status|location)|real[- ]?time|track (their |the )?(order|driver|delivery)|watch live|auctions?|bidders?|bidding)\b/],
  ],
  calls: [["yes", /\b(video (calls?|consultations?|appointments?|chats?|meetings?|conferenc\w*)|voice calls?|telehealth|telemedicine|live (lessons?|classes|video|tutoring)|webrtc|calls? with (a |their )?(doctor|clinician|tutor|coach))\b/]],
  search: [
    ["fulltext", /\b(full[- ]?text|search (through|across|over|inside|for|the|our|all|engine|box|bar)|searchable|search)\b/],
    ["filters", /\b(filters?|sort(ing|ed)? by|browse|categories|facets?)\b/],
  ],
  peaks: [["burst", /\b(all at once|at the same (moment|time|second)|same moment|(ticket|tickets) (release|drop|go on sale)|goes? on sale|flash sale|live event|results day|rush(es)?|spikes?|surges?|one hour (a|per|every) month|on the night|during the (show|match|event|auction)|everyone arrives)\b/]],
  offline: [["yes", /\b(offline|poor (wi-?fi|signal|connection|reception|internet)|bad (wi-?fi|signal|connection)|no (signal|internet|wi-?fi|reception|connection)|patchy|without (a |an )?(signal|internet|connection)|wi-?fi (is|drops))\b/]],
  ai: [
    ["knowledge", /\b(rag|answers? (questions? )?(from|about|using|based on) (our|my|the|their|your|company|internal) (own )?\w*|chat ?bot (over|for|on|trained)|ask questions? (about|of|across)|knowledge base|trained on (our|my)|semantic search)\b/],
    ["assist", /\b(ai|a\.i\.|llms?|gpt|chatgpt|openai|claude|gemini|machine learning|summari[sz]e[sd]?|summaries|generate[sd]? (text|images?|reports?|copy)|transcri(be|ption)|chat ?bots?|recommendation engine|copilot)\b/],
  ],
  compliance: [
    ["health", /\b(health ?care|health data|medical|patients?|clinic(al|ians?|s)?|nhs|hipaa|doctors?|gp surgery|hospitals?|therap(y|ists?)|diagnos\w+|prescriptions?|mental health)\b/],
    ["regulated", /\b(fca|pci|bank(ing|s)?|fintech|insurance|lending|loans?|investments?|trading|government|council|public sector|tax records?|anti-money|kyc|soc ?2|iso ?27001|regulated)\b/],
    ["gdpr", /\b(gdpr|personal data|customer (data|details|records)|eu users?|european users?|email addresses)\b/],
  ],
  platform: [["mobile", /\b(mobile app|phone app|ios|android|app store|play store|react native|flutter|native app|iphone app)\b/]],
  team: [
    ["team", /\b(devops|platform team|infrastructure team|sre|large team|ops team|engineering team)\b/],
    ["solo", /\b(just me|only me|myself|on my own|by my ?self|solo|my (nephew|niece|son|daughter|friend|brother|sister|husband|wife)|first (project|app|website)|new to (this|coding|programming)|not technical|non-?technical|beginner|student project|one developer|i am a student|i'?m a student|spare time|side project|hobby)\b/],
    ["small", /\b(small team|few (engineers?|developers?)|couple of (engineers?|developers?)|small startup)\b/],
  ],
  budget: [
    ["free", /\b(cheap(ly|est)?|low[- ]?(budget|cost)|tight budget|no budget|small budget|shoestring|save money|care about (money|cost)|as little as possible|free tier|for free|almost nothing|minimal cost|keep (the )?costs? (low|down)|afford)\b/],
    ["perf", /\b(low latency|high availability|highly available|must (not go|never go|stay|always be) (down|up)|cannot go down|can'?t go down|mission critical|99\.9+%?|uptime|never (be |go )?down|no downtime|downtime|outages?|reliab(le|ility)|always available|performance (is )?(critical|matters)|very fast|zero downtime)\b/],
  ],
};

const KIND: [string, RegExp][] = [
  ["telemetry", /\b(sensors?|iot|telemetry|devices? (send|report|each)|gps (data|tracking|pings?)|meter readings?|smart meters?|event stream|clickstream|log (analytics|aggregation)|metrics platform|time[- ]?series|fleet tracking)\b/g],
  ["marketplace", /\b(marketplace|auctions?|bidders?|book(ing|ings)?|appointments?|reserv(e|ations?)|hosts? and guests?|buyers? and sellers?|freelancers?|match(es|ing)? \w+ (with|to)|tutors? (and|with)|airbnb|uber for|two[- ]?sided|hire|consultations?|ride[- ]?sharing|find a \w+)\b/g],
  ["commerce", /\b(shop|e-?commerce|online store|store|products|basket|cart|orders?|catalogue|catalog|sell(ing|s)?|bakery|cakes?|merch(andise)?|stockists?|delivery)\b/g],
  ["internal", /\b(internal|back ?office|our (staff|employees|warehouse|team)|staff|employees|warehouse|intranet|operations team|for (our|my) company|inventory|stock (tool|control|system)|timesheets?)\b/g],
  ["social", /\b(social|community|feeds?|followers?|follow each other|posts? and comments?|forum|profiles?|likes?|dating|friends)\b/g],
  ["api", /\b(public api|rest api|graphql api|an api|api (for|that|product|only)|sdk|webhooks? (for|to) (customers?|developers?)|developers? (call|integrate)|headless service)\b/g],
  ["content", /\b(blog|portfolio|marketing site|landing page|brochure|documentation|docs site|news site|magazine|personal (site|website)|company website|articles?|information site|restaurant website)\b/g],
  ["saas", /\b(saas|dashboards?|platform|web ?app|learning|courses?|lms|project management|crm|tool for|software for|productivity|invoic\w+|analytics|tracker|planner|quiz(zes)?|students?|app)\b/g],
];

function leading(clause: string, at: number): string {
  const parts = clause.slice(0, at).split(/[,;:]/);
  let i = parts.length - 1;
  let before = parts[i];
  if (/\b(or|nor)\b/.test(clause))
    while (i > 0 && parts[i].trim().split(/\s+/).filter(Boolean).length <= 2 && !NEGATION.test(before)) {
      i -= 1;
      before = `${parts[i]} ${before}`;
    }
  return before.slice(-48);
}

function clauses(text: string): string[] {
  return text
    .split(/(?<=[.!?;\n])\s+|\n+|,\s+(?=(?:but|and|with|no|without|they|we|it|i)\b)|\s+(?=but\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

function snippet(clause: string, at: number, length: number): string {
  if (clause.length <= 90) return clause.replace(/[.,;]+$/, "");
  const start = clause.lastIndexOf(" ", Math.max(0, at - 30));
  const endAt = clause.indexOf(" ", Math.min(clause.length, at + length + 30));
  return clause.slice(start < 0 ? 0 : start, endAt < 0 ? clause.length : endAt).trim().replace(/[.,;]+$/, "");
}

const PEOPLE = "users?|visitors?|visits?|people|customers?|patients?|members?|students?|readers?|staff|employees|subscribers?|learners?|players?|shoppers?|guests?|clients|teachers?|workers|drivers?|page ?views|downloads|actives?|mau|dau|buyers?|sellers?|tenants?|donors?|fans|listeners|viewers|attendees|residents?|pupils?|volunteers?";

function readScale(lower: string, original: string): Finding | null {
  const re = new RegExp(`${NUM}\\s*\\+?\\s*(?:(?:[a-z-]+\\s+){0,3}?)(${PEOPLE})\\b([^.,;\\n]{0,30})`, "g");
  let best: { n: number; quote: string } | null = null;
  for (const m of lower.matchAll(re)) {
    let n = amount(m[1], m[2]);
    const around = m[0];
    if (/\b(a|per|each|every) day\b|\bdaily\b|\bdau\b/.test(around)) n *= /visit|view/.test(m[3]) ? 30 : 4;
    if (/\b(a|per|each|every) week\b|\bweekly\b/.test(around)) n *= /visit|view/.test(m[3]) ? 4 : 2;
    if (!best || n > best.n) best = { n, quote: original.slice(m.index, (m.index ?? 0) + m[0].length - m[4].length + (m[4].match(/^.*?\b(?:day|week|month|year)\b/)?.[0].length ?? 0)).trim() };
  }
  if (!best) {
    const calls = lower.match(new RegExp(`${NUM}\\s*(?:api\\s+)?(?:requests?|calls)\\s+(?:a|per|each|every)\\s+day`));
    if (calls) best = { n: amount(calls[1], calls[2]) / 2, quote: original.slice(calls.index, (calls.index ?? 0) + calls[0].length) };
  }
  if (!best) return null;
  const option = best.n < 10_000 ? "tiny" : best.n < 100_000 ? "small" : best.n < 1_000_000 ? "medium" : "large";
  return { option, quote: best.quote };
}

function readIngest(lower: string, original: string): Finding | null {
  const direct = new RegExp(`${NUM}\\s*(?:[a-z-]+\\s+){0,2}?(?:per|a|each|every)\\s+(second|minute|hour)\\b`, "g");
  for (const m of lower.matchAll(direct)) {
    if (!/\b(readings?|events?|messages?|requests?|points?|pings?|records?|logs?|rows?|samples?|writes?)\b/.test(m[0])) continue;
    const per = m[3] === "second" ? 1 : m[3] === "minute" ? 60 : 3600;
    return { option: amount(m[1], m[2]) / per > 100 ? "heavy" : "steady", quote: original.slice(m.index, (m.index ?? 0) + m[0].length) };
  }
  const devices = lower.match(new RegExp(`${NUM}\\s*(?:[a-z-]+\\s+){0,2}?(devices?|sensors?|vehicles?|trackers?|meters?|machines?|vans?|trucks?|lorries|cameras?)`));
  const every = lower.match(new RegExp(`every\\s+(?:${NUM}\\s*)?(second|minute|hour|day)s?`));
  if (devices && every) {
    const count = amount(devices[1], devices[2]);
    const gap = (every[1] ? amount(every[1], every[2]) : 1) * ({ second: 1, minute: 60, hour: 3600, day: 86400 }[every[3] as "second"] ?? 1);
    const at = devices.index ?? 0;
    const end = Math.max(at + devices[0].length, (every.index ?? 0) + every[0].length);
    return { option: count / gap > 100 ? "heavy" : "steady", quote: original.slice(Math.min(at, every.index ?? at), end) };
  }
  const vague = lower.match(/\b(sensors?|iot|telemetry|gps (data|tracking|pings?)|clickstream|meter readings?|smart meters?|event stream)\b/);
  return vague ? { option: "steady", quote: original.slice(vague.index, (vague.index ?? 0) + vague[0].length) } : null;
}

function readTeam(lower: string, original: string): Finding | null {
  const m = lower.match(new RegExp(`${NUM}\\s+(?:[a-z-]+\\s+){0,2}?(engineers?|developers?|devs|programmers?)\\b`));
  if (!m) return null;
  const n = amount(m[1], m[2]);
  return { option: n <= 1 ? "solo" : n < 8 ? "small" : "team", quote: original.slice(m.index, (m.index ?? 0) + m[0].length) };
}

export function readDescription(input: string): Findings {
  const original = input.replace(CURLY, "'").replace(/\s+/g, (w) => (w.includes("\n") ? "\n" : " ")).trim();
  const lower = original.toLowerCase();
  const out: Findings = {};
  if (!lower) return out;

  const parts = clauses(original);

  const scores = new Map<string, { n: number; quote: string }>();
  for (const clause of parts) {
    const c = clause.toLowerCase();
    for (const [id, re] of KIND) {
      for (const m of c.matchAll(re)) {
        if (NEGATION.test(c.slice(Math.max(0, m.index - 24), m.index))) continue;
        const seen = scores.get(id);
        const weight = id === "saas" ? 0.6 : /^(marketplace|e-?commerce|internal|blog|portfolio|iot|sensors?|saas|shop|online store|social)$/.test(m[0]) ? 2.5 : 1;
        scores.set(id, { n: (seen?.n ?? 0) + weight, quote: seen?.quote ?? snippet(clause, m.index, m[0].length) });
      }
    }
  }
  let top: string | null = null;
  for (const [id] of KIND) {
    const s = scores.get(id);
    if (s && (!top || s.n > (scores.get(top)?.n ?? 0))) top = id;
  }
  if (top) out.kind = { option: top, quote: scores.get(top)?.quote ?? "" };

  for (const [field, rules] of Object.entries(RULES)) {
    let denied: Finding | null = null;
    for (const [option, re] of rules) {
      if (out[field]) break;
      for (const clause of parts) {
        const c = clause.toLowerCase();
        for (const m of c.matchAll(new RegExp(re.source, "g"))) {
          const before = leading(c, m.index);
          const quote = snippet(clause, m.index, m[0].length);
          if (UNSURE.test(before)) continue;
          if (field === "offline" ? false : field === "compliance" ? /\b(no|not|without|never) (\w+ )?$/.test(before) && !/never/.test(before) : NEGATION.test(before)) {
            if (isValid(field, "none")) denied = { option: "none", quote };
            continue;
          }
          out[field] = { option, quote };
          break;
        }
        if (out[field]) break;
      }
    }
    if (out[field] && denied && field !== "compliance") out[field].doubt = true;
    if (!out[field] && denied) out[field] = denied;
  }

  if (out.payments?.option === "oneoff" && /\bsell|buy|purchase/.test(out.payments.quote.toLowerCase()) && top === "internal") delete out.payments;
  if (out.ai?.option === "knowledge" && out.search?.option === "fulltext" && /ask|answer|knowledge/.test(out.search.quote.toLowerCase())) delete out.search;
  if (out.media?.option === "video" && out.calls && !/\b(record|upload|stream|librar|lesson|course)/.test(lower)) delete out.media;

  const perf = RULES.budget[1][1];
  if (out.budget?.option === "free" && perf.test(lower)) out.budget.doubt = true;

  const scale = readScale(lower, original);
  if (scale) out.scale = scale;
  const ingest = readIngest(lower, original);
  if (ingest) out.ingest = ingest;
  const team = readTeam(lower, original);
  if (team) out.team = team;

  return out;
}

export function grounded(text: string, raw: unknown): Findings {
  const flat = (s: string) => s.toLowerCase().replace(CURLY, "'").replace(/\s+/g, " ").trim();
  const hay = flat(text);
  const out: Findings = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [field, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const { option, quote } = v as { option?: unknown; quote?: unknown };
    if (!isValid(field, option) || typeof quote !== "string") continue;
    const q = flat(quote).replace(/^["'.\s]+|["'.\s]+$/g, "");
    if (q.length < 3 || !hay.includes(q)) continue;
    if (field === "media" && /barcode|qr code/.test(q)) continue;
    out[field] = { option, quote: quote.trim().slice(0, 140) };
  }
  return out;
}

export interface Reading {
  answers: Answers;
  quotes: Record<string, string>;
  unclear: string[];
}

export function merge(rules: Findings, ai: Findings): Reading {
  const answers: Answers = {};
  const quotes: Record<string, string> = {};
  const unclear: string[] = [];
  for (const field of new Set([...Object.keys(rules), ...Object.keys(ai)])) {
    const r = rules[field];
    const a = ai[field];
    const pick = r && a && r.option !== a.option ? (field === "kind" ? a : r) : (r ?? a);
    if (r?.doubt || (r && a && r.option !== a.option)) unclear.push(field);
    answers[field] = pick.option;
    quotes[field] = pick.quote;
  }
  return { answers, quotes, unclear };
}
