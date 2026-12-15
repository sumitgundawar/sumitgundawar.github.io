import { complete, fieldById, fields, labelOf, type Answers } from "./buildFields";

export { fields, complete, labelOf, defaultsFor, isValid, fieldById } from "./buildFields";
export type { Answers, Field, Option } from "./buildFields";

export const PRICES_CHECKED = "December 2026";

export type Kind = "client" | "edge" | "service" | "data" | "queue" | "external";
export type Range = [number, number];

export interface Alternative {
  name: string;
  short?: string;
  when: string;
  cost?: Range;
}

export interface Component {
  id: string;
  kind: Kind;
  name: string;
  pick: string;
  pickShort?: string;
  why: string;
  run: string;
  cost: Range;
  usage?: string;
  because: string[];
  alternatives: Alternative[];
  to?: string[];
  toAsync?: string[];
  learn?: string;
}

export interface Plan {
  answers: Answers;
  headline: string;
  components: Component[];
  buy: { name: string; why: string } | null;
  conflicts: { text: string; field: string }[];
  duties: { text: string; url?: string; source?: string }[];
  later: { name: string; when: string }[];
  steps: string[];
  cost: Range;
  usage: string[];
}

const RANK: Record<string, number> = { tiny: 0, small: 1, medium: 2, large: 3 };

