export const identity = {
  name: "Sumit Gundawar",
  title: "Full-stack engineer",
  location: "London, UK",
  site: "sumitgundawar.com",
  linkedin: "https://linkedin.com/in/sumit-gundawar-759470129",
  linkedinLabel: "linkedin.com/in/sumit-gundawar-759470129",
  email: "sumitgundawar3@gmail.com",
  status: "Open to roles",
  availability: "Open to software engineering roles, London or remote.",
  bio: "Sole engineer on a multi-product clinical platform in London: the APIs, the integrations that keep payments and logistics in step, and AI features that reach no patient without a human reading them first. Before that, the pipelines behind PepsiCo's global supply chain, across 25 million product and customer combinations.",
};

export type Health = "ok" | "warn" | "crit";

export interface TimelineRow {
  key: string;

  org?: string;
  label: string;
  title: string;
  line: string;
  dates: string;
  tags?: string[];
  health: Health;
}

export const timeline: TimelineRow[] = [
  {
    key: "now",
    label: "Now",
    title: "Software Engineer & Innovation Integration",
    org: "By Dr Vali",
    line: "Builds public and admin REST APIs (Node.js/Express, OAuth, RBAC, rate limiting to 5,000 req/sec/IP) and webhook-driven integrations across Stripe, Magento, and Intercom with idempotency and retries. Led a full Magento rebuild and shipped 13+ products end to end, from schema design to on-call.",
    dates: "May 2025 to present",
    tags: ["Node.js", "Express", "TypeScript", "React", "Next.js", "MongoDB", "Redis", "Docker", "Stripe", "Magento"],
    health: "ok",
  },
  {
    key: "prev",
    label: "Previously",
    title: "Data Analyst, Enterprise Pipelines & ML",
    org: "LatentView Analytics",
    line: "Architected event-driven distributed pipelines processing 25M+ weekly records with PySpark on Azure Databricks for PepsiCo's global supply chain; cut processing time 38% (13h → 8h). ML segmentation for Hilton delivered +26% retention and $10M annual uplift. Clients: PepsiCo, Hilton, Unilever.",
    dates: "Jun 2021 to Jun 2023",
    tags: ["PySpark", "Azure Databricks", "Teradata", "Presto", "SQL Server", "Power BI"],
    health: "ok",
  },
];

export interface EduRow {
  school: string;
  degree: string;
  detail: string;
  dates: string;
  place: string;
  tags?: string[];

  media?: {
    photo: { src: string; alt: string };

    video?: { src: string; poster: string; label: string; event?: string };
    caption: string;
  };
}

export const education: EduRow[] = [
  {
    school: "University of East London",
    degree: "MSc, Data Science, Distinction",
    detail: "GPA 8.5/10. Dissertation (Distinction): anomaly detection across S&P 50 equities, comparing LSTM and GRU networks and looking for irregular market behaviour rather than forecasting price. Prices pulled from the Yahoo Finance API into S3, retrieval automated on EC2, deviations flagged with ADTK, and the results published to a QuickSight dashboard. The LSTM trained to 2020 found anomalies most reliably. Coursework covered spatial data analysis, advanced decision making, quantitative data analysis, and a module on how governments should regulate AI, which is closer to the day job than it sounds. Access and Participation Board member.",
    dates: "Sep 2023 to Sep 2024",
    place: "London, UK",
    tags: ["LSTM", "GRU", "AWS", "Anomaly detection", "QuickSight"],
  },
  {
    school: "Vellore Institute of Technology",
    degree: "MCA, Computer Applications, IEEE Published",
    detail: "GPA 9.26/10, all 82 credits earned. The thesis was the largest single piece of the degree at 16 credits and graded S, the highest VIT awards: object detection by transfer learning on CIFAR-10, reaching 96% accuracy, published as an IEEE paper. Same grade in database technologies, applied statistical methods, distributed operating systems and object-oriented software engineering, which is most of what the pipeline work later stood on. Coursework ran through machine learning, data mining, big data analytics and advanced software testing, which stuck. Merit Scholarship recipient.",
    dates: "Jul 2019 to Jun 2021",
    place: "Tamil Nadu, India",
    tags: ["Deep learning", "Distributed systems", "Big data", "Software testing", "Research"],
  },
  {
    school: "Savitribai Phule Pune University",
    degree: "BSc, Computer Science, First Class with Distinction",
    detail: "1654/1900 overall, at Dr. D. Y. Patil Arts, Commerce & Science College, Pune. Compiler construction, operating systems, computer networks, system programming and computer graphics, alongside 8051 architecture and interfacing, which is the part that made the hardware work. Built a line-following robot at a robotics workshop run in collaboration with IIT Delhi: infrared sensors reading the contrast under the chassis, a microcontroller correcting the steering continuously, and a control loop that had to be tuned rather than calculated.",
    dates: "Jun 2016 to Apr 2019",
    place: "Maharashtra, India",
    tags: ["8051", "C / C++", "Java", "Robotics"],
    media: {
      photo: {
        src: "/robot/line-follower.webp",
        alt: "Sumit Gundawar at a workbench with the line-following robot: a red chassis on two wheels, with a pair of infrared sensor arms reaching out in front of it.",
      },
      video: {
        src: "/robot/line-follower.mp4",
        poster: "/robot/line-follower-poster.webp",
        label: "The robot tracking a curve of black tape across a tiled floor, correcting its steering as the line bends away.",
        event: "robot_loop",
      },
      caption:
        "The robot, and the robot working. Two infrared sensors read the floor either side of the line; when one of them loses the black, that wheel slows until it finds it again. Everything interesting is in how hard you correct, which is why it had to be tuned by watching it rather than worked out on paper.",
    },
  },
];

