import type { Card } from "./types";

export const caseStudies3: Card[] = [
  {
    id: "github",
    title: "GitHub: partitioning a monolith's database under load",
    summary:
      "How GitHub split one MySQL cluster by table group without downtime, held the boundaries with linters, chose Vitess for some moves and not others, and replaced Elasticsearch with a code search engine of its own.",
    track: "case-study",
    topics: [
      {
        id: "gh-one-cluster",
        title: "One cluster, one blast radius: why GitHub split tables before rows",
        level: "intermediate",
        body: [
          "GitHub.com began as a Ruby on Rails application on a single MySQL database. Over the years it gained separate databases for some features, read replicas and ProxySQL, but the core data, user profiles, repositories, issues and pull requests, stayed in one cluster called mysql1. The usual answer to growth was a bigger machine, and GitHub moved mysql1 onto bigger machines repeatedly. That works until the load grows faster than the hardware you can buy.",
          "The cost is not only capacity. GitHub's own sentence is that any incident negatively affecting mysql1 would affect all features that stored their data on that cluster. Blast radius is the set of things that fail together, and with one cluster that set is the whole product. The way this breaks in production is contention: in a March 2020 post-incident analysis GitHub traced disruptions to resource contention in mysql1 after unexpected variations in database load.",
          "The first move was not new. In 2014 GitHub moved one of its largest tables onto an isolated cluster, which freed buffer pool space on the core cluster, added failover and storage flexibility, and forced the application to manage several connections and route each query to the right one. That is functional, or vertical, partitioning: whole tables live on different clusters. The 2019 work set out to make that routine, with better tooling for partitioning relational databases.",
          "A vertical split was chosen over sharding because it moves tables whole. Every row of a table still lives in one place, so joins and transactions inside the moved group keep working, queries need no routing key, and the application only has to know which connection a model uses. Sharding by id splits a table itself and puts a shard key on every query. The vertical split has a ceiling, since a table too big for one primary stays too big, and GitHub's post defers horizontal partitioning to a later one.",
          "The numbers GitHub published are about load per host. In 2019 mysql1 averaged 950,000 queries a second, 900,000 on replicas and 50,000 on the primary. In 2021, spread across several clusters, the total was 1,200,000, with 1,125,000 on replicas and 75,000 on primaries. GitHub states a 50 per cent load reduction on the database hosts housing the data that once was on mysql1. That is a statement about each host being less loaded while the fleet served more traffic, not about total work falling."
        ],
        why: "Teams reach for sharding because it is the famous answer, and then pay for a shard key in every query and every transaction. A vertical split solves the first problem, isolation and headroom, without that tax.",
        diagram: {
          caption: "Vertical partitioning moves whole table groups. Sharding would cut tables themselves.",
          columns: [
            [
              { id: "app", label: "Rails monolith", sub: "One application, many models", kind: "service" },
            ],
            [
              { id: "core", label: "mysql1 (core)", sub: "Users, repos, issues, PRs", kind: "data" },
              { id: "shard", label: "Shard every table", sub: "Shard key on every query", kind: "data", alternative: true },
            ],
            [
              { id: "moved", label: "Moved table groups", sub: "Whole tables, own cluster", kind: "data", why: "Joins inside a group still work because no table is cut." },
            ],
          ],
          edges: [
            { from: "app", to: "core", label: "all features" },
            { from: "core", to: "moved", label: "tables move whole" },
            { from: "app", to: "shard", label: "rejected first" },
          ],
        },
        check: {
          prompt: "What does a vertical split buy that sharding does not?",
          options: [
            "Whole tables move, so joins within a group still work",
            "Every table is cut by key so each node holds less data",
            "A single primary can hold a table of any size forever",
            "Queries are routed by a shard key chosen per feature",
          ],
          correctIndex: 0,
          explain:
            "Moving tables whole keeps each table's rows in one place, so joins and transactions inside the group survive and no shard key is needed. The price is that a table too big for one primary stays too big.",
        },
        checks: [
          {
            prompt: "What did GitHub state about the 50 per cent load reduction?",
            options: [
              "Average load on the hosts that once held mysql1 data halved",
              "Total queries per second across all clusters halved in 2021",
              "Replica traffic fell by half once the primary was upgraded",
              "Incident counts halved because the monolith was split up",
            ],
            correctIndex: 0,
            explain:
              "The post reports a 50 per cent load reduction on database hosts housing data that once was on mysql1. Total queries per second actually rose between 2019 and 2021.",
          },
        ],
        sources: [
          {
            label: "GitHub Engineering, Partitioning GitHub's relational databases to handle scale",
            url: "https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/",
            supports:
              "The single mysql1 cluster, the blast radius sentence, the 2019 start, vertical partitioning, the query rates for 2019 and 2021 and the 50 per cent load reduction.",
          },
          {
            label: "GitHub, Making MySQL better at GitHub",
            url: "https://github.blog/2014-09-02-making-mysql-better-at-github/",
            supports:
              "The 2014 move of one of the largest tables to an isolated cluster, freeing buffer pool space and requiring the application to route queries across clusters.",
          },
          {
            label: "GitHub, February service disruptions post-incident analysis",
            url: "https://github.blog/news-insights/company-news/february-service-disruptions-post-incident-analysis/",
            supports:
              "That the 2020 disruptions involved resource contention in the mysql1 cluster after unexpected variations in database load.",
          },
        ],
      },
      {
        id: "gh-schema-domains",
        title: "A partition boundary you can lint is one you can keep",
        level: "advanced",
        body: [
          "Moving tables to another cluster only works if nothing joins across the gap afterwards, and in a Rails monolith that has grown for a decade, nobody knows what joins what. GitHub's answer was the schema domain: a group of tightly coupled tables that are frequently used together in queries and transactions. The post gives examples, gists with gist_comments and starred_gists, repositories with issues and pull_requests, users with avatars, gpg_keys and public_keys. The assignment lives in a file, db/schema-domains.yml, and a linter checks that the file matches the schema and that every table has a domain.",
          "A domain is only a claim until something enforces it, so GitHub built two linters. The query linter allows only tables from one schema domain in a single query. It runs in development and test and in CI, so a new cross-domain join fails the build before it ships. Known violations were not fixed in one sweep: they carry an exemption annotation, cross-schema-domain-query-exempted, which turns hidden coupling into a counted, greppable list of debts.",
          "Removing those violations was ordinary Rails work with a specific vocabulary. Replace includes with preload so the association loads in a second query instead of a join, use the disable_joins option on has_many through, or do the join in application code. Each change shipped behind a Scientist experiment, which runs the old and new path and compares the results, so a rewritten query that returned different rows showed up as a mismatch and not as a customer report.",
          "Queries are visible to a static check. Transactions are not, because which tables a transaction touches depends on the code path that ran. So the transaction linter verifies that all tables used together in one transaction belong to the same schema domain, and runs in production with heavy sampling to keep its cost low. A transaction spanning two clusters cannot be atomic, so every hit is a decision: change the code path, change the data model, or, for a polymorphic table such as reactions, split it into domain-specific tables.",
          "The post does not publish the procedure that produced the domains in the first place, so the honest reading is that co-use in queries and transactions defined them and the linters' output refined them. What it does show is the order of work. Declare the boundary, make the build fail on crossings, burn down the exemptions, and only then move the tables.",
          "The argument that a lint rule is the only durable way to hold the boundary is simple. A diagram, a wiki page or a review convention depends on every author remembering it on every change, and the cost of crossing the line is a single join that looks innocent. A check in CI is applied to every change by something that does not get tired, and it fails loudly at the moment the violation is cheapest to fix. The way this breaks in production without it is that the boundary erodes one reasonable-looking query at a time, and the day the tables move, nobody can say which of them still work."
        ],
        why: "A partition is a promise about what will never be queried together. Without a mechanical check the promise decays at the pace of the team's turnover, and the move fails on the one query nobody remembered.",
        inPractice:
          "In GitHub's account the query linter ran in development, test and CI, and the transaction linter ran in production with heavy sampling. The split matters: static analysis catches what the code says, sampling catches what the code does.",
        check: {
          prompt: "Why does GitHub run the transaction linter in production, sampled?",
          options: [
            "The tables in a transaction depend on which code path runs",
            "The query linter cannot read any SQL written inside Rails",
            "Production traffic is the only place with a schema domain",
            "Sampling guarantees that every cross-domain write is caught",
          ],
          correctIndex: 0,
          explain:
            "Which tables a transaction touches is decided at run time by the path taken, so a static check misses some. Heavy sampling keeps the cost low, and it does not promise to catch every violation.",
        },
        checks: [
          {
            prompt: "What did the exemption annotation do for the query linter?",
            options: [
              "It marked known violations so new ones could still fail CI",
              "It disabled the linter for any table that carried a domain",
              "It rewrote cross-domain joins into two separate queries",
              "It let a team move a table without a Scientist experiment",
            ],
            correctIndex: 0,
            explain:
              "Existing cross-domain queries were exempted by annotation so CI could block new ones immediately, while the exempted list became a visible backlog to burn down.",
          },
        ],
        sources: [
          {
            label: "GitHub Engineering, Partitioning GitHub's relational databases to handle scale",
            url: "https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/",
            supports:
              "Schema domains, db/schema-domains.yml, the query linter and its exemption annotation, the preload and disable_joins fixes, Scientist, and the sampled production transaction linter.",
          },
        ],
      },
      {
        id: "gh-write-cutover",
        title: "The copy is easy, the cutover is the outage",
        level: "advanced",
        body: [
          "Copying a table group to a new cluster is a solved problem: attach the destination as a replica and let MySQL replication stream the data while the source keeps serving. GitHub did exactly that, using regular MySQL replication to feed the new cluster, added as a sub-cluster of the old one. For a while the new cluster is only a replica, and ProxySQL on it routes all traffic to the old primary. Nothing about this phase can hurt users, which is why it is not where the risk lives.",
          "The risk lives in the moment writes must stop. For the destination to become the primary there must be an instant at which the two clusters hold identical data, and the only way to manufacture that instant is to stop accepting writes at the source. GitHub's script does it in six steps. Make the source primary read-only. Read its last executed GTID. Poll the destination until that GTID arrives. Stop replication on the destination. Point ProxySQL at the destination primary. Disable read-only on both primaries.",
          "The length of the window is therefore the time the destination takes to catch up to a fixed point, which is replication lag measured after the writes have stopped. If lag is large when the script starts, the window is long and every write that arrives in it fails. GitHub does not publish a lag figure. It reports that the six steps ran in only a few tens of milliseconds for its busiest tables, after thorough preparation and exercising, and that it ran cutovers at the lowest-traffic time of day.",
          "A few tens of milliseconds is below what a person perceives, but it is not invisible, because a write that lands in the window does not wait, it fails. GitHub says the cutovers caused a handful of user-facing errors because of failed writes. That is the real trade: a short, bounded, rehearsed window of errors instead of an unbounded migration risk. GitHub used this process to move 130 of its busiest tables at once, the ones behind repositories, issues and pull requests."
        ],
        why: "Teams budget for the copy and improvise the switch. The way this breaks in production is a cutover that starts while lag is still seconds deep, so the read-only window stretches from milliseconds to something users see.",
        diagram: {
          caption: "The cutover is the six steps between read-only on cluster_a and writable on cluster_b.",
          columns: [
            [
              { id: "rails", label: "Rails application", sub: "Writes fail while read-only", kind: "client" },
            ],
            [
              { id: "proxy", label: "ProxySQL", sub: "Routing flipped at step 5", kind: "edge" },
            ],
            [
              { id: "a", label: "cluster_a primary", sub: "Read-only, GTID read", kind: "data" },
              { id: "b", label: "cluster_b", sub: "Polls until GTID arrives", kind: "data" },
            ],
          ],
          edges: [
            { from: "rails", to: "proxy", label: "queries" },
            { from: "proxy", to: "a", label: "before cutover" },
            { from: "a", to: "b", label: "MySQL replication", async: true },
            { from: "proxy", to: "b", label: "after cutover" },
          ],
        },
        check: {
          prompt: "What determines how long writes fail during the cutover?",
          options: [
            "How long the destination takes to reach the source's GTID",
            "How many tables are listed in the schema domain file",
            "How long ProxySQL takes to start a fresh connection pool",
            "How many rows were copied before replication was enabled",
          ],
          correctIndex: 0,
          explain:
            "Once the source is read-only, nothing more is written, so the window lasts until the destination has applied the last GTID. Replication lag at the moment of cutover is the window.",
        },
        sources: [
          {
            label: "GitHub Engineering, Partitioning GitHub's relational databases to handle scale",
            url: "https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/",
            supports:
              "The six-step write cutover, the use of MySQL replication and ProxySQL, the few tens of milliseconds, the handful of failed writes, and the move of 130 tables.",
          },
        ],
      },
      {
        id: "gh-vitess-choice",
        title: "GitHub used Vitess, and declined to use it for everything",
        level: "advanced",
        body: [
          "Vitess is a scaling layer on top of MySQL that helps with sharding. Two of its components matter here. VTGate is a proxy that applications connect to instead of connecting to MySQL directly, and it knows the current state of the Vitess setup. VTTablet is the process through which VTGate reaches the MySQL instances. Moving tables between clusters is done by VReplication, which replicates data between them.",
          "GitHub's partitioning post says it adopted that machinery in a defined way: it uses Vitess' vertical sharding feature to move sets of tables together in production without downtime, and deploys VTGate in its Kubernetes clusters so that VTGate processes become the endpoint the Rails application connects to. The post states the choice plainly, that GitHub moves tables on the fly with two approaches, Vitess and a custom write-cutover process.",
          "What it declined is narrower than the headlines suggest. Because Vitess' adoption was still in its early stages at the beginning of 2020, GitHub developed an alternative to move large sets of tables at once, and says it created that process as a risk-mitigation strategy, to have multiple, independent tools at its disposal. It adds that factors like deployment topology and read-your-writes support meant it did not choose Vitess in every case. The 130-table move behind repositories, issues and pull requests used the custom process.",
          "The post does not unpack those two reasons, so anything beyond them is inference. Read-your-writes matters in a table move because a request that writes and then reads must see its own write, and any layer that sends reads and writes to different places during the switch has to preserve that. Whether VTGate met that requirement for the 130-table move, GitHub does not say. The inference is plausible, and it is only that.",
          "Other GitHub posts fill in the record. The March 2020 incident analysis says the abilities table, used by every authentication request, was copied to a new cluster using Vitess, with its vertical replication feature keeping the copy current, and that the changes cut load on the mysql1 primary by 20 per cent and queries per second by 15 per cent. The December 2023 MySQL 8.0 post says GitHub uses Vitess for horizontally sharding relational data, on a fleet of 50 or more clusters, and uses both horizontal and vertical sharding.",
          "Secondary coverage disagrees with itself because it flattens this. Some write that GitHub adopted Vitess wholesale, others that it rejected it, and neither matches the primary record: Vitess for some vertical moves, Vitess for horizontal sharding later, and a custom procedure for the largest single move. The record is unclear on three things. Which tables other than abilities moved through Vitess, whether all production traffic reaches sharded clusters through VTGate, and what exactly the topology and read-your-writes objections were. This card does not guess.",
          "What the choice shows is a habit rather than a verdict. A tool in early adoption has failure modes nobody on the team has met, and a 130-table move is the operation where you want a procedure you can reason about in six steps, with a second tool as the independent route. GitHub also said it anticipates using Vitess for the majority of data migrations in the future, so the custom path was a bridge, not a rejection."
        ],
        why: "The decision to build a tool next to one that already exists is usually dismissed as not-invented-here. GitHub's stated reason was risk, and the later record shows the first tool was adopted anyway where it fitted.",
        diagram: {
          caption: "What GitHub says it used. The lower route is the custom path used for the 130-table move.",
          columns: [
            [
              { id: "rails", label: "Rails application", sub: "Connects to an endpoint", kind: "client" },
            ],
            [
              { id: "vtgate", label: "VTGate", sub: "Runs in Kubernetes", kind: "edge", why: "Becomes the application's endpoint instead of direct MySQL connections." },
              { id: "custom", label: "Write cutover", sub: "ProxySQL and GTID script", kind: "service", alternative: true },
            ],
            [
              { id: "vttablet", label: "VTTablet", sub: "Fronts the MySQL instances", kind: "service" },
              { id: "mysql", label: "MySQL clusters", sub: "Source and destination", kind: "data" },
            ],
          ],
          edges: [
            { from: "rails", to: "vtgate", label: "Vitess moves" },
            { from: "vtgate", to: "vttablet" },
            { from: "vttablet", to: "mysql" },
            { from: "rails", to: "custom", label: "130 tables", async: true },
            { from: "custom", to: "mysql", async: true },
          ],
        },
        check: {
          prompt: "How does GitHub's own account describe its use of Vitess?",
          options: [
            "Used for some table moves, with a custom cutover for others",
            "Rejected outright and replaced by a custom cutover process",
            "Used for every table move once the custom process failed",
            "Adopted fully in 2019 and the only tool for all later moves",
          ],
          correctIndex: 0,
          explain:
            "GitHub says it moves tables with two approaches, Vitess and a custom write cutover. It did not choose Vitess in every case, and the 130-table move used the custom process.",
        },
        checks: [
          {
            prompt: "What does VTGate do in GitHub's description?",
            options: [
              "It becomes the endpoint the Rails app connects to",
              "It copies table data between clusters by itself",
              "It runs as a sidecar on every MySQL instance host",
              "It replaces ProxySQL for connection multiplexing",
            ],
            correctIndex: 0,
            explain:
              "VTGate processes, deployed in Kubernetes, become the application's endpoint instead of direct MySQL connections, and reach MySQL through VTTablet. VReplication does the copying.",
          },
        ],
        sources: [
          {
            label: "GitHub Engineering, Partitioning GitHub's relational databases to handle scale",
            url: "https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/",
            supports:
              "VTGate in Kubernetes, VTTablet and VReplication, the two approaches, the early stage of adoption in 2020, the risk-mitigation reason and the topology and read-your-writes caveat.",
          },
          {
            label: "GitHub, February service disruptions post-incident analysis",
            url: "https://github.blog/news-insights/company-news/february-service-disruptions-post-incident-analysis/",
            supports:
              "The abilities table copied with Vitess vertical replication and the 20 per cent and 15 per cent reductions on the mysql1 primary.",
          },
          {
            label: "GitHub Engineering, Upgrading GitHub.com to MySQL 8.0",
            url: "https://github.blog/engineering/upgrading-github-com-to-mysql-8-0/",
            supports:
              "Vitess used for horizontally sharding relational data, both horizontal and vertical sharding, and 50 or more database clusters.",
          },
        ],
      },
      {
        id: "gh-search-history",
        title: "Why a text index built for prose could not search code",
        level: "intermediate",
        body: [
          "GitHub launched public code search in 2008 on a Solr index, while private repositories used a search box that ran git grep. That worked until it did not: git grep reads every document, so its cost grows with the size of the repository, and the post records resource exhaustion, forced timeouts and large private repositories that could not be searched at all. GitHub began experimenting with Elasticsearch in 2011, starting with gists, and in January 2013 launched a unified code search on an Elasticsearch cluster covering almost five million repositories. By November 2013 it covered about eight million.",
          "The trouble is that code is not prose. Default text analysis throws punctuation away, which suits sentences and ruins code. GitHub's custom analyser case-folded, collapsed whitespace, skipped stemming and split on special characters, and also split CamelCase and snake_case names into extra tokens. Even so, characters like >= in a query were ignored, and a search for thread_getname returned nothing while git grep found pthread_getname_np. A term index answers which documents contain this token. Substring and regular expression search ask about arbitrary positions inside tokens that were never split there.",
          "GitHub tried to bend the engine rather than replace it, and the post prices each attempt. Trigram tokenisation, as described by Russ Cox, was considered from 2012 and set aside because the cluster could not absorb the extra storage and processing. A lookahead tokeniser raised indexing time by 43 to 100 per cent, index size by 18 to 28 per cent and query time by a typical 2.1 times. An exact-match beta announced at Universe 2019, projected to raise Elasticsearch resource use about 1.3 times, was sunset in just over half a year. The way this breaks in production is cost: each fix multiplied the one resource the cluster did not have."
        ],
        why: "General-purpose engines are built around the shape of their typical document. When your data has a different shape, tuning analysers buys a little and the cost grows with the corpus, which is the point at which a purpose-built index starts to look cheap.",
        check: {
          prompt: "Why could the Elasticsearch index not find thread_getname inside pthread_getname_np?",
          options: [
            "The term index never split tokens at arbitrary substrings",
            "The query parser dropped every word that contained a dash",
            "Elasticsearch cannot store identifiers longer than a word",
            "The cluster rejected queries that matched a private repo",
          ],
          correctIndex: 0,
          explain:
            "A term index maps whole tokens to documents. A substring in the middle of a token is not a term, so a search for it matches nothing unless the tokeniser was built to emit such fragments.",
        },
        sources: [
          {
            label: "GitHub, A brief history of code search at GitHub",
            url: "https://github.blog/2021-12-15-a-brief-history-of-code-search-at-github/",
            supports:
              "The Solr and git grep start, the Elasticsearch launch and repository counts, the custom analyser, the thread_getname example, and the costs of the trigram, lookahead and exact-match attempts.",
          },
        ],
      },
      {
        id: "gh-blackbird",
        title: "Blackbird: an index shaped like code, sharded by content",
        level: "advanced",
        body: [
          "Blackbird is the search engine GitHub wrote in Rust after concluding, in its own words, that it had not had much luck using general text search products for code. The project began in early 2020 and the technology preview launched in December 2021. The stated goals were indexing all code, supporting incremental updates, and fast exact-match and regular expression search without needing substantially more resource than Elasticsearch. Scanning was ruled out by arithmetic: at an estimated 0.6 GB a second per core, searching 115 TB across about 2,048 cores would take roughly 96 seconds a query.",
          "The index is an ngram index. Posting lists map each substring to the ids of documents that contain it, and a query intersects or unions those lists lazily, so the full lists are never held in memory. Plain trigrams proved too coarse, since common sequences produced too many false positives. GitHub moved to sparse grams, which choose variable-length substrings by bigram weights, with queries using the same algorithm. At each shard a regular expression is turned into ngram lookups, which is how an index of substrings answers a pattern.",
          "Documents are assigned to shards by their Git blob object id. Identical content has the same id, so duplicates collapse into one document, and because ids are effectively random the load spreads evenly and no shard goes hot, which sharding by repository or organisation would not give. The post does not state the shard count. Kafka partitions feed each shard, and the ordering of messages provides consistency at the level of a commit.",
          "Ingest uses delta indexing. Repositories are processed in an order taken from a minimum spanning tree over a similarity graph, and each is crawled only for the blobs missing from its parent. The post calls the tree an approximation that captures about 90 per cent of the possible benefit. The way this breaks in production is the cost of crawling, and the post's answer is that delta indexing cuts crawling by over 50 per cent, bringing a full re-index from about 36 hours to about 18.",
          "The figures the posts state, for the beta as of February 2023, are almost 45 million repositories, 115 TB of code and 15.5 billion documents. Ingest ran at about 120,000 documents a second. Deduplication and delta indexing leave about 28 TB of unique content, and the index, including a compressed copy of the content, is about 25 TB, roughly a quarter of the original. Shard p99 latency is about 100 ms a query, and the post's own upper bound is about 640 queries a second for a 64-core host, a back-of-envelope estimate rather than a measurement."
        ],
        why: "The design is a chain of constraints from one requirement: substring and regular expression search at full corpus scale. Sharding by content, ngrams and delta indexing each exist to pay for the one before.",
        diagram: {
          caption: "Blackbird's path from a crawled blob to a ranked result. Figures are from the February 2023 post.",
          columns: [
            [
              { id: "crawl", label: "Crawl by delta", sub: "Only blobs missing from parent", kind: "external" },
            ],
            [
              { id: "kafka", label: "Kafka partitions", sub: "Ordered feed per shard", kind: "queue" },
            ],
            [
              { id: "shard", label: "Shards by blob id", sub: "Ngram posting lists", kind: "data", why: "Identical content has one blob id, so it lands in one shard once." },
              { id: "grep", label: "Scan with ripgrep", sub: "About 96 seconds a query", kind: "service", alternative: true },
            ],
            [
              { id: "merge", label: "Merge and rank", sub: "Permission check, top 100", kind: "service" },
            ],
          ],
          edges: [
            { from: "crawl", to: "kafka", label: "documents", async: true },
            { from: "kafka", to: "shard", async: true },
            { from: "shard", to: "merge", label: "matches" },
            { from: "grep", to: "merge", label: "rejected" },
          ],
        },
        check: {
          prompt: "How does Blackbird assign documents to shards, and why?",
          options: [
            "By blob object id, so duplicates collapse and load spreads",
            "By repository name, so one repo stays within a single shard",
            "By organisation, so each customer owns exactly one shard",
            "By language id, so every shard indexes a single language",
          ],
          correctIndex: 0,
          explain:
            "Sharding by Git blob object id deduplicates identical content and spreads documents evenly, avoiding the hot shards that sharding by repository or organisation would produce.",
        },
        checks: [
          {
            prompt: "Why did Blackbird move from plain trigrams to sparse grams?",
            options: [
              "Plain trigrams of common sequences gave too many false hits",
              "Plain trigrams could not be stored in a Rust data structure",
              "Plain trigrams were unable to index any identifier with digits",
              "Plain trigrams forced every query to be a literal string",
            ],
            correctIndex: 0,
            explain:
              "Common character sequences appear in huge numbers of documents, so their posting lists match too much. Sparse grams select variable-length substrings by bigram weight, which narrows the candidate set.",
          },
        ],
        sources: [
          {
            label: "GitHub Engineering, The technology behind GitHub's new code search",
            url: "https://github.blog/2023-02-06-the-technology-behind-githubs-new-code-search/",
            supports:
              "Rust, the ngram and sparse gram index, sharding by blob object id, delta indexing, Kafka, the grep arithmetic and every scale figure in the topic.",
          },
          {
            label: "GitHub, A brief history of code search at GitHub",
            url: "https://github.blog/2021-12-15-a-brief-history-of-code-search-at-github/",
            supports:
              "That Blackbird began in early 2020, its goals, and that it underpinned the December 2021 technology preview.",
          },
        ],
      },
    ],
  },
  {
    id: "shopify",
    title: "Shopify: a platform where one tenant must not sink the rest",
    summary:
      "Why the shop became the sharding key, how pods bound a failure to a slice of tenants, how shops move between shards while live, and what a flash sale demands at the edge.",
    track: "case-study",
    topics: [
      {
        id: "shop-tenancy",
        sources: [
          {
            label: "Shopify Engineering, A Pods Architecture To Allow Shopify To Scale",
            url: "https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale",
            supports:
              "That by 2015 Shopify could no longer buy a larger database server and so sharded the database.",
          },
          {
            label: "Shopify Engineering, Shard Balancing: Moving Shops Confidently with Zero-Downtime at Terabyte-scale",
            url: "https://shopify.engineering/mysql-database-shard-balancing-terabyte-scale",
            supports:
              "That a shop is the identifying entity for most data models, so a shop_id on every shop-owned table serves as the sharding key.",
          },
        ],
        title: "Why the shop, and nothing else, is the shard key",
        level: "intermediate",
        body: [
          "Shopify is a multi-tenant platform in the plainest sense: hundreds of thousands of merchants run on one codebase and one fleet, and the tenants are wildly unequal. A hobby store sees a handful of orders a week. A celebrity merchant can announce a product drop and, within seconds, send more traffic at a single storefront than the median shop sees in a year. Nothing in the architecture can assume the tenants resemble each other, and nothing can assume the large one will give notice.",
          "The first forcing function was size. Shopify's own account is that by 2015 it could no longer buy a bigger database server, so it sharded. The choice of key then followed from how the data was already shaped. A shop is the identifying entity for most data models, so a shop_id can be attached to every shop-owned table and serve as the sharding key. Every storefront request and every admin action is already scoped to one shop, which means nearly every query already carries the key in its WHERE clause.",
          "That is the property that makes the choice cheap. With a key the workload already supplies, a query goes to exactly one shard and a join between a shop's orders and its products stays inside one database. Sharding by order id, or by customer, would have scattered one merchant's data across machines and turned an ordinary report into a fan-out.",
          "The cost is the one tenant keyed sharding always carries: a shard is as hot as its hottest merchant. Spreading shops evenly by count does nothing when one of them is a thousand times the size of another. The way this breaks in production is a single viral store saturating the database it shares with every neighbour, and sharding on its own had no answer to that. The rest of this card is the answers Shopify built.",
        ],
        why: "Choosing a key the workload already filters on is what lets a sharded system stay simple. Choosing one it does not turns every cross-entity query into a scatter gather you will be paying for years later.",
        check: {
          prompt: "Why did shop_id suit Shopify as a shard key?",
          options: [
            "Almost every query was already scoped to a single shop",
            "Almost every query was already spread across every shop",
            "Almost every shop was already about the same size as another",
            "Almost every shop was already placed on a separate server",
          ],
          correctIndex: 0,
          explain:
            "A shop is the identifying entity for most data, so reads and writes already name it. A query lands on one shard and a shop's tables stay together. Shops are far from equal in size, which is why the key alone does not balance load.",
        },
        checks: [
          {
            prompt: "What problem does a tenant keyed shard still leave open?",
            options: [
              "A shard becomes as hot as its single busiest merchant",
              "A shard becomes unable to answer a query for one shop",
              "A shard becomes slower whenever a new shop is created",
              "A shard becomes the owner of every other shop's rows",
            ],
            correctIndex: 0,
            explain:
              "The key keeps a shop's data together, which also means one huge shop concentrates its load on one shard. Even placement by shop count does not help when tenants differ by orders of magnitude.",
          },
        ],
      },
      {
        id: "shop-pods",
        sources: [
          {
            label: "Shopify Engineering, A Pods Architecture To Allow Shopify To Scale",
            url: "https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale",
            supports:
              "That a pod is a set of shops on a fully isolated set of datastores, that sharding alone left platform wide actions dependent on every shard, and that a request is routed to one pod by rules in the load balancers.",
          },
          {
            label: "Shopify Engineering, E-Commerce at Scale: Inside Shopify's Tech Stack",
            url: "https://shopify.engineering/e-commerce-at-scale-inside-shopifys-tech-stack",
            supports:
              "That Shopify reports more than a hundred pods and that an outage today only affects a single pod or region.",
          },
        ],
        title: "Sharding spreads load, so what actually contained the blast radius?",
        level: "advanced",
        body: [
          "Sharding answered the capacity question and quietly left the availability question worse. Shopify's account of the problem is blunt: if any shard went down, an action that touched it was unavailable across the platform. A request, a background job and a checkout could each reach into any shard, so the platform's availability became the product of every shard's availability. Adding shards made it more scalable and more fragile in the same motion.",
          "A pod is the fix, and it is defined by isolation rather than by size. A pod is a set of shops living on a fully isolated set of datastores. Each unit of work, whether a web request or a delayed job, is assigned to exactly one pod, so serving it requires only that one pod to be online. App servers, job workers and load balancers are shared, but a shared resource only ever talks to a single pod at a time, and cross pod actions are not allowed.",
          "Routing is a rule list in the load balancers, which Shopify calls Sorting Hat. It matches a request to a pod, adds a header, and forwards it. The application servers read the header to pick which datastores to connect to. The routing decision is made once, at the edge, and nothing downstream is allowed to wander into another pod.",
          "The distinction worth holding on to is between sharding for scale and partitioning for blast radius. They can use the same key and look identical on a diagram. What differs is the rule about crossing the boundary: a shard that other shards can call into is a capacity unit, and a pod that nothing can call into is a failure domain. Shopify's later post reports more than a hundred pods and says an outage today affects a single pod or region.",
          "It also made recovery a routine operation. Each pod has a pair of data centres, one active and one for recovery, and a tool called Pod Mover can shift a pod to its recovery site in about a minute without dropping requests or jobs, with the aim of doing it daily. The way this goes wrong is cross pod work creeping back in, a shared table or a global lookup, and the failure domain quietly becoming the whole platform again.",
        ],
        why: "A boundary only contains failure if nothing is permitted to cross it. Isolation of storage without isolation of dependencies is sharding with better branding.",
        inPractice:
          "Shopify published the pod design in March 2018, describing a 2016 reorganisation of the runtime architecture. Its stated goal was that a failure in one shard could not spiral into a platform outage.",
        diagram: {
          caption: "Sorting Hat picks a pod once at the edge, and shared tiers only ever talk to that pod.",
          columns: [
            [{ id: "req", label: "Storefront request", sub: "Arrives for one shop", kind: "client" }],
            [
              {
                id: "hat",
                label: "Sorting Hat",
                sub: "Rules map shop to pod",
                kind: "edge",
                why: "It adds a header naming the pod, so the decision is made once.",
              },
            ],
            [
              {
                id: "app",
                label: "App servers",
                sub: "Shared, one pod at a time",
                kind: "service",
              },
              {
                id: "jobs",
                label: "Job workers",
                sub: "Shared, one pod at a time",
                kind: "service",
              },
            ],
            [
              { id: "pod1", label: "Pod 1 datastores", sub: "Own set of shops", kind: "data" },
              { id: "pod2", label: "Pod 2 datastores", sub: "Own set of shops", kind: "data" },
              {
                id: "cross",
                label: "Cross shard call",
                sub: "One action spans shards",
                kind: "data",
                alternative: true,
                why: "Sharding without pods let one dead shard break platform wide actions.",
              },
            ],
          ],
          edges: [
            { from: "req", to: "hat" },
            { from: "hat", to: "app", label: "pod header" },
            { from: "hat", to: "jobs", label: "pod header", async: true },
            { from: "app", to: "pod1" },
            { from: "jobs", to: "pod2", async: true },
            { from: "app", to: "cross" },
          ],
        },
        check: {
          prompt: "What did pods add that sharding alone did not?",
          options: [
            "A failed datastore only takes down the shops on its pod",
            "A failed datastore is repaired by copying from every shard",
            "A failed datastore is hidden by caching in every request",
            "A failed datastore is retried against a different pod",
          ],
          correctIndex: 0,
          explain:
            "Sharding divided the data but left actions able to reach any shard, so one dead shard broke platform wide behaviour. A pod isolates the datastores and forbids cross pod work, which bounds the failure to the shops placed there.",
        },
        checks: [
          {
            prompt: "Which tiers does the pods post say are shared across pods?",
            options: [
              "App servers, job workers and load balancers are shared",
              "App servers, job workers and datastores are all shared",
              "Only the load balancers are shared and nothing else",
              "Nothing at all is shared, every pod runs a full stack",
            ],
            correctIndex: 0,
            explain:
              "Only the datastores are isolated per pod. The stateless tiers are shared, with the rule that each one talks to a single pod at a time, which is what keeps the failure domain intact.",
          },
        ],
      },
      {
        id: "shop-rebalancing",
        sources: [
          {
            label: "Shopify Engineering, Shard Balancing: Moving Shops Confidently with Zero-Downtime at Terabyte-scale",
            url: "https://shopify.engineering/mysql-database-shard-balancing-terabyte-scale",
            supports:
              "The almost four times spread between least and most used shards, the closer to two times after simulated moves, the three phases of a shop move, and the writer lock at cutover.",
          },
        ],
        title: "Moving a live tenant between shards without telling it",
        level: "advanced",
        body: [
          "A shard that has gone hot cannot be fixed by waiting. The remedy is to move a shop to a quieter shard while it is taking orders, and Shopify's requirement was that the move be entirely online, lose or corrupt nothing, and not strain the fleet when many moves run at once. The measured problem was real: before rebalancing, database usage on the least and most used shards differed by almost four times. Simulated moves brought that gap to closer to two times.",
          "Placement is the interesting part. Balancing by the number of shops per shard is, in Shopify's words, not a great strategy, because shops are so unequal. The earlier approach classified shards by historical utilisation and traffic and swapped shops between high and low cohorts. The newer one proposes moves, simulates them against recent data, and weighs shop size, gross merchandise volume, how long a move takes, and whether the shop runs flash sales.",
          "The move itself has three phases. Ghostferry, an in-house open source tool for copying data between MySQL instances, batch copies each table's rows for the shop using SELECT FOR UPDATE with each batch in its own transaction, while tailing the source binlog and replaying changes for that shop on the target. The storefront keeps serving from the source throughout. Once the replay queue is near real time, the cutover begins.",
          "Cutover is the only window where downtime can occur. Writes to the source stop, using an application level multiple reader single writer lock backed by Redis: the mover waits for reader locks to drain and takes the writer lock, and if it cannot get it in time, it fails the move rather than force it. The final binlog position is recorded, the remaining events are applied, the routing table is pointed at the new pod, and the lock is released.",
          "Why this is tractable at all is the key from the first topic. Moving a shop means selecting every row with its shop_id across the tables and copying them. Had the data been keyed by order or by product, the set of rows to move would not be defined by one value and could not be filtered out of a binlog this simply.",
          "The way it breaks in production is a race between the copy and the live writes, which is why verifiers run before, during and after, and why the core algorithm is specified in TLA+.",
        ],
        why: "Rebalancing is what turns a static partitioning into a living one. Without a cheap, safe way to move a tenant, every placement mistake is permanent and capacity planning becomes guesswork.",
        diagram: {
          caption: "A shop is copied and tailed while live, then a brief write lock flips the route.",
          columns: [
            [{ id: "shop", label: "Live storefront", sub: "Still taking orders", kind: "client" }],
            [
              { id: "copy", label: "Batch copy", sub: "Rows by shop_id, per table", kind: "service" },
              { id: "tail", label: "Binlog tail", sub: "Replays changes on target", kind: "service" },
            ],
            [
              { id: "src", label: "Source shard", sub: "Hot, serving traffic", kind: "data" },
              { id: "dst", label: "Target shard", sub: "Quieter, catching up", kind: "data" },
            ],
            [
              {
                id: "route",
                label: "Routing table",
                sub: "Flipped under writer lock",
                kind: "edge",
                why: "Updated only after the final binlog position is applied.",
              },
            ],
          ],
          edges: [
            { from: "shop", to: "src", label: "reads and writes" },
            { from: "src", to: "copy", label: "SELECT FOR UPDATE" },
            { from: "src", to: "tail", label: "binlog", async: true },
            { from: "copy", to: "dst" },
            { from: "tail", to: "dst", async: true },
            { from: "dst", to: "route", label: "cutover" },
          ],
        },
        check: {
          prompt: "When can a shop move cause downtime?",
          options: [
            "Only while writes are paused during the cutover itself",
            "Only while the first batch copy is reading each table",
            "Only while the binlog is being tailed on the source",
            "Only while the stale rows are pruned from the old shard",
          ],
          correctIndex: 0,
          explain:
            "The copy and the tail run while the shop stays live. Writes stop only at cutover, so the final binlog position is fixed and the route can flip. If the writer lock cannot be taken in time, the move fails instead.",
        },
        checks: [
          {
            prompt: "Why did Shopify stop balancing by the count of shops?",
            options: [
              "Shops differ so much in load that counts mislead",
              "Shops cannot be moved unless they are all equal",
              "Shops with fewer orders always cost more to move",
              "Shops are not allowed to share a shard at all",
            ],
            correctIndex: 0,
            explain:
              "The post calls shop count a poor strategy. Load, size and flash sale behaviour vary enormously between shops, so placement is judged on simulated utilisation rather than on how many shops sit on a shard.",
          },
        ],
      },
      {
        id: "shop-flash-sale",
        sources: [
          {
            label: "Shopify Engineering, Surviving Flashes of High-Write Traffic Using Scriptable Load Balancers (Part I)",
            url: "https://shopify.engineering/surviving-flashes-of-high-write-traffic-using-scriptable-load-balancers-part-i",
            supports:
              "That checkout created a MySQL record per session and still took down parts of the platform after caching, that a leaky bucket at the edge with a five second period was the throttle, and that throttled users got a cached queue page.",
          },
          {
            label: "Shopify Engineering, Surviving Flashes of High-Write Traffic Using Scriptable Load Balancers (Part II)",
            url: "https://shopify.engineering/surviving-flashes-of-high-write-traffic-using-scriptable-load-balancers-part-ii",
            supports:
              "That queue fairness was computed independently on each load balancer, with arrival time in a signed cookie, to keep the edge tier stateless.",
          },
        ],
        title: "The flash sale: one tenant, one product, and writes that cannot be cached",
        level: "advanced",
        body: [
          "A flash sale is the worst shape a retail workload takes. It is one merchant, so the load lands on one shard. It is one product, so the reads are hot on a single row. It is coordinated, so the arrival is a step rather than a ramp. And the thing people are doing is buying, which is a write. Shopify's own account is that a dynamic caching layer helped but not enough, because checkout still produced a flood of writes that kept taking down segments of the platform.",
          "The root cause was in the data model. Every checkout session created a new record in MySQL, and each step of checkout updated that same record. The clean fix was to refactor checkout down to far fewer writes, and Shopify said plainly that this was not possible before the next big sale. The case that forced the issue was a celebrity cosmetics merchant whose February 2016 sale took down not only her own store but others on the same shard.",
          "Scaling the backend inside a sale was not an option, because the sale is over in minutes and provisioning is not. So the answer moved to the edge, where load can be refused cheaply. Shopify runs OpenResty, which is Nginx with Lua, so the load balancers are scriptable and can run logic on every request. A leaky bucket at the edge admits a fixed number of checkout requests per five second period, and the rest are held back.",
          "How the refusal looks is a product decision. Shopify chose not to return a 429, because anything that resembled the site crashing would be read as the site crashing. Throttled shoppers are redirected to a queue page, cached in Nginx, whose script polls checkout and lets them in when the bucket has room. A shopper who gets through receives a signed cookie that exempts them from the throttle for the rest of the session.",
          "The first version was unfair. Polling at random meant the queue behaved like a lottery, and in the case they describe some people waited up to forty minutes for a sale that lasted forty minutes. The second version made the queue ordered, and the constraint shaped the design: storing every shopper's place in a datastore would be a new point of failure under exactly the load that stresses everything, and replicating it across data centres is hard. So each load balancer computes its own arrival time threshold independently, with each shopper's first attempt time held in a signed cookie, keeping the edge stateless.",
          "The threshold is a time cutoff. Shoppers who arrived before it are high priority and go on to the bucket, those after wait, and a proportional controller moves the cutoff so that more are admitted, in arrival order, as capacity frees. When the bucket has room, everyone counts as high priority.",
          "This is admission control, and the honest framing is that it does not make the backend faster. It decides who gets the capacity that exists and gives everyone else a truthful wait. The way it breaks in production is a queue that is unfair or opaque, because shoppers who cannot tell whether they are waiting or failing will refresh, and refreshing is more load.",
        ],
        why: "When a backend cannot scale in the seconds available, the choice is between shedding load deliberately and having it shed for you by failure. Deliberate shedding at the edge protects the tenants who are not in the sale.",
        diagram: {
          caption: "The throttle sits at the edge, so excess demand never touches checkout or its shard.",
          columns: [
            [{ id: "crowd", label: "Flash sale crowd", sub: "Arrives as a step", kind: "client" }],
            [
              {
                id: "lua",
                label: "Lua leaky bucket",
                sub: "Admits N per 5 seconds",
                kind: "edge",
                why: "Runs in the load balancer, so refusal costs almost nothing.",
              },
              { id: "queue", label: "Queue page", sub: "Cached, polls checkout", kind: "edge" },
            ],
            [{ id: "checkout", label: "Checkout", sub: "Admitted requests only", kind: "service" }],
            [
              { id: "shard", label: "Merchant's shard", sub: "Write heavy, one tenant", kind: "data" },
              {
                id: "scale",
                label: "Scale the database",
                sub: "Too slow for the spike",
                kind: "data",
                alternative: true,
                why: "Provisioning cannot keep pace with a sale lasting minutes.",
              },
            ],
          ],
          edges: [
            { from: "crowd", to: "lua" },
            { from: "lua", to: "queue", label: "over the limit" },
            { from: "queue", to: "lua", label: "poll", async: true },
            { from: "lua", to: "checkout", label: "admitted" },
            { from: "checkout", to: "shard" },
            { from: "checkout", to: "scale" },
          ],
        },
        check: {
          prompt: "Why was the checkout throttle built at the load balancer?",
          options: [
            "Refusing requests there is cheap and spares the database",
            "Refusing requests there is cheap and speeds up every query",
            "Refusing requests there is slow but gives a fairer queue",
            "Refusing requests there is free of any user visible delay",
          ],
          correctIndex: 0,
          explain:
            "The backend could not be scaled within the length of a sale, so excess demand had to be stopped before reaching checkout and its MySQL writes. A scriptable edge makes that decision per request at almost no cost.",
        },
        checks: [
          {
            prompt: "Why did the queue keep each shopper's arrival time in a cookie?",
            options: [
              "A shared store would be a new failure point under load",
              "A shared store would be unable to hold a timestamp at all",
              "A shared store would break the signed checkout session",
              "A shared store would slow the leaky bucket to one request",
            ],
            correctIndex: 0,
            explain:
              "Each load balancer computes its own threshold from signed cookies, so the edge stays stateless. A datastore for queue positions would be one more thing to fail at peak, and replicating it between data centres is hard.",
          },
        ],
      },
      {
        id: "shop-readiness",
        sources: [
          {
            label: "Shopify Engineering, How we prepare Shopify for BFCM (2025)",
            url: "https://shopify.engineering/bfcm-readiness-2025",
            supports:
              "The 2024 peaks of 284 million requests per minute on edge and 80 million on app servers, the five scale tests, the 146 million and 200M figures, and the Game Day and failover practice.",
          },
          {
            label: "Shopify Engineering, Resiliency Planning for High-Traffic Events",
            url: "https://shopify.engineering/resiliency-planning-for-high-traffic-events",
            supports:
              "That the resiliency matrix works as a tabletop exercise and that game days test the documented model against reality.",
          },
          {
            label: "Shopify Engineering, Performance Testing At Scale for BFCM and Beyond",
            url: "https://shopify.engineering/scale-performance-testing",
            supports:
              "That Shopify scales systems to their expected BFCM profile for tests, and that one of its load flows is a burst of simulated users buying a single product.",
          },
        ],
        title: "Rehearsing a peak you already know the date of",
        level: "intermediate",
        body: [
          "Black Friday Cyber Monday is the one spike that arrives on a calendar, and Shopify's published practice treats that as the whole advantage. Its 2025 readiness post describes five major scale tests between April and October, run on production infrastructure from three Google Cloud regions at forecast peak traffic, with flash sale bursts injected on top of baseline load. The earlier performance testing post says the tests scale the systems to their expected BFCM profile and then simulate the full projected traffic, instead of testing a scaled down model.",
          "The tests are meant to fail. The same post says that under heavy load in an early test, core operations threw errors and checkout queues backed up, and that the fourth test, at 146 million requests per minute and over 80,000 checkouts per minute, hit limits that triggered an unplanned failover. It also surfaced delays bringing regions back during rebalancing. The last test of the year was run at the p99 assumption of 200M requests per minute.",
          "Failure is rehearsed separately from load. Shopify ran regional failovers, evacuating traffic from core US and EU regions, and ran Game Days that inject faults and walk through the response. Its resiliency post describes the resiliency matrix, a document of the expected user experience when each dependency fails, as a very basic tabletop chaos exercise, with game days then testing the documented model against reality: whether automation engages, whether on call is paged, and whether operators have the tools they need.",
          "On numbers, be exact about layers, because they are routinely quoted as one figure. The 2025 post states that in 2024 Shopify peaked at 284 million requests per minute on edge and 80 million on app servers. Those are two tiers of the same peak, and the edge figure is the larger because it counts requests before they reach the application. The 146 million and 200M figures belong to rehearsals and forecasts for 2025, not to a measured Black Friday, and the 80,000 requests per second in the older tech stack post is a separate description from another time. The way this goes wrong for readers is blending a per minute edge peak, a per second app figure and a test target into one headline that no layer ever measured.",
        ],
        why: "A known peak is only an advantage if the rehearsal is realistic in shape and in people. Tests at the wrong layer, or on the wrong traffic mix, produce confidence that the real day then removes.",
        inPractice:
          "Shopify reports its Game Days began in early spring and included Critical Journey exercises on checkout, payments, order creation and fulfilment, with network faults and cache busting. The post says they exposed gaps in playbooks and monitoring tooling.",
        check: {
          prompt: "What do 284 million and 80 million requests per minute describe?",
          options: [
            "One 2024 peak measured at the edge and at app servers",
            "One 2024 peak measured twice at the same edge servers",
            "Two different years measured at the same application tier",
            "Two forecast targets set for the next year's load tests",
          ],
          correctIndex: 0,
          explain:
            "Shopify's 2025 post gives both for 2024: 284 million on edge and 80 million on app servers. They differ because caching and the CDN answer many requests before the application sees them, so the figures cannot be merged or swapped.",
        },
        checks: [
          {
            prompt: "What is the resiliency matrix described as in Shopify's post?",
            options: [
              "A basic tabletop exercise written down before any test",
              "A basic dashboard that charts every dependency's errors",
              "A basic load script that replays last year's checkouts",
              "A basic failover tool that moves a pod between sites",
            ],
            correctIndex: 0,
            explain:
              "Teams write down the expected user experience for each dependency failure, and the writing is itself a tabletop chaos exercise. Game days then test that written model against how production actually behaves.",
          },
        ],
      },
    ],
  },
  {
    id: "datadog",
    title: "Datadog: the write path that is never allowed to pause",
    summary:
      "How a metrics pipeline absorbs points it cannot refuse, why its tag index rather than its data failed under cardinality, what each published speed-up is measured against, and how sketches merge percentiles.",
    track: "case-study",
    topics: [
      {
        id: "dd-ingest-shape",
        title: "Why can a metrics write path never say no?",
        level: "advanced",
        body: [
          "An application write path can refuse work. An overloaded checkout service returns a 503, the client retries, and the worst outcome is a delayed order. A metrics ingestion path has no equivalent move. Its writers are agents on a very large number of independent hosts, emitting points whether or not anyone is listening, and a refused point is a hole in a graph that cannot be filled in later. Points are also never revised after the fact, so the load is append-only and unbounded in a way that a transactional table is not. Husky's authors make the same observation about their event store: most data is never updated, and writes greatly outnumber queries.",
          "The usual answer to a producer that outruns its consumer is backpressure, and here it moves the problem onto the wrong machine. An agent told to wait must either buffer in memory on the customer's host, which is the host most likely to be in trouble when the metric is interesting, or drop the data. Either way the cost lands on the system being observed, and the loss concentrates in the incident window, when load on both sides peaks. The pipeline therefore has to absorb bursts itself and accept data at the rate the sources choose to send it.",
          "That is the job of a log placed in front of the storage nodes. Datadog's posts describe consumers reading Kafka partitions: the real-time timeseries database runs one intake worker per Kafka partition, which route points to storage shards, typically one per core, and the first generation of the aggregation service consumed payloads from a message broker, partitioned deterministically so that the same key always reached the same partition. What this takes off the storage nodes is the arrival rate. Storage reads at the pace it can sustain, a burst becomes consumer lag instead of loss, and a restarted node resumes from an offset instead of asking sources to resend.",
          "Between intake and storage sits an aggregation service that reduces each metric from N tag dimensions to M over short windows, with a 10 second window as the post's example, while coping with late and duplicate data without counting anything twice. Its first generation shows what deterministic partitioning costs. Splitting an oversized partition took about 1.5 hours of coordinated engineering work, and leaders and followers both aggregated, which effectively doubled compute. Each generation had to carry roughly ten times the volume of the one before it.",
          "The way this breaks in production is at the restart. In the design built on local RocksDB state, an instance that came back without usable local state had to consume one full interval of data before it could flush results, so recovery was bounded by the window length rather than by how fast the process started. The third generation stopped treating aggregation as exact: streaming aggregation became best-effort, and storage merges partial aggregates, removes duplicate deliveries and folds in late data during reads and background compaction. Correctness moved from the stream into the store, because the stream was never allowed to stop.",
        ],
        why: "Pipelines built for transactional writes assume the caller can be slowed down. When the callers are monitoring agents, slowing them down either loses data or harms the host being measured, so the design has to put a buffer in front of storage and move exactness to somewhere that can be repaired after the fact.",
        inPractice:
          "The real-time timeseries database runs N intake workers, one per Kafka partition, and M storage shards, typically one per core, joined by per-shard channels. The number of intake workers follows the number of partitions consumed rather than the number of cores.",
        diagram: {
          caption: "Kafka absorbs the burst so that agents never wait on storage",
          columns: [
            [{ id: "agents", label: "Host agents", sub: "many independent senders", kind: "client" }],
            [{ id: "kafka", label: "Kafka partitions", sub: "bursts become lag", kind: "queue" }],
            [
              { id: "intake", label: "Intake workers", sub: "one per Kafka partition", kind: "service" },
              { id: "agg", label: "Aggregation", sub: "N tag dimensions down to M", kind: "service" },
            ],
            [
              { id: "rtdb", label: "Real-time store", sub: "most recent points", kind: "data" },
              { id: "lts", label: "Long-term storage", sub: "older data", kind: "data" },
            ],
          ],
          edges: [
            { from: "agents", to: "kafka", label: "never told to wait" },
            { from: "kafka", to: "intake", label: "read at storage pace" },
            { from: "intake", to: "agg" },
            { from: "agg", to: "rtdb" },
            { from: "agg", to: "lts", async: true },
          ],
        },
        check: {
          prompt: "Why can a metrics ingest path not simply apply backpressure?",
          options: [
            "Agents would buffer or drop on the hosts being observed",
            "Agents would fail to authenticate to the ingestion tier",
            "Agents would reorder points and lose their timestamps",
            "Agents would send every point twice to the storage tier",
          ],
          correctIndex: 0,
          explain:
            "A source told to wait has nowhere to put the data except the customer's own host, which is the machine most likely to be struggling when the metric matters. A log in front of storage takes the burst instead.",
        },
        checks: [
          {
            prompt: "What does Kafka take off the storage nodes in this design?",
            options: [
              "The rate at which points arrive from the sources",
              "The need to store points in a columnar file format",
              "The work of resolving timeseries ids into tag sets",
              "The cost of merging sketches from every reporting host",
            ],
            correctIndex: 0,
            explain:
              "Storage consumes from partitions at the pace it can sustain, so a burst shows up as lag rather than as dropped points. Tag resolution, file formats and sketch merging are separate concerns that sit elsewhere.",
          },
        ],
        sources: [
          {
            label: "Datadog, Evolving our real-time timeseries storage again: Built in Rust for performance at scale",
            url: "https://www.datadoghq.com/blog/engineering/rust-timeseries-engine/",
            supports:
              "That the intake pipeline runs one intake worker per Kafka partition routing points to storage shards, typically one per core.",
          },
          {
            label: "Datadog, How we scaled metrics aggregation",
            url: "https://www.datadoghq.com/blog/engineering/how-we-scaled-metrics-aggregation/",
            supports:
              "That aggregation reduces tag dimensions from N to M over short windows, consumed from a broker with deterministic partitioning, and that the third generation became best-effort with storage merging partial aggregates and late data.",
          },
          {
            label: "Datadog, Introducing Husky, Datadog's third-generation event store",
            url: "https://www.datadoghq.com/blog/engineering/introducing-husky/",
            supports:
              "That writers ingest from Kafka into blob storage, and that most data is never updated while writes greatly outnumber queries.",
          },
        ],
      },
      {
        id: "dd-cardinality",
        title: "When tags multiplied, which part of the system gave way?",
        level: "advanced",
        body: [
          "Datadog defines the cardinality of a metric as its number of distinct series, each unique tag set being one series with its own series identifier. The point data for a series is a small fixed record, and the tags live in a separate index database that maps series identifiers to tag sets. That split is the whole story. The real-time store was not what broke under growing cardinality, and its own authors note that high-cardinality data naturally spreads out, which avoids hot spots. The component that failed was the index, because it is the part whose work depends on how many series a metric has and how many tags each carries.",
          "The original indexing service resolved a query in two stages. One lookup against a Metrics table turned the metric into its timeseries identifiers, and then one Tagsets lookup per identifier fetched the tags. In the post's example a query needed one Metrics lookup and six Tagsets lookups, one for each series. The number of Tagsets lookups grew linearly with the number of timeseries per metric, so by that arithmetic a metric with a million series costs a million lookups before a single point is read.",
          "The second failure was about which queries had indexes at all. Indexes were generated automatically from a query log, which favours repetitive programmatic queries, so user-facing queries often fell back to full table scans, leading to timeouts. Programmatic sources also changed their query patterns occasionally, which made existing indexes inefficient and sent engineers to add or remove indexes by hand. The way this breaks in production is that the person who opens a new dashboard on a high-cardinality metric is the one who times out, because nobody has asked that shape of question before.",
          "Execution was the third limit. A single query could not use more than one core, so per-query speed capped out whatever the size of the node, and the Go service spent nearly 30% of its CPU on garbage collection. None of that is about cardinality directly, but each of them turned a large series count into a slow query rather than a merely long one.",
          "The change was to stop choosing. Every tag is now indexed, as an inverted index, so a query needs one lookup per queried tag followed by a set intersection or union, and the post's example needs exactly two lookups with no full-scan fallback. They added intranode sharding, and eight shards on a 32-core node gave a nearly 8x boost, then rewrote the service from Go to Rust, which made CPU-heavy operations up to 6x faster. The reported result was querying 20 times higher cardinality metrics on the same hardware, a 99% reduction in query timeouts, and an index that is nearly 50% cheaper to run.",
          "The price is write and space amplification. With tens of tags on a single series, each series identifier is stored more than 10 times, once under every tag. That is why the published guidance is about what a tag may come from. Datadog's tagging documentation says tags should not originate from unbounded sources such as epoch timestamps, user IDs or request IDs, and recommends aggregating at the service level for containers and virtual machines rather than per host. The aggregation service gives the same lever after ingestion: customers choose which tags stay queryable, and dropping one such as a pod name merges its series away.",
        ],
        why: "A cardinality problem is usually described as a storage bill, but in this system the data tier was fine and the index was the casualty. Knowing which component scales with series count tells you where the next limit is, and why tag discipline is cheaper than index engineering.",
        inPractice:
          "The November 2026 Datadog post on distributed metrics queries adds the series identifier as a second partitioning dimension alongside time, because one time range can hold many series. The same index-versus-data split shows up in how the query engine is divided.",
        diagram: {
          caption: "Per-series Tagsets lookups against one lookup per tag",
          columns: [
            [{ id: "q", label: "Query", sub: "metric plus tag filter", kind: "client" }],
            [
              { id: "ml", label: "Metrics lookup", sub: "metric to series ids", kind: "service", alternative: true },
              { id: "ti", label: "Inverted tag index", sub: "one lookup per tag", kind: "service" },
            ],
            [{ id: "ts", label: "Tagset lookups", sub: "one per timeseries id", kind: "data", alternative: true }],
            [{ id: "st", label: "Timeseries store", sub: "id, time, value", kind: "data" }],
          ],
          edges: [
            { from: "q", to: "ml", label: "old path" },
            { from: "q", to: "ti", label: "new path" },
            { from: "ml", to: "ts", label: "N ids" },
            { from: "ts", to: "st", label: "grows with series" },
            { from: "ti", to: "st", label: "intersect sets" },
          ],
        },
        check: {
          prompt: "What grew linearly in the original indexing service?",
          options: [
            "Tagset lookups grew with the timeseries per metric",
            "Tagset lookups grew with the points per timeseries",
            "Tagset lookups grew with the hosts reporting a tag",
            "Tagset lookups grew with the queries per dashboard",
          ],
          correctIndex: 0,
          explain:
            "The service looked up the tags of every timeseries identifier separately, so the work followed the number of series behind a metric. It did not follow how many points each series held.",
        },
        checks: [
          {
            prompt: "What did indexing every tag cost, according to the post?",
            options: [
              "Each series id was stored more than ten times over",
              "Each series id was rewritten once per query served",
              "Each series id was cached on every intake worker",
              "Each series id was hashed into one fixed index row",
            ],
            correctIndex: 0,
            explain:
              "With tens of tags on a series, its identifier appears under each of them, so writes and space are amplified. That amplification is what bought the removal of the full-scan fallback.",
          },
        ],
        sources: [
          {
            label: "Datadog, Timeseries indexing at scale",
            url: "https://www.datadoghq.com/blog/engineering/timeseries-indexing-at-scale/",
            supports:
              "That Tagsets lookups grew linearly with timeseries per metric, the query-log index and single-core limits, the fix of indexing every tag, and the reported 20x, 99% and nearly 50% results.",
          },
          {
            label: "Datadog documentation, Getting started with tags",
            url: "https://docs.datadoghq.com/getting_started/tagging/",
            supports:
              "That tags should not originate from unbounded sources such as epoch timestamps, user IDs or request IDs, and that containers and virtual machines should be aggregated at the service level.",
          },
          {
            label: "Datadog, Scaling metrics queries for AI workloads with Distributed DataFusion",
            url: "https://www.datadoghq.com/blog/engineering/distributed-datafusion-metrics-queries/",
            supports:
              "That cardinality is the number of distinct series for a metric and that series_id was added as a second partitioning dimension.",
          },
        ],
      },
      {
        id: "dd-tsdb",
        title: "What do the 60x and 5x figures actually compare?",
        level: "advanced",
        body: [
          "Datadog's real-time timeseries database is its sixth generation, and the lineage is the useful part. The post says it started 15 years ago, with Cassandra, then Redis, then MDBM, then a Go B+ tree, then that tree plus RocksDB for sketch data. Each step has a stated reason. Cassandra could not support the breadth or complexity of real-time queries needed for alerting and analysis, Redis showed rare but severe failure modes around memory management and threading under load, and MDBM's performance did not scale to the largest workloads.",
          "The stored shape is small. Raw points are held as tuples of series identifier, timestamp and value, and the tags sit in a separate index database that maps each identifier to its tag set. The store serves the most recent metrics data, with long-term storage elsewhere, and the post does not name a retention window for the real-time tier. A fixed, tiny record is what a purpose-built engine can aim at. The team used a four-level radix tree as an aggregation buffer, which gives near-array lookup speed while allocating memory only for bins that exist, and sharing it across workers instead of keeping one per worker gained about 70% throughput.",
          "Now the figures. The post reports a 60x increase in ingestion performance and 5x faster queries at peak scale. The production section ties them to the rollout for distribution metrics, and describes the new engine running alongside the legacy storage engine it replaced, and it adds that the rollout was 2x more cost-efficient and 5x faster for high-cardinality queries. It publishes no absolute numbers for either system, so none of these is a points-per-second figure. The 70% gain is a different measurement again: one buffer design against another, inside the same engine.",
          "The tempting reading is that a purpose-built engine beat a general one, and the sources do not say that. The comparison is against Datadog's own earlier engine, itself purpose-built, on one workload, and the post consolidated two parallel databases, one for scalar and one for distribution metrics, into a single system, which may account for part of the gain. The cost of specialising is that it is rebuilt: six generations in roughly fifteen years, each fitted to the shape of the load that existed when it was written. The way this breaks is when a headline multiplier gets quoted without its baseline and starts to read as a property of the language or the design.",
        ],
        why: "Engineering posts report multipliers against the system the authors had, and that is the only honest baseline available to them. Reading each one as a statement about a general technology, rather than about one workload and one predecessor, is how benchmarks get misapplied in design reviews.",
        check: {
          prompt: "What is the 60x ingestion figure measured against?",
          options: [
            "The legacy engine it replaced for distribution metrics",
            "A general purpose database run on identical hardware",
            "The fifth generation at the same cost for each query",
            "The same engine with a per-worker aggregation buffer",
          ],
          correctIndex: 0,
          explain:
            "The post compares the new engine with the legacy storage engine on distribution metrics, with no absolute figures. The per-worker buffer comparison is the separate 70% result, and no general purpose database was benchmarked.",
        },
        sources: [
          {
            label: "Datadog, Evolving our real-time timeseries storage again: Built in Rust for performance at scale",
            url: "https://www.datadoghq.com/blog/engineering/rust-timeseries-engine/",
            supports:
              "The six generations and why earlier ones fell short, the tuple shape, the radix-tree buffer and 70% gain, the 60x and 5x figures for distribution metrics, and the 2x cost result.",
          },
          {
            label: "Datadog, Introducing Husky, Datadog's third-generation event store",
            url: "https://www.datadoghq.com/blog/engineering/introducing-husky/",
            supports:
              "That metrics systems store pre-aggregated tuples of timeseries identifier, timestamp and float value.",
          },
        ],
      },
      {
        id: "dd-sketches",
        title: "Why is an average of percentiles wrong, and what replaces it?",
        level: "advanced",
        body: [
          "Sums, counts, minima and maxima can be combined across partitions: add the sums, take the larger maximum. A percentile cannot. Datadog's own explanation is that the 99th percentiles of subsets are not enough to know the global 99th percentile, and the only exact method is for every partition to send all its values, which is the thing a metrics system exists to avoid.",
          "A worked case shows how wrong the shortcut is. Host A served 900 requests at 10 ms and host B served 100 requests at 5000 ms. Each host's 95th percentile is its own constant, 10 ms and 5000 ms. The plain average of those is 2505 ms, and weighting by request count gives 509 ms. The true 95th percentile of the 1000 requests together is 5000 ms, because the slowest 100 are exactly the top ten per cent. Neither average is close, and the weighted one is wrong in a way that looks plausible.",
          "Sketches are the middle path: a compact summary per source that can be merged without keeping every point. The older family of quantile sketches guarantees rank error. The post's illustration is a 1% rank error, where the returned 95th percentile lies somewhere between the true 94th and 96th. On latency data that is weak, because the top percentiles are spread across enormous ranges of value, and the paper states that rank-error guarantees do not preclude arbitrarily large relative errors.",
          "The sketch Datadog uses is DDSketch, from the paper DDSketch: A fast and fully-mergeable quantile sketch with relative-error guarantees, by Charles Masson, Jee E. Rim and Homin K. Lee, published in PVLDB, volume 12, issue 12, pages 2195 to 2205, in 2019. The authors were at Datadog. The paper presents it as the first fully-mergeable, relative-error quantile sketching algorithm with formal guarantees, which is their claim about the literature and not an independent verdict.",
          "The guarantee is about the returned value. Pick an accuracy of 2%, and for a true 95th percentile of 1 second the sketch returns a value between 0.98 and 1.02 seconds. The mechanism is buckets whose width grows exponentially, each with a relative width set to twice the guarantee, and the middle value of a bucket as its representative. A bucket spanning 0.98 to 1.02 seconds maps every value inside it to 1 second.",
          "That keeps the sketch small. Covering 1 millisecond to 1 minute at 2% needs 275 buckets, about 2 kB with 64-bit counters. Widening the range to 1 nanosecond to 1 day needs 802 buckets, about three times as many. Merging is then trivial: because every sketch uses the same representative values, merging is done by summing the respective counters, with no loss of precision. The paper's definition of mergeable is that several combined sketches must be as accurate as a single sketch of the same data.",
          "In Datadog's distribution metrics each source sends a compact sketch of the values it observed. The aggregation post's example is a service on 100 pods reporting a request duration with a pod tag: dropping the pod tag merges the pod-level distributions into fewer series and the percentiles stay globally accurate. The way this breaks in production is downstream. Sketches only merge by summing counters when they share bucket boundaries, so mismatched accuracy settings do not combine, and anyone who reads percentiles off two merged results and averages them has reintroduced the original mistake.",
        ],
        why: "Percentiles are the numbers latency objectives are written in, and they are the numbers that cannot be rolled up by arithmetic. A system that averages them reports a figure that no request experienced, with confidence.",
        inPractice:
          "Datadog distribution metrics send one DDSketch per source and merge them on the way in, so that dropping a tag such as a pod name still yields correct global percentiles. The sketch is published as open research, with the paper authored by Masson, Rim and Lee.",
        check: {
          prompt: "Why can p95 values from two hosts not simply be averaged?",
          options: [
            "The global p95 depends on the whole combined distribution",
            "The global p95 depends on which host reported its value first",
            "The global p95 depends on the clock offset between the hosts",
            "The global p95 depends on how many tags each host attached",
          ],
          correctIndex: 0,
          explain:
            "Each host's percentile discards the counts and shape of its distribution. With 900 requests at 10 ms and 100 at 5000 ms, averaging the two p95 values gives 2505 ms against a true 5000 ms.",
        },
        checks: [
          {
            prompt: "Who wrote the DDSketch paper?",
            options: [
              "Masson, Rim and Lee, working at Datadog in 2019",
              "Artoul and Watt, writing up the Husky event store",
              "Intskirveli and Watt, in the Husky deep dive series",
              "A university group, released through a code repository",
            ],
            correctIndex: 0,
            explain:
              "The PVLDB paper lists Charles Masson, Jee E. Rim and Homin K. Lee. The Husky authors wrote different posts, and the sketch was published by Datadog staff rather than by an outside group.",
          },
          {
            prompt: "What does DDSketch bound?",
            options: [
              "The relative error of each returned quantile value",
              "The rank distance between returned and true quantiles",
              "The number of sources that may contribute to a merge",
              "The absolute error in seconds of every returned value",
            ],
            correctIndex: 0,
            explain:
              "The guarantee scales with the value: at 2%, a true 1 second percentile comes back between 0.98 and 1.02 seconds. A fixed rank or absolute bound is exactly what the sketch does not offer.",
          },
        ],
        sources: [
          {
            label: "Masson, Rim and Lee, DDSketch: A fast and fully-mergeable quantile sketch with relative-error guarantees (arXiv, PVLDB 12(12))",
            url: "https://arxiv.org/abs/1908.10693",
            supports:
              "The authors, the venue, the claim of the first fully-mergeable relative-error sketch, and that rank-error guarantees do not preclude arbitrarily large relative errors.",
          },
          {
            label: "Datadog, Computing accurate percentiles with DDSketch",
            url: "https://www.datadoghq.com/blog/engineering/computing-accurate-percentiles-with-ddsketch/",
            supports:
              "That subset percentiles cannot give the global percentile, the 2% worked example, the 275 and 802 bucket counts, and merging by summing counters.",
          },
          {
            label: "Datadog, How we scaled metrics aggregation",
            url: "https://www.datadoghq.com/blog/engineering/how-we-scaled-metrics-aggregation/",
            supports:
              "That each source sends a compact DDSketch for distribution metrics, and the 100 pod example where dropping the pod tag keeps globally accurate percentiles.",
          },
        ],
      },
      {
        id: "dd-separate-compute",
        title: "What does separating compute from storage cost, and buy?",
        level: "intermediate",
        body: [
          "Husky, Datadog's event store behind logs, network performance monitoring, real user monitoring and profiler data, replaced a design in which one storage node did everything for its shard. Two replicas held each shard, a single misbehaving node could disrupt every tenant on it, and a tenant that burst could degrade queries for others on the same shard. Husky splits that node into writers that ingest from Kafka into object storage, compactors that merge small files, and readers that query files and return partial aggregates. The only stateful parts are the metadata store, FoundationDB, and the object store, and the design credits Snowflake and Procella as inspiration. The aim was to scale ingestion, storage and query independently. It is a separate system from the metrics real-time database.",
          "The cost is stated plainly. Median latency is slightly higher than the old system, mainly because remote storage has a much higher latency floor than local SSDs, while p95, p99 and maximum latencies are dramatically lower. Datadog accepted a median a few hundred milliseconds worse to save seconds to hundreds of seconds at the tail. The deep dive adds a limit that follows from the shape: the engine is not designed to perform point lookups at high volume and with low latency, although needle-in-the-haystack searches do work. The way this breaks is when someone treats it as a serving store for single-record reads.",
          "A columnar store changes which questions are cheap. Large scans and aggregations over wide time ranges are what it is built for, and the same split between lookup-shaped and scan-shaped work is covered under OLTP and OLAP. Log events measured in kilobytes, with fields such as stack traces and UUIDs, would be ruinous as the small pre-aggregated tuples a metrics store holds. Separation made new things affordable: retaining rarely queried data much longer, bursting a query over a year of data across many readers when spare capacity exists, and capping compute for queries that do not need to be fast.",
        ],
        why: "Coupling compute to storage forces every tenant to share the failure and load of a shard. Splitting them trades a small, predictable median penalty for tail latency and isolation, which is usually the better side of the exchange for a multi-tenant product.",
        diagram: {
          caption: "Stateless writers and readers over object storage and metadata",
          columns: [
            [{ id: "kafka", label: "Kafka", sub: "ingest stream", kind: "queue" }],
            [
              { id: "writers", label: "Writers", sub: "stateless ingest", kind: "service" },
              { id: "old", label: "Old storage node", sub: "ingest, store and query", kind: "data", alternative: true },
            ],
            [
              { id: "blob", label: "Object storage", sub: "columnar files", kind: "data" },
              { id: "meta", label: "FoundationDB", sub: "file metadata", kind: "data" },
            ],
            [
              { id: "comp", label: "Compactors", sub: "merge small files", kind: "service" },
              { id: "read", label: "Readers", sub: "return partial aggregates", kind: "service" },
            ],
          ],
          edges: [
            { from: "kafka", to: "writers", label: "ingest" },
            { from: "kafka", to: "old", label: "replaced" },
            { from: "writers", to: "blob", label: "upload files" },
            { from: "writers", to: "meta", label: "commit metadata" },
            { from: "blob", to: "comp", async: true },
            { from: "blob", to: "read", label: "scan" },
            { from: "meta", to: "read", label: "which files" },
          ],
        },
        check: {
          prompt: "What did Husky trade to get better tail latency?",
          options: [
            "A slightly higher median from remote storage latency",
            "A slightly higher p99 from remote storage latency",
            "A slightly lower median from local disk caching",
            "A slightly higher median from cross region replicas",
          ],
          correctIndex: 0,
          explain:
            "Remote object storage has a higher latency floor than local SSD, so the median rose a little, while p95, p99 and maximum latencies fell dramatically. The tail was the stated reason for accepting the trade.",
        },
        sources: [
          {
            label: "Datadog, Introducing Husky, Datadog's third-generation event store",
            url: "https://www.datadoghq.com/blog/engineering/introducing-husky/",
            supports:
              "The writer, compactor and reader roles, the stateful metadata and object stores, the slightly higher median against dramatically lower tail latencies, and what the separation made possible.",
          },
          {
            label: "Datadog, Husky deep dive",
            url: "https://www.datadoghq.com/blog/engineering/husky-deep-dive/",
            supports:
              "That storage and compute are decoupled to scale independently and that the engine is not designed for high-volume low-latency point lookups.",
          },
        ],
      },
    ],
  },
  {
    id: "monzo",
    title: "Monzo: a bank built as two thousand services",
    summary:
      "How a UK bank runs thousands of Go services on one shared library, one Cassandra estate and one ledger, what the count costs, and what regulation adds that an ordinary distributed system never has to answer.",
    track: "case-study",
    topics: [
      {
        id: "monzo-service-count",
        title: "Can a bank sensibly run thousands of services?",
        level: "advanced",
        body: [
          "The number is the first thing people quote and the least stable thing about the system, so it needs dates. In September 2016 Monzo's head of engineering wrote that the backend had grown to nearly 100 services and was now about 150. In March 2020 The Register, reporting a QCon London talk by two Monzo engineers, put it at 1,600. A QCon London talk published on InfoQ in January 2024 gives 2,500 in its transcript while the same page's speaker biography says nearly two thousand. Monzo's February 2025 post on its Stand-in platform draws the primary platform as 3,000 microservices. A count without a date is not a fact about Monzo.",
          "What makes a count of that size workable is that the services are deliberately alike. In the 2024 talk the speaker says the vast majority follow the same template and use the same core abstractions, and that an engineer can rely on a well-defined and tested set of libraries, tooling and abstractions. The language is the same too: in 2020 one of the engineers said Go is their primary language. Two thousand services written in two thousand styles would be unmaintainable, and the same talk says as much about avoiding exactly that outcome.",
          "The second ingredient is that the interface between services is generated rather than written. The talk describes services defining protobuf interfaces and statically generating the code that marshals data between them, with the platform producing the surrounding plumbing, and the deployment tooling generating the Kubernetes manifests so that engineers do not hand write YAML. The failure this prevents is two services that disagree about a field on the wire, which a hand written client discovers in production and a generated one discovers at build time.",
          "The cost is paid in the graph. The talk is candid that a new dependency can quietly become part of a hot path and may not be provisioned for it, so Monzo uses metrics and tracing to find the services on a critical path and scales them ahead of known load spikes, because over-provisioning everything would have large cost implications. It also says the tracing volume, in the hundreds of thousands of spans at any moment, is not cheap. The way this breaks in production is a slow dependency three hops from the feature that is failing.",
          "Call path reasoning is the second cost. In 2020 one of the engineers said you do not need to know how 1,600 services work, which is an accurate description of the reality and a statement of the problem in the same breath. Nobody holds the graph in their head, so the system has to be navigable by tools instead: templated dashboards and generic alerts for every new service, traces to follow a request, and an RPC filter that notices a request heading for a downstream service that is not running.",
          "The count is therefore a consequence of other decisions rather than a goal. The same February 2025 diagram that shows 3,000 services on the primary platform shows 18 on the Stand-in platform that can take over in a major incident, which is a useful reminder that the number of services and the number of things that must work are different quantities. Small services made each change cheap and each failure narrow. The price is that understanding the whole depends on instrumentation, not on any one person.",
        ],
        why: "People argue about microservices as if the count were the decision. At Monzo it is downstream of a template, a language, generated interfaces and deployment tooling, and copying the count without those produces thousands of services nobody can reason about.",
        inPractice:
          "Suhail Patel's QCon London talk, published on InfoQ in January 2024, describes the shared template, the generated protobuf code and the use of Prometheus and tracing to find hot path services. The 2020 figure of 1,600 comes from The Register's coverage of the earlier QCon talk, so the two numbers are four years apart.",
        diagram: {
          caption: "Uniform services are cheap to add, and observability is what pays for it",
          columns: [
            [{ id: "dev", label: "New service", sub: "same Go template", kind: "client" }],
            [
              { id: "proto", label: "Protobuf interface", sub: "generated client and server", kind: "service" },
              { id: "lib", label: "Core library", sub: "RPC, data, logging, tracing", kind: "service" },
              { id: "k8s", label: "K8s manifests", sub: "generated, no hand YAML", kind: "edge" },
            ],
            [{ id: "fleet", label: "Many Go services", sub: "dated count, see body", kind: "service" }],
            [{ id: "tel", label: "Metrics and traces", sub: "find the hot path", kind: "data" }],
          ],
          edges: [
            { from: "dev", to: "proto" },
            { from: "dev", to: "lib" },
            { from: "dev", to: "k8s" },
            { from: "proto", to: "fleet" },
            { from: "lib", to: "fleet" },
            { from: "k8s", to: "fleet" },
            { from: "fleet", to: "tel", label: "emits", async: true },
          ],
        },
        check: {
          prompt: "What does a published Monzo service count need before it means anything?",
          options: [
            "The date it was stated, because the figure has changed over time",
            "A breakdown of how many services are written in each language",
            "The number of engineers who own each individual service",
            "The share of services that sit directly on the payment path",
          ],
          correctIndex: 0,
          explain:
            "Published figures run from about 150 in 2016 to 1,600 in 2020 and 3,000 in 2025, and even one 2024 page gives two different numbers.",
        },
        checks: [
          {
            prompt: "What does generating the service interface prevent that hand written clients allow?",
            options: [
              "Two services disagreeing about a field on the wire until production",
              "Any need for the services to be deployed through Kubernetes",
              "Services needing to be written in the same programming language",
              "The overhead of tracing every request that crosses a boundary",
            ],
            correctIndex: 0,
            explain:
              "A generated client and server share one definition, so a mismatch fails at build time instead of surfacing as a bad request in production.",
          },
        ],
        sources: [
          {
            label: "Suhail Patel, Banking on Thousands of Microservices (InfoQ, QCon London)",
            url: "https://www.infoq.com/presentations/banking-thousands-microservices-2023",
            supports:
              "The 2,500 transcript figure against the nearly two thousand biography, the shared template, the generated protobuf code, and the hot path scaling.",
          },
          {
            label: "The Register, Monzo microservices (9 March 2020)",
            url: "https://www.theregister.com/2020/03/09/monzo_microservices/",
            supports: "The 1,600 figure, Go as the primary language, and the RPC filter for downstream services that are not running.",
          },
          {
            label: "Monzo, Building a modern bank backend (19 September 2016)",
            url: "https://monzo.com/blog/2016/09/19/building-a-modern-bank-backend",
            supports: "Nearly 100 services, now about 150, in September 2016.",
          },
          {
            label: "Monzo, Tolerating full cloud outages with Monzo Stand-in (13 February 2025)",
            url: "https://monzo.com/blog/tolerating-full-cloud-outages-with-monzo-stand-in",
            supports: "The diagram of 3,000 primary platform services against 18 Stand-in services.",
          },
        ],
      },
      {
        id: "monzo-shared-libraries",
        title: "When one library does the plumbing, a defect ships everywhere too",
        level: "advanced",
        body: [
          "The load-bearing decision is uniformity, and the shared library is where it is enforced. The 2020 coverage describes a core library available in every service, with the build removing unused code, and an engineer saying that nobody rewrites core abstractions such as marshalling of data. The 2024 talk adds that the shared layers give metrics, logging and tracing by default. Monzo has also open sourced its RPC library, Typhon. What is published is a library for transport, data handling and telemetry, rather than a loose set of conventions.",
          "The benefit is that an improvement lands everywhere at once, and Monzo's own account of securing Cassandra shows the shape. In 2019 it needed every service to stop using a static password and use short lived credentials issued per pod through Vault. The post says the Cassandra client libraries were edited to request credentials from Vault, and that services were then switched over in batches of 100, until more than 2,300 Cassandra clients were covered. That is a change to a security property of the whole estate made largely in one library.",
          "The same property is the hazard. A defect in retry handling, timeout defaults or connection pooling is also deployed everywhere, as each service next builds, and services that were meant to fail independently fail in the same way. The way this breaks in production is correlated failure that looks like many unrelated incidents until someone notices the common version. Monzo's own 2017 outage was a platform component rather than the library, but it has the same shape: a Kubernetes and linkerd version incompatibility turned a service-specific outage into a platform-wide one, according to InfoQ's report of the post-mortem.",
          "This is a real reversal of the usual argument for microservices, which is independent choice of technology. Monzo's 2016 post said Go would probably remain the dominant language picked HTTP for RPC because every language has an implementation, and argued that in a polyglot system shared code belongs in services in their own right rather than in libraries. By 2020 the primary language was Go and a shared library sat in every service. That is a reading rather than a stated change of policy, but the published record moves from keeping language options open to paying for uniformity.",
          "The explicit trade is stated in the 2024 talk, which says the template and libraries prevent thousands of services that look wildly different from one another. Giving up per-team technology choice buys the ability to change one thing for everyone, and costs the ability to contain a mistake in one place. An organisation can only make that trade if it can deploy often and roll back fast, which is why the tooling around the library matters more than the library.",
        ],
        why: "Teams adopt microservices to isolate failure and then share one client library that removes the isolation. The honest question is not whether to share code but whether you can ship, observe and revert a library change across the whole estate faster than the defect spreads.",
        check: {
          prompt: "Why does a shared library make failures more correlated across services?",
          options: [
            "A defect in it is deployed to every service as each one rebuilds",
            "Every service must call the same database at the same moment",
            "A shared library forces all services onto a single machine",
            "Library code cannot be rolled back once a service is deployed",
          ],
          correctIndex: 0,
          explain:
            "Shared code means a shared bug. Services meant to fail independently fail in the same way until the common version is found and reverted.",
        },
        checks: [
          {
            prompt: "What did Monzo change to move Cassandra clients onto short lived credentials?",
            options: [
              "Edited the Cassandra client libraries to request them from Vault",
              "Replaced Cassandra with a database that supports tokens natively",
              "Moved every service into a single Cassandra keyspace for auth",
              "Required engineers to rotate each service password by hand",
            ],
            correctIndex: 0,
            explain:
              "The December 2019 post says the client libraries were changed to fetch credentials from Vault, with services switched over in batches of 100.",
          },
        ],
        sources: [
          {
            label: "InfoQ, Banking on Thousands of Microservices",
            url: "https://www.infoq.com/presentations/banking-thousands-microservices-2023",
            supports: "Metrics, logging and tracing by default in the shared layers, the open sourced Typhon RPC library, and the aim of avoiding wildly different services.",
          },
          {
            label: "Monzo, We secured thousands of Cassandra clients to keep Monzo's data safe",
            url: "https://monzo.com/blog/we-secured-thousands-of-cassandra-clients-to-keep-monzos-data-safe",
            supports: "Client libraries edited to request Vault credentials, batches of 100 services, and over 2,300 Cassandra clients.",
          },
          {
            label: "The Register, Monzo microservices (9 March 2020)",
            url: "https://www.theregister.com/2020/03/09/monzo_microservices/",
            supports: "A core library in every service, unused code removed in the build, and no rewriting of core abstractions.",
          },
          {
            label: "Monzo, Building a modern bank backend (19 September 2016)",
            url: "https://monzo.com/blog/2016/09/19/building-a-modern-bank-backend",
            supports: "Go as the likely dominant language, HTTP chosen for RPC, and shared code placed in services rather than libraries.",
          },
          {
            label: "InfoQ, Monzo outage post-mortem (6 November 2017)",
            url: "https://www.infoq.com/news/2017/11/Monzo-Outage-Post-Mortem",
            supports: "A Kubernetes and linkerd version incompatibility turned a service-specific outage into a platform-wide one.",
          },
        ],
      },
      {
        id: "monzo-cassandra",
        title: "One Cassandra estate, a keyspace per service, and no joins",
        level: "advanced",
        body: [
          "Monzo's December 2019 post says Cassandra is the database at the core of almost all persistent data storage, and that it handled 300,000 reads per second at peak. Every service has its own keyspace, a set of tables, usually named after the service, so the ledger service uses the ledger keyspace. More than 500 services used Cassandra at that point. The design question the post answers is how to give hundreds of services one database without letting any of them touch another's data.",
          "The isolation is logical and enforced by credentials. Each service's Vault role grants access to its own keyspace, and the post states the aim plainly: the application that stores receipt data should not be able to change your balance. Credentials are short lived and issued per pod, and the 2024 talk adds that cross-keyspace reads are forbidden as a security control. Monzo describes a replication factor of three with local quorum reads, so a read or write needs agreement from two of the three replicas.",
          "Logical isolation does not buy independent failure, and 29 July 2019 is the demonstration. Monzo added six servers to a cluster of 21, and a configuration flag, auto_bootstrap, was false in production. The new servers took ownership of data partitions without holding the data, so queries routed to them found nothing. Login, card payments, transfers and even an internal configuration service were affected, because they all sat on the same cluster. A keyspace per service protects against a service reading another's data and does nothing about the machines underneath.",
          "The report says Monzo planned to split its single large cluster into several smaller ones, and the 2019 Cassandra post describes a cluster named cassandra-premium1 as the one most services use, with separate clusters for some services and for logging. So the accurate description is one dominant shared cluster that Monzo has been working to subdivide, not a promise of a cluster per service. Shared operational fate is the price of running one estate that a small platform team can understand.",
          "Cassandra's data model forces the query to be designed before the table. Data is placed by partition key and ordered by clustering columns inside the partition, so a query is cheap only if it names the partition, and anything that does not is a scan across the cluster. Monzo's talk says select star and count queries are banned outright. A different question therefore usually means a different table holding the same facts arranged differently, and the way this breaks in production is a query nobody planned for that works on a laptop and times out on the cluster.",
          "Monzo's own balance work shows the cost of getting that wrong. The ledger's original schema had no time component, so partitions in the Cassandra data store kept growing, and reading a balance meant reading all the entries behind it. The team reindexed entries into a time series table partitioned by a time bucket derived from the committed timestamp plus the address columns, and added pre-computed sums in blocks. Its 2023 post reports p99 balance read time falling from roughly 400 to 500 milliseconds to roughly 200 after the March 2023 migration.",
          "What a bank gives up is the join and, with it, any atomic change across two services. The 2024 talk says services own their data and do not join across each other's databases. It follows, though Monzo does not phrase it this way in what I read, that an operation spanning several services cannot be one database transaction, so it depends on retries that are safe to repeat and on checking afterwards. That is exactly what the July 2019 recovery used: events stored outside the database were replayed and reconciliation processes were run between 15:08 and 23:00 to rebuild what was missing.",
        ],
        why: "A keyspace per service looks like isolation, and for access it is, but the failure domain is the cluster. Teams that treat logical separation as fault separation discover the difference during the first cluster-wide incident.",
        inPractice:
          "Monzo's report on 29 July 2019 describes a 21 server cluster, replication factor three, and six new servers added with auto_bootstrap set to false. The new servers served reads and writes for ranges they held no data for, and the fix was to remove them one at a time and then replay events and reconcile.",
        diagram: {
          caption: "Separate keyspaces, one cluster: access is isolated and fate is not",
          columns: [
            [
              { id: "led", label: "Ledger service", sub: "owns its data", kind: "service" },
              { id: "rec", label: "Receipts service", sub: "owns its data", kind: "service" },
              { id: "cfg", label: "Config service", sub: "owns its data", kind: "service" },
            ],
            [
              { id: "ksl", label: "ledger keyspace", sub: "Vault role per service", kind: "data" },
              { id: "ksr", label: "receipts keyspace", sub: "Vault role per service", kind: "data" },
              { id: "ksc", label: "config keyspace", sub: "Vault role per service", kind: "data" },
              { id: "join", label: "Cross-service join", sub: "forbidden by design", kind: "service", alternative: true },
            ],
            [{ id: "clu", label: "Shared cluster", sub: "RF 3, quorum of two", kind: "data" }],
          ],
          edges: [
            { from: "led", to: "ksl" },
            { from: "rec", to: "ksr" },
            { from: "cfg", to: "ksc" },
            { from: "rec", to: "join" },
            { from: "ksl", to: "clu" },
            { from: "ksr", to: "clu" },
            { from: "ksc", to: "clu" },
          ],
        },
        check: {
          prompt: "What does a keyspace per service protect against, and what does it not?",
          options: [
            "It limits data access but not a fault in the shared cluster",
            "It prevents hardware faults but not access to another service",
            "It isolates both the data and the failure of each service",
            "It speeds up queries but does not limit any access at all",
          ],
          correctIndex: 0,
          explain:
            "Credentials scoped to a keyspace stop one service reading another's data, but every keyspace on a cluster shares that cluster's servers, as 29 July 2019 showed.",
        },
        checks: [
          {
            prompt: "Why does Cassandra's data model force the query to be designed first?",
            options: [
              "Cheap reads must name a partition, and other queries become scans",
              "Tables are fixed at creation and can never be dropped later",
              "The database needs a join plan before it will accept writes",
              "Each query has to be compiled into a stored procedure first",
            ],
            correctIndex: 0,
            explain:
              "Rows are placed by partition key, so a query that does not name the partition touches many nodes. Monzo bans select star and count queries for that reason.",
          },
          {
            prompt: "What did the 2023 balance read work change in the ledger tables?",
            options: [
              "Entries moved to a time bucketed table with pre-computed block sums",
              "Entries moved into a relational database with joins on balances",
              "Balances became a single mutable row updated on every payment",
              "Every address was given its own separate Cassandra keyspace",
            ],
            correctIndex: 0,
            explain:
              "A time component bounded partition size, and block sums meant a balance read needed one block rather than every entry.",
          },
        ],
        sources: [
          {
            label: "Monzo, We secured thousands of Cassandra clients to keep Monzo's data safe",
            url: "https://monzo.com/blog/we-secured-thousands-of-cassandra-clients-to-keep-monzos-data-safe",
            supports: "Cassandra at the core of almost all persistent data, 300,000 reads per second, keyspace per service, over 500 services, Vault roles per keyspace, and cassandra-premium1.",
          },
          {
            label: "Monzo, Why Monzo wasn't working on 29 July (incident report)",
            url: "https://monzo.com/blog/2019/09/08/why-monzo-wasnt-working-on-july-29th/",
            supports: "21 servers, three replicas with two required, auto_bootstrap false, the affected services, the timeline and the plan to split the cluster.",
          },
          {
            label: "InfoQ, Banking on Thousands of Microservices",
            url: "https://www.infoq.com/presentations/banking-thousands-microservices-2023",
            supports: "Cross-keyspace reads forbidden, replication factor three with local quorum, select star and count banned, and no joins across services.",
          },
          {
            label: "Monzo, Speeding up our balance read time: the planning phase",
            url: "https://monzo.com/blog/2023/04/28/speeding-up-our-balance-read-time-the-planning-phase",
            supports: "The time series table, block sums, and the p99 fall from about 400 to 500 milliseconds to about 200.",
          },
        ],
      },
      {
        id: "monzo-ledger",
        title: "What Monzo has said about its ledger, and what it has not",
        level: "advanced",
        body: [
          "The ledger is the service everything else defers to. Monzo's 2022 post on balances says it is built as a double-entry bookkeeping system in which every movement of money has an equal and opposite movement, and that it is the source of truth of all the money moving around the bank for customers. Movements are grouped as an EntrySet whose credits equal its debits, and each entry lands on a ledger address made of a namespace, a name, a legal entity, a currency and an account ID. The 2024 talk says the ledger was among the first services built.",
          "Double entry is a structural guarantee only if the write path refuses an unbalanced set. As a convention it is a rule developers remember, and the way a convention breaks is a second service writing a quick adjustment that nets to something other than zero. Monzo's posts describe the shape of the EntrySet but, in what I read, do not say where the balance check is enforced, so the guarantee is only as strong as that placement. The generic requirement is that the only way to write is through a call that rejects imbalance.",
          "Monzo has published that balances are computed by summing entries for a set of addresses, and that there are several balance types: the figure in the app reflects pending transactions, while the one interest is charged on excludes them. Its 2023 post says a balance in the past remains the same, which is what allows a stored running total to stand in for reading every entry. It does not state that entries are immutable, but the optimisation is only safe if history is never edited, so a stored sum that disagrees with its entries has to be treated as a fault.",
          "Correctness is demonstrated by comparison rather than asserted. Monzo's payments post describes reconciling the internal ledger, which stores all transactions and is used to calculate balances, against a settlement account. The balances post describes an earlier setup where the data warehouse and the backend computed balances separately, so reconciliation reports were not based on the same balance, and the fix put both on one calculation so reconciliation tests could pass. Monzo's Stand-in post says systems like the ledger would not tolerate eventually consistent data.",
        ],
        why: "A ledger earns trust by making the wrong state impossible to write and by being checked against something outside itself. A team that can only say it has been careful has an assertion, and an auditor will ask for the check.",
        diagram: {
          caption: "Entries are the record, balances are derived, and an outside party checks",
          columns: [
            [{ id: "ev", label: "Money movement", sub: "one business event", kind: "client" }],
            [{ id: "es", label: "EntrySet", sub: "credits equal debits", kind: "edge" }],
            [
              { id: "ent", label: "Ledger entries", sub: "on ledger addresses", kind: "data" },
              { id: "col", label: "Mutable balance", sub: "no history, no check", kind: "data", alternative: true },
            ],
            [
              { id: "bal", label: "Derived balances", sub: "summed, block cached", kind: "data" },
              { id: "set", label: "Settlement account", sub: "external side to compare", kind: "external" },
            ],
          ],
          edges: [
            { from: "ev", to: "es" },
            { from: "es", to: "ent" },
            { from: "es", to: "col" },
            { from: "ent", to: "bal" },
            { from: "ent", to: "set", label: "reconciled" },
          ],
        },
        check: {
          prompt: "When is double entry a structural guarantee rather than a convention?",
          options: [
            "When the write path itself rejects any set that does not balance",
            "When every developer is told to keep debits and credits equal",
            "When a nightly report lists any balance that looks suspicious",
            "When the ledger holds a stored balance for every single account",
          ],
          correctIndex: 0,
          explain:
            "A guarantee is enforced where entries are written. A rule people remember or a report that runs later detects imbalance after it already exists.",
        },
        checks: [
          {
            prompt: "Which claim about Monzo's ledger is stated in its published posts?",
            options: [
              "Every movement of money has an equal and opposite movement",
              "Every entry is physically stored in a write-once medium",
              "The ledger runs on a single strongly consistent SQL server",
              "Balances are stored as one column and updated on each payment",
            ],
            correctIndex: 0,
            explain:
              "The 2022 balances post says the ledger is double entry with equal and opposite movements. The other claims are not made in the posts Monzo has published.",
          },
        ],
        sources: [
          {
            label: "Monzo, How we calculate balances (18 February 2022)",
            url: "https://monzo.com/blog/2022/02/18/how-we-calculate-balances",
            supports: "Double entry, source of truth, EntrySet, the five parts of a ledger address, balance types, and the reconciliation fix.",
          },
          {
            label: "Monzo, Speeding up our balance read time: the planning phase",
            url: "https://monzo.com/blog/2023/04/28/speeding-up-our-balance-read-time-the-planning-phase",
            supports: "A balance in the past remains the same, and balances computed from summed entries and stored block totals.",
          },
          {
            label: "Monzo, Processing payments safely at scale (8 February 2022)",
            url: "https://monzo.com/blog/2022/02/08/processing-payments-safely-at-scale",
            supports: "Reconciling the internal ledger against a settlement account.",
          },
          {
            label: "Monzo, Tolerating full cloud outages with Monzo Stand-in (13 February 2025)",
            url: "https://monzo.com/blog/tolerating-full-cloud-outages-with-monzo-stand-in",
            supports: "The statement that systems like the ledger would not tolerate eventually consistent data.",
          },
        ],
      },
      {
        id: "monzo-regulated",
        title: "What does regulation add that an ordinary system never has to answer?",
        level: "intermediate",
        body: [
          "A bank has an audience that a normal service does not: a regulator, with the power to ask what happened. The FCA's current guidance says firms should report incidents they consider material, with a material disruption to the provision of financial services as one indicator, through a named supervisor or the SUP 15 notification form, and dual-regulated firms also inform the PRA. New rules from policy statement PS26/2 come into force on 18 March 2027 and set thresholds for when an incident must be reported. An outage is therefore a reportable event as well as a technical one.",
          "The same audience explains the ledger's shape. Being able to explain a balance at a past instant means the history cannot be edited and the entries carry the time they were committed. Monzo's time bucketed table is keyed on a committed timestamp, though it has not said that retention rules drove that. I have not verified the specific retention periods that apply to Monzo, so none are stated here. Published incident reports are an engineering artefact for the same reason: Monzo's report on 29 July 2019 gives a timeline from about 13:10, removal of the new servers from 14:18, most customers recovered by 15:08 and all able to reach their money by 23:00, and names its own cause as a misunderstanding of what auto_bootstrap controlled.",
          "A report like that is checkable, which is what makes it an artefact rather than a statement. A timeline can be compared with the status history, a root cause can be tested against the fix, and commitments such as splitting the cluster can be looked for later. Monzo's 2018 reliability report describes a public status page with a full history of past issues and incidents classed as minor, major or critical, and its 2017 post-mortem was published on its community forum. The way this goes wrong is a report that names only the trigger, which satisfies a reader and teaches the team nothing.",
        ],
        why: "Regulation turns reliability from a service level into an obligation with a reader. Teams that design for explanation, with timestamps, immutable history and a published timeline, find the regulator's questions are mostly ones they had already answered for themselves.",
        inPractice:
          "Monzo's 2025 Stand-in post names the EU's DORA and other regulations coming into force and describes an independent platform of 18 services on Google Cloud that can take over from the AWS-hosted primary during a major incident, as a backup of last resort rather than the main route to reliability.",
        check: {
          prompt: "Why are published incident reports an engineering artefact and not only public relations?",
          options: [
            "Their timelines and fixes can be checked against later evidence",
            "They replace the need to monitor production for further faults",
            "They are required to be written by the regulator in a set form",
            "They prove the same fault can never occur again in any service",
          ],
          correctIndex: 0,
          explain:
            "A timeline, a stated cause and named follow-ups can be compared with the status history and with what the team later shipped.",
        },
        sources: [
          {
            label: "FCA, Reporting operational incidents",
            url: "https://www.fca.org.uk/firms/operational-resilience/reporting-operational-incidents",
            supports: "Material incidents are reported through a supervisor or SUP 15, dual-regulated firms inform the PRA, and new rules start on 18 March 2027.",
          },
          {
            label: "FCA, PS26/2: Operational incident and third party reporting",
            url: "https://www.fca.org.uk/publications/policy-statements/ps26-2-operational-incident-third-party-reporting",
            supports: "Published 18 March 2026, in force 18 March 2027, covering all firms with a Part 4A permission and payment service providers.",
          },
          {
            label: "Monzo, Why Monzo wasn't working on 29 July (incident report)",
            url: "https://monzo.com/blog/2019/09/08/why-monzo-wasnt-working-on-july-29th/",
            supports: "The times, the auto_bootstrap cause, the recovery to 23:00 and the plan to split the cluster.",
          },
          {
            label: "Monzo, The Monzo Reliability Report (25 July 2018)",
            url: "https://monzo.com/blog/2018/07/25/monzo-reliability-report/",
            supports: "The public status page with a full history, and the minor, major and critical classes.",
          },
          {
            label: "InfoQ, Monzo outage post-mortem (6 November 2017)",
            url: "https://www.infoq.com/news/2017/11/Monzo-Outage-Post-Mortem",
            supports: "The 2017 post-mortem was published on Monzo's community forum with a full timeline.",
          },
        ],
      },
    ],
  },
  {
    id: "stripe",
    title: "Stripe: an API you are not allowed to break",
    summary:
      "How one company keeps a public API working for a decade of callers: versions as small transforms, idempotency, layered load shedding, phased data migrations and one log line per request, with the cost of each promise.",
    track: "case-study",
    topics: [
      {
        id: "stripe-versioning",
        sources: [
          {
            label: "Stripe, APIs as infrastructure: future-proofing Stripe with versioning",
            url: "https://stripe.com/blog/api-versioning",
            supports:
              "That an account is pinned to the newest version at its first request, that each backwards-incompatible change is a version change module, that responses are transformed backwards from the current version to the target, and that changes with side effects are harder to maintain.",
          },
          {
            label: "Stripe, Introducing Stripe's new API release process",
            url: "https://stripe.com/blog/introducing-stripes-new-api-release-process",
            supports:
              "That from October 2024 breaking changes ship in named major releases twice a year while monthly releases keep the last major release's name and are safe to adopt.",
          },
        ],
        title: "One codebase, a hundred API versions, and a chain of small diffs",
        level: "advanced",
        body: [
          "The usual way to keep an old API alive is to branch: freeze v1, build v2 beside it, and run both until someone is brave enough to delete one. Stripe's 2017 post describes the opposite. Only one implementation exists, written for the newest shape of every resource, and old behaviour is reconstructed on the way out. The first time an account makes a request it is pinned to the most recent version available, and that pin, an optional Stripe-Version header or the version of an authorised OAuth app decides what the caller is shown.",
          "A version is a date, and the post shows identifiers such as 2017-05-24 and 2017-02-14. Each backwards-incompatible change is wrapped in a module that declares a description, the resource types it touches and a transformation. The post's worked example, CollapseEventRequest, turns the request field of an Event from a plain request ID into a subobject holding the ID and an idempotency key. For an older caller the transformation runs in reverse and flattens the object back to the string.",
          "Serving a request therefore means building the response for the current version and then walking backwards through the master list of modules, applying each one it passes, until it reaches the version the caller expects. Each step is small and local, so the cost of an old version is the cost of its modules rather than a second copy of the product. The post counts almost a hundred backwards-incompatible upgrades in six years, with compatibility kept for every version since 2011.",
          "The design leaks at changes that are not a reshaping of output. If behaviour must differ, for example a validation rule or an operation's side effect, the module is marked has_side_effects, its transformation does nothing, and other code asks whether the change is active for this request. The post says plainly that this reduced encapsulation makes such changes more complex to maintain, and the way it breaks in production is a version check that survives in a code path nobody remembers, so the guarantee quietly depends on tests.",
          "What it costs is permanent, and the post is candid about it. Every version ever shipped is an obligation that never expires, so Stripe pushes the cost upstream: a lightweight API review before release, circulated by mailing list, exists to discourage breaking changes at all. The payoffs are by-products of declarative modules, since the changelog is generated from them and the reference docs warn a logged-in user about fields that changed after their pinned version.",
          "The scheme has been adjusted since. From the 2024-09-30.acacia release Stripe ships breaking changes only in named major releases twice a year, while monthly releases keep the major release's name to signal that they are safe to adopt. The post gives the reason as planning: developers could not schedule work without knowing when changes would land. The post describing the transform chain dates from 2017 and does not say how the chain is arranged under the new process, so treat it as the mechanism as published then.",
        ],
        why: "Branching an API makes every fix a multi-way merge and every version a fork that drifts. A transform chain keeps one source of truth and turns compatibility into a testable property, at the price of an obligation that grows with every release and never retires.",
        inPractice:
          "A Stripe integration written in 2017 that sends no Stripe-Version header keeps receiving the shapes of its pinned version, and moving up is a deliberate change to the account's default version, made through Workbench, or a per-request header used to test first.",
        diagram: {
          caption: "One implementation, with old shapes rebuilt on the way out",
          columns: [
            [{ id: "caller", label: "Caller", sub: "pinned to 2017-05-24", kind: "client" }],
            [
              { id: "current", label: "Current code", sub: "written for latest only", kind: "service" },
              {
                id: "branch",
                label: "Branch per version",
                sub: "one codebase each",
                kind: "service",
                alternative: true,
                why: "Every fix becomes a multi-way merge and the branches drift apart.",
              },
            ],
            [{ id: "changes", label: "Version changes", sub: "walked back to target", kind: "service" }],
            [{ id: "shape", label: "Pinned shape", sub: "response as expected", kind: "edge" }],
          ],
          edges: [
            { from: "caller", to: "current", label: "request" },
            { from: "current", to: "changes", label: "newest shape" },
            { from: "changes", to: "shape", label: "reversed" },
            { from: "current", to: "branch", label: "rejected", async: true },
          ],
        },
        check: {
          prompt: "How does Stripe serve an old API version from one codebase?",
          options: [
            "It rebuilds the old shape by reversing small change modules",
            "It runs a separate deployment of the code for each version",
            "It asks the caller to send both the old and the new fields",
            "It rewrites stored data into the shape each caller pinned",
          ],
          correctIndex: 0,
          explain:
            "Resources are written for the current version, and the response is walked backwards through the list of version change modules until it matches the caller's version. There is no second copy of the code and no per-version storage.",
        },
        checks: [
          {
            prompt: "What weakens the encapsulation of the version change design?",
            options: [
              "Changes that alter behaviour and not just the shape of output",
              "Changes that add a field that older callers can safely ignore",
              "Changes that rename a resource in documentation and examples",
              "Changes that are shipped on a Friday rather than earlier on",
            ],
            correctIndex: 0,
            explain:
              "A change that only reshapes a response fits inside its module. One that alters behaviour is marked as having side effects, its transform does nothing, and other code must check whether it is active, which scatters the logic.",
          },
        ],
      },
      {
        id: "stripe-idempotency",
        sources: [
          {
            label: "Stripe, Designing robust and predictable APIs with idempotency",
            url: "https://stripe.com/blog/idempotency",
            supports:
              "That a request can succeed while the connection breaks before the client hears of it, that the key goes in an Idempotency-Key header on mutating requests, and that clients retry with exponential backoff and jitter.",
          },
          {
            label: "Stripe, Idempotent requests (API reference)",
            url: "https://docs.stripe.com/api/idempotent_requests",
            supports:
              "That for API v1 the status code and body are saved once execution begins including 500 errors, that keys are up to 255 characters and may be pruned after 24 hours, that changed parameters produce an error, and that validation failures and concurrent conflicts are not saved.",
          },
        ],
        title: "A timeout cannot tell you whether the charge happened",
        level: "intermediate",
        body: [
          "Stripe's post starts from three places a call can fail: the connection dies before the server sees it, it dies midway, or the call succeeds and the connection breaks before the server can say so. The first is safe to retry and the third is the dangerous one, and from the client's side the second and third look identical. A payments API cannot choose at-most-once delivery, because that means never retrying, so it chooses retries and makes them harmless.",
          "The client generates the key, and Stripe's reference documents it as up to 255 characters, suggests a V4 UUID and warns against putting an email address or other personal data in it. It travels in an Idempotency-Key header on mutating requests. For API v1 the documentation says all POST requests accept one, while GET and DELETE ignore it because they are idempotent by definition. What the server keeps against the key is the status code and body of the first request that began executing.",
          "The documented details are the ones that decide whether an implementation is safe. A retry with the same key returns the saved response, and that includes a 500, so a request that failed on a bug replays the failure until the key is retired. Reusing a key with different parameters is an error, because the layer compares incoming parameters with the original. Requests that fail validation, or collide with one still executing, are not saved at all, which makes them safe to send again.",
          "Retention is finite: keys may be removed once they are at least 24 hours old, and a reuse after that generates a new request. The way this breaks in production is a retry queue that outlives the window. A job retried on day three is a fresh charge, and the 24 hours is a decision about how long a retry still means the same intent. API v2 changes the contract, since a retry no longer repeats a successful operation but Stripe finishes failed or partial work and returns an updated response.",
        ],
        why: "A key that is stored is only half of idempotency. The other half is the contract around it: what is replayed, what is rejected when parameters differ, and when the memory expires. Clients that assume one answer to those questions will fail on the others.",
        inPractice:
          "The Stripe client libraries retry automatically with an idempotency key, using exponential backoff with jitter, and the rate limit documentation recommends the same schedule for 429 responses so that many clients do not retry in step.",
        check: {
          prompt: "What happens in API v1 when a key is reused with other parameters?",
          options: [
            "The request is rejected as a mismatch with the original one",
            "The request runs again and the new response replaces the old",
            "The request is queued behind the original until it finishes",
            "The request succeeds only if the amount is no larger than before",
          ],
          correctIndex: 0,
          explain:
            "The idempotency layer compares incoming parameters with those of the original request and returns an error if they differ, which stops a recycled key from silently doing different work or replaying the wrong response.",
        },
        checks: [
          {
            prompt: "Why is a saved 500 response replayed on a retry in API v1?",
            options: [
              "The result is stored once execution has begun, whatever it was",
              "The result is stored only when the call finishes without error",
              "The result is stored by the client library and sent back to it",
              "The result is stored for the first retry and not any later one",
            ],
            correctIndex: 0,
            explain:
              "Stripe saves the status code and body of the first request after endpoint execution begins, so a retry with the same key returns that response whether it was a success or a 500. A fresh key is needed to try the operation again.",
          },
          {
            prompt: "Which failed requests are not saved against the key?",
            options: [
              "Those that failed validation or hit a concurrent request",
              "Those that returned a 500 after the endpoint had started",
              "Those that were declined by the card network for any reason",
              "Those that took longer than the client's own timeout to run",
            ],
            correctIndex: 0,
            explain:
              "Results are saved only once an endpoint begins executing. Validation failures and conflicts with a request still in progress never reach that point, so they leave nothing behind and can be retried.",
          },
        ],
      },
      {
        id: "stripe-rate-limiters",
        sources: [
          {
            label: "Stripe, Scaling your API with rate limiters",
            url: "https://stripe.com/blog/rate-limiters",
            supports:
              "The four limiters and what each protects, that the fleet usage shedder reserves capacity for critical methods and rejects with a 503, that the worker utilisation shedder sheds test-mode traffic first, and the fail-open and dark launch advice.",
          },
          {
            label: "Stripe, Rate limits",
            url: "https://docs.stripe.com/rate-limits",
            supports:
              "The current documented limits, including 100 requests per second in live mode, a default of 50 in-progress requests, and the Stripe-Rate-Limited-Reason header values.",
          },
        ],
        title: "Four limiters, each guarding a different resource",
        level: "advanced",
        body: [
          "The post frames rate limiting as protection for Stripe, and the limiters make sense as a stack with each layer guarding a different resource. The request rate limiter restricts each user to N requests per second, using a token bucket held in Redis, and it handles a script gone wrong or a deliberate flood. Stripe added the ability to burst briefly above the cap after studying traffic, because a flash sale is legitimate. The post calls it the most important of the four and says to start there.",
          "The concurrent requests limiter counts requests in flight rather than requests per second. Its target is CPU-intensive endpoints, where retries under load make the load worse, and the post's illustration is a user allowed 20 requests in progress at once, a number given as an example rather than Stripe's setting. It fired about 12,000 times in the month the post measures, far less than the rate limiter. Stripe's documentation today lists a default global concurrency limit of 50 in-progress requests in live mode.",
          "The next two are not about any one user, which is what separates them from the first pair. The fleet usage load shedder divides traffic into critical methods, such as creating a charge, and non-critical ones, such as listing charges. A Redis cluster counts in-flight requests by type and a fixed fraction of the fleet is held back for critical work. The post's example reserves 20 per cent, so once the rest is busy, non-critical requests are rejected with a 503 while charges still get through.",
          "The worker utilisation load shedder is described as the final line of defence. It tracks how many workers still have spare capacity and, when a machine is overloaded, drops lower-priority traffic in stages across four categories: critical methods, POSTs, GETs and test-mode traffic. Test-mode requests go first, because no real money is waiting on them. Shedding and restoring are deliberately slow so the system does not oscillate. It rejected 100 requests in the month measured, because it exists for incidents.",
          "The argument for priority shedding over uniform shedding is arithmetic about value. A uniform limiter that rejects a fifth of everything rejects a fifth of the charges, and a charge is the thing the customer is paying for. Ordering traffic by what is expensive to lose lets the platform fail in the cheapest place first, which is why the two load shedders use categories while the first two limiters treat every request from a user alike.",
          "A limiter is itself a dependency, and the post is firm about containing it. Errors at any level must fail open, so a Redis outage makes limiting disappear rather than the API. Each limiter is dark launched first so the team can watch what it would block before it blocks anything, and each sits behind a kill switch. The way this breaks in production is a limiter that was never watched in observation mode rejecting traffic nobody expected, so what looked like protection becomes the outage.",
          "Rejection also has to be legible to the caller. Stripe's documentation says a 429 carries a Stripe-Rate-Limited-Reason header, whose values separate the global rate, endpoint rate, global concurrency, endpoint concurrency and resource-specific cases, and it recommends exponential backoff with jitter. A 429 without that header is not a rate limit at all, and may be an object lock timeout, which is a different fault with a similar retry.",
        ],
        why: "A single limit tells every client the same thing and protects only one resource. Real overload arrives as one tenant, one slow endpoint, or one bad deploy, and each needs a different brake, with the cheapest traffic to lose shed first.",
        inPractice:
          "Stripe's published documentation lists 100 requests per second in live mode and 25 in a sandbox as the global rate, which is why load testing a sale against the sandbox hits limits that production would not.",
        diagram: {
          caption: "Per-user limits first, then shedding that depends on how critical the traffic is",
          columns: [[{ id: "req", label: "API request", sub: "from one account", kind: "client" }]
            ,
            [
              { id: "rate", label: "Request rate limit", sub: "token bucket per user", kind: "edge" },
              { id: "conc", label: "Concurrency limit", sub: "in flight per user", kind: "edge" },
            ],
            [
              { id: "fleet", label: "Fleet load shedder", sub: "reserves room for critical", kind: "edge" },
              { id: "worker", label: "Worker load shedder", sub: "last line of defence", kind: "edge" },
            ],
            [{ id: "api", label: "API workers", sub: "what is being protected", kind: "service" }],
          ],
          edges: [
            { from: "req", to: "rate", label: "per second" },
            { from: "req", to: "conc", label: "in flight" },
            { from: "rate", to: "fleet" },
            { from: "conc", to: "worker" },
            { from: "fleet", to: "api", label: "critical first" },
            { from: "worker", to: "api", label: "test mode shed first" },
          ],
        },
        check: {
          prompt: "What does the fleet usage load shedder reject first?",
          options: [
            "Non-critical requests, such as listing charges",
            "Critical requests, such as creating a charge",
            "Requests from the accounts that sent the most",
            "Requests that arrive after a worker has restarted",
          ],
          correctIndex: 0,
          explain:
            "A fixed share of the fleet is reserved for critical methods, so once the remainder is occupied it is non-critical traffic that gets a 503. It is not tied to any one account, which is what separates it from the rate limiter.",
        },
        checks: [
          {
            prompt: "Which limiter is the final defence, shedding test-mode traffic first?",
            options: [
              "The worker utilisation load shedder in an active incident",
              "The request rate limiter that applies a cap to each user",
              "The concurrent requests limiter on expensive endpoints",
              "The fleet usage load shedder that reserves critical room",
            ],
            correctIndex: 0,
            explain:
              "The worker utilisation shedder tracks workers with spare capacity and sheds in stages across four categories, starting with test mode. It rejected only 100 requests in the month measured, because it is meant for major incidents.",
          },
          {
            prompt: "Why must a limiter fail open if its own storage breaks?",
            options: [
              "A broken limiter must not become the cause of an outage",
              "A broken limiter has to count each request one extra time",
              "A broken limiter would otherwise let test traffic through",
              "A broken limiter is easier to restart if requests keep coming",
            ],
            correctIndex: 0,
            explain:
              "The limiter exists to protect the API, so an error in it, including a Redis outage, must remove the limit and not the service. Dark launches and kill switches are the same idea applied to rollout.",
          },
        ],
      },
      {
        id: "stripe-online-migrations",
        sources: [
          {
            label: "Stripe, Online migrations at scale",
            url: "https://stripe.com/blog/online-migrations",
            supports:
              "The four phases, the Subscriptions migration, the over three years figure for one object per second, the offline Hadoop backfill, and the use of Scientist to compare reads before moving them.",
          },
        ],
        title: "The backfill is slow, but the read switch is where it goes wrong",
        level: "advanced",
        body: [
          "Stripe's post moves hundreds of millions of Subscriptions objects out of the Customer record and into a table of their own, with no maintenance window. Two numbers shape everything after that. The post notes that at one second per object a hundred million objects would take over three years. And the Subscriptions data feeds many services, so changing thousands of lines in one deploy would certainly miss an edge case. The answer is to make the move a sequence of changes that each ship alone.",
          "The first phase is dual writing: new subscriptions go to both the old and the new location, the share of duplicated writes ramped up while the metrics are watched, because the extra load lands on a production database. Existing records are copied lazily when they are next updated, and the remainder is backfilled. Rolling this phase back costs nothing, since the old location was never stopped being the source of truth and the new copy can simply be abandoned.",
          "The backfill is slow because of how it has to find the work. Querying the live database for every unmigrated object would be expensive, so Stripe ran MapReduce jobs with Scalding over Hadoop snapshots to list the IDs offline, then a multi-threaded migration across a fleet of processes copied those subscriptions. Afterwards the offline job ran again to confirm that nothing was missing from the new table. Slow here means days of throttled, restartable batch work.",
          "The second phase moves reads, and it is the dangerous one. Until now a bug in the new copy hurts nobody, because nobody reads it. Reads are where it becomes visible, and a wrong read is served to a customer. So Stripe used GitHub's Scientist library to compare old and new reads in production and alert on any mismatch, while errors in the experimental path do not reach the application. Reads moved only once the results matched.",
          "The last two phases reverse the arrow. Writes go to the new store first with the old one archived, in changes of a few hundred lines at most, and a hard error on the old subscriptions accessor flags any code still using it. Finally writes to the old store stop, its array is emptied lazily as subscriptions load, and a final job sweeps the leftovers. The way this breaks in production is between phases: a code path that writes to one location only, found weeks later as drift nobody can explain.",
        ],
        why: "Each phase is reversible because the previous state is still intact, and that property is lost the moment two phases are merged into one deploy. The slow part is annoying, the read switch is the one that can corrupt what customers see.",
        diagram: {
          caption: "The old location stays authoritative until the reads match",
          columns: [
            [{ id: "app", label: "Application", sub: "dual writes", kind: "service" }],
            [
              { id: "old", label: "Customer record", sub: "inline subscriptions", kind: "data" },
              { id: "new", label: "Subscriptions table", sub: "new location", kind: "data" },
            ],
            [{ id: "fill", label: "Backfill job", sub: "IDs listed offline", kind: "queue" }],
            [{ id: "sci", label: "Scientist", sub: "compares old and new reads", kind: "service" }],
          ],
          edges: [
            { from: "app", to: "old", label: "write" },
            { from: "app", to: "new", label: "write" },
            { from: "fill", to: "new", label: "copy history", async: true },
            { from: "old", to: "sci", label: "read" },
            { from: "new", to: "sci", label: "read" },
          ],
        },
        check: {
          prompt: "Why is moving reads riskier than the backfill?",
          options: [
            "A bug in the new copy is first served to customers on reads",
            "A bug in the new copy is first written to every old record",
            "A bug in the new copy can no longer be found by a compare",
            "A bug in the new copy stops the dual writes from running",
          ],
          correctIndex: 0,
          explain:
            "Until reads move, nobody reads the new copy, so errors in it are invisible and harmless. The read switch is where a wrong value reaches a customer, which is why the reads were compared with Scientist before they were switched.",
        },
        checks: [
          {
            prompt: "How did Stripe find subscriptions to backfill without loading production?",
            options: [
              "It listed their IDs offline from snapshots held in Hadoop",
              "It scanned the live table with a single long-running query",
              "It asked each customer to resubmit their subscription data",
              "It replayed every request log back through the new write path",
            ],
            correctIndex: 0,
            explain:
              "MapReduce jobs written with Scalding ran over database snapshots to produce the list of IDs, and the offline job was run again after the copy to prove nothing was missing.",
          },
        ],
      },
      {
        id: "stripe-canonical-logs",
        sources: [
          {
            label: "Stripe, Fast and flexible observability with canonical log lines",
            url: "https://stripe.com/blog/canonical-log-lines",
            supports:
              "That the line is emitted once per request per service from middleware inside an ensure block, what fields it carries, that it is queried without joins, and that it is not as quick to reference as metrics.",
          },
        ],
        title: "One wide line per request answers what metrics cannot",
        level: "intermediate",
        body: [
          "A canonical log line is one long structured line emitted at the end of a request, carrying the whole context. Stripe describes one per request per service, written from middleware after the response is built, with earlier modules adding fields to the request environment as they go. The call sits in a Ruby ensure block so the line is written even when an exception unwinds the stack, and it is wrapped in its own rescue so that logging can never fail the request it describes.",
          "What it answers is the question nobody planned for. The post's sample line carries the method and path, the status, the authentication type and key, the permissions used, whether the rate limiter allowed the call and the quota remaining, the duration, the count of database queries and the owning team. Scattered statements force a join by request ID before any question can be asked, and a metric answers only what was chosen in advance. A single line supports a query such as the users being rate limited, counted by user ID, with no joins.",
          "The relationship to tracing is a division of labour, and the post itself does not mention tracing. A trace shows one request's path across services and the time spent in each hop. A canonical line is a flat record per service, cheap to aggregate across millions of requests but with no structure between hops. They also share the request ID, so a surprising line leads to its trace. The costs are volume and cardinality: every field is a column, user and request IDs are unbounded, and the line is expensive only if kept raw. Stripe's answer is a protocol buffer schema, an asynchronous Kafka topic, batches in S3 and loading into Presto and Redshift. The post concedes lines are not as quick to reference as metrics.",
        ],
        why: "Incidents ask questions that were not on any dashboard. A wide line that already holds the user, the route, the limiter outcome and the cost lets the question be asked after the fact, which a pre-aggregated metric cannot do.",
        check: {
          prompt: "What does a canonical log line let you do that a metric does not?",
          options: [
            "Ask a new question by any field after the incident has begun",
            "Alert within a second when an error rate rises above a limit",
            "Follow one request through every service it passed through",
            "Store the request payload so it can be sent again later on",
          ],
          correctIndex: 0,
          explain:
            "A metric is designed in advance and answers the question it was built for. A wide line keeps every field, so a question chosen later can be answered by filtering and grouping, at the cost of volume and slower queries.",
        },
        checks: [
          {
            prompt: "Why is the log call placed in an ensure block and its own rescue?",
            options: [
              "The line is written on errors and its failure cannot fail a request",
              "The line is written twice so that a lost copy can be recovered",
              "The line is written before the work so a crash still leaves a trace",
              "The line is written only when the request ended in an exception",
            ],
            correctIndex: 0,
            explain:
              "Requests that raise are the ones most worth having a line for, so emission must survive an unwinding exception, and a failure inside the logging itself must be swallowed rather than turn a good response into an error.",
          },
        ],
      },
    ],
  },
];