export function plan(raw: Answers, swaps: Record<string, number> = {}): Plan {
  const a = complete(raw);
  const size = RANK[a.scale];
  const strict = a.compliance === "health" || a.compliance === "regulated";
  const solo = a.team === "solo";
  const cheap = a.budget === "free";
  const perf = a.budget === "perf";
  const heavy = a.ingest === "heavy";
  const flowing = a.ingest !== "none";
  const simple = !strict && !perf && size <= 1 && (solo || cheap);
  const burst = a.peaks === "burst";
  const crowd = size >= 2 || burst;
  const tier = (v: [Range, Range, Range, Range]): Range => v[size];

  const isStatic =
    a.kind === "content" &&
    a.accounts === "none" &&
    a.realtime === "none" &&
    a.calls === "none" &&
    a.ai === "none" &&
    !flowing &&
    a.payments !== "subs" &&
    a.payments !== "split";

  const internal = a.kind === "internal";
  const forced = a.accounts === "none" && (a.payments === "subs" || a.payments === "split" || a.calls === "yes" || a.kind === "social" || a.kind === "marketplace");
  const auth = !isStatic && (a.accounts !== "none" || forced);
  const sendsMail = !isStatic && (auth || a.payments !== "none" || a.realtime === "notify") && a.accounts !== "sso";
  const jobs = !isStatic && (a.payments !== "none" || a.media !== "none" || a.ai !== "none" || sendsMail || size >= 2);

  const out: Component[] = [];
  const add = (c: Component) => out.push(c);

  if (isStatic) {
    add({
      id: "client",
      kind: "client",
      name: "The site",
      pick: "Astro, built to plain files",
      why: "Nothing on this site depends on who is looking at it, so every page can be made once and handed out as a file. There is no server to patch, nothing to break at three in the morning, and no database to back up.",
      run: "You write in Markdown, push to Git, and the site rebuilds itself.",
      cost: [0, 0],
      because: ["kind", "accounts"],
      to: ["edge"],
      alternatives: [
        { name: "Hugo or Eleventy", when: "You want the same idea and already know one of them." },
        { name: "Ghost", when: "Someone who does not use Git needs to write posts in a browser." },
      ],
      learn: "web-performance",
    });
    add({
      id: "edge",
      kind: "edge",
      name: "Hosting",
      pick: "Cloudflare Pages",
      why: "Serves the files from close to each reader and includes the security certificate. The free plan does not charge for traffic, so a post that gets popular costs the same as one that does not.",
      run: "Free. A domain name is the only real bill, usually ten to twenty dollars a year.",
      cost: [0, 2],
      because: ["kind", "scale"],
      to: ["payments", "media", "search"],
      toAsync: ["watch"],
      alternatives: [
        { name: "GitHub Pages", when: "The code is already on GitHub and you want one fewer account." },
        { name: "Netlify", when: "You want form handling included." },
      ],
      learn: "edge",
    });
    if (a.media === "video")
      add({
        id: "media",
        kind: "external",
        name: "Video",
        pick: "Mux",
        why: "A video file played straight from a web host stutters on slow connections. A video service makes several sizes and lets the player choose.",
        run: "Basic encoding is free, then about $0.003 per stored minute a month. The first 100,000 minutes watched each month are free.",
        cost: [0, 20],
        because: ["media"],
        alternatives: [{ name: "YouTube, embedded", when: "You do not mind their branding and suggestions beside your work.", cost: [0, 0] }],
        learn: "storage-media",
      });
    if (a.search === "fulltext")
      add({
        id: "search",
        kind: "data",
        name: "Search",
        pick: "Pagefind",
        why: "Builds a search index when the site is built and runs entirely in the reader's browser, so search works without a server.",
        run: "One extra line in the build. Nothing to run.",
        cost: [0, 0],
        because: ["search"],
        alternatives: [{ name: "Algolia", when: "You have tens of thousands of pages or want to see what people searched for.", cost: [0, 50] }],
        learn: "search",
      });
    if (a.payments !== "none")
      add({
        id: "payments",
        kind: "external",
        name: "Payments",
        pick: "Stripe Payment Links",
        why: "A button that opens a page hosted by Stripe. You take money without running a server or touching a card number.",
        run: "UK cards cost 1.5% plus 20p per payment, with no monthly fee.",
        cost: [0, 0],
        usage: "card fees on each payment",
        because: ["payments"],
        alternatives: [{ name: "PayPal button", when: "Your audience already pays that way." }],
        learn: "payments",
      });
    add({
      id: "watch",
      kind: "external",
      name: "Monitoring",
      pick: "A free uptime check",
      why: "With no server there is almost nothing to fail except the domain expiring or a bad build. One check that the home page loads covers both.",
      run: "Emails you when the page stops loading.",
      cost: [0, 0],
      because: ["kind"],
      alternatives: [{ name: "Nothing", when: "You look at the site every day anyway." }],
      learn: "observability",
    });
  } else {
    const publicPages = ["commerce", "marketplace", "social", "content"].includes(a.kind);

    if (a.kind === "api")
      add({
        id: "client",
        kind: "client",
        name: "Documentation",
        pick: "OpenAPI, published as pages",
        pickShort: "OpenAPI docs",
        why: "For an API the documentation is the product's front door. Describing it in OpenAPI gives you the reference pages, test requests and client libraries from one file.",
        run: "Generated in the build and hosted as static files.",
        cost: [0, 0],
        because: ["kind"],
        to: ["edge"],
        alternatives: [{ name: "Hand-written docs", when: "There are fewer than about five endpoints." }],
        learn: "api-design",
      });
    else
      add({
        id: "client",
        kind: "client",
        name: a.platform === "mobile" ? "Web and phone app" : "Front end",
        pick: a.platform === "mobile" ? "React Native with Expo, plus web" : publicPages ? "Server-rendered pages" : "React single-page app",
        pickShort: a.platform === "mobile" ? "React Native, Expo" : undefined,
        why:
          a.platform === "mobile"
            ? "One codebase for iPhone and Android, sharing most of its logic with the website. Two separate native apps means building every feature twice."
            : publicPages
              ? strict
                  ? "Pages are made on the server for each signed-in person, so private data is not left behind in the browser of a shared computer, and every view passes one permission check. Next.js, Rails, Django and Laravel all do this."
                  : "People will find this through search and shared links, so pages need to arrive with their content already in them. Next.js, Rails, Django and Laravel all do this. Use the one you know."
              : "Everyone using this has already signed in, so search engines do not matter and the work is in tables, forms and charts. A client application suits that.",
        run:
          a.platform === "mobile"
            ? "Apple charges $99 a year and Google $25 once. Allow time for store review before every launch."
            : publicPages
              ? "Runs inside the application server below, not as a separate thing."
              : "Built to files and served by the edge network below.",
        cost: a.platform === "mobile" ? [8, 30] : [0, 0],
        because: a.platform === "mobile" ? ["platform"] : ["kind"],
        to: ["edge"],
        alternatives:
          a.platform === "mobile"
            ? [
                { name: "A website that installs", short: "Installable site", when: "You do not need the camera roll, Bluetooth or background work. Far cheaper to start with.", cost: [0, 0] },
                { name: "Swift and Kotlin", when: "The app is the product and has to feel exactly right on each phone." },
              ]
            : [
                { name: publicPages ? "React single-page app" : "Server-rendered pages", short: publicPages ? "React app" : "Server-rendered", when: publicPages ? "Nobody needs to find these pages through a search engine." : "Your team is stronger in Rails, Django or Laravel than in React." },
              ],
        learn: "web-performance",
      });

    add({
      id: "edge",
      kind: "edge",
      name: internal ? "Private access" : "Edge network",
      pick: internal ? "Cloudflare Access" : "Cloudflare",
      why: internal
        ? "Puts a login in front of the whole tool, so someone who has left the company, or never joined it, cannot even load the page. It then tells your application who the person is, so nobody signs in twice."
        : a.kind === "api"
          ? "Stops abusive traffic before it reaches you and applies a rate limit per key. An API without one is taken down by its first badly written client."
          : "Serves images and scripts from near each person, provides the certificate, and absorbs floods of junk traffic before you pay to process them.",
      run: internal ? "No VPN to support. Check the current seat limits on the free plan." : crowd ? "Expect to need a paid plan. Give every page that looks the same to everyone a cache time, even ten seconds, so the edge takes the rush and your server does not." : "The free plan is enough to launch. Paid plans add finer rules.",
      cost: internal ? [0, 0] : crowd || perf ? (size >= 3 ? [25, 250] : [0, 50]) : [0, 0],
      because: internal ? ["kind"] : burst ? ["peaks"] : ["scale"],
      to: ["app", "ingest"],
      alternatives: internal
        ? [{ name: "Company VPN", when: "You already run one and everybody has it." }]
        : [{ name: "CloudFront", when: "Everything else is on AWS and you want one bill." }],
      learn: "edge",
    });

    if (flowing)
      add({
        id: "ingest",
        kind: "queue",
        name: "Data intake",
        pick: heavy ? "Kinesis or managed Kafka" : "A small collector service",
        pickShort: heavy ? "Kinesis or Kafka" : "Small collector",
        why: heavy
          ? "A thousand readings a second is 2.6 billion a month, and machines do not slow down because your database is busy. A durable stream accepts every reading at once and lets the database catch up, so a ten minute outage becomes a delay and not a hole in the data."
          : "Receives readings, checks them, and writes them in batches. One insert of five hundred rows is far cheaper than five hundred inserts.",
        run: heavy ? "Give every device its own key and accept readings over HTTPS or MQTT. Keep at least 24 hours in the stream so you can replay after a bad deploy." : "Runs in the same container as the application. Give every device its own key, and note when each was last heard from, because silence is the fault you will miss.",
        cost: heavy ? [60, 500] : [0, 10],
        because: ["ingest"],
        to: ["series"],
        alternatives: heavy
          ? [{ name: "AWS IoT Core", when: "The senders are physical devices speaking MQTT that need their own identity.", cost: [50, 600] }]
          : [{ name: "A managed MQTT broker", short: "MQTT broker", when: "The senders are small devices on unreliable networks.", cost: [0, 50] }],
        learn: "streaming",
      });

    if (a.offline === "yes" && a.kind !== "api")
      add({
        id: "offline",
        kind: "client",
        name: "Offline copy",
        pick: a.platform === "mobile" ? "SQLite on the phone, with a queue" : "Installable web app with a queue",
        pickShort: "Local copy and queue",
        why: "Work is saved on the device first and sent when there is a signal, so a dead spot never loses anything. Give each action its own number, so one that gets sent twice is only counted once.",
        run: "Decide early what happens when two people change the same thing while offline. Recording movements, such as five taken, is far easier to combine than recording totals.",
        cost: [0, 0],
        because: ["offline"],
        to: ["app"],
        alternatives: [{ name: "Show an error and ask again", short: "No offline mode", when: "Dead spots are rare and last for seconds." }],
        learn: "distributed-time",
      });

    const appCost: Range = strict || perf ? tier([[70, 130], [70, 200], [150, 500], [500, 2500]]) : simple ? [0, 10] : tier([[5, 15], [7, 50], [70, 250], [300, 1500]]);
    add({
      id: "app",
      kind: "service",
      name: a.kind === "api" ? "API server" : "Application",
      pick: strict ? "AWS Fargate in London, two copies" : perf ? "Two or more containers, two zones" : simple ? (solo ? "Render or Fly.io" : "Google Cloud Run") : size >= 2 ? "Cloud Run or Fargate, autoscaled" : "One container on Cloud Run",
      pickShort: strict ? "AWS Fargate, London" : perf ? "Containers, two zones" : size >= 2 ? "Autoscaled containers" : simple ? undefined : "Cloud Run container",
      why: strict
        ? "One application in one codebase, run as two copies so a failed machine is not an outage. Keeping it in the same UK region and account as the data gives an auditor one boundary to look at instead of six."
        : perf
          ? "One application, always running in at least two zones, so a machine or a whole data centre can fail while people carry on working. That second copy is most of what you are paying extra for."
          : simple
            ? "One application in one codebase on a service that deploys from Git. At this size a single small instance is idle almost all day."
            : size >= 2
              ? "Still one application, with more copies added when it is busy and removed when it is not. Splitting it into services now would add network failures without adding capacity."
              : "One application in one codebase. A single container copes comfortably, and adding a second later is a setting and not a rewrite.",
      run: strict ? "Deploys through a pipeline with a recorded approval. Nobody logs in to the servers." : solo ? "Push to Git and it deploys. Roll back with one click." : "A container image, so you can move to another host later.",
      cost: appCost,
      because: strict ? ["compliance"] : perf ? ["budget"] : ["scale", "team"],
      to: ["auth", "db", "cache", "storage", "search", "payments", "live", "calls", "ai", "series"],
      toAsync: ["jobs", "watch", "audit"],
      alternatives: [
        ...(strict ? [{ name: "Azure Container Apps", short: "Azure, UK South", when: "Your organisation or customer is already on Microsoft." }] : [{ name: "A single virtual server", short: "One virtual server", when: "Someone on the team enjoys looking after Linux and will keep doing it.", cost: [5, 40] as Range }]),
        { name: "Kubernetes", when: a.team === "team" ? "You will run several services with different scaling needs, and the infrastructure team wants to own the cluster." : "Not at this team size. It is a job in itself.", cost: [150, 1000] as Range },
      ],
      learn: "containers",
    });

    if (auth)
      add({
        id: "auth",
        kind: "service",
        name: "Sign in",
        pick: a.accounts === "sso" ? "Your company's identity provider" : internal && !strict ? "Cloudflare Access, email codes" : size >= 2 && !strict && a.kind !== "api" ? "Your framework's login, or Keycloak" : strict ? "Auth0, UK region" : a.kind === "api" ? "API keys plus a login portal" : simple ? "Supabase Auth" : a.accounts === "teams" ? (a.kind === "saas" ? "Clerk, with organisations" : "Clerk, with roles") : "Clerk",
        pickShort: a.accounts === "sso" ? "Company login, OIDC" : internal && !strict ? "Cloudflare Access" : size >= 2 && !strict && a.kind !== "api" ? "Framework or Keycloak" : a.kind === "api" && !strict ? "API keys, portal" : undefined,
        why:
          a.accounts === "sso"
            ? "People already have an account with Microsoft, Google or Okta. Use it. When someone leaves the company their access ends that day, and you never store a password."
            : strict
              ? "Two-step sign in for staff, sessions that end, and a record of every login, kept in the UK. These are the first things an auditor asks for and the hardest to build well yourself."
              : internal
                ? "The same front door as above, so there is no second password. People outside the company directory get a code by email."
                : size >= 2 && a.kind !== "api"
                ? "Login services charge for each person, and at this size that can pass $4,000 a month. A login you run yourself costs the price of a small server, provided someone looks after it properly."
              : a.kind === "api"
                ? "Machines use keys, so store only a hash of each one, show it once, and allow two to be active so customers can rotate without downtime."
                : "Password resets, two-step codes and stolen sessions are where small teams leak data. Use a service that does this for a living and spend the time on your product.",
        run:
          a.accounts === "sso"
            ? "One sign in covers both this and the private access above. Map the groups people are already in to roles in your app."
            : a.accounts === "teams"
              ? "Write down what each role may see and do before building a screen. Check it on the server on every request, and limit every query to the person's own records. PostgreSQL row-level security is a good second lock."
              : "Standard sign-in pages, or your own design on top.",
        cost: a.accounts === "sso" ? [0, 0] : strict ? (size >= 2 ? [150, 3000] : [0, 150]) : internal || simple ? [0, 0] : size >= 2 ? [30, 250] : [0, 25],
        because: forced ? (a.payments !== "none" ? ["payments"] : ["kind"]) : strict ? ["accounts", "compliance"] : ["accounts"],
        alternatives:
          a.accounts === "sso"
            ? [{ name: "WorkOS or Auth0", when: "You will sell this to other companies, each with their own login.", cost: [0, 150] }]
            : [
                size >= 2 && !strict && !internal
                  ? { name: "Clerk", when: "You would rather pay for each person than run it. Work out the bill at your real numbers first.", cost: (size >= 3 ? [5000, 20000] : [1000, 4600]) as Range }
                  : { name: "Your framework's own login", short: "Framework login", when: "You use Rails, Django or Laravel, and someone has done this before.", cost: [0, 0] as Range },
                ...(strict ? [{ name: "Keycloak, self-hosted", when: "Nothing about users may leave your own account.", cost: [30, 150] as Range }] : [{ name: "Auth0", when: "Business customers will ask for their own company login.", cost: [0, 150] as Range }]),
              ],
        learn: "identity",
      });

    const dbCost: Range = strict || perf ? tier([[60, 120], [60, 250], [200, 800], [800, 4000]]) : simple ? [0, 25] : tier([[0, 30], [25, 80], [60, 300], [400, 2000]]);
    add({
      id: "db",
      kind: "data",
      name: "Database",
      pick: strict ? "PostgreSQL on RDS, London" : perf ? "PostgreSQL with a standby" : simple ? "Supabase (PostgreSQL)" : size >= 2 ? "Managed PostgreSQL, sized up" : "Managed PostgreSQL",
      pickShort: strict ? "RDS Postgres, London" : perf ? "Postgres + standby" : size >= 2 && !simple ? "Managed Postgres" : undefined,
      why: strict
        ? "Encrypted, in the UK, with a live copy in a second building and backups you can restore to any minute. Access goes through the application, never a shared password."
        : perf
          ? "A standby in a second zone takes over on its own when the first fails. Without one, every other part of this plan waits for one machine to be rebuilt."
          : flowing
            ? "Holds the things with names: users, devices, settings. The readings go in their own store, because they grow a thousand times faster and are deleted on a schedule."
            : "Relational data with rules the database enforces: an order belongs to a customer, and two people cannot take the same slot, seat or winning bid, even in the same second. PostgreSQL also handles JSON, search and job queues, so it replaces several other boxes on this page.",
      run: strict || perf ? "Practise a restore before launch, and again every quarter." : simple ? "The free plan pauses after a week without use, so expect $25 a month once real people depend on it." : "Automatic daily backups. Restore one, once, before you need to.",
      cost: dbCost,
      because: strict ? ["compliance"] : perf ? ["budget"] : ["scale", "budget"],
      alternatives: [
        strict ? { name: "Supabase, London region", short: "Supabase, London", when: "You want less to operate and their higher plan satisfies your auditor.", cost: [25, 600] } : { name: "Neon", when: "Traffic comes in bursts and you want it to cost nothing while idle.", cost: [0, 60] },
        { name: "MySQL", when: "Your team knows it well. The difference is smaller than the argument about it." },
        { name: "DynamoDB", when: "You can list every query in advance and expect very high volume." },
      ],
      learn: "databases-basics",
    });

    if (flowing)
      add({
        id: "series",
        kind: "data",
        name: "Readings store",
        pick: heavy ? "ClickHouse or Tiger Cloud" : "Tiger Cloud (TimescaleDB)",
        pickShort: heavy ? "ClickHouse or Tiger" : "TimescaleDB",
        why: heavy
          ? "At this rate you add hundreds of millions of rows a month, and billions at the top end. A store built for it compresses them and answers chart queries from summaries. An ordinary table gets slower every week until it stops."
          : "PostgreSQL with time-series features: it splits readings by day, compresses old ones and keeps running averages, and you query it with the SQL you already know.",
        run: "Decide today how long raw readings are kept, because it sets the bill. Keep them raw only as long as somebody needs the detail, then keep hourly averages.",
        cost: heavy ? [150, 1500] : [30, 120],
        because: ["ingest"],
        alternatives: [{ name: "A partitioned Postgres table", short: "Partitioned Postgres", when: "Volumes are modest and you would rather have one database.", cost: [0, 50] }],
        learn: "streaming",
      });

    if (size >= 2)
      add({
        id: "cache",
        kind: "data",
        name: "Cache",
        pick: "Managed Redis or Valkey",
        pickShort: "Redis or Valkey",
        why: "At this size the same few pages are asked for constantly. Keeping their answers in memory takes most of the reading away from the database, which is cheaper than a bigger database.",
        run: "Only ever a copy. The app must still work, slowly, when this is empty.",
        cost: size >= 3 ? [50, 500] : [10, 80],
        because: ["scale"],
        alternatives: [{ name: "Cache pages at the edge", short: "Edge caching", when: "Most pages look the same to everyone.", cost: [0, 25] }],
        learn: "caching",
      });

    if (a.media !== "none")
      add({
        id: "storage",
        kind: "data",
        name: "File storage",
        pick: strict ? "Amazon S3, London" : simple ? "Supabase Storage" : "Cloudflare R2",
        why: "Files go in object storage and the database keeps only their names. Browsers upload straight to it with a short-lived link, so a large file never ties up your server.",
        run: strict
          ? "Private by default, encrypted, every download logged, links that expire in minutes."
          : simple
            ? "Included with the database above. Check type and size before accepting an upload, and strip location data from photos."
            : "Under two cents per gigabyte a month and nothing for downloads. Check type and size before accepting an upload, and make smaller copies of photos, because phones upload enormous ones.",
        cost: simple ? [0, 0] : size >= 2 ? [5, 150] : [0, 10],
        because: strict ? ["media", "compliance"] : ["media"],
        alternatives: [strict ? { name: "Azure Blob Storage", short: "Azure Blob", when: "The rest of the system is on Azure." } : { name: "Amazon S3", when: "You are already on AWS. Watch the download charges.", cost: [1, 200] }],
        learn: "storage-media",
      });

    if (a.media === "video")
      add({
        id: "video",
        kind: "external",
        name: "Video playback",
        pick: "Mux",
        why: "Phones, laptops and slow trains each need a different version of the same video. A video service makes them all and serves the right one. Building that yourself is a product of its own.",
        run: "Basic encoding is free, then about $0.003 per stored minute a month. The first 100,000 minutes watched each month are free.",
        cost: size >= 2 ? [50, 1500] : [0, 60],
        usage: "video minutes stored and watched",
        because: ["media"],
        alternatives: [{ name: "Cloudflare Stream", when: "You want it on the same bill as the edge network." }],
        learn: "storage-media",
      });

    if (a.realtime !== "none") {
      const chat = a.realtime === "collab";
      add({
        id: "live",
        kind: "service",
        name: chat ? "Chat and live sync" : "Live updates",
        pick: !chat ? (crowd ? "A small cached file, checked often" : "Server-sent events") : strict ? "WebSockets on your own servers" : simple ? "Supabase Realtime" : "Ably",
        pickShort: chat && strict ? "Your own WebSockets" : !chat && crowd ? "Cached, polled" : undefined,
        why: !chat && crowd
          ? "Holding a connection open for every person watching is expensive with a crowd. Publish the latest figures as one small file, let the edge hold it for a few seconds, and have each screen fetch it. Half a million people then cost you about one request every few seconds."
          : !chat
          ? "News only travels one way, from server to screen. Server-sent events do that over an ordinary web connection and reconnect by themselves, so there is no extra service."
          : strict
            ? "Messages here are part of the record, so they are saved in your own database first and sent to the screen second. No third party sees their contents."
            : "Holding thousands of open connections is a different job from answering requests. A managed service does it. Save each message in your database first, then send it, so a dropped connection never loses one.",
        run: !chat ? `${crowd ? "Suits news that is the same for everyone. Send personal messages another way." : "Runs inside the application."}${a.platform === "mobile" ? " Phones that are locked need push notifications, through Apple and Google." : ""}` : "Design for people going through a tunnel: on reconnect, ask for everything since the last message seen.",
        cost: !chat || simple ? [0, 0] : strict ? [10, 80] : size >= 2 ? [29, 800] : [0, 29],
        because: strict && chat ? ["realtime", "compliance"] : ["realtime"],
        alternatives: !chat
          ? [crowd ? { name: "Server-sent events", when: "Each person sees something different." } : { name: "Ask again every 30 seconds", short: "Polling", when: "Half a minute late is fine. It usually is." }]
          : [{ name: strict ? "Ably" : "Your own WebSockets", when: strict ? "Your agreement with them covers this data." : "Connection charges grow past the cost of an engineer's time.", cost: strict ? [29, 300] : [10, 200] }],
        learn: "realtime",
      });
    }

    if (a.calls === "yes")
      add({
        id: "calls",
        kind: "external",
        name: "Video calls",
        pick: strict ? "Twilio Video, EU media region" : "Daily",
        pickShort: strict ? "Twilio Video, EU" : undefined,
        why: strict
          ? "Live video between two home networks fails in ways that take years to learn. Buy it, pin the media to Ireland or Germany, and keep recording off unless you have a reason and consent."
          : "Live video between two home networks fails in ways that take years to learn. A service handles the awkward routers, the bad connections and the echo.",
        run: strict ? "About $0.004 per person per minute. They do not promise every byte stays in region, so put that in your risk assessment." : "The first 10,000 minutes a month are free, then about $0.004 per person per minute.",
        cost: strict ? [10, 300] : size >= 2 ? [100, 4000] : [0, 100],
        usage: "call minutes, counted per person",
        because: strict ? ["calls", "compliance"] : ["calls"],
        alternatives: [{ name: "LiveKit", when: "You may want to host the video servers yourself one day.", cost: [0, 500] }],
        learn: "realtime",
      });

    if (a.search === "fulltext") {
      const engine = size >= 2 && !strict;
      add({
        id: "search",
        kind: "data",
        name: "Search",
        pick: engine ? "Typesense or Algolia" : "PostgreSQL full-text search",
        pickShort: engine ? undefined : "Postgres full-text",
        why: engine
          ? "With this many people searching, spelling mistakes and ranking become part of the product. A search engine is built for that. It holds a copy, so plan how it stays in step with the database."
          : "Already in your database and good enough for hundreds of thousands of items. Nothing to keep in step, and results respect the same permissions as everything else.",
        run: engine ? "Rebuild the whole index from the database whenever you like. If you cannot, it has become a second source of truth." : "One index. Add a trigram index as well if people misspell names.",
        cost: engine ? [30, 400] : [0, 0],
        because: ["search", "scale"],
        alternatives: [engine ? { name: "PostgreSQL full-text search", short: "Postgres full-text", when: "Exact words are enough.", cost: [0, 0] } : { name: "Typesense or Algolia", when: "People complain that they typed it slightly wrong and found nothing.", cost: [0, 100] }],
        learn: "search",
      });
    }

    if (a.ai !== "none")
      add({
        id: "ai",
        kind: "external",
        name: a.ai === "knowledge" ? "AI over your documents" : "AI features",
        pick: strict ? (a.ai === "knowledge" ? "Amazon Bedrock plus pgvector" : "Amazon Bedrock") : a.ai === "knowledge" ? "Model API plus pgvector" : "A hosted model API",
        why:
          (a.ai === "knowledge"
            ? "Split documents into passages, store them in the database you already have with pgvector, find the relevant ones, and have the model answer only from those, with links. If nothing relevant is found, it should say so."
            : "Call a hosted model from a background job, never from the browser, where the key would be visible.") +
          (a.compliance === "health" ? " Here it drafts and a clinician approves. Nothing it writes reaches a record or a patient unread." : ""),
        run: strict ? "It stays inside the AWS account you already have, which is one supplier fewer to assess. Confirm that the model you choose is served from London, that nothing is kept or used for training, and log what you send." : "Set a hard monthly spending limit on day one, and keep fifty real examples to test every change against.",
        cost: size >= 2 ? [50, 2000] : [5, 100],
        usage: "AI use, by the amount of text",
        because: a.compliance === "health" ? ["ai", "compliance"] : ["ai"],
        alternatives: [{ name: "An open model you host", short: "Self-hosted model", when: "Text may not leave your servers. Expect a large fixed bill for the hardware.", cost: [400, 3000] }],
        learn: a.ai === "knowledge" ? "retrieval" : "llm-guardrails",
      });

    if (a.payments !== "none")
      add({
        id: "payments",
        kind: "external",
        name: "Payments",
        pick: a.payments === "subs" ? "Stripe Billing" : a.payments === "split" ? "Stripe Connect" : "Stripe Checkout",
        why:
          a.payments === "split"
            ? "Holding other people's money is a regulated activity. Connect checks who each seller is, takes your commission and pays them. You can still be left paying for refunds and disputed payments, so decide who carries that and write it in your terms."
            : a.payments === "subs"
              ? "Failed cards, upgrades in the middle of a month, refunds and tax are most of the work in subscriptions. This does them, and gives customers a page to cancel on."
              : "The card form is on Stripe's page, not yours, so card numbers never reach your server and the security paperwork is the shortest kind.",
        run:
          (a.payments === "subs" ? "0.7% on top of card fees. " : a.payments === "split" ? "Extra fees for each paid-out seller. " : "UK cards cost 1.5% plus 20p per payment. ") +
          "Mark an order paid only when Stripe's message arrives, and expect the same message twice.",
        cost: [0, 0],
        usage: a.payments === "subs" ? "card fees, plus 0.7% for subscriptions" : a.payments === "split" ? "card fees, plus seller payout fees" : "card fees on each payment",
        because: ["payments"],
        alternatives: [
          a.payments === "split"
            ? { name: "Mangopay", when: "You mostly operate in Europe and need to hold money for longer." }
            : { name: "Paddle", when: "You sell software abroad and want someone else to deal with sales tax. Higher fees." },
        ],
        learn: "payments",
      });

    if (jobs)
      add({
        id: "jobs",
        kind: "queue",
        name: "Background jobs",
        pick: size >= 2 ? "Amazon SQS and a worker" : "A jobs table in Postgres",
        pickShort: size >= 2 ? "SQS and a worker" : "Jobs in Postgres",
        why: "Sending email, resizing photos and reacting to payments should not keep someone waiting on a spinner. They are written down and done a moment later, and tried again if they fail.",
        run: size >= 2 ? "$0.40 per million messages. Keep the ones that fail five times and look at them." : "A library such as pg-boss. No new service, and the job is saved in the same step as the order that caused it.",
        cost: size >= 2 ? [5, 60] : [0, 0],
        because: ["scale", ...(a.payments !== "none" ? ["payments"] : a.media !== "none" ? ["media"] : [])],
        toAsync: ["mail", "video", "ai"],
        alternatives: [size >= 2 ? { name: "A jobs table in Postgres", short: "Jobs in Postgres", when: "Under about a hundred jobs a second.", cost: [0, 0] } : { name: "Amazon SQS", when: "You already run on AWS.", cost: [0, 5] }],
        learn: "queues",
      });

    if (sendsMail)
      add({
        id: "mail",
        kind: "external",
        name: "Email",
        pick: strict ? "Amazon SES, London" : "Resend",
        why:
          "Receipts, password resets and reminders have to arrive. Mail sent from your own server goes to spam." +
          (strict ? " Say that there is a message waiting, and never what it says." : ""),
        run: strict ? "Set up SPF, DKIM and DMARC on your domain first." : "Free for 3,000 emails a month, then $20 for 50,000. Set up SPF, DKIM and DMARC on your domain first.",
        cost: size >= 2 ? [20, 200] : [0, strict ? 10 : 20],
        because: a.payments !== "none" ? (auth ? ["payments", "accounts"] : ["payments"]) : auth ? ["accounts"] : ["realtime"],
        alternatives: [{ name: "Postmark", when: "You want separate streams for receipts and newsletters.", cost: [15, 60] }],
        learn: "queues",
      });

    if (strict || (a.accounts === "teams" && (size >= 1 || a.kind === "internal")))
      add({
        id: "audit",
        kind: "data",
        name: "Audit log",
        pick: "Append-only table, copied out",
        pickShort: "Append-only table",
        why: strict
          ? "Who opened which record, when, and what changed. Reading counts as well as editing. It is the first thing asked for after an incident and cannot be recreated afterwards."
          : "Once people have different powers, someone will ask who changed this. A line for each change answers it.",
        run: strict ? "The application can add lines and cannot change or delete them. Copy daily to storage that is locked against deletion." : "One table, written in the same step as the change.",
        cost: strict ? [0, 20] : [0, 0],
        because: strict ? ["compliance"] : ["accounts"],
        alternatives: [{ name: "Database change capture", short: "Change capture", when: "You also need to catch changes made outside the application." }],
        learn: "appsec",
      });

    add({
      id: "watch",
      kind: "external",
      name: "Monitoring",
      pick: strict || perf || size >= 2 ? "Sentry, metrics and a pager" : "Sentry and an uptime check",
      pickShort: strict || perf || size >= 2 ? "Sentry, metrics, pager" : "Sentry, uptime check",
      why: perf || size >= 2 ? "You asked it to carry real load, so somebody has to know within minutes when it does not. Alert on what people feel, such as failed or slow requests, and not on processor use." : "Tells you about a fault before a customer does. Set it up in the first week, because the first real bug will be in something you were sure about.",
      run: strict ? "Remove personal details before an error leaves your servers. Use their EU data region." : perf || size >= 2 ? "The free plan covers one person. The team plan is $29 a month." : "The free plan covers one person and 5,000 errors a month.",
      cost: strict || perf || size >= 2 ? (size >= 3 ? [100, 800] : [29, 120]) : [0, 0],
      because: perf ? ["budget"] : strict ? ["compliance"] : ["scale"],
      alternatives: [{ name: "Grafana Cloud", when: "You want metrics, logs and traces in one place and will build the dashboards.", cost: [0, 150] }],
      learn: "observability",
    });
  }

  const present = new Set(out.map((c) => c.id));
  const components = out.map((c) => {
    const alt = swaps[c.id] === undefined ? undefined : c.alternatives[swaps[c.id]];
    const base = { ...c, to: c.to?.filter((x) => present.has(x)), toAsync: c.toAsync?.filter((x) => present.has(x)) };
    if (!alt) return base;
    return { ...base, pick: alt.name, pickShort: alt.short, why: `You switched to this. It is the better choice when: ${alt.when.charAt(0).toLowerCase()}${alt.when.slice(1)}`, run: `Our suggestion was ${c.pick}. ${c.run}`, cost: alt.cost ?? c.cost };
  });

  const cost: Range = components.reduce<Range>((s, c) => [s[0] + c.cost[0], s[1] + c.cost[1]], [0, 0]);

  return {
    answers: a,
    headline: headline(a, isStatic, { strict, heavy, perf, size, simple }),
    components,
    buy: buyFirst(a, isStatic, size, strict),
    conflicts: conflictsIn(a, { strict, heavy, solo: solo && raw.team === "solo", cheap: cheap && raw.budget === "free", size, forced: forced && raw.accounts === "none" }),
    duties: dutiesFor(a, isStatic),
    later: laterFor(a, isStatic, { size, strict, heavy, flowing }),
    steps: stepsFor(a, isStatic, { strict, heavy, auth, flowing }),
    cost,
    usage: [...new Set(components.map((c) => c.usage).filter((u): u is string => Boolean(u)))],
  };
}