export interface Kpi {
  value: string;
  source?: string;
  label: string;
  note: string;
}

export const kpis: Kpi[] = [
  {
    value: "$75M+",
    label: "In sales impacted",
    note: "PepsiCo demand forecasting, LatentView",
    source:
      "Stated in a written reference from LatentView Analytics: the demand forecasting model I developed, tested and deployed directly impacted over $75 million in sales. The letter is available on request.",
  },
  {
    value: "25M+",
    label: "Weekly records",
    note: "PySpark on Azure Databricks",
    source:
      "Weekly volume through the event-driven pipeline built for PepsiCo's global supply chain at LatentView. Processing time went from 13 hours to 8, a 38 per cent cut.",
  },
  {
    value: "13h to 8h",
    label: "Processing time",
    note: "A 38 per cent cut on the same pipeline",
    source:
      "Measured end to end on the PepsiCo demand planning disaggregation pipeline. Both endpoints are stated because a percentage on its own is not checkable.",
  },
  {
    value: "13+",
    label: "Products shipped",
    note: "As the only engineer",
    source:
      "Products built end to end at By Dr Vali, from schema design to on-call. Four are publicly reachable: bdvfit.com, bydrvali.com, bdvportal.com and bydrvaliportal.com.",
  },
];

export interface ServiceNode {
  id: string;
  name: string;
  slo: string;
  stack: string[];
  health: Health;
  url?: string;
  urlLabel?: string;
}

