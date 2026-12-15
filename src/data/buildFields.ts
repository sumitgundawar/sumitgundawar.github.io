export interface Option {
  id: string;
  label: string;
  hint?: string;
}

export interface Field {
  id: string;
  name: string;
  prompt: string;
  help?: string;
  options: Option[];
}

export type Answers = Record<string, string>;

export const fields: Field[] = [
  {
    id: "kind",
    name: "What it is",
    prompt: "What are you building?",
    help: "Pick the closest. It decides which pieces you need at all.",
    options: [
      { id: "content", label: "Website or blog", hint: "Articles, portfolio, docs, marketing" },
      { id: "commerce", label: "Online shop", hint: "Catalogue, orders, stock" },
      { id: "marketplace", label: "Bookings or marketplace", hint: "Two sides: buyers and sellers, patients and clinicians" },
      { id: "saas", label: "Web app people log in to", hint: "Dashboards, learning, productivity" },
      { id: "social", label: "Social or community", hint: "Feeds, profiles, user content" },
      { id: "internal", label: "Internal tool", hint: "Staff only" },
      { id: "api", label: "API for other software", hint: "Your users are developers or systems" },
      { id: "telemetry", label: "Device or event data platform", hint: "Sensors, tracking, logs, metrics" },
    ],
  },
  {
    id: "platform",
    name: "Where people use it",
    prompt: "Is it a website or a phone app?",
    options: [
      { id: "web", label: "In the browser", hint: "Works on phones too" },
      { id: "mobile", label: "A native app as well", hint: "App Store and Google Play" },
    ],
  },
  {
    id: "scale",
    name: "People a month",
    prompt: "How many people will use it each month in the first year?",
    help: "Use today's number if you have one. Most first-year answers are the smallest.",
    options: [
      { id: "tiny", label: "Under 10,000" },
      { id: "small", label: "10,000 to 100,000" },
      { id: "medium", label: "100,000 to 1 million" },
      { id: "large", label: "Over 1 million" },
    ],
  },
  {
    id: "accounts",
    name: "Sign in",
    prompt: "Do people sign in?",
    options: [
      { id: "none", label: "No accounts" },
      { id: "simple", label: "Yes, everyone has the same access" },
      { id: "teams", label: "Yes, with roles or teams", hint: "Admins, staff and customers see different things" },
      { id: "sso", label: "Yes, with their company login", hint: "Microsoft, Google Workspace, Okta" },
    ],
  },
  {
    id: "payments",
    name: "Payments",
    prompt: "Do you take money through it?",
    options: [
      { id: "none", label: "No" },
      { id: "oneoff", label: "One-off payments" },
      { id: "subs", label: "Subscriptions" },
      { id: "split", label: "Payments passed on to sellers", hint: "You keep a commission" },
    ],
  },
  {
    id: "media",
    name: "Files",
    prompt: "Do people upload or download files?",
    options: [
      { id: "none", label: "No files" },
      { id: "images", label: "Photos and documents" },
      { id: "video", label: "Recorded video or audio", hint: "Needs converting before it plays everywhere" },
    ],
  },
  {
    id: "realtime",
    name: "Live updates",
    prompt: "Does anything change on screen without a refresh?",
    options: [
      { id: "none", label: "No" },
      { id: "notify", label: "Notifications or live figures", hint: "The server tells the screen" },
      { id: "collab", label: "Chat or shared editing", hint: "People talk to each other" },
    ],
  },
  {
    id: "calls",
    name: "Video calls",
    prompt: "Do people talk over live video or voice?",
    options: [
      { id: "none", label: "No" },
      { id: "yes", label: "Yes, live calls" },
    ],
  },
  {
    id: "search",
    name: "Search",
    prompt: "How do people find things?",
    options: [
      { id: "none", label: "Browsing is enough" },
      { id: "filters", label: "Filters and sorting" },
      { id: "fulltext", label: "A search box over lots of text" },
    ],
  },
  {
    id: "ai",
    name: "AI features",
    prompt: "Does it use AI?",
    options: [
      { id: "none", label: "No" },
      { id: "assist", label: "It writes, summarises or classifies" },
      { id: "knowledge", label: "It answers from your own documents" },
    ],
  },
  {
    id: "ingest",
    name: "Data volume",
    prompt: "Does data arrive constantly from machines?",
    help: "Sensors, GPS, clickstreams or logs, all day, whether or not anyone is looking.",
    options: [
      { id: "none", label: "No" },
      { id: "steady", label: "Yes, up to about 100 readings a second" },
      { id: "heavy", label: "Yes, more than that" },
    ],
  },
  {
    id: "peaks",
    name: "Busy moments",
    prompt: "Does everyone arrive at the same moment?",
    help: "Ticket releases, live events, results day, a mention on television.",
    options: [
      { id: "even", label: "No, it is spread out" },
      { id: "burst", label: "Yes, in short rushes" },
    ],
  },
  {
    id: "offline",
    name: "Poor signal",
    prompt: "Must it keep working without a connection?",
    options: [
      { id: "none", label: "No" },
      { id: "yes", label: "Yes, then catch up later", hint: "Warehouses, farms, trains, home visits" },
    ],
  },
  {
    id: "compliance",
    name: "Data rules",
    prompt: "What kind of personal data do you hold?",
    options: [
      { id: "none", label: "None, or nothing personal" },
      { id: "gdpr", label: "Names, emails, orders", hint: "Ordinary personal data under UK or EU GDPR" },
      { id: "health", label: "Health data", hint: "Special category data" },
      { id: "regulated", label: "Financial or government data" },
    ],
  },
  {
    id: "team",
    name: "Who runs it",
    prompt: "Who builds and looks after it?",
    options: [
      { id: "solo", label: "One person, or someone new to this" },
      { id: "small", label: "A few experienced engineers" },
      { id: "team", label: "A team that includes infrastructure" },
    ],
  },
  {
    id: "budget",
    name: "Priority",
    prompt: "What matters more right now?",
    options: [
      { id: "free", label: "Keeping the monthly cost low" },
      { id: "balanced", label: "A sensible balance" },
      { id: "perf", label: "Staying up and staying fast" },
    ],
  },
];