function headline(a: Answers, isStatic: boolean, f: { strict: boolean; heavy: boolean; perf: boolean; size: number; simple: boolean }): string {
  if (isStatic) return "You do not need a server or a database. This is a set of files on a fast network, and it will still be working in five years if you forget about it.";
  if (a.compliance === "health") return "The traffic is the easy part. What shapes this system is that it holds health data: keep it in the UK, in as few places as possible, with a record of who looked at what.";
  if (f.strict) return "The rules shape this more than the traffic does. One application, one region, few suppliers, and a record of every access.";
  if (f.heavy) return "This is a data system with a website attached. Take readings in safely, store them compactly, decide how long to keep them, and the dashboards are the simple part.";
  if (f.size >= 3) return "This is real scale, and it is still one application with one main database. What changes is that copies, caching and measurement stop being optional.";
  if (f.perf) return "You asked for it to stay up, so there are two of everything that would otherwise take it down alone. That is where the extra cost goes.";
  if (f.size === 2) return "Busy enough to need more than one server and a cache, and nowhere near enough to need separate services.";
  if (f.simple) return "This is a small system, and that is good news. One application and one database, on services that look after themselves.";
  return "One application, one database, and a few services you rent instead of building. It has room to grow several times over before any of this has to change.";
}

function buyFirst(a: Answers, isStatic: boolean, size: number, strict: boolean): Plan["buy"] {
  const plain = size === 0 && a.ai === "none" && a.ingest === "none" && a.platform === "web" && !strict;
  if (a.kind === "commerce" && size <= 1 && a.ai === "none" && !strict)
    return { name: "Shopify or Square Online", why: "They already do the catalogue, orders, collection times, card payments and photo uploads for a monthly fee. Build your own only if the way you sell does not fit them. If it does fit, this will save you months." };
  if (isStatic && a.team === "solo") return { name: "Squarespace or WordPress.com", why: "If you would rather not touch code at all, these do the same job for a monthly fee. The plan below is cheaper and faster, and it asks you to use Git." };
  if (a.kind === "marketplace" && plain && a.payments !== "split" && a.calls === "none") return { name: "Cal.com, Acuity or Calendly", why: "If this is mainly people booking a time with you, it exists already. Try it for a month. What it cannot do is your specification." };
  if (a.kind === "internal" && plain && a.realtime !== "collab") return { name: "Retool, or a good spreadsheet", why: "For a tool a few dozen colleagues use, an internal-tool builder on top of one database can be working this week. Build it properly once you know which parts people actually use." };
  return null;
}