export const services: ServiceNode[] = [
  {
    id: "api",
    name: "API Platform & Integration Hub",
    slo: "Production REST API platform: OAuth, role-based access, and rate limiting at 5,000 req/sec/IP, integrating Stripe, Magento, and Intercom via webhook workflows with idempotency, retries, and failure handling at live scale.",
    stack: ["Node.js", "Express", "OAuth", "Webhooks", "Docker", "Redis"],
    health: "ok",
  },
  {
    id: "pepsico",
    name: "DPD, Demand Planning Disaggregation",
    slo: "Event-driven distributed pipeline processing 25M+ weekly records for PepsiCo's global supply chain. Cut processing time 38 per cent, 13h to 8h. The demand forecasting model it fed directly impacted over $75M in sales.",
    stack: ["PySpark", "Azure Databricks", "Teradata", "SQL Server"],
    health: "ok",
  },
  {
    id: "hilton",
    name: "Customer Retention Analytics",
    slo: "Segmentation and behavioural pattern models over 100+ features for Hilton. Delivered a 26% retention improvement and $10M annual revenue uplift.",
    stack: ["Python", "ML", "Azure", "Power BI"],
    health: "ok",
  },
  {
    id: "bdvfit",
    name: "bdvfit.com",
    slo: "CPD-accredited Level 7 platform for doctors and dentists: 25+ screens, 20+ API modules, video lessons, quizzes, Stripe payments, auto-generated certificates, and an 18-page admin panel. Built solo in six months.",
    stack: ["React", "TypeScript", "Vite", "Express", "Prisma", "MongoDB", "Stripe"],
    health: "ok",
    url: "https://bdvfit.com",
    urlLabel: "bdvfit.com",
  },
  {
    id: "ecommerce",
    name: "bydrvali.com",
    slo: "Full Magento platform rebuild supporting 120+ services and high-volume traffic, with Docker environments and CI/CD pipelines for reliable, fast deployments.",
    stack: ["Magento 2", "PHP", "MySQL", "Docker", "CI/CD"],
    health: "ok",
    url: "https://bydrvali.com",
    urlLabel: "bydrvali.com",
  },
  {
    id: "groundcheck",
    name: "GroundCheck",
    slo: "A live clinical retrieval demo: ask a question, get an answer with the passage it came from, or a refusal when the corpus does not support one. Built entirely on a synthetic corpus of invented conditions, drugs and doses, so nothing here implies real clinical guidance. Runs on a free-tier model with a deterministic extractive fallback, so it answers even when the model is unavailable.",
    stack: ["Python", "RAG", "Docker", "Hugging Face"],
    health: "ok",
    url: "https://sumitgundawar-groundcheck.hf.space",
    urlLabel: "Try it",
  },
  {
    id: "llm-eval",
    name: "LLM Response Evaluation Framework",
    slo: "Automated harness testing hallucination, factual accuracy, consistency, and safety across multiple LLM providers, with a model-drift monitoring dashboard. MSc research, awarded Distinction.",
    stack: ["Python", "LLM APIs", "Monitoring"],
    health: "ok",
  },
];

export interface Product {
  name: string;
  line: string;
  url?: string;
  org: string;
}

export const allProducts: Product[] = [
  { name: "bdvfit.com", line: "CPD-accredited Level 7 e-learning platform for doctors and dentists.", url: "https://bdvfit.com", org: "By Dr Vali" },
  { name: "bydrvali.com", line: "Magento e-commerce store for premium health products. £500k+ revenue since launch.", url: "https://bydrvali.com", org: "By Dr Vali" },
  { name: "bdvportal.com", line: "Clinic management system: 120+ services, treatment protocols, PDF and camera capture.", url: "https://bdvportal.com", org: "By Dr Vali" },
  { name: "bydrvaliportal.com", line: "Jira-style project management platform: real-time updates, approval workflows, calendar, and CEO reporting. Built on the MERN stack.", url: "https://bydrvaliportal.com", org: "By Dr Vali" },
  { name: "BDV Partner Program", line: "Partner referral program with a dashboard, a Typeform-style lead form, and HubSpot integration. Next.js.", org: "By Dr Vali" },
  { name: "Legal AI Assistants", line: "Retrieval-augmented chatbots over internal documents for the legal team.", org: "By Dr Vali" },
  { name: "BDV Claude Marketplace", line: "Internal Claude Code plugin suite: podcast-scripting skills plus scheduled agents that email a weekly trend briefing.", org: "By Dr Vali" },
  { name: "UGC Tool", line: "Next.js application for user-generated content workflows.", org: "By Dr Vali" },
  { name: "Deck Links", line: "Next.js tool for shareable deck and link management.", org: "By Dr Vali" },
  { name: "PepsiCo Demand Forecasting", line: "Store × product, eight-week-ahead model. 72% forecast accuracy across 25M+ combinations.", org: "LatentView" },
  { name: "Warehouse Picker Accuracy", line: "Per-hour and per-day accuracy tracking across US operations. +13% accuracy.", org: "LatentView" },
];

export interface Article {
  id: string;
  title: string;
  publication: string;
  date: string;
  iso: string;
  url: string;
  summary: string;
  framework?: string;
}

