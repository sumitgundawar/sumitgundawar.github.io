import { readDescription, grounded, merge } from "../src/data/buildParse.ts";
import { plan, fields, worthAsking, encode, decode, toMarkdown } from "../src/data/build.ts";
import { manifest } from "../src/data/learn/manifest.ts";

const fails = [];
const ok = (cond, what) => {
  if (!cond) fails.push(what);
};

const CASES = [
  ["I run a bakery in Leeds. I want a website where local customers order cakes for collection, pay online and upload a photo of the design they want. About 800 people visit each month. My nephew will build it and I care about cost.", { kind: "commerce", payments: "oneoff", media: "images", scale: "tiny", team: "solo", budget: "free" }],
  ["A platform where patients book video consultations with clinicians, message them and view test results. Clinicians, admins and patients have different permissions. 5,000 patients in year one, monthly subscription, and an AI assistant that drafts visit summaries. Three engineers.", { kind: "marketplace", accounts: "teams", payments: "subs", calls: "yes", realtime: "collab", ai: "assist", compliance: "health", scale: "tiny", team: "small" }],
  ["A personal blog. No accounts, no comments, no payments. 2,000 visitors a month.", { kind: "content", accounts: "none", payments: "none", scale: "tiny" }],
  ["An internal stock tool for 60 warehouse staff who already have company logins.", { kind: "internal", accounts: "sso", scale: "tiny" }],
  ["A sensor platform where 20,000 devices each send a reading every 10 seconds and operators watch live dashboards.", { kind: "telemetry", ingest: "heavy", realtime: "notify" }],
  ["Forty greenhouses, 200 sensors reporting every 5 minutes, I want to see charts on my phone.", { kind: "telemetry", ingest: "steady" }],
  ["uber for dog walking, ios and android", { kind: "marketplace", platform: "mobile" }],
  ["We need a chatbot that answers questions from our internal policy documents for 400 employees, they sign in with Okta", { kind: "internal", accounts: "sso", ai: "knowledge", scale: "tiny" }],
  ["I don't need payments or logins, just a portfolio with lots of photos", { kind: "content", accounts: "none", payments: "none", media: "images" }],
  ["A marketplace for tutors, we take a 10% commission, live lessons over video, 50k students", { kind: "marketplace", payments: "split", calls: "yes", scale: "small" }],
  ["An API that converts PDFs, customers pay a monthly plan, 2 million requests per day", { kind: "api", payments: "subs", scale: "large" }],
  ["social network for runners with feeds, photos and chat, hoping for 1.5 million users", { kind: "social", media: "images", realtime: "collab", scale: "large" }],
  ["An online course site. Students watch recorded video lessons and pay a monthly subscription. 30,000 students.", { payments: "subs", media: "video", scale: "small" }],
  ["A booking site for a village hall, about 200 residents. It must be cheap.", { kind: "marketplace", scale: "tiny", budget: "free" }],
  ["Online shop selling candles, 250,000 visitors a month, must never go down", { kind: "commerce", payments: "oneoff", scale: "medium", budget: "perf" }],
  ["A documentation site for our product with full-text search", { kind: "content", search: "fulltext" }],
  ["Loan application portal for a UK bank with FCA rules", { compliance: "regulated" }],
  ["A forum for allotment owners, no video, no chat, just text posts", { kind: "social", realtime: "none" }],
  ["CRM for estate agents, each agency has admins and agents, about 3,000 users, five developers", { kind: "saas", accounts: "teams", scale: "tiny", team: "small" }],
  ["My company website with five pages and a contact form", { kind: "content" }],
  ["A charity site that takes donations, 1,200 visitors a month", { payments: "oneoff", scale: "tiny" }],
  ["Blog with 5M users, never down, patients' health records, every user has a different role", { compliance: "health", scale: "large", budget: "perf" }],
  ["Stock tool for 60 warehouse staff. They log in with Microsoft accounts, the wifi is poor and they scan barcodes", { kind: "internal", accounts: "sso", offline: "yes", scale: "tiny" }],
  ["A charity auction for one hour a month, 40 bidders and 500,000 viewers all at once, no budget", { kind: "marketplace", scale: "medium", peaks: "burst", budget: "free", realtime: "notify" }],
  ["A shop with no accounts, comments or chat", { kind: "commerce", accounts: "none", realtime: "none" }],
  ["We have 12 engineers and a devops person. Project management app with real-time shared editing.", { kind: "saas", realtime: "collab", team: "team" }],
];