function conflictsIn(a: Answers, f: { strict: boolean; heavy: boolean; solo: boolean; cheap: boolean; size: number; forced: boolean }): Plan["conflicts"] {
  const out: Plan["conflicts"] = [];
  if (f.forced) out.push({ field: "accounts", text: "You said no accounts, but this cannot work without knowing who people are, so the plan includes sign in." });
  if (a.kind === "commerce" && a.payments === "none") out.push({ field: "payments", text: "A shop with no payments. If people pay in person that is fine. Otherwise, change payments." });
  if (f.strict && f.solo) out.push({ field: "team", text: "Sensitive data run by one person is a risk in itself. Somebody else must be able to respond when you are ill, and you should have the setup reviewed before launch." });
  if (f.strict && f.cheap) out.push({ field: "budget", text: "You want this cheap, and the data rules set a floor on the cost. The plan follows the rules." });
  if (f.heavy && f.cheap) out.push({ field: "budget", text: "That volume of data cannot be stored for almost nothing. Sending readings less often is the biggest saving available." });
  if (a.peaks === "burst" && a.kind !== "content") out.push({ field: "peaks", text: "Rushes are what break systems like this. Rehearse one at twice the size you expect, and decide what people see if it overflows. A waiting page is better than an error." });
  if (f.size >= 3 && f.cheap) out.push({ field: "scale", text: "More than a million people a month on a minimal budget do not go together. Check the number, because most first years are far smaller." });
  if (f.size >= 2 && f.solo) out.push({ field: "team", text: "This many people depending on one person means there is nobody to cover a holiday. Plan for a second pair of hands." });
  if (a.calls === "yes" && a.compliance === "none") out.push({ field: "compliance", text: "Faces, voices and bookings are personal data, so some rules do apply." });
  else if (a.accounts !== "none" && a.compliance === "none") out.push({ field: "compliance", text: "An account with a name or an email address is personal data, so ordinary data protection applies." });
  return out;
}