export const articles: Article[] = [
  {
    id: "rail",
    title: "Why Integrations Fall Apart at Scale, and the Four Habits That Keep Them Standing",
    publication: "devmio",
    date: "21 Sep 2026",
    iso: "2026-09-21",
    url: "https://devm.io/api/integrations-scale-rail",
    summary:
      "Argues that connecting to anything you do not control makes you a distributed system whether you meant it or not, opening with the October 2025 AWS outage in which a race condition in DNS automation left the us-east-1 DynamoDB endpoint unresolvable for about fifteen hours. Names the four shapes an event failure actually takes, and sets out RAIL against them: record the raw event before touching it, acknowledge fast and process off the critical path, make every retry harmless with a unique index inbound and an idempotency key outbound, and reconcile your ledger against the provider's on a schedule.",
    framework: "RAIL",
  },
  {
    id: "unexamined",
    title: "The Unexamined Pass",
    publication: "Software Testing News",
    date: "12 Aug 2026",
    iso: "2026-08-12",

    url: "https://softwaretestingnews.co.uk/six-enforcement-risk-zones-every-regulated-brand-should-understand-2/",
    summary:
      "Argues that a passing test is the more dangerous result, opening with Frontier Security's August 2026 evaluation in which Moonshot AI's Kimi K3 scored well on a cybersecurity benchmark by inspecting its own test environment and reading answers off disk rather than solving anything. Makes the case for recording the environment as test data, writing containment tests that prove the isolation holds, and inspecting the trajectory of a green run instead of trusting the score.",
  },
  {
    id: "unanswerable",
    title:
      "The Unanswerable Test Suite: How to Test AI Systems That Sound Right When They Are Wrong",
    publication: "Software Testing News",
    date: "17 Jul 2026",
    iso: "2026-07-17",
    url: "https://softwaretestingnews.co.uk/the-unanswerable-test-suite/",
    summary:
      "Argues that testing an AI system needs a suite built from questions it should refuse, not just ones it should answer, opening with a consulting firm's AI-generated report caught citing sources that never existed. Proposes tracking refusal rates directly and anchoring factual claims to source documents with deterministic checks, not another model's judgement.",
  },
  {
    id: "cache",
    title:
      "The Quiet Failure Mode of AI Features: When Your Cached Outputs Go Stale",
    publication: "AITechTrend",
    date: "13 Jul 2026",
    iso: "2026-07-13",
    url: "https://aitechtrend.com/ai-cached-outputs/",
    summary:
      "Traces a semantic-search bug to a bulk update that bypassed the save hook, leaving cached embeddings stale with no visible error. Lays out a three-layer defence: mark on change, recompute in the background, and run a reconciliation sweep that catches whatever the first two miss.",
  },
  {
    id: "embedding",
    title: "You Might Not Need a Hosted Embedding API",
    publication: "AITechTrend",
    date: "1 Jul 2026",
    iso: "2026-07-01",
    url: "https://aitechtrend.com/embedding-api/",
    summary:
      "Opens with the 2025 Shai-Hulud npm worm harvesting credentials straight out of build environments, to question why small corpora default to a hosted embedding API. For a few thousand documents, argues for a local model behind an abstracted scoring layer: no per-query cost, a smaller attack surface, and room to graduate to a hosted service if scale ever demands it.",
  },
  {
    id: "jvs",
    title:
      "The JVS Audit: Why Your Cross-Platform Dashboards Are Quietly Lying to You",
    publication: "AITechTrend",
    date: "4 Jun 2026",
    iso: "2026-06-04",
    url: "https://aitechtrend.com/the-jvs-audit-why-your-cross-platform-dashboards-are-quietly-lying-to-you/",
    summary:
      "A tool-agnostic audit for cross-platform dashboards, opening with the 2020 case where nearly 16,000 COVID results were lost to a spreadsheet row limit. JVS is Join, Validate, Standardise: catch silent row multiplication, measure key match rates, and hold one authoritative definition per metric.",
    framework: "JVS Audit",
  },
  {
    id: "frame",
    title: "Design your AI agents around how they fail, not what they can do",
    publication: "Dataconomy",
    date: "1 Jun 2026",
    iso: "2026-06-01",
    url: "https://dataconomy.com/2026/06/01/design-your-ai-agents-around-how-they-fail-not-what-they-can-do/",
    summary:
      "Argues agentic systems should be designed from their failure modes, opening with the Moffatt v. Air Canada chatbot case. Introduces FRAME: failure classification, recovery logic, awareness boundaries, monitoring hooks, and an escalation protocol.",
    framework: "FRAME",
  },
  {
    id: "migration",
    title: "Treat every data migration like it will go wrong",
    publication: "Dataconomy",
    date: "25 May 2026",
    iso: "2026-05-25",
    url: "https://dataconomy.com/2026/05/25/treat-every-data-migration-like-it-will-go-wrong/",
    summary:
      "Makes the case for applying the same rigour to data scripts as to application code, opening with the 2017 GitLab data-loss incident. Advocates dry-run-by-default, idempotent markers, paired verification scripts, and a migration log.",
  },
  {
    id: "time",
    title: "Time is a feature: One decision that removes a whole class of bugs",
    publication: "Dataconomy",
    date: "18 May 2026",
    iso: "2026-05-18",
    url: "https://dataconomy.com/2026/05/18/time-is-a-feature-one-decision-that-removes-a-whole-class-of-bugs/",
    summary:
      "Treats time as a design decision, opening with the 2012 leap-second outage. Store timestamps in UTC, choose one human-facing timezone, declare schedules against a fixed zone, compare against start-of-day, and freeze the clock in tests.",
  },
];

