import type { Card } from "./types";

export const concepts: Card[] = [
  {
    id: "streaming",
    title: "Stream processing and the trouble with time",
    summary:
      "The log as a replayable store, why event time and watermarks make streaming hard, where checkpointed state lives and grows, what exactly-once really covers, and when a scheduled batch job is the better answer.",
    track: "design",
    topics: [
      {
        id: "stream-log-as-truth",
        title: "What changes when the log is the store and consumers own their position?",
        level: "advanced",
        body: [
          "A queue deletes a message once someone has acknowledged it, so the broker must track who has seen what. Kafka's design inverts that. The log is an append-only sequence, split into partitions, and a consumer's position in each partition is a single integer that the consumer controls. Acknowledgement becomes cheap because there is almost nothing to remember, and the same data can be read by any number of independent consumers at different speeds.",
          "The consequence that matters is that a consumer can deliberately rewind to an old offset and read again. The Kafka design documentation lists this as a feature rather than a quirk. Replay is what lets a new derived view be built by starting a consumer at the beginning, what lets a bug fix be applied to history by rerunning, and what the stream processors later in this card lean on for recovery. Without it, a failed job has nothing to resume from.",
          "Replay is bounded by retention, and that is a decision a team makes whether or not it knows it did. Kafka can keep messages for a long period rather than deleting on consumption, with a week used as the documentation's example, but once a record ages out of the log no consumer can rewind to it. The way this breaks in production is a bug found on day nine in a system that retains seven days, where the only copy of the input is gone.",
          "Kleppmann's argument for logs as data infrastructure is careful about the limit of the idea. He presents the log as the thing every store derives from, and also warns that a newer technology may be a risky system of record, offering change data capture from an existing database as a way to avoid trusting the log with that role. A log that is a transport can be lost and rebuilt. A log that is the only copy cannot.",
        ],
        why:
          "Teams adopt a log as a faster queue and discover afterwards that they have also adopted a retention policy, a replay story and a data-loss story. Choosing retention by disk budget alone quietly sets the longest bug you can ever repair.",
        inPractice:
          "In Kafka, the retained window, not the code, decides how far back a rewound consumer group can go. The Kafka 4.4 design page describes the consumer position as a single integer per partition and names rewinding to an old offset as a deliberate capability.",
        diagram: {
          caption: "Each reader holds its own position in the same retained log",
          columns: [
            [{ id: "prod", label: "Producers", sub: "append at the tail", kind: "client" }],
            [{ id: "p0", label: "Partition 0", sub: "append-only, numbered", kind: "data" },
             { id: "p1", label: "Partition 1", sub: "append-only, numbered", kind: "data" }],
            [{ id: "live", label: "Live consumer", sub: "reads near the tail", kind: "service" },
             { id: "rebuild", label: "New view", sub: "rewound to the start", kind: "service" }],
            [{ id: "gone", label: "Aged out", sub: "past retention, unreadable", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "prod", to: "p0", label: "append" },
            { from: "prod", to: "p1", label: "append" },
            { from: "p0", to: "live", label: "own offset" },
            { from: "p1", to: "rebuild", label: "own offset", async: true },
            { from: "p1", to: "gone", label: "retention", async: true },
          ],
        },
        check: {
          prompt: "What makes replay possible in a log-based design?",
          options: [
            "The consumer holds its own position and the data is retained",
            "The broker records every message each consumer has handled",
            "Each message is copied to a separate archive on every read",
            "Producers resend history whenever a consumer asks for it",
          ],
          correctIndex: 0,
          explain:
            "Position is a single integer owned by the consumer, and the log keeps records after they are read. Replay stops at the retention boundary, because nothing older exists to rewind to.",
        },
        checks: [
          {
            prompt: "What sets the oldest bug a team can repair by rerunning history?",
            options: [
              "The retention window of the log holding the original input",
              "The number of partitions that the topic was created with",
              "The count of consumers that are reading the same topic",
              "The size of the offset integer each consumer keeps",
            ],
            correctIndex: 0,
            explain:
              "Once records age out of the log there is nothing to rewind to. Retention therefore caps how far back a rerun can reach, regardless of the code.",
          },
        ],
        sources: [
          {
            label: "Apache Kafka 4.4 documentation, Design",
            url: "https://kafka.apache.org/44/design/design/",
            supports:
              "The consumer position in each partition is a single integer, a consumer can rewind to an old offset and re-consume, and Kafka can retain messages for a relatively long period such as a week.",
          },
          {
            label: "Kleppmann, Using logs to build a solid data infrastructure (2015)",
            url: "https://martin.kleppmann.com/2015/05/27/logs-for-data-infrastructure.html",
            supports:
              "A log is an append-only, totally ordered sequence of records, new derived stores are built by replaying it from the start, and the author warns against trusting a new log as the system of record.",
          },
        ],
      },
      {
        id: "stream-event-time",
        title: "Why does one clock give a plausible answer and the other a correct one?",
        level: "advanced",
        body: [
          "Every record carries two times that a naive pipeline treats as one. Event time is when the thing happened, usually stamped into the record by the device that produced it. Processing time is the clock of the machine that happens to be running the operator when the record arrives. Flink's documentation describes processing time as the simplest option with the lowest latency, and also as not deterministic in a distributed system, because results depend on arrival speed and on outages.",
          "The gap between the two is not bounded by anything the pipeline controls. A phone offline in a tunnel, a mobile client that batches uploads, a partition that was stalled for an hour behind a deploy: each delivers records whose event time is far behind the wall clock. In practice there is no maximum, only a distribution with a long tail, and the tail is where the interesting events live.",
          "Consider a count per five-minute window. Under processing time, the window contains whatever arrived in those five minutes, so the same input replayed after a backlog produces different counts and the chart describes the pipeline's health as much as the world. Under event time, each record lands in the window where it happened, so a replay produces the same answer. Replay being repeatable is the property that makes the log from the previous topic useful.",
          "Event time is not free. The window for 10:00 to 10:05 can no longer be closed when the wall clock reaches 10:05, because a record stamped 10:03 may still be on its way. The operator has to decide when it believes the window is complete, and that decision is the subject of the next topic.",
          "The way this breaks in production is a dashboard that is smooth, fast and wrong. Windowing on processing time hides lateness inside whichever window happened to be open, so a backlog after an outage shows up as a spike at recovery rather than as the flat period that preceded it.",
        ],
        why:
          "Choosing processing time is usually an accident of the default rather than a decision, and the bug only shows after the first outage or the first reprocessing run, when numbers that were reported once come out differently.",
        inPractice:
          "Flink 2.3 keeps both notions as first-class settings. Event-time progress depends on the data and is measured by watermarks, while processing-time windows use the system clock of each machine.",
        diagram: {
          caption: "The same five records, grouped by each clock",
          columns: [
            [{ id: "dev", label: "Device buffer", sub: "records stamped when they happened", kind: "client" }],
            [{ id: "arr", label: "Window by arrival", sub: "a backlog lands in one window", kind: "service", alternative: true },
             { id: "evt", label: "Window by stamp", sub: "each lands where it happened", kind: "service" }],
            [{ id: "bad", label: "Spike at recovery", sub: "differs on every replay", kind: "external", alternative: true },
             { id: "good", label: "Same on replay", sub: "needs a completeness rule", kind: "data" }],
          ],
          edges: [
            { from: "dev", to: "arr", label: "processing time" },
            { from: "dev", to: "evt", label: "event time" },
            { from: "arr", to: "bad" },
            { from: "evt", to: "good", label: "must decide when done" },
          ],
        },
        check: {
          prompt: "Why does replaying a backlog give different counts under processing time?",
          options: [
            "Windows are filled by arrival, which differs on every run",
            "Replayed records are always stamped with a new event time",
            "The log reorders records whenever a consumer rewinds it",
            "Processing time clocks are reset by each checkpoint taken",
          ],
          correctIndex: 0,
          explain:
            "Processing time groups records by when they reach the operator, so arrival speed and outages shape the result. Event time depends only on the data, which is why it replays to the same answer.",
        },
        checks: [
          {
            prompt: "What new problem does moving to event time introduce?",
            options: [
              "A window cannot close at its end, since stragglers may come",
              "Records can no longer be partitioned across parallel workers",
              "The source must be able to write records back to its log",
              "Every operator must run on a machine with a synced clock",
            ],
            correctIndex: 0,
            explain:
              "A window ending at 10:05 may still receive a record stamped 10:03 afterwards. The pipeline has to decide when it believes the window is complete, which is what a watermark expresses.",
          },
        ],
        sources: [
          {
            label: "Apache Flink 2.3 documentation, Timely Stream Processing",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/",
            supports:
              "Processing time uses each machine's system clock and is not deterministic in distributed systems, while event time uses the timestamp in the record and can give consistent results with out-of-order or late events at the cost of waiting.",
          },
        ],
      },
      {
        id: "stream-watermarks",
        title: "What is a watermark actually promising, and who pays when it is wrong?",
        level: "advanced",
        body: [
          "A watermark is a claim travelling inline with the data. In Flink it carries a timestamp t and declares that no more elements with timestamps at or before t should arrive. An operator receiving it advances its event-time clock, and any window that ends before t can be emitted. Nothing in the data proves the claim. It is a heuristic about the source, written down as a number.",
          "The common derivation is a bounded out-of-orderness bound. Flink's built-in strategy takes the highest timestamp seen so far, subtracts a configured bound, and subtracts one millisecond, as the example generator on the Flink 2.3 documentation page shows. The bound is the whole policy: it says records are never more than this far behind the newest one. Where there are parallel inputs, the operator uses the minimum across them, so the slowest input sets the pace for everyone.",
          "A watermark that is too eager is wrong in the damaging direction. Windows close before stragglers arrive, and by default Flink's allowed lateness is zero, so elements arriving behind the watermark are dropped. The aggregate is published, looks complete, and is short by exactly the records that took the long way round. Nothing errors, because from the operator's point of view the claim was simply believed.",
          "A watermark that is too conservative is wrong in the other direction, and it can be worse operationally. If the bound is generous, every result is delayed by that much. If one parallel input stops carrying records, its generator has no new information and cannot advance, and the minimum holds the whole downstream clock back. Flink's documentation warns of exactly this and offers withIdleness, which marks a silent input idle so it stops blocking the minimum. The way this breaks in production is a job that is healthy by every metric and has emitted nothing for hours.",
          "The honest handling of a wrong guess is to make lateness explicit. Allowed lateness keeps a window's state until the watermark passes the window end plus the lateness, and an element arriving in that interval can trigger a late firing, which downstream logic must treat as an updated result of an earlier one rather than a new fact. After that, sideOutputLateData routes the record to a separate stream, so the loss is counted and inspectable rather than silent.",
          "The Dataflow paper by Akidau and colleagues, published at VLDB in 2015, is the origin of this framing for the general case. It argues that a processor should assume completeness is never certain, that late data will arrive, and that earlier results may need to be corrected, and it presents the model as letting practitioners choose a trade-off among correctness, latency and cost. No watermark setting removes the trade-off. It only chooses where to pay.",
        ],
        why:
          "A watermark bound is usually picked once, from a quiet week of data, and then left. The first time a source degrades, the choice silently converts into either missing records or missing output.",
        inPractice:
          "In Flink 2.3, WatermarkStrategy.forBoundedOutOfOrderness(Duration.ofSeconds(20)) sets the bound, .withIdleness(Duration.ofMinutes(1)) stops a silent partition holding back the minimum, and sideOutputLateData(OutputTag) on a windowed stream exposes the dropped records through getSideOutput.",
        diagram: {
          caption: "A watermark is a claim, and each direction of error costs differently",
          columns: [
            [{ id: "src", label: "Parallel inputs", sub: "each makes its own watermark", kind: "client" },
             { id: "idle", label: "Silent input", sub: "cannot advance its own", kind: "external", alternative: true }],
            [{ id: "min", label: "Minimum of inputs", sub: "the slowest sets the clock", kind: "service" }],
            [{ id: "win", label: "Window closes", sub: "watermark passes its end", kind: "data" }],
            [{ id: "late", label: "Late firing", sub: "updates an earlier result", kind: "service" },
             { id: "side", label: "Side output", sub: "counted, not silently lost", kind: "external" }],
          ],
          edges: [
            { from: "src", to: "min", label: "watermarks" },
            { from: "idle", to: "min", label: "holds it back" },
            { from: "min", to: "win", label: "t passes end" },
            { from: "win", to: "late", label: "within lateness" },
            { from: "win", to: "side", label: "after lateness", async: true },
          ],
        },
        check: {
          prompt: "What happens in Flink when a watermark is too eager?",
          options: [
            "Windows close early and later records are dropped by default",
            "The job stops and reports an error for every late record",
            "Late records are held until the next checkpoint completes",
            "Late records are written back to the log for replay",
          ],
          correctIndex: 0,
          explain:
            "Allowed lateness defaults to zero, so elements behind the watermark are dropped without error. The published aggregate looks complete and is short by exactly the stragglers.",
        },
        checks: [
          {
            prompt: "Why can one silent partition stop a whole job emitting?",
            options: [
              "The combined watermark is the minimum across parallel inputs",
              "A silent partition forces every window to stay in memory",
              "Checkpoints cannot complete while any partition is empty",
              "Idle partitions are rebalanced onto the busiest worker",
            ],
            correctIndex: 0,
            explain:
              "An input with no records gives its generator nothing to advance on, and the downstream clock is the minimum of all inputs. Marking it idle with withIdleness lets the others proceed.",
          },
          {
            prompt: "What does a late firing mean for downstream consumers?",
            options: [
              "It is an updated result of a window that already emitted",
              "It is a duplicate that the engine removes before output",
              "It is a brand new window covering only the late records",
              "It signals that the watermark has been moved backwards",
            ],
            correctIndex: 0,
            explain:
              "A late element within allowed lateness can fire the window again. The output replaces an earlier answer, so downstream logic must be able to apply or deduplicate corrections.",
          },
        ],
        sources: [
          {
            label: "Apache Flink 2.3 documentation, Generating Watermarks",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/event-time/generating_watermarks/",
            supports:
              "The bounded out-of-orderness example emits the highest timestamp minus the bound minus one millisecond, the combined watermark is the minimum over parallel inputs, and withIdleness marks inputs that stop carrying events as idle.",
          },
          {
            label: "Apache Flink 2.3 documentation, Windows",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/",
            supports:
              "Allowed lateness defaults to 0, late elements within it can trigger late firings treated as updates, windows are removed once the watermark passes end plus lateness, and sideOutputLateData exposes the late stream.",
          },
          {
            label: "Akidau et al., The Dataflow model (VLDB 2015)",
            url: "https://research.google/pubs/the-dataflow-model-a-practical-approach-to-balancing-correctness-latency-and-cost-in-massive-scale-unbounded-out-of-order-data-processing/",
            supports:
              "The authors argue that completeness is never certain, late data will arrive and earlier results may need retraction, and that the model lets practitioners trade off correctness, latency and cost.",
          },
        ],
      },
      {
        id: "stream-state",
        title: "Where does a running aggregate live, and what stops it growing forever?",
        level: "advanced",
        body: [
          "A count per user across a week cannot be recomputed from the current record, so the operator has to remember. In Flink that memory is keyed state: after keyBy, state is scoped to the key of the current record, and the same operator code sees different values for different keys. The keys partition both the state and the records, so every record for a key reaches the one worker that holds that key's state, and no lookup crosses the network.",
          "Because that state exists only inside a running process, it must be made durable by checkpointing. Flink's snapshots are taken with asynchronous barrier snapshotting, a variant of the Chandy-Lamport algorithm: sources record their offsets and emit numbered barriers, and checkpoint n reflects the effect of every event before barrier n and none after it. The cost has a shape. The HashMapStateBackend keeps state on the heap and supports only full snapshots, while EmbeddedRocksDBStateBackend keeps it on local disk, lets state exceed memory, supports incremental snapshots, and is described in the Flink 2.3 documentation as roughly ten times slower to access.",
          "State grows with the key space, and the way this breaks in production is a key space that is unbounded. Keying by session id, request id or device id creates a new entry for every distinct value, and nothing removes the entry when the entity goes quiet. Each distinct key keeps its own state until the job removes it, so checkpoints get larger, then slower, then start failing, long after the code that introduced the key shipped. A time-to-live bounds this: Flink supports it on any keyed state, though cleanup is best effort, and TTL works on processing time only. TTL settings are not stored in checkpoints or savepoints, so a configuration change on restore is itself a hazard.",
        ],
        why:
          "State is the part of a streaming job that cannot be redeployed away. A stateless job restarts in seconds, but a job holding hundreds of gigabytes restores at the speed of its checkpoint storage.",
        inPractice:
          "Flink 2.3 recommends FileSystemCheckpointStorage for production and notes that JobManagerCheckpointStorage, which holds snapshots in the JobManager heap, suits only testing and small state.",
        diagram: {
          caption: "Records and state are partitioned by the same key",
          columns: [
            [{ id: "in", label: "Keyed stream", sub: "keyBy routes by key", kind: "queue" }],
            [{ id: "w1", label: "Worker A", sub: "state for its keys only", kind: "service" },
             { id: "w2", label: "Worker B", sub: "state for its keys only", kind: "service" }],
            [{ id: "ck", label: "Checkpoint store", sub: "durable snapshot of state", kind: "data" }],
            [{ id: "grow", label: "Unbounded keys", sub: "no TTL, state only grows", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "in", to: "w1", label: "keys 0 to m" },
            { from: "in", to: "w2", label: "keys m to n" },
            { from: "w1", to: "ck", label: "async snapshot", async: true },
            { from: "w2", to: "ck", label: "async snapshot", async: true },
            { from: "w2", to: "grow", label: "new key each time", async: true },
          ],
        },
        check: {
          prompt: "Why does keyed state need no network lookup per record?",
          options: [
            "Keys partition the stream and the state with the same function",
            "State is replicated in full to every worker in the job",
            "Records are batched until a worker has all of its state",
            "A coordinator process serves state requests from its cache",
          ],
          correctIndex: 0,
          explain:
            "Records for a key are routed to the worker that owns that key's state, so reads and writes are local. That is why the same partitioning governs both records and state.",
        },
        checks: [
          {
            prompt: "What typically makes checkpoints grow and then fail over weeks?",
            options: [
              "A key space that adds entries and never removes quiet ones",
              "A watermark bound set a few seconds too generous",
              "A sink that commits slightly later than the source",
              "A source topic with too many partitions for the job",
            ],
            correctIndex: 0,
            explain:
              "Each distinct key keeps its own state until it is cleared. Keying by an identifier that never repeats makes state grow without limit unless a TTL or explicit clearing bounds it.",
          },
        ],
        sources: [
          {
            label: "Apache Flink 2.3 documentation, Fault Tolerance via State Snapshots",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/fault_tolerance/",
            supports:
              "Asynchronous barrier snapshotting is a variant of Chandy-Lamport, RocksDB state is roughly 10x slower to access than heap and supports incremental snapshots, and FileSystemCheckpointStorage is recommended for production.",
          },
          {
            label: "Apache Flink 2.3 documentation, Working with State",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/",
            supports:
              "Keyed state is scoped to the current key, keys partition both state and records, TTL is best effort and processing-time only, and TTL settings are not stored in checkpoints or savepoints.",
          },
        ],
      },
      {
        id: "stream-exactly-once",
        title: "Exactly once of what, and exactly where does the guarantee end?",
        level: "advanced",
        body: [
          "No network delivers a message exactly once, and a processor that crashes cannot know whether its last output was seen. What a stream processor offers instead is narrower and more useful. Flink states it plainly: exactly-once does not mean each event is processed once, it means every event affects the state managed by Flink exactly once. An event may be read twice after a restart. The guarantee is that its contribution to the aggregate is counted once.",
          "The mechanism is the checkpoint from the previous topic. Sources record their offsets, barriers flow through the job, and checkpoint n reflects every event before the barrier and none after it. After a failure the job restores the last completed checkpoint, rewinds the source to the stored offsets, and replays. Operators with two inputs perform barrier alignment so that state reflects both inputs up to the same point, and that is needed only for exactly-once. Setting CheckpointingMode.AT_LEAST_ONCE disables alignment, which can improve performance and allows duplicates in state.",
          "Inside the system that is a closed loop, which is why it can be exact. The edge is where it ends. Flink's documentation gives the condition for end-to-end exactly-once: sources must be replayable and sinks must be transactional or idempotent. A sink that writes a row keyed by a deterministic id turns a replayed write into a harmless overwrite. A transactional sink holds its writes until the checkpoint covering them completes, then commits them atomically.",
          "Kafka provides the same two pieces for Kafka-to-Kafka pipelines. Since 0.11.0.0 the producer offers an idempotent option so that resending does not create duplicate entries, and transactions let a producer write atomically to several partitions, with offset updates committing or aborting together with the output. A consumer set to read_committed sees only messages from committed transactions, while the default read_uncommitted level also exposes records from aborted ones. A consumer left on the default has quietly opted out of the guarantee.",
          "The Kafka design page is candid about the rest. Exactly-once delivery to another system usually needs that system's cooperation, and one workable approach is to store the consumer's offset in the same place as its output, so the two commit together. That works for a database that can hold both and fails for a system that cannot.",
          "Past the sink the guarantee is not extended by anything the engine can do. An email, a payment API call, a webhook or a push notification is an effect that cannot be rolled back by restoring a checkpoint. If the job fails after the call and before the checkpoint completes, the replay makes the call again. The way this breaks in production is a customer charged twice by a pipeline whose dashboard says exactly-once.",
          "The accurate summary has three parts. State inside the engine is counted once. Output to a transactional or idempotent sink lands once. Anything else needs its own idempotency key, so that repeating the call is safe, and that responsibility cannot be handed to the framework.",
        ],
        why:
          "The phrase is a property of a system boundary, and people hear it as a property of the world. Treating it as the second produces duplicate side effects that the engine is, by design, unable to prevent.",
        inPractice:
          "For a Kafka consumer in Kafka 4.4, isolation.level=read_committed is the setting that makes it skip aborted transactional records. For a non-transactional side effect, pass a stable request id, such as a hash of source offset and key, so the receiver can discard a repeat.",
        diagram: {
          caption: "The guarantee holds inside the loop and stops at the effect",
          columns: [
            [{ id: "src", label: "Replayable source", sub: "offsets stored in checkpoint", kind: "queue" }],
            [{ id: "op", label: "Stateful operator", sub: "barrier aligned, counted once", kind: "service" }],
            [{ id: "ck", label: "Checkpoint", sub: "state plus source offsets", kind: "data" },
             { id: "sink", label: "Idempotent sink", sub: "replay overwrites, no copy", kind: "data" }],
            [{ id: "fx", label: "External effect", sub: "email or payment call", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "src", to: "op", label: "records" },
            { from: "op", to: "ck", label: "barrier", async: true },
            { from: "op", to: "sink", label: "committed with it" },
            { from: "op", to: "fx", label: "repeats on replay" },
          ],
        },
        check: {
          prompt: "What does exactly-once mean in Flink's own definition?",
          options: [
            "Each event affects the managed state exactly one time",
            "Each event is read from the source exactly one time",
            "Each event reaches every external system exactly once",
            "Each event is held in memory exactly one checkpoint",
          ],
          correctIndex: 0,
          explain:
            "Events can be read again after a restart. The guarantee is that their contribution to Flink-managed state is applied once, which is a statement about state and not about delivery.",
        },
        checks: [
          {
            prompt: "What is needed for the guarantee to reach the output end to end?",
            options: [
              "A replayable source and a transactional or idempotent sink",
              "A larger checkpoint interval and a faster state backend",
              "A watermark bound of zero and allowed lateness disabled",
              "A single parallel instance and a stateless operator chain",
            ],
            correctIndex: 0,
            explain:
              "Replay recovers the input and the sink must tolerate the repeat, either by committing atomically with the checkpoint or by making a second write a no-op.",
          },
          {
            prompt: "A job sends a payment API call and then fails before the checkpoint. What follows?",
            options: [
              "The replay repeats the call unless the receiver deduplicates",
              "The restored checkpoint reverses the call that was made",
              "The engine blocks the repeat since it saw the first call",
              "The call is committed once the checkpoint completes later",
            ],
            correctIndex: 0,
            explain:
              "A checkpoint restores engine state, not the outside world. The replay issues the call again, so the receiver needs an idempotency key to make the repeat harmless.",
          },
        ],
        sources: [
          {
            label: "Apache Flink 2.3 documentation, Fault Tolerance via State Snapshots",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/fault_tolerance/",
            supports:
              "Exactly-once means every event affects Flink-managed state exactly once, barrier alignment is needed only for exactly-once, and end-to-end exactly-once needs replayable sources and transactional or idempotent sinks.",
          },
          {
            label: "Apache Kafka 4.4 documentation, Design",
            url: "https://kafka.apache.org/44/design/design/",
            supports:
              "The idempotent producer since 0.11.0.0, atomic transactions across partitions, read_committed returning only committed messages, and storing the consumer offset with its output for external systems.",
          },
        ],
      },
      {
        id: "stream-vs-batch",
        title: "When is a nightly job both simpler and more correct than a stream?",
        level: "intermediate",
        body: [
          "A stream processor is a service you run, where a batch job is a program that you run. That difference carries most of the cost. The service has state to restore, checkpoints to size, a watermark bound to retune when a source changes, and an on-call rotation attached, while the batch job starts, reads a bounded input, writes output and exits. Operational weight is the first thing to count, and it is rarely counted at all, because the design review only discusses throughput.",
          "Batch is also easier to get right, for a reason that comes from the earlier topics. A job over yesterday's complete partition has no watermark, because the input is bounded and its completeness is decided by a scheduler, not guessed by a heuristic. Late data becomes a question of when to run, and a correction is a rerun that overwrites the same output. Exactly-once collapses to idempotent overwrite of a partition, which is a pattern a team already understands.",
          "Reprocessing is where streaming hurts most in practice. A bug fix has to be applied to history, and the history is whatever the log still retains. Beyond that window the input is gone. Within it, a stateful job must be restarted from a savepoint, which Flink's documentation describes as the manual snapshot for upgrades, redeploys and rescaling, and state that depended on the buggy logic is wrong in ways a restart does not repair. A backfill through a live pipeline competes with current traffic, while a batch backfill is just more of the same job.",
          "None of this makes streaming wrong. It is the right answer when a result loses its value with age, as in fraud decisions, alerting or a user waiting on a counter, and the cost of staleness is greater than the cost of running the service. The honest test is the question to ask the consumer of the output: what breaks if this is an hour late? If the answer is nothing, the stream is paying operational cost for a latency nobody uses, and the way this breaks in production is a team maintaining checkpoints for a report that is read on Monday mornings.",
        ],
        why:
          "Streaming is often chosen because it sounds like the more advanced option. A scheduled batch job with a clear partition boundary is simpler to run, to correct and to explain, and a micro-batch every few minutes closes most of the latency gap before anyone needs watermarks.",
        inPractice:
          "Flink's documentation describes savepoints as manually triggered snapshots for operational tasks such as upgrades, redeploys and rescaling, and notes that checkpoints are kept only as the n most recent unless externalized. A batch rerun needs neither concept.",
        check: {
          prompt: "Which question best decides between a stream and a scheduled batch job?",
          options: [
            "What breaks if the result arrives an hour later than now",
            "Which engine has the highest peak records per second",
            "Whether the source system already publishes to a log",
            "Whether the team has used a stream engine previously",
          ],
          correctIndex: 0,
          explain:
            "Streaming earns its operational cost only when staleness costs more than running the service. If nothing breaks when the result is late, a batch job gives the same value with less machinery.",
        },
        checks: [
          {
            prompt: "Why is correcting a wrong result usually easier in batch?",
            options: [
              "A rerun over a bounded partition overwrites the same output",
              "Batch jobs never read data that was late in arriving",
              "Batch engines keep every result in a permanent undo log",
              "Batch input is always smaller than the stream equivalent",
            ],
            correctIndex: 0,
            explain:
              "A bounded input has a defined end, so the job is rerun with the fix and replaces the partition. A stream must restore state and replay within retention, and live state may already be wrong.",
          },
        ],
        sources: [
          {
            label: "Apache Flink 2.3 documentation, Fault Tolerance via State Snapshots",
            url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/fault_tolerance/",
            supports:
              "A savepoint is a manually triggered snapshot for operational tasks such as upgrades, redeploys and rescaling, and by default Flink keeps only the n most recent checkpoints while a job runs.",
          },
          {
            label: "Akidau et al., The Dataflow model (VLDB 2015)",
            url: "https://research.google/pubs/the-dataflow-model-a-practical-approach-to-balancing-correctness-latency-and-cost-in-massive-scale-unbounded-out-of-order-data-processing/",
            supports:
              "The authors state that unbounded data cannot be assumed complete, that late data will arrive and results may need retraction, which is the correctness burden a bounded batch input does not carry.",
          },
        ],
      },
    ],
  },
  {
    id: "data-modelling",
    title: "Schemas you will not regret in two years",
    summary:
      "The modelling decisions that are cheap on day one and ruinous to reverse: keys, time, deletion, evolution, duplication and constraints, with the engine each behaviour belongs to and the legal limit on keeping data.",
    track: "foundations",
    topics: [
      {
        id: "dm-identity",
        title: "Why is the primary key the decision you can least take back?",
        level: "intermediate",
        body: [
          "A primary key is copied everywhere. Every foreign key in every other table holds it, every URL and event in a log carries it, other teams export it into their own systems, and in MySQL's InnoDB engine every secondary index entry stores it as well. Changing a key's type or value later means rewriting all of those places at the same moment, which is why it is chosen once and lived with. The way this breaks in production is a key that seemed obviously fine, an email address or a SKU, turning out to be mutable or reusable after a hundred million rows reference it.",
          "That is the argument against natural keys as primary keys. An email, an ISBN or a national identifier means something, and meanings change: people change addresses, publishers reissue identifiers, registries correct mistakes. A surrogate key means nothing, so nothing in the world can invalidate it. The natural identifier still belongs in the schema as a UNIQUE constraint, which keeps the integrity and drops the coupling. A cascading update across every referencing table inside one transaction is the bill for getting this the other way round.",
          "Between auto-increment integers and UUIDs the trade is compactness against coordination. A bigint from a sequence is eight bytes, ordered, and cheap in every index, but it needs a central allocator, it is awkward to merge across databases or shards, and it discloses volume and ordering to anyone who can see two ids. A UUID can be minted by any client with no round trip and merges trivially, at sixteen bytes. In InnoDB the cost compounds: the documentation says the clustered index is typically the primary key and that each secondary index record contains the primary key columns, so a long key makes every secondary index larger.",
          "The deeper cost of random keys is locality. RFC 9562 says version 4 UUIDs have poor database-index locality and force inserts to land at random positions. In a B-tree that means each insert touches an arbitrary leaf page, the index's whole working set must stay in memory to avoid a read per write, and pages split all over the tree rather than only at its right edge. Time-ordered values append near the end instead, which is the same pattern an auto-increment gives and the reason the RFC says time-ordered monotonic UUIDs benefit from greater index locality.",
          "The version numbers matter, so here they are as RFC 9562 (May 2024, obsoleting RFC 4122) defines them. Version 1 is Gregorian time-based, 2 is reserved for DCE Security, 3 and 5 are name-based (MD5, SHA-1), 4 is random, 6 is a reordered version 1, 7 is Unix-epoch time-based and 8 is custom. Only 6 and 7 are designed to sort as raw bytes, and the RFC says to prefer 7 over 1 and 6. Version 7 leads with a 48-bit millisecond timestamp, which fixes insert locality. It does not hide the creation time, and ordering inside one millisecond holds only if the implementation adds a counter, which the RFC makes optional.",
        ],
        why: "Teams discover the key was wrong when a migration would need to touch every table that references it, which is the most expensive migration a schema can require. Choosing a meaningless, compact, insert-friendly key up front costs nothing, and choosing a meaningful or random one costs years.",
        inPractice:
          "PostgreSQL 18, released on 2025-09-25, added uuidv7() and the explicit alias uuidv4(); gen_random_uuid() has always produced version 4. RFC 9562 also says UUIDs SHOULD be stored as the underlying 128-bit binary value, so a uuid column rather than a 36-character string halves the key size before any index is built.",
        diagram: {
          caption: "A random key scatters inserts across the index; a time-ordered one appends",
          columns: [
            [{ id: "ins", label: "New row", sub: "needs a primary key", kind: "client" }],
            [
              { id: "v4", label: "UUID version 4", sub: "random, no order", kind: "service", alternative: true },
              { id: "v7", label: "UUID version 7", sub: "millisecond time first", kind: "service" },
              { id: "seq", label: "Sequence bigint", sub: "ordered, eight bytes", kind: "service" },
            ],
            [
              { id: "scatter", label: "Random leaf page", sub: "splits all over the tree", kind: "data", alternative: true },
              { id: "tail", label: "Right edge of index", sub: "hot pages stay cached", kind: "data" },
            ],
          ],
          edges: [
            { from: "ins", to: "v4", label: "no coordination" },
            { from: "ins", to: "v7", label: "no coordination" },
            { from: "ins", to: "seq", label: "central allocator" },
            { from: "v4", to: "scatter", label: "poor locality" },
            { from: "v7", to: "tail", label: "append pattern" },
            { from: "seq", to: "tail", label: "append pattern" },
          ],
        },
        check: {
          prompt: "A table keyed by random version 4 UUIDs on InnoDB slows down as it grows past memory. Which change addresses the cause?",
          options: [
            "Generate time-ordered version 7 keys so inserts append near the end of the index",
            "Store the same random keys as 36-character strings so comparisons are cheaper",
            "Move to version 5 name-based keys so each entity always maps to the same id",
            "Keep random keys and enlarge the buffer pool until the whole index stays hot",
          ],
          correctIndex: 0,
          explain: "The cost is insert locality: random keys land on arbitrary leaf pages. A time-ordered key restores the append pattern. Strings are larger, version 5 is still hash-distributed, and a bigger cache only postpones the problem.",
        },
        checks: [
          {
            prompt: "Which UUID versions does RFC 9562 design to sort correctly as raw bytes?",
            options: [
              "Versions 6 and 7, the reordered Gregorian and Unix-epoch forms",
              "Versions 1 and 6, the original and reordered Gregorian forms",
              "Versions 3 and 5, since a name hash is stable and repeatable",
              "Versions 4 and 8, since random and custom layouts are unbiased",
            ],
            correctIndex: 0,
            explain: "RFC 9562 says versions 6 and 7 are designed to sort as opaque raw bytes. Version 1 is time-based but its fields are not in sortable order, 3 and 5 are hashes, and 4 and 8 carry no timestamp ordering.",
          },
          {
            prompt: "Why keep an email address as a UNIQUE constraint rather than as the primary key?",
            options: [
              "Addresses change, and a changed key must be rewritten in every referencing table",
              "Addresses are too long to be indexed by a B-tree in any relational engine",
              "A primary key cannot be declared on a column that holds text values at all",
              "A unique constraint is the only way to stop two rows sharing one address",
            ],
            correctIndex: 0,
            explain: "A changing natural key forces a cascade across every table that references it. Text keys index fine, primary keys may be text, and a unique constraint on a surrogate-keyed table enforces uniqueness just as well.",
          },
        ],
        sources: [
          {
            label: "RFC 9562: Universally Unique IDentifiers (UUIDs)",
            url: "https://www.rfc-editor.org/rfc/rfc9562.html",
            supports: "The definition of versions 1 to 8, that 6 and 7 sort as raw bytes, that version 4 has poor index locality, the SHOULD for version 7, and storage as 128-bit binary.",
          },
          {
            label: "PostgreSQL 18 release notes",
            url: "https://www.postgresql.org/docs/18/release-18.html",
            supports: "That uuidv7() and the uuidv4() alias were added in PostgreSQL 18, released 2025-09-25.",
          },
          {
            label: "MySQL 8.4: Clustered and Secondary Indexes",
            url: "https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html",
            supports: "That InnoDB's clustered index is typically the primary key and that secondary index records contain the primary key columns, so a long key enlarges them.",
          },
        ],
      },
      {
        id: "dm-temporal",
        title: "When did it happen, and when did the database find out?",
        level: "advanced",
        body: [
          "Two different times hide inside most timestamp columns. One is when something was true in the world, and the other is when the system learned it. A parcel is scanned on Tuesday by a warehouse handset that syncs on Thursday; a salary rise takes effect on the first of the month and is entered by HR on the fifteenth. A single created_at column records whichever one the author had in mind, and readers assume the other. Reports then disagree with each other by exactly the length of the delay, which is the signature of this bug.",
          "Martin Fowler's treatment of bitemporal history names the two axes actual history and record history, and credits the older terms valid time and transaction time to Richard Snodgrass, whose terminology reached the SQL:2011 standard. His example is a salary. Payroll runs on 25 February at 6000. On 15 March HR reports a raise to 6500 effective 15 February, and on 5 April corrects it to 6400. Actual history for 25 February is revised each time, but record history is append only: nobody rewrites what was believed on 25 February.",
          "What bitemporal modelling buys is the ability to ask what was true on one date as known on another, so a report can be reproduced exactly as it was issued, a retroactive correction can be applied without destroying the evidence, and an audit can show when a figure changed. It costs a second pair of columns, queries that carry two date predicates, and uniqueness rules that become non-overlap rules over ranges. It is worth paying on prices, contracts, rates and payroll, and not worth paying on a table of user preferences.",
          "Separately there is the question of what kind of time is being stored. A timestamp with time zone in PostgreSQL is stored internally as UTC, and the documentation states that the originally stated or assumed time zone is not retained and cannot be retrieved later. That is exactly right for events that already happened: a payment, a log line, a sign-in. It is wrong for an intention, such as nine o'clock on Tuesday at a dentist in Amman, because that is a local wall-clock reading in a place, and the instant it corresponds to depends on rules that can change.",
          "The way this breaks in production is a future appointment that moves. The booking is converted to UTC when it is made, a government then changes its rules, and the stored instant now maps to a different local time. The tz database records such changes on short notice: release 2022e had Jordan and Syria abandon daylight saving for permanent +03 about two weeks before the fall-back they had been expected to make, and in 2023 a Lebanon change in release 2023b was reverted five days later in 2023c. A stored UTC instant cannot survive that, because the conversion happened before the rule did.",
          "The remedy is to store what was actually meant: the local date and time without a zone, plus the IANA zone name such as Asia/Amman, and derive the instant when it is needed or in a column recomputed when the tz data updates. A bare offset is not enough, because an offset is a fact about one moment and not a rule. Two details remain. PostgreSQL's timestamp without time zone silently ignores any zone designation in its input, which suits wall-clock storage but discards a stray offset without complaint. And the repeated hour at a fall-back, with its missing counterpart in spring, needs an explicit choice of which occurrence was meant.",
        ],
        why: "Time bugs are discovered by customers, not tests, because the test clock never has a government change its mind. Deciding per column whether it records an instant that happened or a local intention, and whether corrections to the past must stay visible, is far cheaper than reconstructing it from backups.",
        inPractice:
          "The IANA tz database ships dated releases whose NEWS file lists each rule change, so a service holding future local times can subscribe to those releases and recompute stored instants for the affected zones. Operating systems and language runtimes carry their own copies, so a rule change reaches different hosts on different days.",
        diagram: {
          caption: "Past events store an instant; future intentions store a local reading and a zone",
          columns: [
            [{ id: "past", label: "Payment captured", sub: "already happened", kind: "client" },
             { id: "future", label: "Booked appointment", sub: "a local intention", kind: "client" }],
            [{ id: "utc", label: "UTC instant", sub: "timestamptz, safe for the past", kind: "data" },
             { id: "wall", label: "Wall time + zone", sub: "local reading and IANA name", kind: "data" }],
            [{ id: "fixed", label: "UTC at booking", sub: "moves if the rules change", kind: "external", alternative: true },
             { id: "derive", label: "Derived on demand", sub: "recomputed on tz update", kind: "service" }],
          ],
          edges: [
            { from: "past", to: "utc", label: "store as is" },
            { from: "future", to: "wall", label: "store as meant" },
            { from: "future", to: "fixed", label: "the common mistake" },
            { from: "wall", to: "derive", label: "resolve late" },
          ],
        },
        check: {
          prompt: "A clinic stores future appointments as UTC instants. A government abolishes daylight saving two weeks before the change. What goes wrong?",
          options: [
            "Appointments booked before the change shift by an hour against local clocks",
            "Appointments booked before the change are rejected as invalid on the next read",
            "Appointments booked after the change shift by an hour against local clocks",
            "Appointments booked before the change keep correct local times automatically",
          ],
          correctIndex: 0,
          explain: "The UTC instant was fixed using the old rule, so under the new rule it maps to a different local time. Bookings made after the change used the new rule and are unaffected.",
        },
        checks: [
          {
            prompt: "What does record history, in Fowler's bitemporal terms, track?",
            options: [
              "When the system learned each fact, appended and never rewritten",
              "When each fact was true in the world, revised as corrections arrive",
              "Which user account performed each change, for the audit trail only",
              "The last value written, held in a single always-current column",
            ],
            correctIndex: 0,
            explain: "Record history is the knowledge axis (Snodgrass's transaction time) and is append only. The world axis is actual history, which can be revised. Neither is the author or the latest value.",
          },
        ],
        sources: [
          {
            label: "Martin Fowler: Bitemporal History",
            url: "https://martinfowler.com/articles/bitemporal-history.html",
            supports: "The actual history and record history axes, the salary correction example, and the attribution of valid and transaction time to Richard Snodgrass and SQL:2011.",
          },
          {
            label: "PostgreSQL: Date/Time Types",
            url: "https://www.postgresql.org/docs/current/datatype-datetime.html",
            supports: "That timestamp with time zone is stored as UTC with the original zone not retained, and that timestamp without time zone silently ignores a zone designation.",
          },
          {
            label: "IANA tz database NEWS",
            url: "https://raw.githubusercontent.com/eggert/tz/main/NEWS",
            supports: "The release 2022e entry for Jordan and Syria moving to permanent +03 and the 2023b and 2023c Lebanon change and reversion.",
          },
        ],
      },
      {
        id: "dm-soft-delete",
        title: "Is a deleted flag ever really a delete?",
        level: "intermediate",
        body: [
          "A deleted_at column looks like the cautious choice, since nothing is lost and anything can be restored, and its cost is spread so thinly that it is paid without anyone deciding to. Every query against the table must now remember to filter, including the new report, the raw SQL in a script, and the join written by someone who did not know the column existed. The way this breaks in production is a ghost: a customer who closed their account still counted in a dashboard because one query predates the convention.",
          "The flag also quietly breaks the constraints that were supposed to keep the table honest. A unique email address now collides with the deleted row, so a person who leaves and returns cannot sign up again; the usual repair is a partial unique index, and PostgreSQL's documentation notes that a uniqueness rule covering only some rows cannot be written as a unique constraint. Foreign keys still see the deleted parent, so children keep pointing at it, and ON DELETE CASCADE never fires because no row was deleted. Indexes grow with rows nobody reads.",
          "The alternative is to move the row. In one transaction the row is deleted from the live table and inserted into an archive table with a deletion timestamp and reason, so every constraint on the live table stays true by construction and no query needs a filter. The archive can carry its own retention, its own access rules and a purge schedule. The cost is real: history reads span two tables, and the archive schema must follow the live one through every change, which is a drift risk of its own.",
          "Then comes the obligation that makes this hard. Article 17 of the GDPR gives a data subject the right to erasure of personal data without undue delay where listed grounds apply, such as the data no longer being necessary for its purpose, and Article 12(3) sets a response time of one month, extendable by two. Article 17(3) lists exceptions, including a legal obligation and legal claims. A deleted flag erases nothing, so it does not satisfy a request, and neither does deleting the row while copies persist in replicas, search indexes and logs. Whether an exception applies to a record is a question for counsel, not the schema.",
        ],
        why: "Soft deletion is chosen to protect against mistakes and then collides with a legal duty to destroy. Keeping personal data in its own tables, keyed by a pseudonymous id, makes erasure a deletion there while retained business facts stay; teams that skip this find the data spread over systems nobody inventoried.",
        inPractice:
          "In PostgreSQL a partial unique index such as one on lower(email) with a WHERE deleted_at IS NULL predicate restores the intended uniqueness for live rows. Referencing columns are not indexed automatically either, so deleting from a large parent table without an index on the child's foreign key scans the child, which the documentation warns about.",
        check: {
          prompt: "A user table keeps a deleted_at column and has a unique constraint on email. What breaks first?",
          options: [
            "A returning person cannot register again, because the old deleted row still holds the email",
            "Every query that reads the table fails, because deleted rows cannot be indexed at all",
            "Foreign keys to the table stop working, because deleted rows are removed from the index",
            "Cascading deletes run twice, because the flag and the row are both removed together",
          ],
          correctIndex: 0,
          explain: "The deleted row still occupies the unique index entry. Queries and foreign keys continue to work, and cascades never fire at all because no row is actually deleted.",
        },
        checks: [
          {
            prompt: "Why does setting a deleted flag not satisfy a GDPR erasure request?",
            options: [
              "The personal data remains stored and readable, so nothing has been erased",
              "The regulation forbids the use of any flag column on personal data tables",
              "Flags are erased automatically after one month, which is too slow to comply",
              "Erasure applies only to rows in archive tables, never to the live ones",
            ],
            correctIndex: 0,
            explain: "Erasure means the data is actually removed. A flag leaves every value in place. The regulation does not forbid flags, no automatic expiry exists, and live tables are not exempt.",
          },
        ],
        sources: [
          {
            label: "GDPR Article 17: Right to erasure",
            url: "https://gdpr-info.eu/art-17-gdpr/",
            supports: "The right to erasure without undue delay on listed grounds, and the Article 17(3) exceptions including legal obligation and legal claims.",
          },
          {
            label: "GDPR Article 12: Transparent information and modalities",
            url: "https://gdpr-info.eu/art-12-gdpr/",
            supports: "That Article 12(3) requires a response within one month of receipt, extendable by two further months where necessary.",
          },
          {
            label: "PostgreSQL: Constraints",
            url: "https://www.postgresql.org/docs/current/ddl-constraints.html",
            supports: "That a uniqueness rule covering only some rows needs a partial unique index, and that referencing columns of a foreign key are not indexed automatically.",
          },
        ],
      },
      {
        id: "dm-evolution",
        title: "Is a schema change an event or a period of overlap?",
        level: "advanced",
        body: [
          "A schema change is usually described as a migration, a thing that happens at a moment, and that framing is what causes outages. In a system that deploys without downtime there is no moment. A rolling deploy runs two application versions at once, a rollback brings back a version that was thought gone, workers and cron jobs lag behind the web tier, and mobile clients live for months. The schema is an interface between all of those versions, and the design property to aim for is that every state it passes through is readable and writable by the versions on either side.",
          "Seen that way, a change is a sequence of compatible states. Add the new column as nullable, which the old version ignores. Deploy a version that writes both old and new. Backfill history into the new column. Deploy a version that reads the new column and falls back to the old one. Stop writing the old column. Drop it last. The operational mechanics, locks and batching, are a separate matter; the point here is that each arrow in that sequence is a deploy, and each state must tolerate its neighbours.",
          "The useful question at every step is what it can be rolled back from. Adding a nullable column rolls back by dropping it, with nothing lost. Dual writing rolls back by redeploying the old version, leaving a partly filled column to ignore. A backfill that is idempotent can be rerun. Switching reads rolls back cheaply, but only because both columns are still being written, which is the entire reason dual writing continues until confidence exists. Once writes to the old column stop, it goes stale and rollback means rebuilding it. Dropping it is the one step with no way back except a backup.",
          "The way this breaks in production is a column dropped while an old version is still deployed. The statement runs at the end of a release, the rollout is still replacing instances, and the old ones error on every query that names the column; or the release is rolled back for an unrelated defect and the restored version expects a column that no longer exists. PostgreSQL's DROP COLUMN does not physically remove the data, it makes the column invisible to SQL, so the failure is immediate while the recovery is not. The safe rule is that nothing is dropped until the last version that references it is undeployed and cannot return.",
          "Consumers other than the application count as versions too. A reporting job reading the table directly, a replica feeding an analytics warehouse, a queue holding messages written last week, a cached JSON blob: each is a reader pinned to some past shape. Dropping a column breaks the ones that name it, and adding NOT NULL breaks any writer that does not yet supply it. Constraints therefore tighten last and loosen first. PostgreSQL helps here: ADD CONSTRAINT with NOT VALID commits without scanning the table, and VALIDATE CONSTRAINT then takes only a SHARE UPDATE EXCLUSIVE lock.",
          "Persisted data outlives code, so every shape ever written must remain readable. That argues for tolerant readers and strict writers: ignore unknown fields, treat a missing field as a defined default, and never reuse a column or field name for a different meaning. Reusing a name looks like tidiness and is the one change that cannot be made compatible, because old and new data become indistinguishable. A rename is never in place; it is a new name, a migration of values and a retirement of the old name.",
          "The consequence for design is that the cheapest evolution is the one avoided. Columns that mean one thing, enumerations stored as small tables or checked values that can be extended, nullable where absence is real, and no clever overloaded fields all keep later changes to a single step. The price of the alternative is visible in any long-lived codebase: a rename that takes three releases and a column called status2. The price of care is a slower first design, and it is smaller.",
        ],
        why: "Teams treat the schema as private to one codebase and discover otherwise at the first rollback. Reasoning about the overlap period rather than the end state is what turns a late-night incident into a boring release.",
        inPractice:
          "PostgreSQL 19's ALTER TABLE documentation states that adding a column with a non-volatile default stores it in the table's metadata and is very fast, while a volatile default or an identity column rewrites the table. Which operations are cheap is therefore engine and version specific, and belongs in the plan before the sequence of states is written.",
        diagram: {
          caption: "Each state is safe for the versions either side; only the last step is one-way",
          columns: [
            [{ id: "add", label: "Add nullable", sub: "old code ignores it", kind: "data" }],
            [{ id: "dual", label: "Write both", sub: "old and new stay equal", kind: "service" }],
            [{ id: "switch", label: "Read the new one", sub: "fall back to the old", kind: "service" }],
            [{ id: "stop", label: "Stop writing old", sub: "old column goes stale", kind: "data" },
             { id: "drop", label: "Drop the old", sub: "no way back but a backup", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "add", to: "dual", label: "rollback: drop it" },
            { from: "dual", to: "switch", label: "rollback: redeploy" },
            { from: "switch", to: "stop", label: "rollback: rebuild" },
            { from: "stop", to: "drop", label: "only when none remain" },
          ],
        },
        check: {
          prompt: "Why does a rolled-back application release make an already dropped column a production incident?",
          options: [
            "The restored version still names the column, and its queries now fail",
            "Dropping a column deletes the matching index entries on every replica",
            "The database refuses connections from any version older than the schema",
            "Rolling back always replays the last migration in reverse automatically",
          ],
          correctIndex: 0,
          explain: "Old code still references the column, so its queries error. The database does not check application versions, and no migration is replayed on rollback.",
        },
        checks: [
          {
            prompt: "Which step in the expand-and-contract sequence has no rollback other than a backup?",
            options: [
              "Dropping the old column, once the data has been made invisible",
              "Adding the new nullable column, once the old code has ignored it",
              "Backfilling the new column, once the job has finished running",
              "Switching reads to the new column, once writes still go to both",
            ],
            correctIndex: 0,
            explain: "A drop removes the old data from SQL's view. Adding a column, an idempotent backfill and a read switch with dual writes can each be undone cheaply.",
          },
        ],
        sources: [
          {
            label: "PostgreSQL: ALTER TABLE",
            url: "https://www.postgresql.org/docs/current/sql-altertable.html",
            supports: "That DROP COLUMN makes a column invisible rather than removing it, that a non-volatile ADD COLUMN default is metadata only, and that NOT VALID then VALIDATE CONSTRAINT takes only a SHARE UPDATE EXCLUSIVE lock.",
          },
        ],
      },
      {
        id: "dm-denormalise",
        title: "Who is the authority when two copies of a fact disagree?",
        level: "advanced",
        body: [
          "Duplicating data is correct when reads vastly outnumber writes and the value is expensive to compute or to join: an order total, a follower count, a search document, a leaderboard. The copy turns a multi-table aggregate into a single-row read. What it costs is easy to underestimate. One change to the source fans out into writes to every copy, so write amplification grows with the number of copies. A second write path now exists, with its own failure modes. And a reconciliation job is owed, because copies diverge, quietly and eventually, and someone must notice.",
          "The moment the two copies disagree is the moment the design is tested, because the first question is which one is right. Anything that cannot answer that instantly has made the copy quietly authoritative. The way this breaks in production is a support agent correcting the displayed total to settle a complaint, the screens everywhere now showing the edited value, the source still holding the old one, and the next refresh either undoing the fix or, worse, being rebuilt in the other direction. The argument here is to make the derived copy obviously derived, in its name, its placement and its permissions.",
          "In practice that means a column or table named for what it is, such as order_total_cached or a read_ schema; a computed_at timestamp and a record of what it was derived from; a single writer, the projector, enforced by revoking write privileges from everything else; and a rule that the copy never feeds a decision that changes the source. The test of whether it is genuinely derived is whether it can be dropped and rebuilt from the source alone. If it cannot, it is a second source of truth, and the reconciliation job should compare it with the source and alert on the rate of mismatch rather than repair silently.",
        ],
        why: "Duplication fails by accumulation: each copy is defensible alone, and together they leave a system where nobody can say which number is right. Marking the derived ones is cheap and is what makes the eventual disagreement a diagnosable event rather than an argument.",
        inPractice:
          "Where the database offers a materialised view, the refresh path is maintained by the engine rather than by a trigger written once. A nightly comparison query that recomputes a sample of cached totals from source rows and exports the mismatch count as a metric is a small job that turns silent drift into a graph.",
        diagram: {
          caption: "One writer to the copy, and a check that can rebuild it from the source",
          columns: [
            [{ id: "src", label: "Source tables", sub: "the only authority", kind: "data" }],
            [{ id: "proj", label: "Projector", sub: "sole writer of the copy", kind: "service" },
             { id: "edit", label: "Manual edit", sub: "makes the copy authoritative", kind: "external", alternative: true }],
            [{ id: "copy", label: "Derived copy", sub: "named, stamped, rebuildable", kind: "data" },
             { id: "rec", label: "Reconciler", sub: "recompute, diff, alert", kind: "service" }],
          ],
          edges: [
            { from: "src", to: "proj", label: "changes", async: true },
            { from: "proj", to: "copy", label: "writes" },
            { from: "edit", to: "copy", label: "never allowed" },
            { from: "rec", to: "src", label: "recompute" },
            { from: "rec", to: "copy", label: "compare" },
          ],
        },
        check: {
          prompt: "A cached order total disagrees with the sum of its line items. What makes the correct response obvious?",
          options: [
            "The cache is named and permissioned as derived, so the line items win",
            "The cache holds the newer timestamp, so it is assumed to be correct",
            "The cache is read by more screens, so it is treated as authoritative",
            "The cache was written last, so the sum is recomputed from the cache",
          ],
          correctIndex: 0,
          explain: "A copy that is plainly derived has a known authority, the source. Recency, popularity and write order say nothing about which value is right.",
        },
        checks: [
          {
            prompt: "Which test shows that a duplicated column is genuinely derived?",
            options: [
              "It can be dropped and rebuilt from the source tables alone",
              "It has been correct on every read for the last whole year",
              "It is updated inside the same transaction as its source row",
              "It is stored on faster disks than the source tables are",
            ],
            correctIndex: 0,
            explain: "Rebuildability proves that nothing is held only in the copy. A good track record, transactional updates and fast storage all fit a copy that has quietly become authoritative.",
          },
        ],
      },
      {
        id: "dm-constraints",
        title: "Why not enforce every rule in application code?",
        level: "intermediate",
        body: [
          "A constraint is the cheapest correctness mechanism available because it is declared once and enforced against every writer: the web service, the batch import, the migration script, another team's service and the engineer with a database console at two in the morning. Validation in application code covers only the code paths that call it. The rule that an order must have a customer, or that a quantity is positive, is a property of the data, and a property of the data belongs where all writers meet, which is the database.",
          "Concurrency is where application checks fail outright. The usual pattern is to select whether an email exists, find none, and insert. Under PostgreSQL's default isolation level, Read Committed, two transactions can both see none and both insert. Only a unique constraint closes that window, because the index makes the second insert conflict with the first. The same shape recurs with a parent that is checked for existence and deleted concurrently. The way this breaks in production is a rare duplicate that no test reproduces and that appears under load.",
          "Application checks still have a job, which is early and friendly feedback, with the constraint as the backstop and its violation treated as an expected outcome to be reported properly. Engines differ in what they enforce, and it matters which. In PostgreSQL a CHECK is satisfied when its expression is true or null, and it cannot reference data other than the row being checked; unique constraints treat nulls as distinct unless NULLS NOT DISTINCT is given. In MySQL 8.4 a check expression cannot reference columns in other tables and subqueries are not permitted.",
          "Some rules involve more than one row, and ordinary constraints stop short. That no two bookings for a room overlap in time is not a uniqueness rule, since the intervals differ. PostgreSQL's exclusion constraint generalises uniqueness to any operator: EXCLUDE USING gist (room_id WITH =, during WITH &&) rejects a row if, compared with any existing row, the room is equal and the ranges overlap. It is backed by a GiST or SP-GiST index, and mixing a plain scalar like room_id with a range needs the btree_gist extension.",
          "What remains are invariants across tables with no single row to constrain, such as the total of line items matching an invoice, or at least one person remaining on call. Those need a transaction level that detects the conflict. PostgreSQL's Serializable isolation monitors for dependencies that no serial order could explain and fails one transaction with SQLSTATE 40001, and the documentation says applications using it must be prepared to retry. It also warns that unique violations can still surface between overlapping serializable transactions. A constraint when one exists, serializable when one cannot, and no pretence that checking first is enough.",
        ],
        why: "Rules enforced only in application code last until the second writer appears, and rules enforced by a check-then-write sequence last until the first concurrent request. Moving what can be declared into the schema makes the remaining application checks the exception, which is easier to review.",
        inPractice:
          "A room-booking table with the exclusion constraint above and a tstzrange column rejects a double booking from any client, including one that has never heard of the application. The failure is an ordinary constraint violation error to be caught and reported, not a corrupted calendar to be repaired later.",
        diagram: {
          caption: "Declare it where it can be; escalate only for what a constraint cannot express",
          columns: [
            [{ id: "rule", label: "A business rule", sub: "must hold for all writers", kind: "client" }],
            [{ id: "row", label: "One row", sub: "NOT NULL, CHECK", kind: "service" },
             { id: "set", label: "Rows of one table", sub: "UNIQUE, EXCLUDE", kind: "service" },
             { id: "multi", label: "Across tables", sub: "no constraint can say it", kind: "service" }],
            [{ id: "app", label: "Check then insert", sub: "races under concurrency", kind: "external", alternative: true },
             { id: "ser", label: "Serializable", sub: "retry on 40001", kind: "data" }],
          ],
          edges: [
            { from: "rule", to: "row", label: "declare it" },
            { from: "rule", to: "set", label: "declare it" },
            { from: "rule", to: "multi", label: "when it spans" },
            { from: "rule", to: "app", label: "the tempting way" },
            { from: "multi", to: "ser", label: "let the engine detect" },
          ],
        },
        check: {
          prompt: "Two requests check that an email is unused, both find it free, and both insert. Which mechanism closes that gap?",
          options: [
            "A unique constraint, because the index makes one insert conflict with the other",
            "A longer transaction, because the second select then sees the first insert",
            "A faster check query, because the window between select and insert shrinks",
            "A CHECK constraint, because it reads the other rows before every insert",
          ],
          correctIndex: 0,
          explain: "The unique index serialises conflicting inserts. A faster query only narrows the race, and under Read Committed a longer transaction does not make the second select see an uncommitted insert. A PostgreSQL CHECK cannot read other rows.",
        },
        checks: [
          {
            prompt: "What is PostgreSQL's exclusion constraint for?",
            options: [
              "Rejecting rows that conflict under an operator such as range overlap",
              "Excluding deleted rows from every index so that scans run faster",
              "Hiding sensitive columns from users who lack a particular privilege",
              "Excluding a table from the isolation level set for a transaction",
            ],
            correctIndex: 0,
            explain: "An exclusion constraint generalises uniqueness to any operator, such as equality on a room and overlap on a time range. It does not filter indexes, hide columns or alter isolation.",
          },
          {
            prompt: "What must an application do when it uses PostgreSQL Serializable isolation?",
            options: [
              "Retry a transaction that fails with SQLSTATE 40001 serialization failure",
              "Disable constraints on the table, since the isolation level checks them",
              "Hold an explicit table lock for the whole duration of each transaction",
              "Read every row twice in each transaction to detect interference itself",
            ],
            correctIndex: 0,
            explain: "Serializable can abort a transaction when no serial order explains the result, and the documentation requires the application to be ready to retry. It does not replace constraints, need table locks or need double reads.",
          },
        ],
        sources: [
          {
            label: "PostgreSQL: Constraints",
            url: "https://www.postgresql.org/docs/current/ddl-constraints.html",
            supports: "That CHECK is satisfied by true or null, cannot reference other rows, that unique constraints treat nulls as distinct by default, and the exclusion constraint definition.",
          },
          {
            label: "PostgreSQL: CREATE TABLE",
            url: "https://www.postgresql.org/docs/current/sql-createtable.html",
            supports: "That an exclusion constraint is implemented with an index, in practice GiST or SP-GiST, and that other types need the btree_gist extension.",
          },
          {
            label: "PostgreSQL: Transaction Isolation",
            url: "https://www.postgresql.org/docs/current/transaction-iso.html",
            supports: "That Read Committed is the default, that Serializable fails with SQLSTATE 40001 and must be retried, and that unique violations can still occur between overlapping serializable transactions.",
          },
          {
            label: "MySQL 8.4: CHECK Constraints",
            url: "https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html",
            supports: "That a check expression may not reference columns in other tables and that subqueries are not permitted.",
          },
        ],
      },
    ],
  },
  {
    id: "performance",
    title: "Performance work that survives contact with production",
    summary:
      "How to find where time goes without guessing: what each instrument can and cannot answer, how benchmarks lie, Amdahl's arithmetic, the USE method, queueing limits, and why a load test can pass and production still fail.",
    track: "practice",
    topics: [
      {
        id: "perf-measure-first",
        title: "Why is the code you suspect almost never the code that is slow?",
        level: "intermediate",
        body: [
          "Intuition about where time goes fails because the cost of code is dominated by things that are invisible when reading it: a lock held by something else, a cache miss, a serialisation step buried in a library call, a retry. Programmers read code as a sequence of operations of roughly equal weight, and the machine executes it as a sequence of wildly unequal ones. The result is a reliable pattern: the loop that looks expensive accounts for a sliver of the time, and the innocent log line or the allocation inside a helper accounts for a large share.",
          "Three instruments answer three different questions, and confusing them is where most wasted effort starts. A profiler samples one process and says which code the CPU spent its time in; it cannot say whether that time mattered to a user. A benchmark runs isolated code under controlled input and says which of two variants is faster in that setting; it cannot say whether the setting resembles production. A trace follows one request across components and says where that request's latency went; it cannot say what the fleet's CPU is doing in aggregate. Flame graphs, which Brendan Gregg released in December 2011, are a way of reading profiler output: the x axis is the sampled stack population sorted alphabetically and is not the passage of time, and a wider frame was present in more of the sampled stacks.",
          "The failure mode has a name on Gregg's methodology page: the streetlight anti-method, which is to choose tools because they are familiar or were found on the internet, run them, and look for obvious issues. A team optimises the thing that was easy to measure. Function timers already exist in their own code, so their own code gets tuned. A benchmark already exists, so the benchmarked path improves. Time spent in the kernel, in the network, in a queue before the process, or waiting on a dependency has no timer attached, so it shows up as nothing, and nothing is never the suspect.",
          "The same page describes the random change anti-method: pick a tunable, change it, measure, keep it if the number improved, repeat. Without a model of why the number should move, run-to-run noise gets kept as improvement, and the configuration accumulates changes nobody can justify. The way this breaks in production is a quarter of effort that moves a benchmark and nothing a user can feel, followed by a belief that the system has been tuned.",
          "What survives contact with production is to state the question as a user-visible quantity first, such as the p99 of one endpoint under real load, and to measure that end to end. Then use the cheapest instrument that divides it into parts, change one thing, and re-measure the same quantity rather than a proxy for it. If the part that was optimised was not on the path that sets the number, the number does not move, and that outcome is information rather than a failure of the change.",
        ],
        why: "Optimising a part that is not on the critical path costs engineering time, adds complexity, and leaves the real cause untouched, usually with a confident message to stakeholders that the work is finished.",
        inPractice:
          "A CPU flame graph shows where on-CPU time went and nothing about time spent blocked, which Gregg handles with separate off-CPU flame graphs. A service whose requests mostly wait on a database can show a flat, boring CPU profile and still be slow, so the profile alone would send the team to the wrong place.",
        diagram: {
          caption: "Start from the number a user feels, pick the instrument by the question, and re-measure the same number",
          columns: [
            [
              { id: "q", label: "User-visible number", sub: "p99 of one endpoint", kind: "client" },
            ],
            [
              { id: "prof", label: "Profiler", sub: "Which code burns CPU", kind: "service" },
              { id: "trace", label: "Trace", sub: "Where one request waited", kind: "service" },
              { id: "bench", label: "Benchmark", sub: "Which variant wins alone", kind: "service" },
            ],
            [
              { id: "act", label: "Change one thing", sub: "Then re-measure the number", kind: "data" },
            ],
          ],
          edges: [
            { from: "q", to: "prof" },
            { from: "q", to: "trace" },
            { from: "q", to: "bench" },
            { from: "prof", to: "act" },
            { from: "trace", to: "act" },
            { from: "bench", to: "act", label: "only if it matches production" },
          ],
        },
        check: {
          prompt: "A team shaves a hot function from 20 ms to 5 ms in a benchmark, yet endpoint p99 does not move. What is the most likely explanation?",
          options: [
            "The benchmark used too many iterations to be accurate",
            "The function was not on the critical path of that p99",
            "The profiler should have used a higher sampling rate",
            "Percentiles cannot reflect changes to a single function",
          ],
          correctIndex: 1,
          explain: "A faster function only shortens the request if the request was waiting on it. A benchmark measures the function alone, so it cannot show that the path setting p99 runs somewhere else, such as a queue, a lock or a dependency.",
        },
        checks: [
          {
            prompt: "What does the x axis of a CPU flame graph show?",
            options: [
              "Elapsed time moving from left to right in the run",
              "Stack depth counted upward from the leftmost frame",
              "Latency of each request in the order received",
              "Stacks sorted alphabetically, with width as sample count",
            ],
            correctIndex: 3,
            explain: "Gregg's page says the x axis is the stack profile population sorted alphabetically and is not the passage of time. Width shows how often a frame was present in the sampled stacks, and depth is on the y axis.",
          },
          {
            prompt: "Which question can a distributed trace answer that a CPU profile cannot?",
            options: [
              "Which function uses the most CPU in one process",
              "Whether two implementations differ in isolation",
              "Where one slow request spent its time across services",
              "How many sampled stacks contain a given frame",
            ],
            correctIndex: 2,
            explain: "A trace follows one request across components, so it can attribute that request's latency to waits and hops. A profile samples a single process and has no view of time spent blocked elsewhere.",
          },
        ],
        sources: [
          {
            label: "Brendan Gregg, Performance Methodologies",
            url: "https://www.brendangregg.com/methodology.html",
            supports: "The definitions of the streetlight and random change anti-methods, presented as anti-methods included for comparison and not to follow.",
          },
          {
            label: "Brendan Gregg, Flame Graphs",
            url: "https://www.brendangregg.com/flamegraphs.html",
            supports: "That Gregg invented flame graphs, released in December 2011, and that the x axis is the sorted stack population rather than time while width shows how often a frame appeared in the stacks.",
          },
        ],
      },
      {
        id: "perf-benchmark-lies",
        title: "How does a benchmark report a number that is physically impossible?",
        level: "advanced",
        body: [
          "A microbenchmark times a program that the compiler is free to rewrite, and the compiler rewrites it in the direction that makes the timing look good. The first hazard is that the runtime is not in its steady state when timing starts. A managed runtime begins by interpreting code and compiles the hot paths later, so early iterations measure a different program from later ones, and the caches, branch predictors and page cache are cold as well. A figure that mixes cold and warm iterations describes neither, which is why serious harnesses run warm-up iterations first and report the measured ones separately.",
          "The second hazard is dead-code elimination. The JMH sample on it opens with the line that the downfall of many benchmarks is dead-code elimination, because compilers are smart enough to deduce that some computations are redundant and remove them completely, and if the eliminated part was the benchmarked code, the benchmark is broken. The sample compares a method that discards its result with one that returns it, so the harness consumes the value and the work must run, and it adds an empty baseline method to show the floor. The way this breaks in production is a library swap justified by a benchmark that timed an empty loop.",
          "The flip side is constant folding, which the JMH sample describes in the same terms: if the runtime can tell that the result is the same no matter what, it can compute it once and move the computation out of the measured loop. A benchmark that calls a function on a literal argument may be timing a load of a precomputed constant. The practical test is arithmetic. An operation reported at a fraction of a clock cycle did not run, and a result that does not change when the input size is doubled did not depend on the input.",
          "Hand-written loops make this worse. JMH's loop sample warns against the argument that a loop inside the benchmark is harmless, and notes that once the optimiser may merge iterations the loop is unrolled and pipelined and the measured operation is hoisted out of it. Separately, a harness has its own cost: a timer call can cost as much as the nanosecond-scale operation inside it, so the empty baseline matters, and the measured number is the difference between the benchmark and that floor rather than the raw reading.",
          "Cache effects make a benchmark honest about the wrong machine. An input small enough to sit in the CPU caches, a single key looked up repeatedly, or a branch pattern the predictor learns from ten rows measures a processor that production never sees, where the working set spills to memory and the access pattern is not repetitive. Benchmarks need production-shaped data: the size, the skew and the order in which keys arrive, or the result is correct for a different system.",
          "Then there is the summary. Latencies are not normally distributed. They are skewed, with a long right tail, and often multimodal, because hits and misses, garbage collection pauses and lock contention each add their own population. A mean and a standard deviation assume a symmetric shape and describe none of those. Report the distribution: a histogram or percentiles with the sample count, and run the comparison between two variants on the distributions rather than on two means that may differ by less than the noise. A load generator that waits for each response before sending the next request also stops generating load exactly when the system is slow, which flatters the tail.",
          "A single number is almost always the wrong output because it invites the reader to treat a distribution as a constant. The habit that catches most of these errors is a physical sanity check before believing any figure: does the time exceed what the hardware can do, does it scale with input as the algorithm says it should, and does it survive a different, production-shaped input. A result that fails any of those is a bug in the benchmark until shown otherwise.",
        ],
        why: "A flattering benchmark gets believed because it matches the hope behind it. The change ships, production shows no gain or a regression, and the investigation starts from a belief that the code was already proven faster.",
        inPractice:
          "JMH's dead-code sample sets measureWrong, which discards the result, beside measureRight, which returns it, and an empty baseline method for the floor. Running that trio once on a new machine is a quick way to see how much of a number was the compiler rather than the code.",
        check: {
          prompt: "A benchmark reports an operation taking far less than one clock cycle. What should be assumed first?",
          options: [
            "The processor ran the operation in parallel",
            "The timer resolution is too coarse to read",
            "The compiler removed the work being timed",
            "The garbage collector paused during measurement",
          ],
          correctIndex: 2,
          explain: "A result below what the hardware can do means the work did not happen. Dead-code elimination and constant folding are the usual causes, and the fix is to consume the result and keep the inputs from being compile-time constants.",
        },
        checks: [
          {
            prompt: "Why is a mean alone a poor summary of benchmark latencies?",
            options: [
              "The mean is always dominated by the fastest samples",
              "Latency distributions are skewed and often multimodal",
              "Means are undefined for data with a long right tail",
              "Sums of latencies cannot be divided by sample count",
            ],
            correctIndex: 1,
            explain: "Hits and misses, pauses and contention each create their own population, so the shape is skewed or multimodal. A mean describes none of them, and a histogram or percentiles show the shape that matters.",
          },
          {
            prompt: "In a JMH benchmark, what does returning the computed value from the method achieve?",
            options: [
              "It makes the timer exclude the time spent computing",
              "It disables just-in-time compilation for that method",
              "It stores the result so warm-up iterations are skipped",
              "It forces the computation to run rather than be removed",
            ],
            correctIndex: 3,
            explain: "The sample contrasts a method that discards its result, which the compiler may eliminate, with one that returns it so the harness consumes the value and the work has to happen.",
          },
        ],
        sources: [
          {
            label: "OpenJDK JMH sample 08, Dead Code",
            url: "https://raw.githubusercontent.com/openjdk/jmh/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java",
            supports: "That dead-code elimination removes redundant computation, that a benchmark discarding its result can be eliminated, and that returning the result and an empty baseline method are the remedy and the reference.",
          },
          {
            label: "OpenJDK JMH sample 10, Constant Fold",
            url: "https://raw.githubusercontent.com/openjdk/jmh/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_10_ConstantFold.java",
            supports: "That constant folding is the flip side of dead-code elimination and can move the computation outside the measured loop.",
          },
          {
            label: "OpenJDK JMH sample 11, Loops",
            url: "https://raw.githubusercontent.com/openjdk/jmh/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_11_Loops.java",
            supports: "That a loop inside a benchmark can be unrolled and pipelined with the measured operation hoisted out of it.",
          },
        ],
      },
      {
        id: "perf-amdahl",
        title: "Why does making the fast part ten times faster change almost nothing?",
        level: "intermediate",
        body: [
          "Speeding up part of a job speeds up the whole job only by the share of time that part held. The argument comes from Gene Amdahl's 1967 paper, Validity of the single processor approach to achieving large scale computing capabilities, presented at the AFIPS spring joint computer conference, and the arithmetic usually written from it is overall speedup equal to 1 divided by (1 minus p, plus p over s), where p is the fraction of time the improved part accounts for and s is how much faster it gets. Take a job with a three second step A and a one second step B. Making B five times faster gives a speedup of 1.25. Making A twice as fast gives 1.6. The smaller improvement to the larger part wins.",
          "Let s grow without bound and the formula settles at 1 divided by (1 minus p). If 95 per cent of the work scales perfectly, the ceiling is 20 times however many processors are added, and if half of it does, the ceiling is 2. The result assumes a fixed amount of work, which matters: if more processors are used to do a larger problem rather than the same one faster, the ceiling moves, and that is a different question from the one Amdahl's formula answers.",
          "The practical corollary is to find the serial fraction before buying parallelism. The serial part is often not a loop in the code but a shared resource: a lock that every worker takes, one primary database that every replica writes through, a single consumer on a queue, a connection pool of fixed size. These are invisible in the source as a performance property, because nothing in them looks slow. They show up as the fraction of wall time during which only one thing makes progress, and that fraction is what sets the ceiling.",
          "The way this breaks in production is the scaling exercise that stops paying. A team doubles the application replicas, throughput rises a little, and the next doubling does nothing, because every replica is now waiting on the same row lock or the same primary. Latency can even get worse, since more contenders queue behind the shared resource. The measurement that would have predicted it is the share of request time spent holding or waiting for that resource, taken before ordering any hardware, and it also has to be retaken after every fix, because removing one serial section promotes the next.",
        ],
        why: "Parallelism is the most expensive way to discover a serial bottleneck. The fraction that cannot be split is measurable in advance, and it decides whether the spend can pay back at all.",
        inPractice:
          "A sharded or partitioned database turns one serial section into several independent ones, which is why splitting a hot single primary often beats adding application servers. The same reading applies to a single-threaded event loop or a fixed-size pool: each is a serial section until it is divided.",
        diagram: {
          caption: "The serial part sets the ceiling because it does not shrink when replicas are added",
          columns: [
            [{ id: "work", label: "Request work", kind: "client" }],
            [
              { id: "par", label: "Parallel part", sub: "Scales with replicas", kind: "service" },
              { id: "ser", label: "Serial part", sub: "One lock or one primary", kind: "data" },
            ],
            [{ id: "ceil", label: "Speedup ceiling", sub: "1 over the serial share", kind: "external" }],
          ],
          edges: [
            { from: "work", to: "par" },
            { from: "work", to: "ser" },
            { from: "par", to: "ceil", label: "shrinks" },
            { from: "ser", to: "ceil", label: "does not shrink" },
          ],
        },
        check: {
          prompt: "Half of a request's time is in step A. Making A ten times faster gives roughly what overall speedup?",
          options: [
            "About 10 times, since the changed step runs faster",
            "About 5 times, halfway between old and new speeds",
            "About 2.5 times, from splitting the gain evenly",
            "About 1.8 times, because the other half is unchanged",
          ],
          correctIndex: 3,
          explain: "The new time is 0.5 plus 0.05, which is 0.55 of the old time, a speedup of about 1.82. The unchanged half caps the result below 2 however fast A becomes.",
        },
        checks: [
          {
            prompt: "With 5 per cent of the work serial, what is the Amdahl ceiling on speedup for a fixed workload?",
            options: [
              "5 times, since the serial share is five per cent",
              "100 times, once processors reach one hundred",
              "20 times, however many processors are added",
              "95 times, matching the parallel fraction exactly",
            ],
            correctIndex: 2,
            explain: "The limit is 1 divided by the serial fraction, so 1 divided by 0.05 is 20. More processors approach that figure but never pass it for a fixed amount of work.",
          },
          {
            prompt: "Doubling replicas barely lifts throughput. Which finding best fits an Amdahl explanation?",
            options: [
              "Every replica waits on one lock or single primary",
              "The replicas run different versions of the code",
              "The load balancer favours the newest replica",
              "The replicas are idle because traffic is too low",
            ],
            correctIndex: 0,
            explain: "A shared lock or single primary is a serial fraction that does not shrink with replicas, so it fixes the ceiling. Version skew, balancer bias and low traffic are different problems.",
          },
        ],
        sources: [
          {
            label: "Amdahl's law (Wikipedia, citing Amdahl 1967, AFIPS Spring Joint Computer Conference)",
            url: "https://en.wikipedia.org/wiki/Amdahl%27s_law",
            supports: "The 1967 citation for Amdahl, the speedup formula, the limit of 1 over (1 minus p), and the two-step example giving 1.25 and 1.6.",
          },
        ],
      },
      {
        id: "perf-use-method",
        title: "What replaces guessing when a system is slow and nobody knows why?",
        level: "advanced",
        body: [
          "The USE method replaces the question of which theory to test with a finite checklist. Brendan Gregg states it as: for every resource, check utilisation, saturation and errors. He says he developed it to teach others to solve common performance issues quickly, and that it is meant for early in an investigation to find systemic bottlenecks. The mechanism is that the cost of the search is bounded by the number of resources rather than the number of ideas anyone has, so the first pass is exhaustive where intuition is selective.",
          "The terms are defined narrowly on his page. A resource is any physical server functional component, such as CPUs, disks and busses. Utilisation is the average time the resource was busy servicing work. Saturation is the degree to which the resource has extra work it cannot service, often queued. Errors are the count of error events. Step one is to write the resource list, which for a generic server runs through CPUs, memory, network interfaces, storage devices, controllers and interconnects, and a functional block diagram of the machine also works as the list.",
          "Saturation is the signal that matters most because it is what a request experiences. Utilisation is an average over an interval, and Gregg's page notes that 70 per cent can hide short bursts of 100 per cent; his example is five-minute averages at or below 80 per cent while CPUs were at 100 per cent for seconds at a time. Saturation, measured as queue length or time spent waiting in the queue, shows the work that was actually held back, and the page says that any degree of it can be a problem.",
          "It is also the least often instrumented. Utilisation arrives free, since CPU percentage is on every dashboard, and errors are logged. Saturation requires knowing where the queue is: the run queue, the disk queue, the listen backlog, the waiters on a connection pool, the depth of a thread pool's queue. The same three questions apply to software resources such as pools and locks even though they are not on a hardware list, and those are exactly where a service most often saturates while the hardware looks idle.",
          "Queueing explains why latency rises before a resource reaches 100 per cent. Gregg notes that once utilisation passes about 70 per cent, queueing delays become more frequent and more noticeable, particularly for resources such as disks that cannot be interrupted mid-operation. A resource can therefore be a bottleneck at a utilisation that looks comfortable, and the topic on queueing gives the arithmetic and the assumptions behind it.",
          "The way this breaks in production is the check that stops at utilisation. A host at 30 per cent CPU is declared healthy while its network interface is dropping packets and its pool of database connections has forty callers waiting, and both would have been found by asking the other two questions of every resource. The method also has limits: it looks for systemic bottlenecks, so one pathological request or a lock taken only by one code path needs a trace rather than a checklist.",
        ],
        why: "A bounded checklist beats a clever hypothesis under pressure, because it cannot skip the dull resource that turns out to be the problem. Its usefulness depends on someone having instrumented queues in advance.",
        inPractice:
          "Writing one row per resource, including pools and locks, with a column for each of the three questions, and leaving a cell blank where nothing measures it, shows where the monitoring cannot yet answer.",
        diagram: {
          caption: "Walk every resource through the same three questions, and treat an empty cell as a gap in monitoring",
          columns: [
            [{ id: "list", label: "Resource list", sub: "CPU, memory, disk, pools", kind: "client" }],
            [
              { id: "util", label: "Utilisation", sub: "Average time busy", kind: "service" },
              { id: "sat", label: "Saturation", sub: "Queue length or wait time", kind: "queue" },
              { id: "err", label: "Errors", sub: "Count of error events", kind: "service" },
            ],
            [{ id: "found", label: "Bottleneck found", sub: "Or a gap in monitoring", kind: "data" }],
          ],
          edges: [
            { from: "list", to: "util" },
            { from: "list", to: "sat" },
            { from: "list", to: "err" },
            { from: "util", to: "found" },
            { from: "sat", to: "found", label: "strongest signal" },
            { from: "err", to: "found" },
          ],
        },
        check: {
          prompt: "In the USE method, what does saturation measure?",
          options: [
            "The share of time the resource spent busy",
            "Work waiting because the resource cannot service it",
            "The count of error events the resource raised",
            "The peak throughput the resource ever achieved",
          ],
          correctIndex: 1,
          explain: "Gregg defines saturation as the degree to which the resource has extra work it cannot service, often queued, usually measured as queue length or wait time. Busy time is utilisation and error counts are the third question.",
        },
        checks: [
          {
            prompt: "Why can 70 per cent average CPU utilisation still hide a problem?",
            options: [
              "The scheduler reserves thirty per cent for the kernel",
              "Utilisation counts only user time, never system time",
              "Averages can hide short bursts of full utilisation",
              "Averages are computed only over idle intervals",
            ],
            correctIndex: 2,
            explain: "Gregg's page notes that 70 per cent can hide short bursts of 100 per cent, with five-minute averages masking seconds of full CPU. Saturation exposes the work held back during those bursts.",
          },
          {
            prompt: "Who developed the USE method, and for what purpose?",
            options: [
              "Gene Amdahl, to bound speedup from parallel hardware",
              "John Little, to relate queue length to wait time",
              "Dean and Barroso, to reduce tail latency in fan-out",
              "Brendan Gregg, to teach solving common problems quickly",
            ],
            correctIndex: 3,
            explain: "The USE method page says Gregg developed it to teach others to solve common performance issues quickly. The other names belong to Amdahl's law, Little's law and work on tail latency.",
          },
        ],
        sources: [
          {
            label: "Brendan Gregg, The USE Method",
            url: "https://www.brendangregg.com/usemethod.html",
            supports: "The definition of the method and of utilisation, saturation and errors, that 70 per cent can hide short bursts of 100 per cent, and that queueing delays become noticeable once utilisation passes about 70 per cent.",
          },
        ],
      },
      {
        id: "perf-queueing",
        title: "Why does latency blow up long before a server is fully busy?",
        level: "advanced",
        body: [
          "The result most worth carrying comes from the M/M/1 queue, and it holds only under that model's assumptions: arrivals follow a Poisson process, service times are exponentially distributed, there is a single server, work is served first come first served, the buffer is infinite, and arrival and service times are independent. With arrival rate lambda and service rate mu, the system is stable only if lambda is below mu, and the mean time in the system is 1 divided by (mu minus lambda). Expressed against the bare service time that is a factor of 1 divided by (1 minus rho), where rho is utilisation, so waiting goes to infinity as rho approaches one.",
          "The factor is worth computing once. At a utilisation of 0.5 the mean time in the system is twice the service time, at 0.8 it is five times, at 0.9 it is ten times, and at 0.95 it is twenty times. There is no universal knee at a fixed percentage; the curve is hyperbolic, and the knee is wherever a latency budget crosses it. A budget of five times the service time puts it at 0.8 in this model. The model's variability is also a choice: burstier arrivals or more variable service times lengthen the wait at the same utilisation, and more regular ones shorten it, so the figure is a shape to reason with and not a threshold to copy.",
          "Little's law is the other result to carry. In a stationary system the long-run average number of items L equals the long-run average arrival rate lambda times the average time W each item spends in the system. It is from John Little's 1961 paper, A Proof for the Queuing Formula: L equals lambda W, in Operations Research, which proved a relationship that had been conjectured and used earlier. It is useful because it needs no assumption about the arrival distribution, the service distribution or the order of service, so it applies to the whole service, to the queue alone or to a connection pool, and lets measured concurrency and throughput give a mean latency nobody timed.",
          "A service at 80 per cent CPU can have terrible tail latency for three reasons that stack. At that utilisation the M/M/1 mean is already five times the service time, and the tail is worse than the mean. Utilisation is an interval average, and bursts that fill the queue for a second are invisible in it. And CPU is not the only server: a single-threaded event loop, a lock or a fixed pool is its own one-server queue with its own utilisation, which can sit near one while the CPU looks moderate.",
          "A queue in front of a saturated service does not help, because a queue buffers variation and cannot create capacity. If the arrival rate exceeds the service rate for a sustained period there is no stable state, the queue grows, and by Little's law the wait grows with it. Callers time out and retry, which adds to the arrival rate, and the service spends capacity on requests whose callers have already gone. The way this breaks in production is an overload that lasts minutes and a latency recovery that lasts much longer, because the backlog drains only at the rate by which capacity exceeds arrivals. The remedies are to shed load and to bound the queue.",
        ],
        why: "People plan for the point where a resource runs out, which is a hundred per cent, and miss that the cost starts climbing steeply well before it. The curve also explains why a modest traffic increase can turn a quiet service into an outage.",
        inPractice:
          "Dividing a measured in-flight count by throughput gives mean latency by Little's law, which is a cheap cross-check on a latency dashboard that may be missing time spent before a request is accepted. A growing in-flight count at constant throughput is the same law reporting a queue that is building.",
        diagram: {
          caption: "Past capacity the queue only converts a throughput shortfall into waiting, and retries feed it",
          columns: [
            [
              { id: "arr", label: "Arrivals", sub: "Rate lambda", kind: "client" },
              { id: "retry", label: "Retries", sub: "Callers who timed out", kind: "client" },
            ],
            [{ id: "queue", label: "Queue", sub: "Wait grows past the knee", kind: "queue" }],
            [{ id: "srv", label: "Server", sub: "Rate mu, utilisation near one", kind: "service" }],
          ],
          edges: [
            { from: "arr", to: "queue", label: "new work" },
            { from: "retry", to: "queue", label: "added load", async: true },
            { from: "queue", to: "srv" },
          ],
        },
        check: {
          prompt: "Under M/M/1, mean time in system relative to bare service time is 1/(1-rho). At rho equal to 0.9 that factor is",
          options: [
            "9 times the bare service time",
            "1.9 times the bare service time",
            "10 times the bare service time",
            "90 times the bare service time",
          ],
          correctIndex: 2,
          explain: "One divided by 0.1 is ten. This holds under the M/M/1 assumptions of Poisson arrivals, exponential service, a single server and an infinite first come first served buffer.",
        },
        checks: [
          {
            prompt: "Which statement about Little's law is correct?",
            options: [
              "It requires Poisson arrivals and exponential service",
              "It applies only to a single server with FIFO order",
              "It predicts the exact p99 wait for each request",
              "It relates average count to arrival rate and time held",
            ],
            correctIndex: 3,
            explain: "L equals lambda times W for a stationary system, whatever the arrival distribution, service distribution or service order. It concerns long-run averages, so it says nothing about the p99.",
          },
          {
            prompt: "Adding a deep queue in front of a service whose capacity is below arrival rate does what?",
            options: [
              "Converts lost requests into growing wait and retries",
              "Restores stability by spreading load over time",
              "Lowers tail latency by smoothing the arrivals",
              "Raises capacity because waiting work is batched",
            ],
            correctIndex: 0,
            explain: "A queue absorbs bursts only when the average arrival rate is below capacity. Above it, the backlog grows without bound, wait grows with it by Little's law, and timeouts add retries to the load.",
          },
        ],
        sources: [
          {
            label: "M/M/1 queue (Wikipedia)",
            url: "https://en.wikipedia.org/wiki/M/M/1_queue",
            supports: "The model's assumptions, the stability condition lambda below mu, and the mean time in system of 1 divided by (mu minus lambda).",
          },
          {
            label: "Little's law (Wikipedia, citing J. D. C. Little, Operations Research 9(3), 1961)",
            url: "https://en.wikipedia.org/wiki/Little%27s_law",
            supports: "The statement L equals lambda W, the 1961 citation to John Little, and that it holds regardless of arrival distribution, service distribution or service order.",
          },
          {
            label: "Brendan Gregg, The USE Method",
            url: "https://www.brendangregg.com/usemethod.html",
            supports: "That 70 per cent average utilisation can hide short bursts of 100 per cent.",
          },
        ],
      },
      {
        id: "perf-capacity",
        title: "What can a load test that passes still fail to tell you?",
        level: "intermediate",
        body: [
          "Capacity planning without a forecast means learning how load maps to saturation and then choosing how much margin to hold. A load test is the instrument, and its output is a relationship, not a pass: the load at which the latency objective breaks, and which resource saturated first. The shape of the load decides whether that relationship is true. Production has a mix of endpoints, a cache hit rate, payload sizes, hot keys, bursty arrivals and a dataset of a particular size, and a synthetic average of uniformly random keys against a warm cache exercises a service that does not exist.",
          "Headroom is a decision when it is sized against a named event: the loss of a zone, a launch, a retry storm after a dependency recovers. It is an accident when it is whatever capacity was left after the last release. The queueing curve gives the second input, since the utilisation at which latency becomes unacceptable follows from the latency budget and not from a default, and tends to be lower than the figure people reach for. A test cannot tell you what it did not reproduce, and the way this breaks in production is a test that passes because it never created the correlation behind the real peak: cache entries expiring together so every client misses at once, jobs scheduled on the hour, every client reconnecting after a deploy, retries arriving in step. Independent synthetic users average out, and real ones are correlated.",
          "A usable practice is to build the test profile from production traces and replay it with its original timing, so bursts survive, to run a failure scenario at peak such as losing a node, to record saturation signals as well as latency, and to repeat the test on a schedule because the code changes under it. Read the result as a bound with conditions attached: at least this much, with this data and this mix, on an environment that may differ in dataset size, neighbours and background work.",
        ],
        why: "A green load test is taken as permission to stop worrying. Treating it as evidence about one load shape keeps the margin where the correlated peak will need it.",
        inPractice:
          "Gregg's USE page notes that five-minute averages can sit at or below 80 per cent while CPUs hit 100 per cent for seconds. A test report that shows only averages can pass the same way, so record saturation at fine granularity during the run.",
        check: {
          prompt: "A load test passes at peak volume, yet production fails at the same volume. Which cause is most likely?",
          options: [
            "The test servers had a faster network than production",
            "Production peaks come from correlated client behaviour",
            "The test ran for slightly fewer minutes than a day",
            "Production uses a different measure of CPU time",
          ],
          correctIndex: 1,
          explain: "Volume alone is not shape. Synchronised cache expiry, hourly jobs and retry waves create simultaneous demand that independent synthetic users never produce, so the test misses the conjunction that causes the real peak.",
        },
        checks: [
          {
            prompt: "What makes headroom a decision rather than an accident?",
            options: [
              "It is whatever capacity was left after the last launch",
              "It is set to a fixed share regardless of the service",
              "It is the gap between peak traffic and the load test",
              "It is chosen from the spike or loss it must absorb",
            ],
            correctIndex: 3,
            explain: "Naming the event, such as losing a zone or a launch spike, and sizing against it turns spare capacity into a choice that can be reviewed. Leftover capacity or a flat percentage has no reason behind it.",
          },
          {
            prompt: "Which load test input best reflects production shape?",
            options: [
              "A constant request rate matching the daily average",
              "Uniformly random keys against a fully warmed cache",
              "Replayed traffic with its real mix, skew and burst timing",
              "Equal weight on every endpoint at a steady pace",
            ],
            correctIndex: 2,
            explain: "Replaying recorded traffic keeps the endpoint mix, hot keys and burstiness. Averages, uniform keys and steady rates remove exactly the features that cause saturation.",
          },
        ],
        sources: [
          {
            label: "Brendan Gregg, The USE Method",
            url: "https://www.brendangregg.com/usemethod.html",
            supports: "That averages over minutes, such as five-minute figures at or below 80 per cent, can hide seconds of 100 per cent CPU utilisation.",
          },
        ],
      },
    ],
  },
  {
    id: "web-performance",
    title: "What actually makes a page feel slow",
    summary:
      "What the browser does with the bytes it receives: the three current vitals and their thresholds, the blocking rules of the rendering path, the true cost of script, and why lab scores and field scores disagree.",
    track: "design",
    topics: [
      {
        id: "wp-vitals",
        title: "Which three numbers decide whether a page passes?",
        level: "intermediate",
        body: [
          "The Core Web Vitals are three metrics, each chosen to stand for one thing a person notices. Largest Contentful Paint is the render time of the largest image, text block or video visible in the viewport, timed from the start of navigation, so it includes redirects, connection setup and time to first byte as well as the paint itself. It stands for the moment the page looks loaded. The element it picks is not fixed: a different screen size, a personalised block or an A/B test can change which element is largest.",
          "Interaction to Next Paint is the metric people most often describe wrongly, because it replaced an earlier one. First Input Delay measured only the first interaction on a page and only the input delay, the wait before the handler could start. INP observes every click, tap and key press for the whole visit, and each interaction is timed across input delay, handler processing and the wait until the next frame is painted. It reports roughly the worst one, ignoring one outlier per fifty interactions. web.dev describes INP as promoted to stable in 2024, replacing FID as the responsiveness vital.",
          "Cumulative Layout Shift stands for stability. Each shift scores the fraction of the viewport affected multiplied by the fraction of the viewport the element moved, and shifts are grouped into session windows: a window ends when the gap between shifts reaches one second or the window reaches five seconds, and the page reports its worst window. Older descriptions summed every shift over the page's life, which is no longer the definition. Shifts within 500 milliseconds of a tap, click or keypress are excluded, because the person caused them.",
          "The thresholds, as web.dev states them in this reading: LCP is good at 2.5 seconds or less and poor above 4.0; INP is good at 200 milliseconds or less and poor above 500; CLS is good at 0.1 or less and poor above 0.25. The percentile matters as much as the numbers. Each is assessed at the 75th percentile of page loads, separately for mobile and desktop, and a page passes only if all three are good at that point. The way this breaks in production is reading an average: a median that looks healthy can sit beside a seventy-fifth percentile that fails, and the failing quarter is real people.",
        ],
        why: "Teams argue about performance with adjectives until a threshold and a percentile settle it. Knowing that INP replaced FID matters because a dashboard still reporting FID is measuring the first interaction's delay only, which almost any page passes while later interactions are slow.",
        inPractice:
          "web.dev advises starting INP work from field data that records the responsible interaction, its type and whether it happened during or after load, because that context is what turns a failing number into a named handler.",
        diagram: {
          caption: "Each vital watches a different stretch of the page's life",
          columns: [
            [
              { id: "nav", label: "Navigation start", sub: "redirects, connect, TTFB", kind: "client" },
            ],
            [
              { id: "lcp", label: "LCP", sub: "good at 2.5 s or less", kind: "service" },
              { id: "cls", label: "CLS", sub: "good at 0.1 or less", kind: "service" },
            ],
            [
              { id: "inp", label: "INP", sub: "good at 200 ms or less", kind: "service" },
              { id: "fid", label: "FID (retired)", sub: "first input delay only", kind: "external", alternative: true },
            ],
            [
              { id: "p75", label: "75th percentile", sub: "mobile and desktop split", kind: "data" },
            ],
          ],
          edges: [
            { from: "nav", to: "lcp", label: "paint" },
            { from: "nav", to: "cls", label: "shifts" },
            { from: "lcp", to: "inp", label: "then input" },
            { from: "cls", to: "fid", label: "replaced by INP" },
            { from: "inp", to: "p75", label: "assessed" },
          ],
        },
        check: {
          prompt: "How does INP differ from the First Input Delay metric it replaced?",
          options: [
            "It times every interaction through to the next painted frame",
            "It times only the first interaction until its handler starts",
            "It times the full page load until the load event has fired",
            "It times only keyboard input and ignores taps and mouse clicks",
          ],
          correctIndex: 0,
          explain:
            "FID covered only the first interaction and only its input delay. INP covers every interaction across input delay, processing and presentation, and reports roughly the worst.",
        },
        checks: [
          {
            prompt: "At which point in the distribution is a vital assessed as passing?",
            options: [
              "The 75th percentile of page loads, split by device class",
              "The median of all page loads, combined across all devices",
              "The 99th percentile of page loads, combined across devices",
              "The mean of all page loads, split by device class and country",
            ],
            correctIndex: 0,
            explain:
              "web.dev assesses each vital at the 75th percentile of page loads, separately for mobile and desktop, so a quarter of visits can be worse than the reported figure.",
          },
        ],
        sources: [
          {
            label: "web.dev, Optimize Interaction to Next Paint",
            url: "https://web.dev/articles/optimize-inp",
            supports: "Script evaluation during load creates long tasks that delay input, and field data with interaction context is the preferred starting point.",
          },
          {
            label: "web.dev, Web Vitals",
            url: "https://web.dev/articles/vitals",
            supports: "The current set is LCP, INP and CLS, assessed at the 75th percentile split by mobile and desktop, with INP stable in 2024 and replacing FID.",
          },
          {
            label: "web.dev, Interaction to Next Paint",
            url: "https://web.dev/articles/inp",
            supports: "INP times every interaction across three phases, ignores one outlier per 50, and has thresholds of 200 ms and 500 ms; FID covered only the first input delay.",
          },
          {
            label: "web.dev, Cumulative Layout Shift",
            url: "https://web.dev/articles/cls",
            supports: "Session windows of at most 5 seconds with gaps under 1 second, the 0.1 and 0.25 thresholds, and the exclusion of shifts within 500 ms of discrete input.",
          },
          {
            label: "web.dev, Largest Contentful Paint",
            url: "https://web.dev/articles/lcp",
            supports: "Which elements count for LCP, that it includes TTFB and redirects, and the 2.5 s and 4.0 s thresholds.",
          },
        ],
      },
      {
        id: "wp-critical-path",
        title: "Why does one tag in the head delay every paint?",
        level: "advanced",
        body: [
          "A browser cannot paint what it cannot lay out, and it cannot lay out without styles. To build the render tree it needs both the DOM and the CSSOM, so a stylesheet that applies to the viewport at load time holds back the first paint until it has been downloaded and processed.",
          "A stylesheet with no media attribute or media all always blocks. media print does not block initial rendering, and a media query such as min-width 40em blocks only when it matches at load. The cost of a stylesheet in the head is therefore a full network round trip before anything appears.",
          "Scripts block differently. A classic script with no attribute is fetched and executed immediately, and parsing pauses until it finishes, because the script might write into the document. defer fetches in parallel and runs after parsing, in document order, before DOMContentLoaded. async fetches in parallel and runs the moment it arrives, which can interrupt parsing and gives no ordering guarantee. Module scripts are deferred by default. Neither attribute does anything to an inline script, and if both are present, async wins.",
          "Preload and preconnect fix discovery, not weight. A preload makes a late-found resource, such as a font named in a stylesheet or a hero image named in CSS, start early; web.dev's guidance is that the LCP resource should be discoverable in the initial HTML so the preload scanner finds it. Fonts need the crossorigin attribute on a preload or they are fetched twice. Preconnect does DNS, connection and TLS ahead of need for an origin whose exact URL is unknown, and the browser closes a connection that goes unused for ten seconds.",
          "Both are easy to overuse. If many resources are prioritised, effectively none are, and a preconnect to an origin the page never uses spends bandwidth on certificate handling. fetchpriority high helps one or two images and stops helping beyond that. Putting loading lazy on the LCP image is the classic self-inflicted wound, because it delays the fetch until layout confirms the image is visible.",
          "The failure mode that bites hardest is the third-party tag in the head. A synchronous script from a tag manager, a consent banner or an A/B testing snippet pauses the parser until it has downloaded and run, and the host is not yours. When that host is slow, every page on the site waits, on every visit, and nothing in your own deploy changed. The same tag loaded with async or defer, or injected after load, turns an outage at someone else's server into a missing widget rather than a blank page.",
        ],
        why: "Render-blocking is a property of how a resource is referenced, not of what it is. The same file costs nothing or the entire first paint depending on one attribute, which is why the fix is often a one-word change and why the cause is so hard to find from the network panel alone.",
        inPractice:
          "Lighthouse flags late-discovered resources with its preload key requests audit. Chrome logs a console warning when a preloaded resource goes unused within a few seconds of the load event, which is the cheapest way to catch a preload that guesses wrong.",
        diagram: {
          caption: "What the parser waits for before the first paint",
          columns: [
            [
              { id: "html", label: "HTML parser", sub: "builds the DOM", kind: "client" },
            ],
            [
              { id: "css", label: "Stylesheet", sub: "blocks first paint", kind: "external" },
              { id: "sync", label: "Sync script", sub: "pauses the parser", kind: "external" },
              { id: "defer", label: "defer or async", sub: "fetched in parallel", kind: "service", alternative: true },
            ],
            [
              { id: "tree", label: "Render tree", sub: "DOM plus CSSOM", kind: "data" },
            ],
            [
              { id: "paint", label: "First paint", kind: "edge" },
            ],
          ],
          edges: [
            { from: "html", to: "css", label: "discovers" },
            { from: "html", to: "sync", label: "stops here" },
            { from: "html", to: "defer", label: "carries on", async: true },
            { from: "css", to: "tree" },
            { from: "tree", to: "paint" },
          ],
        },
        check: {
          prompt: "What does the defer attribute change about a classic external script?",
          options: [
            "It fetches in parallel and runs after parsing, in order",
            "It fetches in parallel and runs as soon as it arrives",
            "It fetches after the load event and runs without order",
            "It fetches first and blocks parsing until it has run",
          ],
          correctIndex: 0,
          explain:
            "defer downloads alongside parsing and executes after the document is parsed, before DOMContentLoaded, in document order. async runs on arrival with no ordering guarantee.",
        },
        checks: [
          {
            prompt: "Why does a font preload need the crossorigin attribute?",
            options: [
              "Fonts load in anonymous mode, so it would be fetched twice",
              "Fonts load as classic scripts, so it would block the parser",
              "Fonts need a separate TLS session, so it would never start",
              "Fonts are cached by origin, so it would always be evicted",
            ],
            correctIndex: 0,
            explain:
              "Fonts are fetched in anonymous CORS mode, so a preload without crossorigin does not match the later request and the file is downloaded a second time.",
          },
        ],
        sources: [
          {
            label: "web.dev, Render-blocking CSS",
            url: "https://web.dev/articles/critical-rendering-path/render-blocking-css",
            supports: "CSS is render-blocking, and the media attribute decides whether a stylesheet blocks initial rendering.",
          },
          {
            label: "MDN, the script element",
            url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script",
            supports: "How default, async, defer and module scripts differ in fetching and execution, and that async and defer do nothing for inline scripts.",
          },
          {
            label: "web.dev, Preload critical assets",
            url: "https://web.dev/articles/preload-critical-assets",
            supports: "Preload suits late-discovered resources, fonts need crossorigin or are fetched twice, and too many preloads dilute priority.",
          },
          {
            label: "web.dev, Preconnect and dns-prefetch",
            url: "https://web.dev/articles/preconnect-and-dns-prefetch",
            supports: "Preconnect does DNS, connection and encryption early, and unused connections are closed after 10 seconds.",
          },
          {
            label: "web.dev, Optimize Largest Contentful Paint",
            url: "https://web.dev/articles/optimize-lcp",
            supports: "The LCP resource should be discoverable in the initial HTML, fetchpriority high suits one or two images, and the LCP image must not be lazy-loaded.",
          },
        ],
      },
      {
        id: "wp-javascript-cost",
        title: "Why is a megabyte of script worse than a megabyte of image?",
        level: "advanced",
        body: [
          "An image is data: once the bytes arrive the browser decodes them, largely off the main thread, and paints them. Script is a program, so it is downloaded, parsed, compiled and executed, and the V8 team's 2019 analysis of the cost of JavaScript describes execution as the dominant cost after download, because parsing and compilation had been moved substantially off the main thread. Execution cannot move: it runs on the main thread, which also handles taps and layout. It scales with the device, too. The same article reports one site's script taking three to four times longer on a Moto G4 than on a Pixel 3. Those are 2019 devices; the mechanism has not changed.",
          "Main-thread time becomes a user-visible problem through long tasks, any task over 50 milliseconds. The thread runs one task at a time and cannot respond to input during one, so a tap that lands during script evaluation waits as input delay, the first phase of INP. The remedy is to ship less, split what remains and yield between chunks of work, for example with scheduler.yield where it is supported. The way this breaks in production is a bundle that costs a laptop a few milliseconds and occupies a mid-range phone for seconds, with only the byte count to blame in review.",
          "Hydration is the case worth understanding in detail. A server-rendered page arrives as finished HTML and paints quickly, so LCP can be excellent. The framework then downloads the same component code, re-runs it on the client to rebuild state and attaches handlers. web.dev calls this one app for the price of two: HTML, data serialised into script tags, and a full copy of the UI code. Until it finishes the page looks ready while its interactive features do not work, so the person taps a painted button and either nothing happens or the tap queues behind the hydration task. Streaming rendering and partial hydration attack the same question: how much work must finish before the page is trustworthy.",
        ],
        why: "Byte counts are the metric people can see in a network panel, and they understate script by an order of magnitude on the devices that matter. Treating a bundle as a weight to be shaved misses that its cost is paid in main-thread time, on the user's hardware, competing directly with their input.",
        inPractice:
          "web.dev defines a long task as any main-thread task over 50 milliseconds and names script evaluation during load as a common source, which is why a tap during startup is the interaction most likely to be slow.",
        diagram: {
          caption: "Where a hydrated page spends its time",
          columns: [
            [
              { id: "html", label: "Server HTML", sub: "paints on arrival", kind: "edge" },
            ],
            [
              { id: "dl", label: "Download bundle", sub: "network bound", kind: "external" },
            ],
            [
              { id: "run", label: "Parse and run", sub: "main thread, CPU bound", kind: "service" },
              { id: "hyd", label: "Hydrate", sub: "rebuild state, attach", kind: "service" },
            ],
            [
              { id: "tap", label: "User input", sub: "queues behind the task", kind: "client" },
            ],
          ],
          edges: [
            { from: "html", to: "dl", label: "references" },
            { from: "dl", to: "run" },
            { from: "run", to: "hyd" },
            { from: "tap", to: "hyd", label: "waits", async: true },
          ],
        },
        check: {
          prompt: "Why does script cost more than an image of the same byte size?",
          options: [
            "It must also be executed, and execution blocks the main thread",
            "It must also be decoded, and decoding is slower than painting",
            "It compresses worse, so the same bytes take longer to download",
            "It cannot be cached, so every visit pays the full download cost",
          ],
          correctIndex: 0,
          explain:
            "Beyond download, script is parsed, compiled and executed, and execution runs on the main thread where it competes with input handling. An image is decoded and painted with far less main-thread work.",
        },
        checks: [
          {
            prompt: "What is the characteristic failure of a server-rendered page that hydrates slowly?",
            options: [
              "It paints early but ignores or delays taps until hydration ends",
              "It paints late but responds to taps the instant it appears",
              "It paints early but loses its server data when the tab is idle",
              "It paints late but never needs the client bundle to be parsed",
            ],
            correctIndex: 0,
            explain:
              "The HTML is visible, so LCP can be good, but the handlers are attached only after the bundle has downloaded and run, so early taps are lost or queue behind the hydration task.",
          },
        ],
        sources: [
          {
            label: "web.dev, Optimize Interaction to Next Paint",
            url: "https://web.dev/articles/optimize-inp",
            supports: "Script evaluation during load creates long tasks that delay input, and field data with interaction context is the preferred starting point.",
          },
          {
            label: "V8, The cost of JavaScript in 2019",
            url: "https://v8.dev/blog/cost-of-javascript-2019",
            supports: "Script is downloaded, parsed, compiled and executed, execution is the dominant cost after download, and the same script ran 3 to 4 times slower on a Moto G4 than a Pixel 3.",
          },
          {
            label: "web.dev, Optimize long tasks",
            url: "https://web.dev/articles/optimize-long-tasks",
            supports: "A long task is one over 50 milliseconds, the main thread cannot respond to input during it, and scheduler.yield breaks work up.",
          },
          {
            label: "web.dev, Rendering on the Web",
            url: "https://web.dev/articles/rendering-on-the-web",
            supports: "Hydration ships HTML, serialised data and a full copy of the UI code, and a page can look ready while its interactive features do not work.",
          },
        ],
      },
      {
        id: "wp-images-fonts",
        title: "What do images and fonts cost beyond their bytes?",
        level: "intermediate",
        body: [
          "Images are usually the heaviest thing on a page and, as the largest visible element, often the thing LCP is timed on. How they are generated is covered in the card on image derivatives; this topic is about what the browser does when it receives them.",
          "With srcset and w descriptors the author lists candidates with their intrinsic widths, sizes states how wide the slot will be, and the browser, not the author, chooses, weighing viewport, pixel density, zoom and network. A wrong sizes value is the common fault: omit it and the browser assumes the slot spans the viewport and fetches a larger file than the layout will ever show.",
          "Format selection happens in the browser too. A picture element with source elements carrying a type attribute lets the browser take the first format it supports, which is how a newer, smaller format is offered without breaking older clients. What determines the bytes is the pixel count after the browser's chosen candidate, the format, and the quality setting, in roughly that order of leverage, so serving a four thousand pixel original into a three hundred pixel slot defeats any format change.",
          "Two attributes protect the other vitals. width and height give the browser the aspect ratio before the file arrives, so it reserves the space and the page does not shift when the image lands; CSS aspect-ratio does the same. And the above-the-fold image should never carry loading lazy, which defers the fetch until layout has confirmed the image is visible and adds resource load delay to LCP.",
          "A webfont is a render-blocking resource dressed up as a style choice. The browser discovers it only after it has parsed the CSS that references it and then found text that uses it, so the fetch starts late, and meanwhile font-display decides what the reader sees.",
          "Per MDN, block shows an invisible fallback for a short period, which is the flash of invisible text; swap shows the fallback at once and swaps whenever the font arrives, with a visible shift if the metrics differ; fallback and optional shorten or remove the swap window, and optional uses the web font only if it is ready at first layout.",
          "The levers are subsetting, WOFF2 and matching metrics. Subsetting removes unused glyphs, and unicode-range makes a file download only when its characters appear, which matters most for CJK fonts, which web.dev notes may exceed ten thousand glyphs against a hundred to a thousand for Latin. A preload ignores unicode-range, so it suits one critical file. The size-adjust descriptor scales the fallback to the web font's dimensions, which cuts the CLS of the swap. The failure mode is a hero heading in a four-weight family fetched late: invisible for a second, then a shift when it arrives.",
        ],
        why: "Both resources are chosen for appearance and billed in LCP, CLS and first paint. The reason they are rarely fixed is that the bytes look the same in a network panel; the cost is in when the browser learns it needs them and what it shows in the meantime.",
        inPractice:
          "web.dev splits LCP into time to first byte, resource load delay, resource load duration and element render delay, and a hero image that is lazy-loaded or found only through CSS shows up as a large resource load delay rather than a vague slow load.",
        check: {
          prompt: "In a srcset with w descriptors, who selects the image that is downloaded?",
          options: [
            "The browser, using the sizes hint with its own viewport state",
            "The server, using the width reported in the request headers",
            "The author, using the first candidate listed in the attribute",
            "The CDN, using the closest size to the original upload width",
          ],
          correctIndex: 0,
          explain:
            "The author supplies candidates and a slot width through sizes; the browser picks using viewport, pixel density, zoom and network conditions. The server does not choose.",
        },
        checks: [
          {
            prompt: "What does font-display optional do when the web font is not ready at first layout?",
            options: [
              "The fallback is kept and the web font is not swapped in late",
              "The text stays invisible until the web font has fully loaded",
              "The fallback is shown and swapped whenever the font arrives",
              "The page blocks its first paint until the web font arrives",
            ],
            correctIndex: 0,
            explain:
              "optional has an extremely small block period and no swap period, so a late font is not applied on that page load. That avoids the shift but can leave the fallback in place.",
          },
        ],
        sources: [
          {
            label: "web.dev, Optimize Largest Contentful Paint",
            url: "https://web.dev/articles/optimize-lcp",
            supports: "The four LCP sub-parts, and that lazy-loading the LCP image or hiding it in CSS adds resource load delay.",
          },
          {
            label: "MDN, Responsive images",
            url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images",
            supports: "The browser chooses among srcset candidates using the sizes slot width, viewport, density, zoom and network speed.",
          },
          {
            label: "MDN, font-display",
            url: "https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/font-display",
            supports: "The block, swap and failure periods for each font-display value, with an invisible fallback during the block period.",
          },
          {
            label: "web.dev, Best practices for fonts",
            url: "https://web.dev/articles/font-best-practices",
            supports: "Subsetting, unicode-range, preload ignoring unicode-range, WOFF2 and size-adjust, and the glyph counts of Latin and CJK fonts.",
          },
          {
            label: "web.dev, Optimize Cumulative Layout Shift",
            url: "https://web.dev/articles/optimize-cls",
            supports: "Images need width and height or aspect-ratio, and font swaps shift layout unless metrics are matched.",
          },
        ],
      },
      {
        id: "wp-measure",
        title: "Why does the lab score pass while real users fail?",
        level: "advanced",
        body: [
          "A synthetic run controls every variable on purpose: one device, one network, one location, a cold cache and no person. That makes it reproducible, which is what a regression test needs, and it makes it a poor description of anyone. web.dev lists the ways the two disagree. A lab load starts cold while many real visits have cached resources. Lab tools do not model the back/forward cache, which restores pages almost instantly in the field. The LCP element can differ with screen size, logged-in content or experiments. And INP cannot be predicted by a lab run at all, because no one taps anything.",
          "Field data comes from real visits. The Chrome User Experience Report aggregates measurements from real Chrome users, on desktop Chrome and Android Chrome, who have usage statistics enabled and their history synced. Chrome on iOS, Android WebView and other Chromium browsers are excluded, and an origin must be publicly discoverable and popular enough to appear. The CrUX API presents a rolling 28-day aggregate and reports a 75th percentile alongside histograms of good, needs improvement and poor shares.",
          "The field percentile is the number that matters because it is the one that describes the people who use the site and the one the vitals thresholds are defined on. It is a distribution cut at one point: web.dev's own example is a page with a field LCP of 1.8 seconds at the 75th percentile while a lab run reported 3.0 seconds, and both are true. The lab figure is a diagnostic about one device and the field figure is a statement about a quarter of visits.",
          "Because the window is 28 days, field data also lags. A fix shipped today moves the number gradually, and a regression appears slowly enough that a team can ship three more changes before the number says anything. Real-user monitoring that you run yourself, using the web-vitals library, closes that gap and adds what CrUX omits, such as which interaction was slow and whether it happened during or after load, and coverage of the browsers CrUX excludes.",
          "The failure mode is optimising a lab score no real user experiences. A team tunes a Lighthouse run on a fast laptop to 98, ships, and the field INP at the 75th percentile does not move, because the slow interactions happen on mid-range phones after load, in handlers the lab never triggered. Lab work remains the right tool for debugging and pre-deploy checks, and web.dev's guidance is to prioritise field data and use the lab to reproduce and fix what it shows.",
        ],
        why: "A score that cannot fail in the way real users fail gives false assurance, which is worse than no score because it ends the investigation. Deciding up front which percentile of which population a target refers to is what stops a performance project being declared finished against the wrong number.",
        inPractice:
          "web.dev notes that PageSpeed Insights surfaces CrUX field data, which gives a high-level summary but usually lacks the detail of which interaction was slow; own-site real-user monitoring supplies that detail.",
        diagram: {
          caption: "Two measurements of one page, and which one decides",
          columns: [
            [
              { id: "lab", label: "Lab run", sub: "one device, cold cache", kind: "client" },
              { id: "users", label: "Real visits", sub: "mixed phones, networks", kind: "client" },
            ],
            [
              { id: "synth", label: "Synthetic score", sub: "reproducible, narrow", kind: "service", alternative: true },
              { id: "crux", label: "CrUX aggregate", sub: "28-day rolling window", kind: "data" },
            ],
            [
              { id: "debug", label: "Debugging", sub: "reproduce and fix", kind: "edge" },
              { id: "p75", label: "Field p75", sub: "the number that counts", kind: "data" },
            ],
          ],
          edges: [
            { from: "lab", to: "synth" },
            { from: "users", to: "crux", label: "aggregated" },
            { from: "synth", to: "debug", label: "use for" },
            { from: "crux", to: "p75", label: "reports" },
          ],
        },
        check: {
          prompt: "Why can a lab run pass while the field assessment for the same page fails?",
          options: [
            "The lab models one fast device, whereas real users vary widely",
            "The lab uses a warm cache, whereas real users always load cold",
            "The lab measures the 99th percentile, whereas the field uses p75",
            "The lab counts every interaction, whereas the field counts one",
          ],
          correctIndex: 0,
          explain:
            "A lab run is one device, one network and usually a cold cache with no person interacting. The field aggregates real devices, networks and interactions, so slower visits and later interactions pull its 75th percentile down.",
        },
        checks: [
          {
            prompt: "Which visits does the Chrome User Experience Report leave out?",
            options: [
              "Chrome on iOS, Android WebView and other Chromium browsers",
              "Chrome on Android, desktop Chrome on macOS and on Windows",
              "Chrome on ChromeOS, Chrome Custom Tabs and installed WebAPKs",
              "Chrome on Linux and any visit made over a mobile data link",
            ],
            correctIndex: 0,
            explain:
              "CrUX covers desktop Chrome and Android Chrome, including Custom Tabs and WebAPKs, for users who opted in. Chrome on iOS, WebView apps and other Chromium browsers are excluded.",
          },
          {
            prompt: "What does the CrUX API report as its single percentile for a metric?",
            options: [
              "The 75th percentile, alongside three histogram bins",
              "The 50th percentile, alongside five histogram bins",
              "The 90th percentile, alongside three histogram bins",
              "The 95th percentile, alongside five histogram bins",
            ],
            correctIndex: 0,
            explain:
              "The CrUX API documentation states that p75 is the only percentile reported, with histograms of three bins for metrics such as LCP, INP and CLS.",
          },
        ],
        sources: [
          {
            label: "web.dev, Why lab and field data can be different",
            url: "https://web.dev/articles/lab-and-field-data-differences",
            supports: "The reasons lab and field disagree, the 1.8 s field against 3.0 s lab example at the 75th percentile, and the advice to prioritise field data.",
          },
          {
            label: "Chrome for Developers, CrUX methodology",
            url: "https://developer.chrome.com/docs/crux/methodology",
            supports: "Which users and platforms are included and excluded, and the discoverability and popularity requirements for an origin.",
          },
          {
            label: "Chrome for Developers, CrUX API",
            url: "https://developer.chrome.com/docs/crux/api",
            supports: "A 28-day rolling aggregate, three-bin histograms, and p75 as the only percentile reported.",
          },
          {
            label: "web.dev, Optimize Interaction to Next Paint",
            url: "https://web.dev/articles/optimize-inp",
            supports: "Field data is the preferred starting point for INP, and RUM supplies the interaction and whether it happened during load.",
          },
        ],
      },
    ],
  },
];