function dutiesFor(a: Answers, isStatic: boolean): Plan["duties"] {
  const out: Plan["duties"] = [];
  const ico = "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/";
  if (a.compliance === "health") {
    out.push(
      { text: "Health data is special category data. You need a lawful basis and a separate condition for using it, written down before you collect any.", url: `${ico}lawful-basis/special-category-data/what-is-special-category-data/`, source: "ICO" },
      { text: "Do a data protection impact assessment before launch. Expect one to be required for health data at any scale.", url: `${ico}accountability-and-governance/data-protection-impact-assessments-dpias/`, source: "ICO" },
      { text: "If you make software used in care in England, clinical safety standard DCB0129 applies to you as the manufacturer. It needs a hazard log and a named clinical safety officer.", url: "https://digital.nhs.uk/services/clinical-safety/clinical-risk-management-standards", source: "NHS England" },
      { text: "Selling to the NHS also means the DTAC assessment and the Data Security and Protection Toolkit.", url: "https://www.dsptoolkit.nhs.uk/", source: "NHS DSPT" },
      { text: "Sign a data processing agreement with every supplier below, and record which country each one uses." },
      { text: "Decide how long each kind of record is kept, and how a person gets a copy of theirs. Record calls only with a reason and clear consent." },
      { text: "Agree how much data you could bear to lose and how long you could be down, in minutes. Those two numbers decide the backup plan, so write them down and test them." },
    );
  } else if (a.compliance === "regulated") {
    out.push(
      { text: "Find out which rules bind you before choosing suppliers. Financial and public sector buyers each have their own list, and it decides where data may live." },
      { text: "Keep a register of suppliers, what each one holds, and how you would leave them." },
      { text: "Get an independent penetration test before launch and keep the report." },
    );
  } else if (a.compliance === "gdpr" || a.accounts !== "none" || (a.payments !== "none" && !isStatic)) {
    out.push(
      { text: "Collect only what you use, say so in a privacy notice, and be able to delete a person completely, including from your suppliers.", url: ico, source: "ICO" },
      { text: "Choose a UK or EU region when you create each service. Most cannot be moved afterwards." },
    );
  }
  if (a.team === "solo" && !isStatic) out.push({ text: "Make sure a second person can reach the hosting, the domain and the code. Most small systems are lost through a forgotten account and not a fault." });
  if (a.payments !== "none")
    out.push({ text: "Send people to the hosted payment page and never to a card form of your own. That keeps you eligible for the shortest card-security questionnaire.", url: "https://www.pcisecuritystandards.org/faq/articles/Frequently_Asked_Question/how-does-an-e-commerce-merchant-meet-the-saq-a-eligibility-criteria-for-scripts/", source: "PCI Council" });
  return out;
}