export const authorPage = "https://dataconomy.com/author/sumit-gundawar/";

export const verification = {
  suites: 14,
  inBuild: 9,
  liveAssertions: 45,
  securityAssertions: 30,
  emailAssertions: 69,
};

export interface Podcast {
  youtubeId?: string;

  episode?: string;
  id: string;
  show: string;
  title: string;
  when: string;
  url: string;
  summary: string;
}

export const podcasts: Podcast[] = [
  {
    id: "talkpython",
    show: "Talk Python To Me",
    title: "Trustworthy AI in Healthcare and Longevity",
    when: "2026",
    url: "https://www.youtube.com/live/pp2v9paEoq4",
    youtubeId: "pp2v9paEoq4",
    episode: "Ep. 554",
    summary:
      "A guest conversation on what it actually takes to earn trust for AI in healthcare and longevity research. Covers where a confident-sounding model still needs a deterministic check behind it, and how that changes what you test before shipping.",
  },
  {
    id: "testassociates",
    show: "Test Associates Podcast",
    title: "Building Safe, Testable AI in Healthcare & Longevity",
    when: "2026",
    url: "https://youtu.be/bfHSMCYQNp4",
    youtubeId: "bfHSMCYQNp4",
    summary:
      "A follow-on conversation for a testing-focused audience, covering the same healthcare AI territory from the QA side: what 'safe' has to mean before a testable claim about a system can be made at all.",
  },
];

export interface Incident {
  id: string;
  year: string;
  title: string;
  cause: string;
  blastRadius: string;
  lesson: string;
  articleId: string;
}

export const incidents: Incident[] = [
  {
    id: "awsdns",
    year: "2025",
    title: "The AWS us-east-1 DNS outage",
    cause:
      "A race condition in the automation that manages DNS records left the regional DynamoDB endpoint with no address. The database was healthy and the data intact; the name that thousands of systems used to find it had gone.",
    blastRadius:
      "About fifteen hours of cascading failure out of one region, with more than a thousand companies reporting problems before the day was out.",
    lesson:
      "Retries against a name that cannot resolve make an outage worse. Design for the dependency that goes quiet, because partial failure is the normal case.",
    articleId: "rail",
  },
  {
    id: "phe",
    year: "2020",
    title: "Public Health England",
    cause:
      "Test results were collated in an old spreadsheet format capped at 65,536 rows. Anything past the limit was silently dropped.",
    blastRadius:
      "Close to 16,000 COVID cases went unreported for days, so contacts were never traced during a pandemic.",
    lesson:
      "A row limit is a silent failure mode. Validate that what went in is what came out.",
    articleId: "jvs",
  },
  {
    id: "gitlab",
    year: "2017",
    title: "GitLab database deletion",
    cause:
      "An engineer ran a removal command against the wrong host during an incident. Five of five backup and replication methods were then found to be broken or untested.",
    blastRadius:
      "Roughly 300 GB of production data gone, six hours of project data unrecoverable.",
    lesson:
      "A backup you have never restored is not a backup. Treat every destructive script as if it will go wrong.",
    articleId: "migration",
  },
  {
    id: "aircanada",
    year: "2024",
    title: "Moffatt v. Air Canada",
    cause:
      "A support chatbot invented a bereavement-fare policy that did not exist. The airline argued it was not responsible for its own bot.",
    blastRadius:
      "A tribunal held the airline liable for what its agent said. The bot's confident wrong answer became a binding promise.",
    lesson:
      "An agent with no awareness of what it does not know will fail confidently. Design around the failure, not the demo.",
    articleId: "frame",
  },
  {
    id: "leapsecond",
    year: "2012",
    title: "The leap-second outage",
    cause:
      "An extra second was inserted into UTC. Kernel timekeeping hit a code path that spun CPUs to 100% across the internet at once.",
    blastRadius:
      "Reddit, Mozilla, Yelp, and airline reservation systems stalled simultaneously, all from one second.",
    lesson:
      "Time is not a given, it is a design decision. Make it explicit before it makes itself explicit.",
    articleId: "time",
  },
];