for (const [text, want] of CASES) {
  const got = readDescription(text);
  for (const [f, o] of Object.entries(want)) ok(got[f]?.option === o, `reading: ${f} should be ${o}, got ${got[f]?.option ?? "nothing"} from "${text.slice(0, 60)}"`);
  for (const [f, v] of Object.entries(got)) ok(text.replace(/\s+/g, " ").toLowerCase().includes(v.quote.toLowerCase()), `quote for ${f} is not in the text: "${v.quote}"`);
}

ok(!readDescription("They scan barcodes in the warehouse").media, "scanning a barcode is not uploading a file");
ok(merge(readDescription("A shop on no budget that must never go down"), {}).unclear.includes("budget"), "cheap and never down must be questioned");
ok(plan({ kind: "marketplace", scale: "medium", accounts: "simple" }, { auth: 0 }).cost[1] > 4000, "a per-person login service must be priced at the real number of people");
ok(plan({ kind: "internal", accounts: "simple" }).components.filter((c) => /Clerk|Auth0|Supabase Auth/.test(c.pick)).length === 0, "staff must not sign in twice");
ok(plan({ kind: "content", compliance: "health", scale: "large", accounts: "teams" }).conflicts.every((c) => !["team", "budget"].includes(c.field)), "nobody is warned about something they did not say");
for (const junk of ["", "asdf", "hello there", "?????", "12345"]) ok(!readDescription(junk).kind, `"${junk}" should not be read as a kind of system`);
ok(!readDescription("Not sure if we need payments. A blog.").payments, "unsure should stay unanswered");

const g = grounded("a blog for my cat", { kind: { option: "content", quote: "a blog" }, payments: { option: "subs", quote: "monthly plan" }, scale: { option: "huge", quote: "a blog" }, nope: { option: "x", quote: "a blog" } });
ok(g.kind && !g.payments && !g.scale && !g.nope, "a model claim without a real quote or a real option must be dropped");
const m = merge({ scale: { option: "tiny", quote: "a" }, kind: { option: "saas", quote: "b" } }, { scale: { option: "large", quote: "a" }, kind: { option: "api", quote: "b" }, team: { option: "solo", quote: "c" } });
ok(m.answers.scale === "tiny" && m.answers.kind === "api" && m.answers.team === "solo" && m.unclear.length === 2, "the built-in reader wins except on what it is, and a disagreement is put to the visitor");

const has = (p, id) => p.components.some((c) => c.id === id);
const pick = (p, id) => p.components.find((c) => c.id === id)?.pick ?? "";
const learn = new Set(manifest.map((c) => c.id));

