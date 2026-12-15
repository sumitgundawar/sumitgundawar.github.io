export const GROUPS = {
  languages: ["programming-foundations", "python", "javascript", "sql", "java", "go"],
  foundations: ["data-structures", "networking", "databases-basics", "concurrency"],
  design: ["caching", "load-balancing", "queues", "scaling-data", "resilience", "observability"],
  design2: ["api-design", "realtime", "search", "storage-media", "identity", "coordination", "data-pipelines"],
  design3: ["event-driven", "gateways", "ml-systems", "edge"],
  delivery: ["containers", "cicd", "cloud"],
  practice: ["testing", "code-quality", "engineering-models"],
  caseStudies: ["netflix", "uber", "twitter-feed", "whatsapp", "classic-designs", "discord", "cloudflare", "dynamodb", "slack"],
  caseStudies2: ["payments", "web-search", "google-maps", "dropbox", "figma"],
  caseStudies3: ["github", "shopify", "datadog", "monzo", "stripe"],
  interview: ["sd-interview", "seniority"],
  companies: ["company-questions"],
  security: ["appsec", "isolation", "replication-depth"],
  dissections: ["cursor-git", "openai-agents", "openai-postgres", "figma-materializer", "meta-ai-storage"],
  dissections2: ["deliveroo-dispatcher", "deliveroo-spot", "flyio-corrosion", "tigerbeetle-dst"],
  systems: ["consensus", "query-planning", "memory-model", "distributed-time"],
  aiSystems: ["llm-serving", "retrieval", "llm-evaluation", "llm-guardrails"],
  osKernel: ["operating-systems", "linux-production"],
  reliability: ["slo-practice", "incident-response", "oncall"],
  concepts: ["streaming", "data-modelling", "performance", "web-performance"],
} as const;

export type GroupName = keyof typeof GROUPS;
