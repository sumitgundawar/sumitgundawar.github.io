import type { Card } from "./types";

export const dissections2: Card[] = [
  {
    id: "deliveroo-dispatcher",
    title: "Deliveroo: moving the dispatcher off Postgres without losing order",
    summary:
      "How Deliveroo moved its rider-dispatch store from PostgreSQL to DynamoDB: the prefixed single-table keys, the write-sharded index, and the version attribute that replaced a database timestamp, plus what the post never measures.",
    track: "dissection",
    subject: {
      title: "How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
      url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
      publisher: "AWS Database Blog",
      published: "2023-05-18",
      note: "A vendor-hosted guest post about moving onto the vendor's own product, which is worth keeping in mind when it reaches for adjectives like predictable and seamless. It is still unusually specific about key design and about how message ordering was carried over from a single PostgreSQL clock, and it gives almost no measurements.",
    },
    topics: [
      {
        id: "dlv-limits",
        title: "What pushed the Dispatcher off PostgreSQL, and what the post never measures",
        level: "intermediate",
        body: [
          "The Dispatcher is the service that offers orders to riders. It continuously looks for newly placed orders and available riders in each area Deliveroo operates in, and runs optimisation algorithms to decide who is offered what. Its data lived in Amazon RDS for PostgreSQL, and the post lists three specific problems. Some tables held over a billion rows, which made schema changes hard and could slow queries. Adding an index to a table that size took a long time and at times slowed transactions while it ran. And updating old data left so many deleted rows that the automatic vacuuming settings needed tuning.",
          "Read those three again and notice what kind of complaint they are. Each is the maintenance cost of a very large table: altering it, indexing it, cleaning up after updates to it. None is a throughput ceiling, a latency target missed or a storage limit hit. The post gives no request rates, no item or row sizes and no latencies, so the shape of the write load, the thing a reader would most want in order to judge whether a key-value store was the only answer, is simply not stated.",
          "The alternative they considered and rejected was sharding the existing database. It was appealing because the team knew the relational model and the application would have needed only small changes. They turned it down for two reasons, and both are operational. Amazon RDS does not run major engine version upgrades automatically and they can cause a brief outage, and running the service at that scale meant constant tuning of PostgreSQL parameters that they judged a poor use of engineers' time.",
          "The way this reasoning breaks when copied is that the pains transfer but the cure may not. A team whose real problem is a hot write path will not find relief from a decision justified by vacuum tuning, and a team that does have a billion-row maintenance problem should note that this one chose to change the data model entirely rather than keep the relational one and spread it out. The benefits the post claims for DynamoDB, consistent single-digit millisecond reads and writes regardless of table size, are AWS's general description of the service, not a measurement of the Dispatcher.",
        ],
        why: "A migration justified by a list of operational irritations is easy to start and hard to judge. Without a capacity or latency number there is no way to tell afterwards whether it worked, and the post does not offer one.",
        inPractice:
          "Deliveroo's own stated trigger was the PostgreSQL version it ran, 9.6, approaching end of life. That deadline, more than any capacity figure, set the pace of everything the post describes.",
        diagram: {
          caption: "Three stated pains, two rejected costs, one chosen move",
          columns: [
            [
              { id: "rows", label: "Billion-row tables", sub: "slow schema changes", kind: "data" },
              { id: "idx", label: "Index builds", sub: "slowed transactions", kind: "data" },
              { id: "vac", label: "Vacuum tuning", sub: "after heavy updates", kind: "data" },
            ],
            [
              { id: "shard", label: "Shard PostgreSQL", sub: "familiar, small code change", kind: "service", alternative: true },
              { id: "ddb", label: "Move to DynamoDB", sub: "remodel data, rewrite access", kind: "service" },
            ],
            [
              { id: "ops", label: "Upgrades and tuning", sub: "stay manual if sharded", kind: "external" },
              { id: "managed", label: "Managed service", sub: "no engine upgrades to plan", kind: "external" },
            ],
          ],
          edges: [
            { from: "rows", to: "shard" },
            { from: "idx", to: "ddb" },
            { from: "vac", to: "ddb" },
            { from: "shard", to: "ops", label: "kept the burden" },
            { from: "ddb", to: "managed", label: "removed it" },
          ],
        },
        check: {
          prompt: "What kind of problem do the post's three PostgreSQL complaints describe?",
          options: [
            "The upkeep cost of very large tables: schema, index and vacuum work",
            "A write throughput ceiling reached on the single primary instance",
            "Read latency that exceeded the time budget of each dispatch run",
            "A storage limit on the managed instance that blocked further growth",
          ],
          correctIndex: 0,
          explain:
            "Schema changes, index builds and vacuum tuning on tables over a billion rows are all maintenance burdens. The post states no throughput ceiling, latency miss or storage limit, and gives no request rates or sizes at all.",
        },
        checks: [
          {
            prompt: "Why did the post say sharding PostgreSQL was rejected?",
            options: [
              "Major upgrades are not automatic and parameter tuning never ended",
              "The application would have needed every query to be rewritten",
              "Sharded PostgreSQL could not serve the dispatch query patterns",
              "Managed PostgreSQL does not support sharding at any table size",
            ],
            correctIndex: 0,
            explain:
              "The post gives two operational reasons: RDS does not run major version upgrades automatically and they can cause a brief outage, and constant parameter tuning was not a good use of engineers' time. It says sharding would have needed only small application changes.",
          },
        ],
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The three PostgreSQL problems (billion-row tables, slow index builds, vacuum tuning), the two reasons sharding was rejected, and the absence of any throughput, size or latency figures.",
          },
        ],
      },
      {
        id: "dlv-buytime",
        title: "Why upgrade PostgreSQL before leaving it?",
        level: "intermediate",
        body: [
          "Remodelling the data and rewriting the application for the DynamoDB API could not be finished before PostgreSQL 9.6 reached end of life, so the team upgraded the production database to version 12 first, purely to buy time. They used AWS Database Migration Service rather than an in-place upgrade, which let them avoid downtime and also gave them the chance to convert data types on the way across. After detailed planning and several test runs, the post reports, the upgrade caused no downtime.",
          "That upgrade is the only migration step the post describes in any detail. It says nothing about dual writes to the two stores, about backfilling existing orders into DynamoDB, about how the two were compared before trusting the new one, or about the cutover itself. A reader looking for the sequence of a live relational to key-value migration will not find it here, and anything that fills that gap has to come from somewhere other than this article.",
          "The way a deadline like this breaks a migration is that the data model is the first thing squeezed. The post is explicit that the model took several iterations with AWS solutions architects, and one of its most instructive corrections, covered later, only surfaced when the service ran against pre-production data. Buying time with a boring, well-understood upgrade protected exactly that stage, and the cost was running a database upgrade that would be thrown away.",
        ],
        why: "When an end-of-life date is the real driver, the temptation is to shorten the design phase. Paying for an interim upgrade is a way of keeping the design phase intact.",
        check: {
          prompt: "What bought Deliveroo the time to remodel the data?",
          options: [
            "An AWS DMS upgrade of PostgreSQL from 9.6 to 12 with no downtime",
            "Dual writes to both stores while the new data model matured",
            "Sharding the PostgreSQL database so each table became smaller",
            "Pausing autovacuum on the largest tables until the final cutover",
          ],
          correctIndex: 0,
          explain:
            "The post describes the upgrade from 9.6 to 12 through AWS DMS, which avoided downtime. It does not describe dual writes, and it considered and rejected sharding.",
        },
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "That PostgreSQL 9.6 was upgraded to 12 through AWS DMS with no downtime to buy time, and that the post gives no detail of dual writes, backfill, verification or cutover.",
          },
        ],
      },
      {
        id: "dlv-keys",
        title: "One table, prefixed keys: what the primary key allows and forbids",
        level: "advanced",
        body: [
          "The design started from the code, not the data. The team went through the Dispatcher's code base and compiled every way it queried the relational database, then iterated a model with AWS solutions architects until it satisfied those patterns. Everything that follows is a consequence of that list, which is the part a reader can carry to their own system: the key schema is a compiled form of the questions the application asks.",
          "They use a single table for orders, riders, pickups and deliveries, with a generic partition key attribute named PK. Because one attribute now holds identifiers of several kinds, each value carries a type prefix and a delimiter: o#1 for an order, r#1 for a rider, p#1 for a pickup. The prefix is doing the work a table name used to do, keeping identifiers unique across kinds. Fetching an order or a rider is then a single GetItem. They also store an ItemType attribute, which the prefix makes redundant but which they add for clarity.",
          "A pickup can contain several deliveries, because a rider may collect orders for different customers from one restaurant. That is modelled as an item collection: the pickup and each of its deliveries share the pickup identifier as partition key, and the deliveries use d# values as sort keys. One Query on p#1 returns the pickup and all of its deliveries together. Once a table defines a sort key every item must supply one, so the top-level items, orders, riders and pickups, repeat their partition key value as their sort key.",
          "What this key forbids is every question that is not one of the compiled ones. The base table can answer by order, by rider, by pickup and by pickup-plus-delivery, and nothing else without a scan. The post lists three query patterns and shows keys for exactly those; a question such as every pickup ever offered to one rider has no key to serve it. The way this breaks in production is a new product requirement arriving after launch, at which point the options are a new index, a new item shape or a backfill.",
          "The same property is why the post's advice to work backwards from query requirements is more than style. In a relational schema an unanticipated query costs a slower plan. Here it costs a data migration, and the unanticipated query is only cheap if the access pattern list was complete when the keys were chosen.",
        ],
        why: "Prefixed single-table keys trade a flexible query language for fast, cheap, predictable lookups on a fixed set of questions. The trade is fine when the list of questions is stable and expensive when it is not.",
        diagram: {
          caption: "Each access pattern is answered by one key shape",
          columns: [
            [
              { id: "q1", label: "Get one order", sub: "GetItem on o#1", kind: "client" },
              { id: "q2", label: "Get one rider", sub: "GetItem on r#1", kind: "client" },
              { id: "q3", label: "Get a pickup", sub: "Query on p#1", kind: "client" },
            ],
            [{ id: "tbl", label: "Base table", sub: "PK plus SK, one table", kind: "data" }],
            [
              { id: "top", label: "Top-level items", sub: "SK repeats the PK", kind: "service" },
              { id: "col", label: "Item collection", sub: "pickup p#1 with d# items", kind: "service" },
            ],
            [{ id: "gap", label: "Any other question", sub: "needs an index or scan", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "q1", to: "tbl" },
            { from: "q2", to: "tbl" },
            { from: "q3", to: "tbl" },
            { from: "tbl", to: "top" },
            { from: "tbl", to: "col" },
            { from: "tbl", to: "gap", label: "no key serves it" },
          ],
        },
        check: {
          prompt: "Why does every top-level item repeat its partition key as its sort key?",
          options: [
            "Once a table defines a sort key, every item must supply one",
            "GetItem only works when the two key attributes hold equal values",
            "The index needs equal key values to sort orders by creation time",
            "Equal values make each item unique across all of the item types",
          ],
          correctIndex: 0,
          explain:
            "A sort key is optional for a table, but if defined all items must have one. Orders, riders and pickups have no natural second key, so they repeat the partition key value. Uniqueness across kinds comes from the type prefix, not from this.",
        },
        checks: [
          {
            prompt: "What does a prefix on a key value such as o#1 do?",
            options: [
              "Keeps identifiers unique across orders, riders and pickups",
              "Tells DynamoDB which partition should physically hold the item",
              "Lets the table enforce a foreign key from an order to a rider",
              "Chooses which global secondary index the item appears in",
            ],
            correctIndex: 0,
            explain:
              "With several item kinds in one table, an order 1 and a rider 1 would collide on a bare identifier. The prefix keeps them distinct. Placement is decided by hashing the key, and DynamoDB has no foreign keys.",
          },
        ],
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The single table with a generic PK, the o#, r#, p# and d# prefixes, the pickup item collection, and the sort key repeating the partition key for top-level items.",
          },
        ],
      },
      {
        id: "dlv-gsi",
        title: "Why the sub-area was the wrong partition key for the index",
        level: "advanced",
        body: [
          "The dispatch run asks one question again and again: for each geographic area, which orders are active and which riders are available. Operations divides each area into sub-areas, so the first index design keyed a global secondary index on the sub-area plus the item type. Orders carried a sort key holding the time they will be ready for pickup, so a range query returns only those ready to dispatch, and riders repeated their own identifier because a sort key is mandatory. Dropping the item type from the partition key then let a single query return both orders and riders for a sub-area, a pre-join achieved by storing related entities under one key.",
          "That design behaved inconsistently in pre-production testing. The sub-area was the natural value to hang a write-sharding suffix on, but sub-areas were defined for operational reasons, so their number and size varied widely between areas. The shards were unbalanced, and retrieval performance differed from one area to the next.",
          "The correction was to stop using the sub-area as the shard. They switched to a random shard suffix and made the number of shards configurable for each area, so London or Paris can use many shards and a sparsely populated area few. The shard count became independent of the sub-area count, which let the business keep redrawing sub-areas for operational reasons without disturbing the key distribution. The lookup became a parallel query across the area's shards, run concurrently because they target different partitions of the index.",
          "What this forbids is reading one shard and calling it an area. Because the suffix is random, an item's shard cannot be derived from anything the caller knows, so every dispatch run must query every shard of the area and merge the results. The post does not say how many shards any area uses, so the cost of that fan-out is not quantified. The way this breaks is in the tuning: too few shards and a dense city runs hot, too many and each dispatch run pays for queries that mostly return little.",
          "They keep the index small with a sparse index. As soon as an order is delivered it is no longer needed by the dispatch logic, so its two index key attributes are removed from the item, and it falls out of the index while remaining in the table.",
          "The pattern worth transferring is the separation of two things that looked like one: the business partition, which people choose for operational reasons and change freely, and the storage partition, which has to be balanced. Using the first as the second works until the business reorganises its map.",
        ],
        why: "A key chosen because it reads naturally to the business inherits the business's irregularity. Deliveroo found this in pre-production rather than in a rush hour, which is the cheap place to find it.",
        inPractice:
          "The post names London and Paris as dense cities that would use more shards, and sparse rural areas that would use fewer, with the count held as per-area configuration rather than as part of the key schema.",
        diagram: {
          caption: "A random shard suffix decouples balance from sub-areas",
          columns: [
            [
              { id: "run", label: "Dispatch run", sub: "one area at a time", kind: "client" },
            ],
            [
              { id: "s1", label: "Shard a#1.1", sub: "orders and riders", kind: "data" },
              { id: "s2", label: "Shard a#1.2", sub: "orders and riders", kind: "data" },
              { id: "s3", label: "Shard a#1.n", sub: "count set per area", kind: "data" },
            ],
            [
              { id: "merge", label: "Merge results", sub: "active orders, free riders", kind: "service" },
              { id: "sub", label: "Sub-area key", sub: "uneven shard sizes", kind: "data", alternative: true },
            ],
          ],
          edges: [
            { from: "run", to: "s1", label: "in parallel" },
            { from: "run", to: "s2", label: "in parallel" },
            { from: "run", to: "s3", label: "in parallel" },
            { from: "s1", to: "merge" },
            { from: "s2", to: "merge" },
            { from: "s3", to: "merge" },
            { from: "run", to: "sub", label: "first design" },
          ],
        },
        check: {
          prompt: "Why did the sub-area identifier fail as the index partition key?",
          options: [
            "Sub-areas varied in number and size, so the shards were unbalanced",
            "Sub-area identifiers changed whenever an order moved between riders",
            "A partition key cannot hold both order items and rider items together",
            "Range queries on ready time require every partition key to be unique",
          ],
          correctIndex: 0,
          explain:
            "Sub-areas were drawn for operational reasons, so the shards derived from them were uneven and retrieval performance was inconsistent across areas. Orders and riders sharing one partition key was the improvement, not the problem.",
        },
        checks: [
          {
            prompt: "What does a random shard suffix cost the reading side?",
            options: [
              "Reading an area means querying every shard and merging results",
              "Each order must be rewritten whenever its sub-area is redrawn",
              "The base table can no longer be read by order identifier",
              "Orders and riders can no longer be written in one transaction",
            ],
            correctIndex: 0,
            explain:
              "An item's shard cannot be derived from the area alone, so a full read of an area fans out across all of its shards. The base table keys and transactions are untouched, and redrawing sub-areas is exactly what the design now tolerates.",
          },
        ],
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The sub-area index design, the unbalanced shards seen in pre-production, the switch to a configurable random shard suffix, parallel shard queries and the sparse index.",
          },
        ],
      },
      {
        id: "dlv-unique",
        title: "How do you allow one pickup per rider without a unique index?",
        level: "advanced",
        body: [
          "In PostgreSQL a unique index enforced the rule that a rider has at most one pickup offered at a time. DynamoDB has no unique indexes, but it does guarantee that a primary key is unique in the base table, and the design leans on that. Creating a pickup is one transaction holding two puts: one inserts the pickup, and the other inserts a placeholder item whose key is built from the rider, such as r#1.requested.",
          "The second put carries a condition, attribute_not_exists on the key or a time-to-live value already in the past. If a placeholder for that rider is live, the condition fails, the whole transaction fails, and no pickup is created. The post points out that without the condition the put would simply replace the existing record. The placeholder is deleted in a second transaction as soon as the rider accepts or declines, alongside the update to the pickup, which is itself conditional on its version.",
          "The time-to-live attribute is described as a last resort for deleting the placeholder if it was never removed, and the extra clause in the condition reads as the same safety net from the other side: a placeholder past its expiry stops blocking, so a leaked one cannot lock a rider out indefinitely.",
          "The way this breaks in production is the leak itself. Any code path that ends a pickup without deleting its placeholder leaves a rider unable to receive offers until expiry, and the time to live chosen is therefore the longest a bug of that kind can silence a rider. The post does not give the value used.",
        ],
        why: "This is a general technique for any store without secondary uniqueness: encode the constraint as a primary key that must be inserted, and make the insert and the real write succeed or fail together.",
        diagram: {
          caption: "The placeholder item makes a duplicate pickup fail the transaction",
          columns: [
            [{ id: "req", label: "New pickup", sub: "offer to rider r#1", kind: "client" }],
            [{ id: "txn", label: "Transaction", sub: "two puts, all or nothing", kind: "service" }],
            [
              { id: "pk", label: "Pickup item", sub: "p#1, inserted", kind: "data" },
              { id: "ph", label: "Placeholder item", sub: "r#1.requested, with TTL", kind: "data" },
            ],
            [{ id: "fail", label: "Rejected", sub: "placeholder already live", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "req", to: "txn" },
            { from: "txn", to: "pk" },
            { from: "txn", to: "ph", label: "attribute_not_exists" },
            { from: "ph", to: "fail", label: "live one found" },
          ],
        },
        check: {
          prompt: "What does the placeholder item do in the pickup transaction?",
          options: [
            "Makes a second pickup for the same rider fail the transaction",
            "Stores the rider's latest position for the next dispatch run",
            "Caches the pickup so that reads can skip the main base table",
            "Records which version the consumers should publish to Kafka",
          ],
          correctIndex: 0,
          explain:
            "Its key is built from the rider, and the put is conditional on that key not existing. A live placeholder fails the condition, which fails the whole transaction, so the pickup is not created.",
        },
        checks: [
          {
            prompt: "Why does the condition also accept a placeholder whose TTL has passed?",
            options: [
              "A leaked placeholder past its expiry must not block a rider for good",
              "Expiry is how a rider declining a pickup is recorded in the table",
              "DynamoDB rejects any condition that has no time comparison in it",
              "The two puts need a timestamp to decide which one is applied first",
            ],
            correctIndex: 0,
            explain:
              "The time to live is a last-resort backstop for a placeholder that was never deleted. Treating an expired one as absent means a bug that leaks a placeholder silences a rider only until expiry.",
          },
        ],
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The two-put transaction, the placeholder keyed on the rider, the attribute_not_exists condition, the TTL last-resort deletion and the delete on accept or decline.",
          },
        ],
      },
      {
        id: "dlv-ordering",
        title: "The version attribute: what ordering it restores and what it cannot",
        level: "advanced",
        body: [
          "In the old system the Dispatcher published to Kafka from an after-commit hook, and each message carried a timestamp so consumers could sort messages into the right order. The timestamp came from the PostgreSQL NOW function on the writer node. Because every timestamp was read from one machine's clock, there was no clock skew between two messages about the same order, and sorting by it reproduced the order the database had committed.",
          "In the new system the Kafka messages are produced by a DynamoDB stream triggering an AWS Lambda function, which also gives automatic retries, dead-letter queues and event filtering that discards irrelevant records before they reach the function. There is no longer a single writer node stamping messages. The post does not spell out why the timestamp approach was dropped, but the shape of the new pipeline answers it: any timestamp would be taken by whichever function instance happened to run, on a host with its own clock.",
          "What they did instead was add a version attribute to the items published to Kafka and increment it on every update. The post says this ensures that the Dispatcher and the consuming applications act on the same order of events. The same attribute does a second job: conditional writes check the version, so an update succeeds only if the item still has the version the writer read, which guards against races on one item. One counter both serialises the writers and labels the messages.",
          "It is worth being exact about where ordering was at risk. AWS documents that each stream record appears exactly once and that, for each modified item, records appear in the same sequence as the modifications. Lambda reads a shard in sequence-number order. So the stream itself is not the weak point for a single item. The post does not say which failure motivated the version, and the plausible candidates are downstream of the stream: a record retried or set aside in a dead-letter queue and replayed after newer ones, a publish that lands late, or two consumers of the topic that disagree. That is inference, not something the post states.",
          "What the version buys is a comparison that does not depend on any clock or transport. A consumer that remembers the highest version it has applied for an item can ignore anything at or below it, which handles both a stale message and a duplicate. The post does not describe consumers discarding messages this way, only that they act on the same order, so this is the evident use rather than a reported one, and it requires the consumer to hold state.",
          "What it does not fix is easy to list. The counters are per item, so the version of an order and the version of a rider say nothing about which came first. Gaps are normal, because filtering drops messages before they are published and an update that changes nothing writes no stream record at all, so a consumer cannot tell a missing version from a skipped one. And it delivers nothing: a message that never reaches Kafka is simply absent.",
          "The way this breaks in production is the consumer's memory. A consumer that keeps its last-seen versions only in process memory loses them on restart, and the first replayed old message then looks new. The ordering guarantee lives in the data, but enforcing it lives in whoever reads, and the post is silent on how that state is kept.",
        ],
        why: "Moving from one database clock to many writers and many delivery hops removes an ordering that was free. A per-item counter written with the data puts it back, but only for the question it can answer: which of two versions of the same item is newer.",
        inPractice:
          "Deliveroo's pipeline is a DynamoDB stream triggering a Lambda function that publishes to Amazon MSK, with the version attribute carried on every published item. The accept-pickup update in the post is conditional on the stored version.",
        diagram: {
          caption: "Per-item order holds in the stream; replays and retries can still reorder",
          columns: [
            [{ id: "w", label: "Conditional write", sub: "version + 1 if unchanged", kind: "client" }],
            [
              { id: "t", label: "DynamoDB table", sub: "item carries its version", kind: "data" },
              { id: "st", label: "Stream", sub: "per-item order, once each", kind: "queue" },
            ],
            [
              { id: "l", label: "Lambda publisher", sub: "filters, retries", kind: "service" },
              { id: "d", label: "Dead-letter queue", sub: "set aside, replayed later", kind: "queue" },
            ],
            [
              { id: "k", label: "Amazon MSK", sub: "Kafka topic", kind: "queue" },
              { id: "c", label: "Consumer", sub: "must keep last version", kind: "service" },
            ],
          ],
          edges: [
            { from: "w", to: "t", label: "checks version" },
            { from: "t", to: "st" },
            { from: "st", to: "l" },
            { from: "l", to: "d", label: "on failure", async: true },
            { from: "l", to: "k" },
            { from: "d", to: "k", label: "may arrive late", async: true },
            { from: "k", to: "c" },
          ],
        },
        check: {
          prompt: "How did the old PostgreSQL design let consumers order Kafka messages?",
          options: [
            "A publish timestamp taken from NOW on the single writer node",
            "The Kafka offset assigned when the after-commit hook fired",
            "A sequence number returned by a PostgreSQL read replica",
            "A hybrid logical clock stored in every row of the table",
          ],
          correctIndex: 0,
          explain:
            "The post says the timestamp used the NOW function on the PostgreSQL writer node, so all timestamps came from one source and clock skew was avoided.",
        },
        checks: [
          {
            prompt: "What does DynamoDB Streams document about ordering?",
            options: [
              "Records for one item appear in the order of its modifications",
              "All records in a table appear in a single global order",
              "Records for one item collection appear in the order written",
              "Records are ordered by the time the Lambda function ran",
            ],
            correctIndex: 0,
            explain:
              "AWS documents ordering at the level of an individual primary key, not across a whole partition or item collection, and each record appears exactly once in the stream.",
          },
          {
            prompt: "A consumer sees version 4 then version 6 of one item. What is unsafe to conclude?",
            options: [
              "That a message was lost, since filtering also skips versions",
              "That version 6 supersedes version 4 for that same item",
              "That anything at version 4 or below is now stale here",
              "That both messages describe the very same underlying item",
            ],
            correctIndex: 0,
            explain:
              "Version increments on every update, but event filtering drops messages before they are published, so gaps are normal. The version can rank two messages about one item; it cannot reveal a loss.",
          },
        ],
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The old NOW-based timestamp, the stream and Lambda publisher with retries, dead-letter queues and event filtering, and the version attribute used for ordering and conditional writes.",
          },
          {
            label: "AWS, Change data capture for DynamoDB Streams",
            url: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.html",
            supports:
              "That each stream record appears exactly once, that per-item order matches modification order, that ordering is per item rather than across an item collection, and that Lambda reads a shard in sequence-number order.",
          },
        ],
      },
      {
        id: "dlv-claims",
        title: "What the conclusion claims, and what the post gives no number for",
        level: "intermediate",
        body: [
          "The conclusion says the Dispatcher now supports all its query patterns with a single DynamoDB table and two global secondary indexes, and that Deliveroo benefits from a fully managed service with fast and predictable performance and seamless scalability. The structural half of that is checkable against the body, with one gap: only the first index is ever described, so the second is stated and never explained.",
          "The performance half has nothing under it. There is no latency before or after, no request rate, no table size, no item size, no capacity figure and no cost, in either direction. The phrases fast and predictable, and the line about tables of virtually any size scaling to tens of millions of requests per second, are descriptions of the service in general, and the second reads as a sales sentence rather than a Dispatcher result. There is no comparison against the PostgreSQL baseline, so there is nothing to measure an improvement against.",
          "Cost is gestured at twice and never quantified. A single table is said to reduce backup costs, and Lambda event filtering is said to reduce invocations and therefore cost. Neither carries a figure, and the post does not weigh these against the cost of the extra write that every item with index keys implies, or against the transaction and placeholder writes behind the pickup constraint.",
          "Unsolved problems are not mentioned at all, which in an account of a migration of a mission-critical service is itself information. The code shown is also abbreviated: the accept-pickup update checks a version against a current-version value that the printed attribute values do not include, and both snippets elide further items. The ideas are specific and transferable; the evidence that they produced a better system is entirely the authors' assertion.",
          "The way to use the post, then, is as a catalogue of modelling decisions with their reasons, and to take the outcome on trust only as far as the authors, an employee of the customer and an employee of the vendor, can be trusted to describe their own project.",
        ],
        why: "A vendor-hosted case study is a fair source for how something was designed and a weak one for whether it paid off. Separating the two keeps the useful part usable.",
        check: {
          prompt: "What does the post offer as evidence that the migration improved performance?",
          options: [
            "Assertions of fast, predictable performance, with no measurements",
            "Latency percentiles for the Dispatcher before and after the move",
            "Throughput figures from the busiest dispatch hour of the week",
            "A cost comparison between the old RDS instance and DynamoDB",
          ],
          correctIndex: 0,
          explain:
            "The conclusion states the qualities but the post contains no latency, throughput, size or cost figures and no PostgreSQL baseline to compare against.",
        },
        sources: [
          {
            label: "AWS Database Blog, How Deliveroo migrated their Dispatcher service to Amazon DynamoDB",
            url: "https://aws.amazon.com/blogs/database/how-deliveroo-migrated-their-dispatcher-service-to-amazon-dynamodb/",
            supports:
              "The conclusion's claims of a single table with two GSIs and fast, predictable performance, and the absence of any latency, throughput, size or cost figures in the post.",
          },
        ],
      },
    ],
  },
  {
    id: "deliveroo-spot",
    title: "Deliveroo: running on machines that can be taken away",
    summary:
      "How Deliveroo put Spot capacity under ECS services: what a workload must promise first, how a per-service strategy and a placement score steer the mix, and why it stopped at 5 to 10 percent per cluster.",
    track: "dissection",
    subject: {
      title: "Cost Optimisation in ECS: Integrating Spot Instances at Scale",
      url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
      publisher: "Deliveroo Engineering",
      published: "2025-09-12",
      note: "By Aakash Singhal. Unusually restrained for a cost post: it publishes eligibility rules and a deliberately small adoption share, and no headline saving, which makes it more useful than the posts that do.",
    },
    topics: [
      {
        id: "deliveroo-spot-bargain",
        title: "What is being sold when capacity can be taken back?",
        level: "beginner",
        body: [
          "Spot capacity is spare EC2 capacity that AWS rents out below the On-Demand rate on one condition: it can take the machine back. AWS's documentation says the only difference between a Spot and an On-Demand instance is that Spot can be interrupted, with two minutes of notice, when EC2 needs the capacity. The discount exists because the capacity would otherwise sit idle, and the price of using it is that you inherit the risk of the provider's demand spikes. The post opens from the point where Reserved Instances and Savings Plans had already been used on the ECS estate, so Spot was the next lever rather than the first.",
          "The two minutes is the number to design around, and AWS qualifies it. The notice is emitted on a best effort basis, delivered as an EventBridge event and as an item in instance metadata, and it is not a promise that the full two minutes will be available in every case. A workload that needs the whole window to shut down safely has a design with no slack in it.",
          "What you give up is therefore not only a machine but a guarantee about time. Spot makes no promise that a running instance stays long enough to finish its work, no promise that the instance type you want is available when you ask, and no promise of the aggregate capacity you requested. AWS also warns that past interruption behaviour is not a forecast.",
          "The way this breaks in production is by treating the discount as a pricing question and not a reliability one. A team moves a service onto Spot, sees a lower bill for a month, and then meets the first period when capacity in its chosen pools is reclaimed together and the service is short of tasks at the moment it is busiest. The bill was never the hard part; the arithmetic of what the service must survive was.",
          "That is the frame the Deliveroo post works inside, and it is why most of the engineering described is about deciding what may go on Spot and watching whether Spot can currently be trusted, with the mechanics of launching instances treated as the easy part.",
        ],
        why:
          "Quoting the headline discount without the interruption terms is how a cost project turns into an incident. The figure AWS gives for Spot savings is an upper bound against On-Demand prices, as stated in its own documentation, and the post repeats it as motivation rather than as its result.",
        inPractice:
          "AWS documents the notice two ways, the EC2 Spot Instance Interruption Warning event on EventBridge and the spot/instance-action item in instance metadata, which returns HTTP 404 when no interruption is pending. Its guidance is to poll that item every 5 seconds if reading it directly.",
        diagram: {
          caption: "The discount is paid for with a two-minute notice",
          columns: [
            [{ id: "spare", label: "Spare capacity", sub: "unused EC2 in a pool", kind: "data" }],
            [
              { id: "spot", label: "Spot rental", sub: "below On-Demand rates", kind: "service" },
              { id: "od", label: "On-Demand", sub: "no early reclaim", kind: "service", alternative: true },
            ],
            [{ id: "notice", label: "Two-minute notice", sub: "best effort delivery", kind: "queue" }],
            [{ id: "task", label: "Your tasks", sub: "stop or be killed", kind: "client" }],
          ],
          edges: [
            { from: "spare", to: "spot", label: "rented out" },
            { from: "spare", to: "od", label: "kept back" },
            { from: "spot", to: "notice", label: "demand returns" },
            { from: "notice", to: "task", label: "SIGTERM follows" },
          ],
        },
        check: {
          prompt: "What is the real difference between a Spot instance and an On-Demand instance once it is running?",
          options: [
            "Spot instances run on slower hardware",
            "Spot capacity can be reclaimed on short notice",
            "Spot instances cannot join a load balancer",
            "Spot instances lose all attached network access",
          ],
          correctIndex: 1,
          explain:
            "AWS states that while running they are the same; the only difference is that EC2 can interrupt Spot with two minutes of notice when it needs the capacity back.",
        },
        checks: [
          {
            prompt: "Why is the two-minute interruption notice a poor foundation for a design that needs all of it?",
            options: [
              "The notice is only sent for hibernation",
              "The notice is emitted on a best effort basis",
              "The notice is sent only to the AWS console",
              "The notice arrives after the instance is gone",
            ],
            correctIndex: 1,
            explain:
              "AWS documents interruption notices as best effort, so a workload with no slack inside the window can be cut off mid-shutdown.",
          },
        ],
        sources: [
          {
            label: "AWS, Best practices for Amazon EC2 Spot",
            url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html",
            supports: "That Spot differs from On-Demand only by interruption with two minutes of notice, and that Spot gives no guarantee of keeping an instance long enough or of availability.",
          },
          {
            label: "AWS, Spot Instance interruption notices",
            url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html",
            supports: "That the notice comes two minutes before interruption, via EventBridge and instance metadata, on a best effort basis, with a recommended 5 second check.",
          },
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "That Deliveroo had already applied Reserved Instances and Savings Plans to its ECS workloads before turning to Spot.",
          },
        ],
      },
      {
        id: "deliveroo-spot-eligibility",
        title: "Which services are allowed to be evicted?",
        level: "intermediate",
        body: [
          "Deliveroo did not decide case by case. The post sets four hard conditions, and a service that fails any one stays on On-Demand. The task definition's stopTimeout must be under 120 seconds, the service's desiredCount must be at least 2, the service must use no local or persistent storage, and the load balancer's target deregistration delay must be under 120 seconds. Each one maps onto something that goes wrong in the two-minute window.",
          "The two timeouts are about arithmetic. When a task is stopped, ECS sends the container a termination signal and waits stopTimeout seconds before killing it, and the load balancer keeps a draining target for its deregistration delay before it stops sending requests there. If either is longer than the notice, the instance disappears while the task is still finishing or while traffic is still being routed to it, and requests that were in flight fail. Capping both below 120 seconds is how the post makes the notice sufficient.",
          "The desiredCount of at least 2 is about redundancy. A service with one task has no capacity during the gap between the task being stopped and its replacement becoming healthy, so a single reclaim is a full outage. With two, a reclaim is a reduced-capacity event.",
          "The statelessness rule is the simplest and the least negotiable. Anything held on the instance's own disk or in a persistent volume is lost with the machine, so those services are excluded outright rather than made safer.",
          "The post is explicit that rules beat judgement at this scale, because a platform team cannot review thousands of services by hand and an exception granted once becomes the template for the next request. Encoding the conditions means eligibility is checked continuously, so a service that later raises its stopTimeout drops off Spot by itself.",
          "The way this breaks in production is a service that was eligible when it was reviewed and quietly stops being eligible after a configuration change, with nobody re-reading the rules. The first sign is a deploy that works and a Spot reclaim, weeks later, that drops traffic. Continuous evaluation is the answer the post chose.",
        ],
        why:
          "Eligibility rules are cheap to write and expensive to enforce by hand. A rule that lives in a wiki page is a hope; a rule that a scheduled job evaluates against every service is a control, and it is the control that lets the adoption share rise without more people.",
        inPractice:
          "On ECS, stopTimeout is a container definition field, and the agent setting ECS_ENABLE_SPOT_INSTANCE_DRAINING=true makes it receive the interruption notice and set the instance to DRAINING, which stops new placements and starts replacement service tasks elsewhere. AWS notes that setting is off by default.",
        diagram: {
          caption: "Four conditions, all of which must hold",
          columns: [
            [{ id: "svc", label: "A service", sub: "candidate for Spot", kind: "client" }],
            [
              { id: "stop", label: "stopTimeout", sub: "under 120 seconds", kind: "service" },
              { id: "count", label: "desiredCount", sub: "at least 2 tasks", kind: "service" },
              { id: "state", label: "No local state", sub: "no persistent volumes", kind: "data" },
              { id: "dereg", label: "Deregistration", sub: "delay under 120 seconds", kind: "edge" },
            ],
            [
              { id: "spotok", label: "May use Spot", sub: "all four hold", kind: "external" },
              { id: "odonly", label: "Stays On-Demand", sub: "any one fails", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "svc", to: "stop" },
            { from: "svc", to: "count" },
            { from: "svc", to: "state" },
            { from: "svc", to: "dereg" },
            { from: "stop", to: "spotok", label: "all pass" },
            { from: "dereg", to: "odonly", label: "one fails" },
          ],
        },
        check: {
          prompt: "Why does the post cap both stopTimeout and the deregistration delay below 120 seconds?",
          options: [
            "ECS rejects values above 120 seconds",
            "Shutdown must finish inside the notice window",
            "Longer values raise the Spot price paid",
            "AWS only allows one task per instance",
          ],
          correctIndex: 1,
          explain:
            "The instance goes away roughly two minutes after the notice, so a longer drain leaves tasks or load balancer targets alive on a machine that has already been reclaimed.",
        },
        checks: [
          {
            prompt: "What does a desiredCount of at least 2 protect against?",
            options: [
              "Cross-zone data transfer charges",
              "Outage when one task is reclaimed",
              "Slow image pulls on a new instance",
              "Ordering problems in a deployment",
            ],
            correctIndex: 1,
            explain:
              "With one task, a reclaim leaves no capacity until a replacement is healthy; with two, the service only runs reduced.",
          },
        ],
        sources: [
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "The four eligibility conditions: stopTimeout under 120 seconds, desiredCount of at least 2, statelessness, and a load balancer deregistration delay under 120 seconds.",
          },
          {
            label: "AWS, Configuring Amazon ECS Linux container instances to receive Spot Instance notices",
            url: "https://docs.aws.amazon.com/AmazonECS/latest/developerguide/spot-instance-draining-linux-container.html",
            supports: "That Spot draining is off by default, sets the instance to DRAINING on the notice, stops new placements and starts replacement service tasks.",
          },
        ],
      },
      {
        id: "deliveroo-spot-mechanics",
        title: "How does a service end up half on Spot?",
        level: "intermediate",
        body: [
          "The starting point in the post is a cluster running entirely on On-Demand EC2 instances in Auto Scaling groups, each attached to an ECS capacity provider. A capacity provider is how ECS decides where a task lands, and a service's capacity provider strategy states how its tasks are split across providers by weight. Adding Spot meant adding Spot-backed groups and providers beside the existing ones, and the mix is the weight in each service's strategy.",
          "The choice the post makes is granularity. It does not set one rule for the cluster; every service gets its own strategy, so a service's split can match how much interruption it tolerates and can move gradually. The example the post gives is a 70 and 30 split, and a global Spot percentage setting controls the overall share. How that percentage was originally chosen is not described beyond starting small and raising it as tooling matures.",
          "The machinery that keeps the strategies right is a set of small, separate pieces. An EventBridge schedule starts a Step Functions orchestrator, one Lambda decides which services are eligible and where they have drifted from the desired configuration, another applies only the changes that are needed, and a third checks that every desired task is running with none pending. Because the updater changes only what has drifted, running the whole loop twice is harmless.",
          "The post says little about the interruption signal itself beyond the timeouts. The handling it describes is the rule set: tasks must stop and deregister inside the window, and the services must have enough other tasks to absorb the loss.",
        ],
        why:
          "A post-change stability check is what makes the loop safe to run unattended. Changing a strategy is a deployment, and a deployment that leaves tasks pending is exactly the state in which the next reclaim causes an outage.",
        inPractice:
          "The pieces named in the post are Auto Scaling groups, ECS capacity providers, Step Functions, Lambda and EventBridge. Nothing in them is exotic; the design contribution is the idempotent loop and the per-service strategy rather than any single AWS feature.",
        diagram: {
          caption: "A scheduled loop keeps each service's mix correct",
          columns: [
            [{ id: "sched", label: "EventBridge", sub: "starts it on a cadence", kind: "queue" }],
            [{ id: "orch", label: "Orchestrator", sub: "Step Functions workflow", kind: "service" }],
            [
              { id: "det", label: "Determiner", sub: "eligible and drifted?", kind: "service" },
              { id: "upd", label: "Updater", sub: "changes only drift", kind: "service" },
              { id: "chk", label: "Stability checker", sub: "all tasks running", kind: "service" },
            ],
            [
              { id: "spotcp", label: "Spot provider", sub: "weighted share", kind: "data" },
              { id: "odcp", label: "On-Demand provider", sub: "the remaining share", kind: "data" },
            ],
          ],
          edges: [
            { from: "sched", to: "orch" },
            { from: "orch", to: "det" },
            { from: "orch", to: "upd" },
            { from: "orch", to: "chk" },
            { from: "upd", to: "spotcp", label: "weight" },
            { from: "upd", to: "odcp", label: "weight" },
          ],
        },
        check: {
          prompt: "Why does the updater apply only the changes that are needed?",
          options: [
            "Lambda cannot run more than once a day",
            "A repeat run then leaves services untouched",
            "ECS bills for every strategy it rewrites",
            "Capacity providers cannot be edited twice",
          ],
          correctIndex: 1,
          explain:
            "Applying only drift makes the loop idempotent, so it can run on a schedule and retry unstable services without churning healthy ones.",
        },
        sources: [
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "The starting On-Demand ASG and capacity provider setup, per-service strategies, the 70/30 example, and the Step Functions, Lambda and EventBridge loop.",
          },
        ],
      },
      {
        id: "deliveroo-spot-correlation",
        title: "Why does one reclaim become many?",
        level: "advanced",
        body: [
          "The hard property of Spot is that interruptions are not independent. AWS defines a Spot capacity pool as the unused instances of one instance type in one Availability Zone, and the pools are the unit in which capacity is reclaimed. A fleet built from one instance type in one zone is therefore one pool, and if demand for that pool returns, every instance in it is a candidate at once. Each node is not rolling a separate die; they share one.",
          "The consequence is arithmetic that surprises people who think in per-instance failure rates. Losing a tenth of a fleet over a week sounds tolerable, but a tenth lost in the same two minutes is a different event, because every replacement has to be requested from the same shrunken pool, and Auto Scaling can fail to launch at all when the instance types asked for are not available. The post names exactly this: capacity varies by zone, can shift without warning, and scaling can fail when the wanted types are missing.",
          "Diversification is the structural answer, and it is AWS's own advice. Be flexible across instance types and zones, because a request that can be filled from many pools has a better chance of being filled and is less likely to lose everything to one. The AWS guide gives a rule of thumb of at least 10 instance types per workload, and recommends the price-capacity-optimized allocation strategy, which chooses the most available pools at the lowest price among them.",
          "The post does not describe a diversification policy in detail. What it does describe is the control that sits above it, a custom Spot Placement Score per cluster configuration, computed from the instance families and sizes in the Spot groups, the maximum capacity aimed for, and the regional and zonal spare Spot supply. It is emitted as a metric so health is visible over time.",
          "AWS is careful about what such a score means. It is a number from 1 to 10 of how likely a request for a given capacity is to succeed at a location, and it is a point in time recommendation that does not guarantee capacity or predict interruption risk. Deliveroo's use of it is correspondingly modest: a falling score is treated as a signal to reduce Spot, not as a forecast of a reclaim.",
          "The actions attached to the signal are what turn it into a control. The automation de-risks proactively by lowering Spot allocation when the score falls, disables Spot entirely during sensitive periods such as product launches, and restores it when signals recover. The post gives no score thresholds, so the rule is not copyable as published.",
          "The way this breaks in production is a cluster whose Spot groups all draw on the same few pools, so a score that looks healthy per zone hides the concentration. Interruptions then arrive together and the scale-out meant to repair the loss competes for the same missing pools. Widening the set of types and zones, and holding the share small enough that On-Demand can carry the remainder, are the two defences in play.",
        ],
        why:
          "Correlation is the reason a small Spot share is not timidity. The size of the worst correlated loss is the share multiplied by how concentrated it is, and the share is the term the platform team controls directly.",
        inPractice:
          "AWS also advises against failing over to On-Demand to cover Spot interruptions, because doing so can drive further interruptions among your other Spot instances and make that same type-and-zone combination hard to obtain. That is a reason to keep the On-Demand base permanently sized, rather than relying on bursting into it.",
        diagram: {
          caption: "One shared pool loses capacity together; many pools do not",
          columns: [
            [{ id: "fleet", label: "Spot fleet", sub: "one cluster's nodes", kind: "client" }],
            [
              { id: "one", label: "One type, one zone", sub: "a single capacity pool", kind: "external", alternative: true },
              { id: "many", label: "Many types, zones", sub: "several separate pools", kind: "external" },
            ],
            [
              { id: "all", label: "Reclaimed together", sub: "nodes go in one wave", kind: "data", alternative: true },
              { id: "some", label: "Reclaimed in part", sub: "other pools survive", kind: "data" },
            ],
            [{ id: "score", label: "Placement score", sub: "falls, so Spot is cut", kind: "service" }],
          ],
          edges: [
            { from: "fleet", to: "one", label: "naive" },
            { from: "fleet", to: "many", label: "diversified" },
            { from: "one", to: "all" },
            { from: "many", to: "some" },
            { from: "some", to: "score", label: "watched" },
          ],
        },
        check: {
          prompt: "Why can a Spot fleet in a single instance type and zone lose most of its nodes at once?",
          options: [
            "All its nodes sit in one capacity pool",
            "Spot instances share one network cable",
            "Every Spot node has the same start time",
            "AWS reclaims by account rather than pool",
          ],
          correctIndex: 0,
          explain:
            "A pool is one instance type in one Availability Zone, and reclaiming happens at pool level, so every node drawn from it is exposed to the same demand return.",
        },
        checks: [
          {
            prompt: "What does AWS say a Spot placement score tells you?",
            options: [
              "The exact time of the next interruption",
              "How likely a capacity request is to succeed",
              "The final price you will pay per hour",
              "Which tasks ECS should stop first",
            ],
            correctIndex: 1,
            explain:
              "It is a 1 to 10 point in time likelihood of provisioning the requested capacity, and AWS says it neither guarantees capacity nor predicts interruption risk.",
          },
          {
            prompt: "Why does AWS discourage failing over to On-Demand when Spot is interrupted?",
            options: [
              "On-Demand instances start more slowly",
              "It can drive more Spot interruptions",
              "On-Demand cannot join an ECS cluster",
              "It resets the placement score to zero",
            ],
            correctIndex: 1,
            explain:
              "AWS notes the failover can inadvertently drive interruptions of your other Spot instances and make that type and zone combination hard to get On-Demand.",
          },
        ],
        sources: [
          {
            label: "AWS, Best practices for Amazon EC2 Spot",
            url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html",
            supports: "The capacity pool definition, flexibility across types and zones, the at least 10 instance types rule of thumb, price-capacity-optimized, the 1 to 10 point in time score, and the warning against failing over to On-Demand.",
          },
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "The zonal variability and scaling-failure pitfalls, the custom Spot Placement Score and its inputs, and the de-risk, launch-period disable and re-enable actions.",
          },
        ],
      },
      {
        id: "deliveroo-spot-accounting",
        title: "What did the saving actually cost to get?",
        level: "intermediate",
        body: [
          "The post's outcome is stated without a number. Spot adoption sits deliberately at 5 to 10 percent per cluster, Deliveroo reports meaningful compute cost reductions with no observable effect on availability or latency, and the stated intention is to raise the share as observability and tooling mature. No dollar figure and no percentage saving is published, so any quoted saving for this work is not from the post.",
          "That omission is informative. A small share of a large estate can still be worth the effort, but it is a saving on a fraction of the compute bill, so the discount that applies is the headline Spot discount multiplied by the share. The post's up to 90 percent is the AWS ceiling it cites as motivation, measured against On-Demand prices, and it is not what Deliveroo says it realised.",
          "The cost side is the engineering the post describes, and it is considerable for a 5 to 10 percent share: a custom placement score and its metric, an orchestrator with three functions and a schedule, per-service strategies, drift detection, post-change stability checks, and launch-period controls. These are systems that someone must own, alert on and understand during an incident.",
          "The honest accounting is that complexity was bought down to a level a team could run. Working through that arithmetic is the reader's job, because the inputs, which are the share, the discount actually obtained and the headcount to run the loop, are not published. What can be said is that the design lets the share rise without proportionally more manual work, so the fixed engineering cost is spread over a growing saving.",
        ],
        why:
          "A saving quoted without its denominator misleads in both directions. Against the whole compute bill it is small; against the Spot-eligible slice it is large; and neither includes the cost of the automation that makes the slice safe.",
        sources: [
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "The 5 to 10 percent per cluster adoption, the reported cost reduction with no observable availability or latency impact, the plan to raise the share, and the absence of published savings figures.",
          },
          {
            label: "AWS, Best practices for Amazon EC2 Spot",
            url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html",
            supports: "That AWS describes Spot savings as up to 90 percent compared to On-Demand prices.",
          },
        ],
        check: {
          prompt: "What is the up to 90 percent Spot figure measured against in this story?",
          options: [
            "Deliveroo's total cloud bill",
            "AWS On-Demand instance prices",
            "Deliveroo's Savings Plans rates",
            "The cost of the automation built",
          ],
          correctIndex: 1,
          explain:
            "AWS states Spot savings of up to 90 percent compared to On-Demand prices; the post cites it as motivation and publishes no realised saving of its own.",
        },
      },
      {
        id: "deliveroo-spot-exclusions",
        title: "What stays on On-Demand, and when does Spot switch off?",
        level: "intermediate",
        body: [
          "The post answers this through its rules rather than a list of services. Anything that fails an eligibility condition stays on On-Demand: a service with a long stopTimeout or deregistration delay, a single-task service, or one that keeps local or persistent state. The post does not name which services those are, so the specific exclusions are not documented there.",
          "The second category is time rather than workload. During high-sensitivity periods such as product launches, Spot is turned off for everything, because the cost of a correlated reclaim is highest exactly when traffic and attention are highest, and the saving over those days is not worth the exposure. The automation restores it once capacity signals recover.",
          "AWS draws the same line from the provider side. It advises against Spot for workloads that are inflexible, stateful, fault-intolerant, or tightly coupled between nodes, and for anything that cannot tolerate occasional periods when the full target capacity is not available. The ECS service that survives a reclaim by running a few extra tasks elsewhere is the case AWS means by fault-tolerant.",
          "The way this breaks in production is by letting the exclusion list live in people's heads. A service gets moved because it looks stateless, a cache warms on local disk, and the first eviction turns a quiet saving into a cold-start incident. The post's insistence on checkable conditions, not judgement, is aimed at that.",
          "Read together, the two exclusions describe the bargain from the start of the card. Spot is for work that can be asked to leave, at a time when leaving is cheap, and everything else keeps the guarantee that it pays for.",
        ],
        sources: [
          {
            label: "Deliveroo Engineering, Cost Optimisation in ECS",
            url: "https://deliveroo.engineering/2025/09/12/cost-optimisation-in-ecs.html",
            supports: "That services failing the eligibility conditions are excluded and that Spot is disabled during high-sensitivity periods such as launches, with no named services.",
          },
          {
            label: "AWS, Best practices for Amazon EC2 Spot",
            url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html",
            supports: "That Spot is not suitable for inflexible, stateful, fault-intolerant or tightly coupled workloads.",
          },
        ],
        check: {
          prompt: "Why does Deliveroo switch Spot off entirely around product launches?",
          options: [
            "Spot instances cannot serve peak traffic",
            "A correlated reclaim costs most then",
            "AWS stops selling Spot during launches",
            "Launches need larger instance types",
          ],
          correctIndex: 1,
          explain:
            "The post disables Spot in high-sensitivity windows because losing capacity together is most damaging when traffic and attention peak, and the saving does not justify that exposure.",
        },
      },
    ],
  },
  {
    id: "flyio-corrosion",
    title: "Fly.io: gossiping state across a global fleet",
    summary:
      "Why Fly.io replaced Consul with Corrosion, a gossiped SQLite database using cr-sqlite, what its last-write-wins merge gives up, and the outages that taught them to shrink the blast radius.",
    track: "dissection",
    subject: {
      title: "Corrosion",
      url: "https://fly.io/blog/corrosion/",
      publisher: "Fly.io",
      published: "2025-10-22",
      note: "By Thomas Ptacek and Peter Cai. Unusual for a launch post in spending half its length on the outages the system caused or amplified, including a fleet-wide proxy deadlock, and on what the authors are still unwinding.",
    },
    topics: [
      {
        id: "flyio-source-of-truth",
        title: "Why does a routing table need a global view when the scheduler does not?",
        level: "intermediate",
        body: [
          "Most orchestrators keep one central database as the source of truth and make placement decisions against it. Fly.io inverts that: the central API bids work out to a market of worker servers, and each worker is the authority for the Machines it runs. Placement therefore never needs a globally consistent read, which is what lets the design span dozens of regions without a database that must be both responsive and consistent between Sao Paulo, Virginia and Sydney.",
          "Routing is the part that cannot be bid out. For an HTTP request landing in Tokyo to reach the nearest instance in Sydney, every edge proxy needs a map of every app instance in the fleet. The post says updates arrive several times a second as customer pipelines create and destroy Machines, and that the proxies must stay current enough to route correctly. The requirement is a broad, fast-changing, read-mostly copy of the whole fleet's state on every edge host.",
          "The consistency that map needs is weak, and that is the move the design rests on. Each row describes one worker's own Machine, and only that worker writes it, so two writers rarely disagree about the same row. Nothing here needs a linearisable read; it needs every proxy to converge on the same picture within seconds. The way this breaks in production is that weak consistency also means a proxy can briefly hold an entry for a Machine that has moved, and the design has to be comfortable with that.",
          "Put differently, the problem was never storing data in one place. It was fan-out: thousands of readers, each needing a local copy that is cheap to read, with writes originating at thousands of different places. A central store makes every read a round trip and every write a funnel. Seeing that the data had one natural owner per row is what let Fly.io stop asking for a total order and start asking only for convergence.",
        ],
        why:
          "Teams reach for a central strongly consistent store because it is the default shape of orchestration, then discover that the routing layer inherits its latency and its outage. Asking who writes each row, and whether two writers ever contend, is the question that decides whether consensus is buying anything.",
        inPractice:
          "The README for Corrosion gives the arithmetic: a round trip to a central source on the far side of the world costs at least 300ms, while a read from a local source usually takes under 1ms. Every proxy decision pays one or the other.",
        diagram: {
          caption: "The scheduler bids work out; the routing table needs a copy everywhere",
          columns: [
            [{ id: "api", label: "Central API", sub: "bids out work", kind: "service" }],
            [
              { id: "w1", label: "Worker, Tokyo", sub: "owns its Machines", kind: "data" },
              { id: "w2", label: "Worker, Sydney", sub: "owns its Machines", kind: "data" },
            ],
            [
              { id: "map", label: "Global map", sub: "every app instance", kind: "data" },
              { id: "db", label: "Central database", sub: "single source of truth", kind: "external", alternative: true },
            ],
            [{ id: "proxy", label: "Edge proxies", sub: "route to nearest instance", kind: "edge" }],
          ],
          edges: [
            { from: "api", to: "w1", label: "bid" },
            { from: "api", to: "w2", label: "bid" },
            { from: "w1", to: "map", label: "own rows" },
            { from: "w2", to: "map", label: "own rows" },
            { from: "w1", to: "db", label: "rejected" },
            { from: "map", to: "proxy", label: "local read" },
          ],
        },
        check: {
          prompt: "Why can Fly.io's placement avoid a globally consistent database?",
          options: [
            "Each worker is the authority for the Machines it runs itself",
            "The central API caches every worker's state in memory for reads",
            "Placement decisions are checked and corrected after the fact by proxies",
            "Workers vote on each placement before the central API accepts it",
          ],
          correctIndex: 0,
          explain:
            "The central API bids work out and workers own their own state, so no placement decision depends on a consistent global read. The routing map is the separate piece that still needs a fleet-wide copy.",
        },
        checks: [
          {
            prompt: "What consistency does the routing map actually require?",
            options: [
              "Every proxy converging on the same picture within seconds",
              "Every proxy seeing each write in one total global order",
              "Every proxy reading the value a leader committed last",
              "Every proxy confirming a write before any proxy serves it",
            ],
            correctIndex: 0,
            explain:
              "Rows have a single owning writer, so contention is rare, and the need is convergence in seconds rather than a linearisable order. That weaker requirement is what removes the case for consensus.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "That workers are the source of truth for their own workloads, that the central API bids work out, and that edge proxies need a global map of every app to route requests.",
          },
          {
            label: "superfly/corrosion README",
            url: "https://raw.githubusercontent.com/superfly/corrosion/main/README.md",
            supports:
              "The claim that a round trip to a central source can take at least 300ms against under 1ms for a local read.",
          },
        ],
      },
      {
        id: "flyio-no-consensus",
        title: "What was the Consul cluster paying for that the platform never needed?",
        level: "advanced",
        body: [
          "For a long time Fly.io routed traffic using HashiCorp Consul, then layered SQLite caches on top of it, and the post is blunt that neither was a good idea for global routing. The argument against consensus is not that Raft is slow in the abstract. It is that Raft breaks down over long distances, and that the Consul cluster, running on the biggest hardware they could buy, spent its effort guaranteeing agreement on updates that could not conflict in the first place.",
          "That last clause is the substance. A consensus protocol earns its cost by ordering writes that might contend. Here each row had a single owning worker, so the total order Consul produced was a guarantee nobody was reading. The cost was real all the same: a central leader as a bottleneck and a point of failure, and every write travelling to it from every region. The corpus already covers what a quorum round costs; the lesson here is recognising when the contention it resolves does not exist.",
          "The alternative they took cues from was routing, not databases. A link-state protocol such as OSPF has the same operating model: each router is the source of truth for its own links and is responsible for telling every other router quickly. Fly.io has an easier version of the problem, because OSPF cannot assume connectivity between arbitrary routers and Fly.io runs a global, fully connected WireGuard mesh between its servers. With reachability given, the remaining job is to gossip efficiently.",
          "They name the systems they declined: Consul, ZooKeeper, etcd and Raft generally, and rqlite, which they say they came very close to using. They also decline the opposite family, large centralised stores such as FoundationDB or databases backed by S3-style object storage. What they wanted sat between the two: highly distributed, thousands of nodes, converging in seconds, and presenting as ordinary SQLite.",
          "The honest caveat is that dropping consensus does not drop the need for correctness, it moves it. The way this breaks in production is that an eventually consistent system will faithfully distribute a wrong write to every node, which is exactly what happened, and the later topics are about that. What the post claims is narrower than a general verdict: for state with one writer per row, consensus was cost without benefit.",
        ],
        why:
          "Consensus is often chosen because it is the safe default, and the cost of that choice is hidden until the cluster spans oceans. The useful test is whether two writers can ever contend on the same item, because if not, a total order resolves nothing.",
        diagram: {
          caption: "Same state, two answers to who orders the writes",
          columns: [
            [{ id: "own", label: "Rows with one owner", sub: "updates rarely conflict", kind: "data" }],
            [
              { id: "raft", label: "Consensus cluster", sub: "Consul, etcd, rqlite", kind: "service", alternative: true },
              { id: "link", label: "Link-state model", sub: "owner announces changes", kind: "service" },
            ],
            [
              { id: "cost", label: "Leader round trips", sub: "ordering with no conflict", kind: "external", alternative: true },
              { id: "mesh", label: "WireGuard mesh", sub: "every server reachable", kind: "edge" },
            ],
            [{ id: "gossip", label: "Gossip", sub: "converges in seconds", kind: "queue" }],
          ],
          edges: [
            { from: "own", to: "raft", label: "rejected" },
            { from: "own", to: "link", label: "chosen" },
            { from: "raft", to: "cost" },
            { from: "link", to: "mesh", label: "assumes" },
            { from: "mesh", to: "gossip" },
          ],
        },
        check: {
          prompt: "What does the post say Consul spent effort on that was wasted?",
          options: [
            "Guaranteeing consensus for updates that could not conflict anyway",
            "Replaying the write log to every worker after each restart cycle",
            "Encrypting each update with a certificate unique to its sender",
            "Rebuilding the SQLite cache whenever a region lost connectivity",
          ],
          correctIndex: 0,
          explain:
            "Because each row had one owning worker, updates from different workers almost never conflicted, so the agreement Consul enforced protected against a conflict that did not arise.",
        },
        checks: [
          {
            prompt: "Why could Fly.io rely on gossip where OSPF's flooding could not assume the same?",
            options: [
              "A fully connected WireGuard mesh links every pair of servers",
              "Gossip needs no membership list so unreachable peers vanish",
              "The servers share a single clock that orders every update",
              "A central leader forwards each message to the right region",
            ],
            correctIndex: 0,
            explain:
              "OSPF exists to solve connectivity between arbitrary routers. Fly.io already has a global fully connected mesh between servers, which leaves only the job of spreading updates efficiently.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "That Consul wasted effort guaranteeing consensus for non-conflicting updates, the OSPF comparison, the WireGuard mesh, and the list of systems they chose not to use.",
          },
        ],
      },
      {
        id: "flyio-swim-quic",
        title: "How does one SQLite write reach every proxy in seconds?",
        level: "intermediate",
        body: [
          "Corrosion runs an agent on every node and keeps a SQLite database on each. Local programs read it directly, and writes go through an HTTP API on the local agent. Membership is handled by Foca, a Rust implementation of SWIM, and updates travel over QUIC between nodes. The post describes SWIM as the simplest group membership protocol you can imagine plus two tweaks: ping a random subset each round, and on a missed heartbeat mark the node suspect and ask other neighbours to probe it.",
          "A change moves in two ways. When rows change, the resulting entries are collected from the cr-sqlite change table, bundled into batched update packets and gossiped. Separately, the README says each node periodically synchronises with a subset of other nodes, so a node that missed a broadcast, or a new node joining, reconciles from its peers rather than waiting for a rebroadcast. The broadcast gives speed and the periodic sync gives repair, which the corpus calls anti-entropy.",
          "The only timing the post commits to is that the system converges quickly, in seconds. It gives no propagation formula, no per-hop latency and no fleet size beyond thousands of workers each running a node, so a figure for how long a given update takes is not something it supports. What the design does let you say is where the cost sits: reads are local and cheap, and the expense is paid in writes and in reconciliation traffic.",
        ],
        why:
          "Gossip makes a fleet look like one database to its readers, which is exactly why operators stop thinking about its write path. The cost shows up only when something writes far more than usual, and the later topics are the cases where that happened.",
        inPractice:
          "The Corrosion documentation lists the pieces: SQLite on every node, cr-sqlite for multi-writer merge, SWIM cluster formation, QUIC peer-to-peer transport, and HTTP streaming subscriptions that notify a local program when the result of a SQL query changes.",
        diagram: {
          caption: "A local write is broadcast, and periodic sync repairs what broadcast missed",
          columns: [
            [{ id: "app", label: "Local program", sub: "writes over HTTP", kind: "client" }],
            [
              { id: "agent", label: "Corrosion agent", sub: "SQLite plus cr-sqlite", kind: "service" },
              { id: "foca", label: "Foca (SWIM)", sub: "membership, suspicion", kind: "service" },
            ],
            [
              { id: "peers", label: "Random peers", sub: "batched update packets", kind: "edge" },
              { id: "sync", label: "Periodic sync", sub: "repairs missed updates", kind: "queue" },
            ],
            [{ id: "far", label: "Remote nodes", sub: "converge in seconds", kind: "data" }],
          ],
          edges: [
            { from: "app", to: "agent", label: "SQL write" },
            { from: "foca", to: "agent", label: "who is alive" },
            { from: "agent", to: "peers", label: "gossip over QUIC" },
            { from: "agent", to: "sync", label: "background", async: true },
            { from: "peers", to: "far" },
            { from: "sync", to: "far", async: true },
          ],
        },
        check: {
          prompt: "What does Fly.io's post commit to about how fast an update spreads?",
          options: [
            "It converges quickly, in seconds, with no formula given",
            "It reaches every node within one second of the original write",
            "It spreads in time that grows with the logarithm of the fleet",
            "It reaches every region within a single gossip round trip",
          ],
          correctIndex: 0,
          explain:
            "The post says only that Corrosion converges in seconds. It gives no per-hop figure and no scaling law, so any tighter number is the reader's inference rather than something Fly.io states.",
        },
        checks: [
          {
            prompt: "Why does a node also sync periodically rather than only receive broadcasts?",
            options: [
              "A node that missed a broadcast reconciles from its peers",
              "Gossip packets cannot carry changes larger than one row",
              "Each broadcast is dropped unless the receiver requests it",
              "Periodic sync replaces the SWIM heartbeat on busy links",
            ],
            correctIndex: 0,
            explain:
              "Broadcast is fast but lossy for nodes that were down or newly joined. Periodic synchronisation against a subset of peers is the repair path that closes those gaps.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "The SWIM description, QUIC between nodes, batched update packets collected from the cr-sqlite change table, and convergence stated as seconds.",
          },
          {
            label: "superfly/corrosion README",
            url: "https://raw.githubusercontent.com/superfly/corrosion/main/README.md",
            supports:
              "That Foca provides SWIM membership and that nodes periodically synchronise with a subset of other nodes to ensure consistency.",
          },
        ],
      },
      {
        id: "flyio-lww-crdt",
        title: "What does last-write-wins on logical timestamps give up?",
        level: "advanced",
        body: [
          "The post is explicit that Corrosion uses CRDTs, through the cr-sqlite extension. Chosen tables are marked as CRDT-managed, and changes to any column of a row are logged in a special change table. Updates are applied last-write-wins using logical timestamps, which the post glosses as causal ordering rather than wall-clock ordering. The corpus covers why that avoids clock skew; the question here is what the choice costs.",
          "The merge is per column, not per row. The cr-sqlite documentation describes rows as maps of CRDTs, with column names as keys, so two workers touching different columns of one row both survive. Two writes to the same column are different: one wins and the other is discarded without any record that a conflict occurred. Last-write-wins is correct only when losing a concurrent write is acceptable, which the single-owner model makes rare rather than impossible.",
          "Fly.io says as much about its own design. Workers own their state, so updates from different workers almost never conflict, and the merge rule is a backstop. It also cannot express an invariant across rows or replicas, a limit the CRDT card already states, so a rule such as at most one instance holding some role would need coordination Corrosion does not provide.",
          "A less obvious cost is that the merge rule shapes what is cheap. A nullable column added to a large table forced cr-sqlite to backfill a value for every row, which turned a schema change into a fleet-wide flood of changes. Per-column history is what makes the merge precise, and it is also why a trivial-looking migration is not trivial here.",
          "The same mechanism produced a fix. Workers used to publish incremental updates to Corrosion. Now, when a Machine changes, the worker republishes the entire record, and the receiving node filters out the changes that are no-ops before gossiping them. That is possible because of how Corrosion resolves changes to its own rows, and the post says eliminating partial updates forecloses a class of bugs and probably removed some they had been chasing.",
          "The tiebreak for two writes with identical logical timestamps, and the precise structure of the timestamps, are not described in the post. They are documented in cr-sqlite, and anyone relying on them should read that rather than infer.",
        ],
        why:
          "Last-write-wins is easy to adopt because it never blocks, and easy to misuse because it never complains. The failure is silent: a concurrent write vanishes, no error is raised, and every replica agrees on the wrong answer.",
        diagram: {
          caption: "Merge is per column; same-column conflicts have a single winner",
          columns: [
            [
              { id: "wa", label: "Worker A write", sub: "column status", kind: "client" },
              { id: "wb", label: "Worker B write", sub: "column weight", kind: "client" },
            ],
            [{ id: "log", label: "Change table", sub: "one entry per column", kind: "data" }],
            [
              { id: "merge", label: "Last write wins", sub: "logical timestamps", kind: "service" },
              { id: "inv", label: "Cross-row rule", sub: "needs coordination", kind: "external", alternative: true },
            ],
            [{ id: "row", label: "Converged row", sub: "both columns kept", kind: "data" }],
          ],
          edges: [
            { from: "wa", to: "log" },
            { from: "wb", to: "log" },
            { from: "log", to: "merge", label: "per column" },
            { from: "log", to: "inv", label: "not expressible" },
            { from: "merge", to: "row" },
          ],
        },
        check: {
          prompt: "What happens when two workers write the same column concurrently?",
          options: [
            "One write wins and the other is discarded without any error",
            "Both values are kept and the application picks one later on",
            "The write with the later wall-clock time wins on every node",
            "The nodes run a quorum vote to decide which write is kept",
          ],
          correctIndex: 0,
          explain:
            "Last-write-wins keeps one value per column and drops the other silently. Ordering uses logical timestamps rather than wall-clock time, and no vote is taken.",
        },
        checks: [
          {
            prompt: "Why did adding a nullable column to a Corrosion table cause an incident?",
            options: [
              "cr-sqlite had to backfill a value for every row in the table",
              "The new column was rejected by every node that had a replica",
              "Logical timestamps were reset for each row in the large table",
              "Each node had to elect a leader before it applied the change",
            ],
            correctIndex: 0,
            explain:
              "The backfill generated changes for every row, and gossip carried that flood across thousands of servers at once, which the post says melted down the cluster.",
          },
          {
            prompt: "Which invariant cannot be enforced by a per-column last-write-wins merge?",
            options: [
              "A rule spanning several rows or several replicas at once",
              "A rule that a single column must hold one value on a node",
              "A rule that every node eventually holds the same change set",
              "A rule that a replayed duplicate update changes nothing",
            ],
            correctIndex: 0,
            explain:
              "Replicas can each satisfy a cross-row rule locally while jointly violating it, so it needs coordination. Convergence and idempotence are exactly what the merge does provide.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "That Corrosion uses cr-sqlite CRDTs with last-write-wins on logical timestamps, the nullable column backfill incident, and the switch to republishing whole Machine records.",
          },
          {
            label: "vlcn-io/cr-sqlite README",
            url: "https://raw.githubusercontent.com/vlcn-io/cr-sqlite/main/README.md",
            supports:
              "That rows are maps of CRDTs keyed by column name, that last-write-wins is one available column type, and that changes are read from the crsql_changes table.",
          },
        ],
      },
      {
        id: "flyio-failure-stories",
        title: "How did a distributed system turn one bug into a fleet-wide outage?",
        level: "advanced",
        body: [
          "On 1 September 2024 a new Machine came up with a new virtual service configuration option. Within seconds every proxy in the fleet locked up and no end-user request could reach customer apps, which the post calls the worst outage they have had. The cause was a Rust concurrency footgun in the proxy: an if let over a read-write lock, whose else branch wrongly assumed the lock had been released. Corrosion did not cause the bug. It delivered the trigger to every proxy at once.",
          "The post frames this as a property of the whole class: distributed systems are blast amplifiers, because propagating data also propagates bugs in whatever consumes it. A routing table that converges in seconds converges a poison value just as quickly. The way this breaks in production is that the speed you built for the good case is the speed of the bad one.",
          "The second incident was a schema change. A team member added a nullable column to a Corrosion table, cr-sqlite backfilled every row, and thousands of servers began exchanging reconciliation messages that melted down the cluster. The post compares it to an expensive DDL migration in an ordinary database, with the difference that this one ran on a CRDT table wired to global gossip, so there was no single machine to slow down.",
          "The third involved both systems running together, on the theory that two distributed systems doubled their resilience. A Consul mTLS certificate expired and every worker lost its Consul connection. Each worker then ran a backoff loop to reconnect, and every attempt re-invoked a code path that updates Machine state, which incurs a Corrosion write. The fleet saturated its own uplinks almost everywhere. A fallback that shared a code path with the primary was a coupling, not redundancy.",
          "What the three share is a feedback path from a failure into the write load of the system meant to absorb it. None needed a partition or a misbehaving network; each was ordinary software producing legitimate writes in the wrong volume or content.",
          "The post does not discuss network partitions, flapping nodes or stale routes pointing at a Machine that has moved, so this card does not claim how Corrosion bounds them. The mitigations it does describe are watchdogs that restart a service whose event loop stalls, which it says have cancelled multiple outages, months of testing with Antithesis, and checkpoint backups on object storage that let them rebuild and reboot the cluster.",
          "Rebuilding was costly, since the database is large and propagating it is expensive, but the post judges that quicker than diagnosing and repairing a distributed fault in place. They also say no amount of testing makes them trust a distributed system, so the design assumption is that it will eventually be reset.",
        ],
        why:
          "Eventually consistent replication is sold as availability, and it is, but it also gives bad data and bad load the same reach and speed as good data. A failure plan that covers machines dying and not data being wrong has missed the failure mode that actually took the network down.",
        inPractice:
          "The proxy lockup is a good argument for event-loop watchdogs. Fly.io says its Tokio programs now carry built-in watchdogs where a stall bounces the service and raises an alert, and that the change was minimal code.",
        diagram: {
          caption: "Three incidents, one shape: a local fault becomes fleet-wide write load",
          columns: [
            [
              { id: "dead", label: "Proxy deadlock", sub: "if let over a lock", kind: "client" },
              { id: "ddl", label: "Nullable column", sub: "backfills every row", kind: "client" },
              { id: "cert", label: "Consul cert expiry", sub: "retry loops fire", kind: "client" },
            ],
            [{ id: "gossip", label: "Global gossip", sub: "one state domain", kind: "queue" }],
            [
              { id: "fleet", label: "Every node", sub: "hit within seconds", kind: "edge" },
              { id: "up", label: "Saturated uplinks", sub: "writes from retries", kind: "external" },
            ],
            [
              { id: "dog", label: "Watchdogs", sub: "bounce a stalled loop", kind: "service" },
              { id: "snap", label: "Checkpoint backups", sub: "rebuild from object store", kind: "data" },
            ],
          ],
          edges: [
            { from: "dead", to: "gossip" },
            { from: "ddl", to: "gossip" },
            { from: "cert", to: "gossip" },
            { from: "gossip", to: "fleet", label: "amplifies" },
            { from: "gossip", to: "up" },
            { from: "fleet", to: "dog", label: "caught by" },
            { from: "up", to: "snap", label: "recovered by" },
          ],
        },
        check: {
          prompt: "Why did the Consul certificate expiry hurt even though Corrosion was running?",
          options: [
            "Reconnect retries each triggered a state update, a Corrosion write",
            "Corrosion depended on the Consul cluster to elect its own leader",
            "The expired certificate was also used to sign gossip over QUIC",
            "Corrosion stopped accepting writes while Consul was unreachable",
          ],
          correctIndex: 0,
          explain:
            "Every worker's backoff loop re-invoked a code path that updates Machine state, so the retry storm became a write storm in Corrosion and saturated the fleet's uplinks.",
        },
        checks: [
          {
            prompt: "What does the post mean by calling distributed systems blast amplifiers?",
            options: [
              "Propagating data also propagates bugs in whatever consumes it",
              "Each added node roughly doubles the chance of a hardware fault",
              "Gossip protocols multiply every packet by the fleet's size",
              "Consensus makes a single failure visible on every replica",
            ],
            correctIndex: 0,
            explain:
              "The proxy deadlock was triggered by a legitimate update. Corrosion delivered it to every proxy in seconds, so the speed of propagation was the speed of the outage.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "The 1 September 2024 proxy deadlock, the nullable column incident, the Consul certificate retry storm, watchdogs, Antithesis testing, and checkpoint backups used to reboot the cluster.",
          },
        ],
      },
      {
        id: "flyio-honest-accounting",
        title: "What does Fly.io admit it got wrong, and what is it unwinding?",
        level: "advanced",
        body: [
          "The central admission is that the Corrosion rollout repeated the mistake they made with Consul: a single global state domain. The post says nothing about Corrosion's design required it, and that they are unwinding the decision. Every Machine in the fleet lived in one cluster, so any bad write, bad migration or bad bug reached all of it, which is the shared cause of the incidents in the previous topic.",
          "The fix is regionalization, a two-level scheme. Each region runs a Corrosion cluster holding fine-grained data about every Machine in that region, and a global cluster maps applications to regions, which is enough for an edge proxy to make a forwarding decision. Most tracked state does not matter outside its region, and most code changes to it are region-local too, so a bad rollout can threaten one region in the worst case.",
          "The cost is a second layer of state with its own consistency story, and the post does not describe how a proxy behaves when the global map and a regional cluster disagree. It is stated as work in progress, so it should be read as an intention, not a finished design.",
          "On operations, the post says Corrosion is a large part of what every Fly.io engineer who writes Rust works on, and that preventing the next incident is basically all they think about. That is the operating burden stated plainly: a bespoke distributed database is a team's worth of attention, not a library you adopt.",
          "They also limit what goes in. Not all state needs gossip: the backend for Macaroon tokens and the secret store that replaced Vault are described as simpler SQLite services backed by Litestream. The discipline is to put only routing-shaped state into Corrosion and keep the rest somewhere with a smaller blast radius.",
        ],
        why:
          "The temptation after dropping consensus is to treat the new system as simpler. The post shows the opposite: you remove coordination cost and acquire a duty to bound failure, test, rebuild and shard the system by hand.",
        diagram: {
          caption: "Regionalization splits one global domain into two levels",
          columns: [
            [{ id: "one", label: "One global cluster", sub: "every Machine in one domain", kind: "data", alternative: true }],
            [
              { id: "glob", label: "Global cluster", sub: "maps apps to regions", kind: "data" },
              { id: "reg", label: "Regional clusters", sub: "fine-grained Machine data", kind: "data" },
            ],
            [{ id: "edge", label: "Edge proxy", sub: "forwards by region", kind: "edge" }],
          ],
          edges: [
            { from: "one", to: "glob", label: "split into" },
            { from: "one", to: "reg", label: "split into" },
            { from: "glob", to: "edge", label: "pick region" },
            { from: "reg", to: "edge", label: "pick instance" },
          ],
        },
        check: {
          prompt: "What mistake does the post say Corrosion repeated from Consul?",
          options: [
            "Building a single global state domain for the whole fleet",
            "Routing every write through one elected leader node",
            "Relying on wall-clock time to order concurrent updates",
            "Storing secrets and tokens in the shared routing database",
          ],
          correctIndex: 0,
          explain:
            "One global domain meant any bad write reached the whole fleet. Regionalization is the fix, and the post says nothing in Corrosion's design required the single domain.",
        },
        checks: [
          {
            prompt: "What does the regional layer in regionalization hold?",
            options: [
              "Fine-grained data about every Machine in its own region",
              "A summary of which apps run in every region worldwide",
              "A copy of the checkpoint backup held on object storage",
              "The membership list for every node in the whole fleet",
            ],
            correctIndex: 0,
            explain:
              "Each region's cluster carries detailed Machine data for that region, while the global cluster only maps applications to regions, enough to make a forwarding decision.",
          },
        ],
        sources: [
          {
            label: "Fly.io, Corrosion",
            url: "https://fly.io/blog/corrosion/",
            supports:
              "That the single global state domain was a mistake being unwound, the two-level regionalization design, the engineering burden, and the simpler SQLite services for tokens and secrets.",
          },
        ],
      },
    ],
  },
  {
    id: "tigerbeetle-dst",
    title: "TigerBeetle: testing a database by simulating the world",
    summary:
      "Why hand-written tests cannot find distributed storage bugs, what a seeded simulator needs from the system, what protocol-aware adds, and where the technique stops. It refuses to credit TigerBeetle with the idea.",
    track: "dissection",
    subject: {
      title: "Protocol-Aware Deterministic Simulation Testing",
      url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
      publisher: "TigerBeetle",
      published: "2026-08-20",
      note: "Chaitanya Bhandari's argument that black-box fault injection tests a database from the outside in, and that foundational infrastructure also needs checking from the inside out. It credits FoundationDB and Dropbox for the technique rather than claiming it.",
    },
    topics: [
      {
        id: "tb-interleavings",
        title: "Why can no hand-written suite find the bugs that matter in a replicated store?",
        level: "intermediate",
        body: [
          "A replicated database fails in the gaps between events. The bug is rarely in a single operation. It is in a partition that isolates the primary just as a client retries, followed by a crash that loses an unsynced write, followed by a recovery that trusts a copy it should not have. Each step is legal and each is individually tested. The failure needs all three in one order, with the timing between them.",
          "A person writing tests enumerates scenarios they can imagine, and the imaginable ones are the ones the authors already defended against. The count of possible interleavings of even a few dozen message deliveries, crashes and disk faults grows faster than any suite can cover, and the interleavings that remain unexplored are exactly those nobody thought to write down.",
          "The usual escape is random fault injection against a running cluster, and it finds real bugs. Its weakness is the one the flaky-tests topic names: when it finds something, the failure came from a schedule the real operating system chose, so rerunning the same test usually does not reproduce it. A flaky test is non-determinism you did not control, and a random fault injector against real hardware is a machine for manufacturing them.",
          "The way this breaks in production is a corruption report that nobody can replay. The cluster diverged once, in a month of soak testing, with logs that show the symptom and not the sequence. Without the sequence the team cannot write a fix or prove one, and the bug ships as an accepted risk.",
        ],
        why:
          "Distributed storage bugs are rare per run and catastrophic per occurrence, which is the worst shape for conventional testing. Coverage numbers say nothing about interleavings, so a suite can reach every line and still never exercise the order of events that loses data.",
        inPractice:
          "The post frames the usual outside-in approach as Jepsen-style generative testing: random inputs, injected faults, and invariants checked through user-visible APIs. It cites the Jepsen analysis of TigerBeetle 0.16.11 as an example of that approach working, and then argues for what it cannot see.",
        diagram: {
          caption: "Each step is legal alone; the bug needs all of them in one order",
          columns: [
            [{ id: "part", label: "Partition", sub: "primary isolated", kind: "external" }],
            [{ id: "retry", label: "Client retry", sub: "same request, new view", kind: "client" }],
            [{ id: "crash", label: "Replica crash", sub: "unsynced write lost", kind: "service" }],
            [{ id: "loss", label: "Divergence", sub: "visible only much later", kind: "data" }],
          ],
          edges: [
            { from: "part", to: "retry", label: "then" },
            { from: "retry", to: "crash", label: "then" },
            { from: "crash", to: "loss", label: "recovery trusts it" },
          ],
        },
        check: {
          prompt: "Why does random fault injection against real hardware often fail to give a fix?",
          options: [
            "The schedule came from the real system, so a rerun rarely repeats it",
            "Real hardware cannot be made to lose power at an arbitrary moment",
            "Injected faults are always too mild to expose any consensus defect",
            "Random inputs cannot reach code paths behind a replica restart",
          ],
          correctIndex: 0,
          explain:
            "Finding a failure is not the hard part. The chosen schedule came from the operating system and the network, so the same sequence cannot be replayed, and a bug that cannot be replayed cannot be debugged or confirmed fixed.",
        },
        checks: [
          {
            prompt: "Why does line coverage say little about this class of bug?",
            options: [
              "Every line can run while the harmful ordering of events never occurs",
              "Coverage tools cannot instrument code that handles network faults",
              "Consensus code is excluded from coverage because it is nondeterministic",
              "Coverage counts only lines run on the primary and not on backups",
            ],
            correctIndex: 0,
            explain:
              "Coverage records which lines ran, not in what order events arrived. A data-loss bug lives in a sequence across partitions, crashes and retries, which a fully covered suite may never produce.",
          },
        ],
        sources: [
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Describes Jepsen-style testing as random inputs and injected faults checked through user-visible APIs, and cites the Jepsen analysis of TigerBeetle 0.16.11.",
          },
        ],
      },
      {
        id: "tb-seed",
        title: "What does a single seed actually buy?",
        level: "intermediate",
        body: [
          "Deterministic simulation testing replaces every source of ambient behaviour with a controlled one. Time is a counter the simulator advances. The network is an in-memory object that decides which message arrives, late, duplicated or never. The disk is a simulated device that decides which writes survive a crash. All of those decisions come from a pseudo-random generator, and the generator is seeded with one number.",
          "Given the same code and the same seed, the entire cluster's execution is identical, down to the order of every message. A failing run is therefore a number. Handing the seed to another engineer, or to the same engineer next week, replays the failure exactly, and a debugger can step through it as often as needed.",
          "That is the reason determinism is the load-bearing property rather than a convenience. Throughput matters too, because simulated time does not wait for real time. The post says scenarios that would take months in production run in minutes, and it describes a single process running the real consensus and storage code against replaced storage and network.",
          "The technique was not invented at TigerBeetle. The post credits FoundationDB and Dropbox's Sync Engine as prior users of deterministic execution and simulation. Martin Fowler's article by Unmesh Joshi says FoundationDB pioneered it for distributed databases, and describes Antithesis as a commercial platform that gets determinism from a hypervisor instead of from the application.",
          "The way this breaks is a simulator that is almost deterministic. One stray read of the wall clock, or one iteration over an unordered hash map, and the same seed produces different runs on different days. The team then holds a failing seed that does not fail on replay, which is the original problem back with extra machinery.",
        ],
        why:
          "Replay turns a rare, unrepeatable event into an ordinary debugging task. Without replay, a simulator is only a faster random fault injector, and the speed buys more unreproducible failures.",
        inPractice:
          "The same property appears one level down in any seeded test runner. Property-based testing libraries print the failing seed for the same reason, and the discipline here is the identical rule applied to an entire distributed system instead of one function.",
        diagram: {
          caption: "One seed fixes every decision the environment would have made",
          columns: [
            [{ id: "seed", label: "Seed", sub: "one number", kind: "client" }],
            [
              { id: "clock", label: "Virtual clock", sub: "advanced by the simulator", kind: "service" },
              { id: "net", label: "Simulated network", sub: "delay, drop, duplicate", kind: "service" },
              { id: "disk", label: "Simulated disk", sub: "which writes survive", kind: "service" },
            ],
            [{ id: "code", label: "Real database code", sub: "one process, all replicas", kind: "data" }],
          ],
          edges: [
            { from: "seed", to: "clock" },
            { from: "seed", to: "net" },
            { from: "seed", to: "disk" },
            { from: "clock", to: "code", label: "time" },
            { from: "net", to: "code", label: "messages" },
            { from: "disk", to: "code", label: "reads, writes" },
          ],
        },
        check: {
          prompt: "Why is determinism the property the whole technique depends on?",
          options: [
            "A failing seed replays the identical execution, so the bug can be fixed",
            "It makes the simulated cluster run faster than any real cluster could",
            "It guarantees that every possible fault ordering is tried exactly once",
            "It removes the need for any assertions inside the database itself",
          ],
          correctIndex: 0,
          explain:
            "Speed and volume find failures, but only replay lets someone diagnose one. Determinism is what converts a failing run into a number that reproduces it on demand.",
        },
        checks: [
          {
            prompt: "Who does the post credit with earlier use of deterministic simulation?",
            options: [
              "FoundationDB and Dropbox's Sync Engine, before TigerBeetle did",
              "TigerBeetle itself, which introduced the technique to databases",
              "Jepsen, as an extension of its generative testing approach",
              "Antithesis, which first built it directly into consensus code",
            ],
            correctIndex: 0,
            explain:
              "The post cites FoundationDB and Dropbox's Sync Engine as prior users. Antithesis is described as a hypervisor-level, outside-in tool, and Jepsen is a separate generative approach.",
          },
        ],
        sources: [
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Credits FoundationDB and Dropbox's Sync Engine with earlier deterministic simulation, and says the simulator runs real code in one process with simulated time.",
          },
          {
            label: "Deterministic Simulation Testing, Unmesh Joshi on martinfowler.com",
            url: "https://martinfowler.com/articles/deterministic-simulation-testing.html",
            supports:
              "Says FoundationDB pioneered the technique for distributed databases and describes Antithesis as a deterministic hypervisor platform; also covers seeded replay.",
          },
        ],
      },
      {
        id: "tb-designed-in",
        title: "What must a system give up before it can be simulated at all?",
        level: "advanced",
        body: [
          "Determinism cannot be bolted on, because it is a property of every line that touches the outside world. Fowler's article is blunt that the technique cannot be added as an afterthought and requires upfront architectural investment. The post makes the same choice for TigerBeetle: all database code is deterministic, and multithreaded concurrency is avoided in the control plane.",
          "The rules that follow are mechanical. No code reads the system clock, so time arrives as a value passed in. No code draws unseeded randomness. No code spawns threads or relies on a scheduler it does not control, so the process is driven by an explicit loop that the simulator can step. And no code touches the network or disk directly, so all input and output goes through an interface the simulator can replace.",
          "Joshi's worked example adds two more rules that are easy to miss. Iteration over an unordered collection is banned, because the order can change between runs and quietly change which message is sent first. And callbacks must not cross from another thread into the deterministic side of the seam, because they would reintroduce a scheduler decision nobody recorded.",
          "He also observes that discipline alone does not scale, so his example enforces the rules with architectural tests and runtime thread checks. That is the transferable part. A rule that lives in a style guide decays within a year, while a rule a test fails on does not.",
          "The post goes a step further than most. It separates logical determinism, where the same inputs give the same decisions, from physical determinism, where replicas converge to byte-for-byte identical state on disk. It says that goes beyond FoundationDB, and it is a design constraint on the storage format, not a testing trick.",
          "The cost is real and it is paid at the start. Existing systems with threads, a real clock and a dozen libraries that do their own IO cannot be made deterministic cheaply. Fowler names the alternative: a hypervisor that intercepts system calls and virtualises time, which tests unmodified programs in any language, though building one from scratch is daunting.",
          "The way this breaks in production is erosion. A new dependency reads the clock, a convenience helper spawns a thread, and the simulator still passes because nothing exercises that path. The seed stops reproducing, nobody notices for months, and the technique is quietly worth less than it appears.",
        ],
        why:
          "This is the expensive half of the technique and the half that transfers. A team that adopts a simulation framework without making the code deterministic gets a faster flaky test, and a team that makes the code deterministic can write a simulator later.",
        inPractice:
          "Joshi's Java example runs each process on a single thread driven by a tick loop, passes network and file access through interfaces with simulated implementations, and checks the rules with ArchUnit tests. Production adapters may still use background threads, provided results are handed back to the tick loop.",
        diagram: {
          caption: "All outside-world access passes through a seam the simulator can swap",
          columns: [
            [{ id: "logic", label: "Database logic", sub: "no clock, threads, or IO", kind: "service" }],
            [{ id: "seam", label: "Injectable seam", sub: "time, network, disk", kind: "edge" }],
            [
              { id: "sim", label: "Simulated side", sub: "seeded and replayable", kind: "data" },
              { id: "real", label: "Production side", sub: "real clock, sockets, disk", kind: "external" },
            ],
          ],
          edges: [
            { from: "logic", to: "seam", label: "only route out" },
            { from: "seam", to: "sim", label: "under test" },
            { from: "seam", to: "real", label: "in production" },
          ],
        },
        check: {
          prompt: "Which change most plainly breaks determinism in a simulated system?",
          options: [
            "A helper that reads the system clock directly for a timeout",
            "A disk interface with a simulated and a real implementation",
            "A network layer that takes its delays from the seeded generator",
            "A tick loop that advances every replica one step at a time",
          ],
          correctIndex: 0,
          explain:
            "A direct clock read gives a value the simulator did not choose, so the same seed can diverge. The other three are the intended design: injected interfaces, seeded decisions and an explicit stepping loop.",
        },
        checks: [
          {
            prompt: "Why does the article enforce its rules with automated tests?",
            options: [
              "Discipline alone does not scale, and a failing test does not decay",
              "The compiler cannot detect clock reads in any supported language",
              "Simulated runs are too slow to catch the violations by themselves",
              "Production adapters are forbidden from using any background thread",
            ],
            correctIndex: 0,
            explain:
              "A convention in a style guide erodes as the codebase and the team change. A test that fails the build when a thread or clock call appears keeps the seam intact.",
          },
          {
            prompt: "What is the post's physical determinism, as distinct from logical?",
            options: [
              "Replicas converge to byte-for-byte identical state on disk",
              "Every replica reads the same wall clock to within a millisecond",
              "Each simulated disk is backed by the same physical hardware",
              "The same seed always produces the same number of faults injected",
            ],
            correctIndex: 0,
            explain:
              "Logical determinism means the same inputs lead to the same decisions. Physical determinism is stricter, because replicas hold identical bytes in identical places, which also gives the simulator something concrete to compare.",
          },
        ],
        sources: [
          {
            label: "Deterministic Simulation Testing, Unmesh Joshi on martinfowler.com",
            url: "https://martinfowler.com/articles/deterministic-simulation-testing.html",
            supports:
              "Lists the rules (no clock, unseeded randomness, threads, direct IO, unordered iteration), enforcement by tests, the upfront-investment point, and the hypervisor alternative.",
          },
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Says TigerBeetle's database code is deterministic, avoids multithreaded concurrency in the control plane, and distinguishes logical from physical determinism.",
          },
        ],
      },
      {
        id: "tb-protocol-aware",
        title: "What changes when the simulator understands the consensus protocol?",
        level: "advanced",
        body: [
          "The post's contribution is a claim about where to look. Jepsen-style testing and hypervisor-based tools such as Antithesis treat the database as a black box, inject faults, and check invariants through the API a client can see. The post calls that testing from the outside in, and argues that infrastructure like a consensus-based ledger also needs checking from the inside out.",
          "Protocol-aware means the simulator knows what the replicas are supposed to agree on and can read their internal state. Because it runs the real code in one process, it can inspect every replica directly instead of inferring their state from client responses. It is not shaking a box; it holds the box open.",
          "That is useful because the invariants a protocol cares about are not all visible at the API. The post builds a hierarchy: a consensus violation or a storage divergence can eventually break the strict serialisability the database promises, but long before any client sees a wrong answer, two replicas have already disagreed. The simulator can catch the disagreement at its source.",
          "The consensus check is the clearest case. In production, a backup periodically compares its log against the primary's commit message and panics if the checksums diverge. That check is deliberately cheap and does not cover every request. In simulation, each time a request commits on a replica, the simulator asserts that if the same position committed on another replica, the checksums match. The expensive global comparison runs only in testing.",
          "The post's reasoning about production is worth noting separately. Assertions stay enabled and a replica crashes on a violation, which the post describes as downgrading a catastrophic safety violation to an availability violation. Checks that need a view of the whole cluster are left to simulation, where seeing everything is free.",
          "The way this breaks is false confidence from black-box success. A cluster can pass every client-visible check while replicas hold subtly different bytes that only matter after a later recovery. The inside-out check exists to fail on the divergence, not on its eventual consequence.",
        ],
        why:
          "A black-box check can only fail when damage reaches a client, which may be much later and far from the cause. A protocol-aware check fails at the first divergent commit, so the seed that triggers it points directly at the mistake.",
        inPractice:
          "In the post, the simulator checks that matching commit positions carry matching checksums across replicas, compares the checksum over index references that production uses as a checkpoint identifier, and in a deeper pass checksums the manifest, superblock, grid and client replies to assert byte-identical replicas.",
        diagram: {
          caption: "Outside-in sees client answers; inside-out compares replicas directly",
          columns: [
            [{ id: "faults", label: "Injected faults", sub: "partition, crash, corrupt", kind: "external" }],
            [
              { id: "cluster", label: "Replica cluster", sub: "real code, one process", kind: "service" },
              { id: "api", label: "Client API", sub: "what a user observes", kind: "client" },
            ],
            [
              { id: "inside", label: "Replica state check", sub: "checksums across replicas", kind: "data" },
              { id: "outside", label: "Black-box check", sub: "answers only", kind: "data", alternative: true },
            ],
          ],
          edges: [
            { from: "faults", to: "cluster" },
            { from: "cluster", to: "api" },
            { from: "cluster", to: "inside", label: "first divergence" },
            { from: "api", to: "outside", label: "much later" },
          ],
        },
        check: {
          prompt: "What does a protocol-aware simulator check that a black-box one cannot?",
          options: [
            "Whether replicas agree internally, before any client sees a wrong answer",
            "Whether the database responds to requests while a majority is online",
            "Whether an operator can restart a node without losing the process",
            "Whether the network delivers a message more than once in a run",
          ],
          correctIndex: 0,
          explain:
            "Internal state is not visible through the client API. Reading every replica directly lets the simulator fail at the first divergence, long before it turns into a user-visible error.",
        },
        checks: [
          {
            prompt: "Why does production run a cheaper consensus check than the simulator?",
            options: [
              "Cluster-wide comparisons are costly, so they are left to simulation",
              "Production replicas cannot compute a checksum over a committed log",
              "A backup has no access to the primary's commit messages at all",
              "Assertions are disabled in production to save memory on replicas",
            ],
            correctIndex: 0,
            explain:
              "The post keeps assertions on in production and crashes the replica on a violation, but reserves the expensive every-request, cross-replica comparison for simulation.",
          },
        ],
        sources: [
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Frames Jepsen-style and hypervisor testing as outside-in, describes the cross-replica commit checksum assertion, production panics, and the byte-identical replica checks.",
          },
        ],
      },
      {
        id: "tb-oracle",
        title: "How is a million simulated hours judged correct?",
        level: "advanced",
        body: [
          "Running vast numbers of simulated executions only helps if something decides whether each one went right. That is the oracle problem, and the simulator does not solve it by itself. A seed that produces no crash proves nothing unless an assertion would have fired on a wrong answer.",
          "The post answers with invariants split into safety and liveness. Safety means nothing bad happens, for example two replicas never return different results for the same request. Liveness means something good eventually happens, for example a request gets a response while enough replicas are online. Safety is checked at the moment of divergence. Liveness is harder, because it is a statement about the future, so a check has to bound how long it waits.",
          "Fowler's article lists the other usual oracles: a recorded history of client-visible operations fed to a linearizability checker, a simulated disk that separates visible from durable bytes so a crash can lose unsynced writes, and a bounded run after the network heals that asserts replicas converge. The way these break is an oracle that is too weak, so a bug passes, or too strict, so correct behaviour is reported as a failure.",
        ],
        why:
          "A simulator with weak assertions produces a reassuring green dashboard and no information. The assertions are the specification, and the quality of the whole programme is capped by how precisely they are written.",
        sources: [
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Defines safety and liveness invariants and the per-replica liveness and safety assertions the simulator makes.",
          },
          {
            label: "Deterministic Simulation Testing, Unmesh Joshi on martinfowler.com",
            url: "https://martinfowler.com/articles/deterministic-simulation-testing.html",
            supports:
              "Lists history checking for linearizability, durable-versus-visible bytes, and bounded convergence checks after healing.",
          },
        ],
        check: {
          prompt: "Why is a liveness property harder to check than a safety property?",
          options: [
            "It concerns the future, so the check needs a bounded wait",
            "It can only be evaluated once the simulated cluster has shut down",
            "It requires access to real hardware counters that a simulator lacks",
            "It depends on client behaviour that a seed cannot control at all",
          ],
          correctIndex: 0,
          explain:
            "A safety violation can be seen at a single moment. Liveness says something eventually happens, so the checker must choose a bound and treat exceeding it as failure.",
        },
        checks: [
          {
            prompt: "What is the oracle problem in this setting?",
            options: [
              "Deciding automatically whether each simulated run behaved correctly",
              "Choosing which seed to run first from a very large range",
              "Persuading production replicas to match the simulated ones",
              "Finding enough compute to run the simulation faster than real time",
            ],
            correctIndex: 0,
            explain:
              "Running many executions is cheap. The hard part is a precise automated judgement of each one, which is what invariants and model checks provide.",
          },
        ],
      },
      {
        id: "tb-limits",
        title: "What does simulation still not catch, and what did the post leave open?",
        level: "advanced",
        body: [
          "A simulator tests the model of the world that someone built, not the world. If the simulated disk never produces a particular real failure, such as a firmware quirk or a misdirected write the authors did not model, no seed will find it. The faults the post names are partitions, disk corruption and replica crashes combined with concurrent client operations, and anything outside that menu is untested by this method.",
          "Fowler's article is explicit about a second gap. A simulator that exchanges messages in memory never runs the code that turns bytes into messages, so framing and serialisation bugs need a separate byte-level layer. It also warns that building a hypervisor-level simulator from scratch is very costly, which is the argument for buying one instead.",
          "The third limit is that simulation shows the absence of found bugs, not of bugs. The post is a description of a technique that its authors run, and it does not claim completeness. It also does not present a list of open problems, and this card does not invent one: the gaps above come from the structure of the method and from the Fowler article, not from an admission in the post.",
          "The way this breaks in a team is treating a long clean run as proof. A million simulated hours under a narrow fault model is evidence about that model. It sits beside independent black-box testing, which can find problems the authors' model shares a blind spot with, and the post itself still lists Jepsen as part of the picture.",
        ],
        why:
          "Knowing the edge of a technique is what stops it being oversold internally. The cost is also front-loaded: the determinism rules are paid for in design, and every library added later has to be paid for again.",
        sources: [
          {
            label: "Deterministic Simulation Testing, Unmesh Joshi on martinfowler.com",
            url: "https://martinfowler.com/articles/deterministic-simulation-testing.html",
            supports:
              "States the upfront-investment cost, the message-level gap that never exercises byte parsing, and the cost of building a hypervisor simulator.",
          },
          {
            label: "Protocol-Aware Deterministic Simulation Testing, TigerBeetle",
            url: "https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst",
            supports:
              "Lists the injected fault types (partitions, disk corruption, crashes) and still references Jepsen analysis alongside simulation.",
          },
        ],
        check: {
          prompt: "What is a fundamental limit of any simulator-based approach?",
          options: [
            "It tests a model of the world, so unmodelled faults go unfound",
            "It cannot run a cluster with more than three simulated replicas",
            "It is unable to detect any bug that a client could observe",
            "It gives different results whenever the same seed is run twice",
          ],
          correctIndex: 0,
          explain:
            "The simulator can only produce failures its authors modelled. A real fault outside the menu, however likely, never appears in any seed.",
        },
        checks: [
          {
            prompt: "What gap does a message-level simulator leave?",
            options: [
              "It never runs the code that turns bytes into messages",
              "It cannot model a partition between a primary and its backups",
              "It cannot simulate a crash of any single replica process",
              "It forces every simulated message to arrive in send order",
            ],
            correctIndex: 0,
            explain:
              "Exchanging message objects in memory skips parsing and framing. Bugs there only appear in a byte-level simulator or against real network input.",
          },
        ],
      },
    ],
  },
];