function laterFor(a: Answers, isStatic: boolean, f: { size: number; strict: boolean; heavy: boolean; flowing: boolean }): Plan["later"] {
  if (isStatic)
    return [
      { name: "A server and a database", when: "people need to log in, or save something" },
      { name: "A content management system", when: "someone who does not use Git has to write" },
    ];
  const out: Plan["later"] = [];
  if (f.size < 2) out.push({ name: "A cache", when: "you have measured the same slow query running over and over" });
  out.push({ name: "A read replica", when: f.size >= 2 ? "the database is busy with reads even after caching" : "caching has stopped being enough" });
  out.push({ name: "Separate services", when: "two teams keep blocking each other's releases" });
  if (a.team !== "team") out.push({ name: "Kubernetes", when: "somebody's whole job is running it" });
  if (a.search === "filters") out.push({ name: "A search engine", when: "people say they cannot find things that are there" });
  if (!f.flowing) out.push({ name: "Kafka", when: "several systems need to read the same stream of events" });
  if (a.platform === "web" && a.kind !== "api" && a.kind !== "internal") out.push({ name: "A phone app", when: "regular users ask for something a browser cannot do" });
  return out.slice(0, 5);
}

function stepsFor(a: Answers, isStatic: boolean, f: { strict: boolean; heavy: boolean; auth: boolean; flowing: boolean }): string[] {
  if (isStatic) return ["Put one page live on your own domain today.", "Add the rest of the content.", "Add the uptime check and tell people."];
  const s: string[] = [];
  if (f.strict) s.push("Write the risk assessment and choose the region. Both are painful to change later.");
  s.push("Get an empty application deploying from Git to the real address, with error tracking on.");
  if (f.flowing) s.push("Send test readings at the full expected rate and leave it running for a day before building any screens.");
  s.push(f.auth ? "Add the database and sign in, then practise restoring a backup." : "Add the database, then practise restoring a backup.");
  const core: Record<string, string> = {
    commerce: "Build one complete order, from product page to the shop seeing it.",
    marketplace: "Build one complete booking between two real people, both sides of it.",
    social: "Build posting and reading. Leave likes, follows and notifications until people post without being asked.",
    internal: "Build the one screen that replaces the worst spreadsheet, and watch someone use it.",
    api: "Build one endpoint with a key, a rate limit and documentation, and have a customer call it.",
    telemetry: "Build one dashboard an operator would leave open all day.",
  };
  s.push(core[a.kind] ?? "Build the one thing people will come back for, end to end, and put five people on it.");
  if (a.payments !== "none") s.push("Add payments, and test a refused card, a refund and a message that arrives twice.");
  if (a.calls === "yes") s.push("Add calls and test them from a phone on mobile data, not from the office.");
  if (a.ai !== "none") s.push(a.compliance === "health" ? "Add AI drafts last, with the approval step built first." : "Add AI last, with a spending limit and a set of examples to test against.");
  if (f.strict) s.push("Have someone independent try to break in, and fix what they find before real data goes in.");
  return s;
}