export const fieldById = new Map(fields.map((f) => [f.id, f]));

export function isValid(field: string, option: unknown): option is string {
  return typeof option === "string" && Boolean(fieldById.get(field)?.options.some((o) => o.id === option));
}

export function labelOf(field: string, option: string): string {
  return fieldById.get(field)?.options.find((o) => o.id === option)?.label ?? option;
}

const BASE: Answers = {
  kind: "saas",
  platform: "web",
  scale: "tiny",
  accounts: "simple",
  payments: "none",
  media: "none",
  realtime: "none",
  calls: "none",
  search: "filters",
  ai: "none",
  ingest: "none",
  peaks: "even",
  offline: "none",
  compliance: "gdpr",
  team: "small",
  budget: "balanced",
};

const BY_KIND: Record<string, Answers> = {
  content: { accounts: "none", search: "none", compliance: "none", budget: "free", team: "solo" },
  commerce: { accounts: "none", payments: "oneoff", media: "images" },
  marketplace: { payments: "oneoff" },
  social: { media: "images", realtime: "notify" },
  internal: { accounts: "sso", budget: "balanced" },
  api: { search: "none" },
  telemetry: { ingest: "steady", realtime: "notify", compliance: "none" },
};

export function defaultsFor(kind: string | undefined): Answers {
  const k = kind ?? BASE.kind;
  return { ...BASE, ...(BY_KIND[k] ?? {}), kind: k };
}

export function complete(known: Answers): Answers {
  const clean: Answers = {};
  for (const [f, o] of Object.entries(known)) if (isValid(f, o)) clean[f] = o;
  const base = defaultsFor(clean.kind);
  if (clean.compliance === "health" || clean.compliance === "regulated" || clean.scale === "medium" || clean.scale === "large") {
    if (base.team === "solo") base.team = "small";
    if (base.budget === "free") base.budget = "balanced";
  }
  return { ...base, ...clean };
}