function holds(p, label) {
  const a = p.answers;
  const ids = p.components.map((c) => c.id);
  ok(new Set(ids).size === ids.length, `${label}: duplicate component`);
  for (const c of p.components) {
    ok(c.cost[0] <= c.cost[1], `${label}: ${c.id} cost range is backwards`);
    ok(c.because.length > 0 && c.because.every((f) => fields.some((x) => x.id === f)), `${label}: ${c.id} has no valid reason`);
    ok(!c.learn || learn.has(c.learn), `${label}: ${c.id} links to a missing lesson ${c.learn}`);
    ok([...(c.to ?? []), ...(c.toAsync ?? [])].every((x) => ids.includes(x)), `${label}: ${c.id} points at a missing part`);
    ok((c.pickShort ?? c.pick).length <= 40, `${label}: ${c.id} name is too long for the map`);
    ok(!/App Runner/.test(JSON.stringify(c)), `${label}: App Runner is closed to new customers`);
  }
  const strict = a.compliance === "health" || a.compliance === "regulated";
  const server = has(p, "app");
  if (!server) {
    ok(a.kind === "content" && a.accounts === "none", `${label}: no server for something that needs one`);
    ok(!has(p, "db"), `${label}: a static site was given a database`);
    ok(p.cost[1] <= 100, `${label}: a static site costs too much`);
  }
  if (server) ok(has(p, "db") && has(p, "watch"), `${label}: a server without a database or monitoring`);
  if (a.accounts !== "none" || a.payments === "subs" || a.payments === "split" || a.calls === "yes") ok(has(p, "auth"), `${label}: needs sign in`);
  if (a.accounts === "sso") ok(/identity provider/.test(pick(p, "auth")), `${label}: ignores the company login`);
  if (a.payments !== "none") ok(has(p, "payments") && p.duties.some((d) => d.source === "PCI Council"), `${label}: payments missing`);
  if (a.ingest !== "none") ok(has(p, "ingest") && has(p, "series"), `${label}: machine data has nowhere to go`);
  if (a.ingest === "heavy") ok(/Kinesis|Kafka/.test(pick(p, "ingest")), `${label}: heavy data needs a stream`);
  if (server && a.realtime === "notify" && (a.scale === "large" || a.peaks === "burst")) ok(!/Server-sent/.test(pick(p, "live")), `${label}: open connections for a crowd`);
  if (server && a.offline === "yes" && a.kind !== "api") ok(has(p, "offline"), `${label}: offline ignored`);
  if (a.calls === "yes") ok(has(p, "calls"), `${label}: calls missing`);
  if (a.ai !== "none") ok(has(p, "ai"), `${label}: AI missing`);
  if (a.media === "video") ok(has(p, "video") || has(p, "media"), `${label}: video missing`);
  if (strict && server) {
    ok(has(p, "audit"), `${label}: sensitive data without an audit log`);
    ok(/London/.test(pick(p, "db")) && /London/.test(pick(p, "app")), `${label}: sensitive data outside the UK`);
    ok(p.cost[0] >= 100, `${label}: sensitive data priced as a hobby`);
    ok(!/Supabase|Clerk|Resend|Ably|R2/.test(p.components.map((c) => c.pick).join()), `${label}: unsuitable supplier for sensitive data`);
  }
  if (a.compliance === "health") ok(p.duties.some((d) => /impact assessment/.test(d.text)), `${label}: health data without a DPIA`);
  if (a.compliance === "health" && a.ai !== "none") ok(/clinician approves/.test(p.components.find((c) => c.id === "ai").why), `${label}: clinical AI without approval`);
  ok(p.steps.length >= 3 && p.later.length >= 2 && p.headline.length > 40, `${label}: thin plan`);
  const text = toMarkdown(p, "", "https://example.com");
  ok(!/undefined|NaN|\[object/.test(text + JSON.stringify(p)), `${label}: broken text`);
}

let seed = 7;
const rand = (n) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const random = () => Object.fromEntries(fields.map((f) => [f.id, f.options[rand(f.options.length)].id]));

for (const [text] of CASES) {
  const known = Object.fromEntries(Object.entries(readDescription(text)).map(([k, v]) => [k, v.option]));
  holds(plan(known), `"${text.slice(0, 40)}"`);
}
for (const k of fields[0].options) holds(plan({ kind: k.id }), `only ${k.id}`);
for (let i = 0; i < 20000 && fails.length < 60; i += 1) {
  const a = random();
  holds(plan(a), encode(a, {}));
}

const moves = {};
for (const f of fields) {
  let n = 0;
  for (let i = 0; i < 400; i += 1) {
    const a = random();
    const seen = new Set(f.options.map((o) => JSON.stringify({ ...plan({ ...a, [f.id]: o.id }), answers: 0 })));
    if (seen.size > 1) n += 1;
  }
  moves[f.id] = n / 400;
  ok(n / 400 > 0.5, `${f.id} changes the plan only ${Math.round(n / 4)}% of the time`);
}

const round = decode(encode({ kind: "saas", scale: "small" }, { db: 1 }));
ok(round.known.kind === "saas" && round.swaps.db === 1, "a link must survive being saved and opened");
ok(Object.keys(decode("kind:evil,scale:huge,<script>:x,__proto__:y").known).length === 0, "a bad link must be ignored");
ok(decode("kind:saas,scale:tiny,compliance:regulated").known.compliance === "regulated", "old links must still open");
ok(worthAsking({})[0]?.field === "kind", "the first question is what it is");
ok(worthAsking(random()).length === 0, "nothing to ask when everything is known");

if (fails.length) {
  for (const f of [...new Set(fails)].slice(0, 40)) console.error(`FAIL  ${f}`);
  console.error(`\n${fails.length} build plan problems`);
  process.exit(1);
}
console.log(`build plan: clean, ${CASES.length} descriptions read correctly, 20,000 random plans hold every rule, every answer changes the plan`);