function signature(p: Plan): Set<string> {
  return new Set(p.components.map((c) => `${c.id}:${c.pick}`));
}

export interface Ask {
  field: string;
  changes: number;
}

export function worthAsking(known: Answers, limit = 3): Ask[] {
  const base = complete(known);
  const now = signature(plan(base));
  return fields
    .filter((f) => !(f.id in known))
    .map((f) => {
      let changes = 0;
      for (const o of f.options) {
        const next = signature(plan({ ...(f.id === "kind" ? known : base), [f.id]: o.id }));
        const diff = [...next].filter((x) => !now.has(x)).length + [...now].filter((x) => !next.has(x)).length;
        changes = Math.max(changes, Math.ceil(diff / 2));
      }
      return { field: f.id, changes };
    })
    .filter((x) => x.changes > 0)
    .sort((x, y) => (y.field === "kind" ? 1 : 0) - (x.field === "kind" ? 1 : 0) || y.changes - x.changes)
    .slice(0, limit);
}

export function money([lo, hi]: Range): string {
  const r = (n: number) => (n >= 1000 ? Math.round(n / 100) * 100 : n >= 100 ? Math.round(n / 10) * 10 : Math.round(n)).toLocaleString("en-GB");
  if (hi === 0) return "$0";
  return `$${r(lo)} to $${r(hi)}`;
}