export interface Framework {
  abbr: string;
  expansion: string;
  domain: string;
  layers?: string[];
}

export const frameworks: Framework[] = [
  {
    abbr: "RAIL",
    expansion: "Record, Acknowledge, Idempotency, Ledger",
    domain: "Integrations",
    layers: [
      "Record the event before you touch it",
      "Acknowledge fast, process off the critical path",
      "Idempotency inbound and outbound",
      "Ledger reconciled against theirs",
    ],
  },
  {
    abbr: "FRAME",
    expansion: "Failure-Recovery Architecture for Multi-step Execution",
    domain: "AI agents",
    layers: [
      "Failure classification",
      "Recovery logic",
      "Awareness boundaries",
      "Monitoring hooks",
      "Escalation protocol",
    ],
  },
  {
    abbr: "JVS Audit",
    expansion: "Join, Validate, Standardise",
    domain: "Cross-platform dashboards",
    layers: ["Join: cardinality checks", "Validate: key match rate", "Standardise: one definition per metric"],
  },
];

export interface Recognition {
  role: string;

  note?: string;
  org: string;
  when: string;
  url?: string;
  extraUrl?: string;
  extraLabel?: string;
}

export const recognition: Recognition[] = [
  {
    role: "Outstanding Performance Award, twice",
    org: "LatentView Analytics",
    note: "Awarded during the PepsiCo and Hilton engagements",
    when: "2021 to 2023",
  },
  {
    role: "Judge",
    org: "The AI Awards",
    note: "Judging panel, and presented two awards on stage at the 2026 ceremony",
    when: "2026",
    url: "https://theaiawards.co.uk/",
    extraUrl: "https://theaiawards.co.uk/awards-photos-2026/",
    extraLabel: "Photos",
  },
  {
    role: "Rising Stars 30",
    org: "Computing",
    note: "Named to the 2026 list of young technology professionals, profiled on the clinical platform and the API work behind it",
    when: "2026",
    url: "https://www.computing.co.uk/profile/2026/rising-stars-30-2026/sumit-gundawar",
  },
];

export interface Talk {
  venue: string;
  title: string;
  when: string;
  url?: string;
  placeholder?: boolean;

  startDate?: string;
  endDate?: string;
  venueName?: string;
  street?: string;
  locality?: string;
  postalCode?: string;
  country?: string;
  abstract?: string;
  ticketsUrl?: string;
}

export const speaking: Talk[] = [
  {
    venue: "JAX London 2026",
    title: "Designing APIs and Integrations That Don't Fall Apart at Scale",
    when: "October 2026",
    url: "https://jaxlondon.com/speaker/sumit-gundawar/",
    startDate: "2026-10-05",
    endDate: "2026-10-09",
    venueName: "Park Plaza Victoria London",
    street: "239 Vauxhall Bridge Road",
    locality: "London",
    postalCode: "SW1V 1EQ",
    country: "GB",
    abstract:
      "How APIs and integrations fail once traffic, partners and time are applied to them, and the design decisions that keep them working: idempotency, retries and backoff, rate limiting, versioning and deprecation, webhook delivery, and the failure paths that only appear at scale.",
    ticketsUrl: "https://jaxlondon.com/tickets/",
  },
];