export function encode(known: Answers, swaps: Record<string, number>): string {
  const a = fields.filter((f) => f.id in known).map((f) => `${f.id}:${known[f.id]}`);
  const s = Object.entries(swaps).map(([k, v]) => `~${k}:${v}`);
  return [...a, ...s].join(",");
}

export function decode(raw: string | null): { known: Answers; swaps: Record<string, number> } {
  const known: Answers = {};
  const swaps: Record<string, number> = {};
  for (const pair of (raw ?? "").split(",").slice(0, 60)) {
    const [k, v] = pair.split(":");
    if (!k || !v) continue;
    if (k.startsWith("~")) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0 && n < 5) swaps[k.slice(1)] = n;
    } else if (fieldById.get(k)?.options.some((o) => o.id === v)) known[k] = v;
  }
  return { known, swaps };
}

export function toMarkdown(p: Plan, description: string, link: string): string {
  const line = (s: string) => `- ${s}`;
  return [
    "# Architecture plan",
    "",
    ...(description ? [`> ${description.replace(/\s+/g, " ").trim()}`, ""] : []),
    p.headline,
    "",
    `Estimated running cost: ${money(p.cost)} a month in US dollars, prices checked ${PRICES_CHECKED}.${p.usage.length ? ` Plus: ${p.usage.join("; ")}.` : ""}`,
    "",
    "## What this is based on",
    ...fields.map((f) => line(`${f.name}: ${labelOf(f.id, p.answers[f.id])}`)),
    ...(p.buy ? ["", "## Before you build", `${p.buy.name}. ${p.buy.why}`] : []),
    ...(p.conflicts.length ? ["", "## Check these", ...p.conflicts.map((c) => line(c.text))] : []),
    "",
    "## Components",
    ...p.components.flatMap((c) => ["", `### ${c.name}: ${c.pick}`, `${money(c.cost)} a month`, "", c.why, "", c.run, "", ...c.alternatives.map((x) => line(`Instead: ${x.name}. ${x.when}`))]),
    ...(p.duties.length ? ["", "## Rules to follow", ...p.duties.map((d) => line(d.url ? `${d.text} (${d.source}: ${d.url})` : d.text))] : []),
    "",
    "## Build it in this order",
    ...p.steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    "## Left out on purpose",
    ...p.later.map((l) => line(`${l.name}, until ${l.when}`)),
    "",
    `Made with ${link}`,
    "",
  ].join("\n");
}
