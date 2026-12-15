import type { Card } from "./types";

export const dissections: Card[] = [
  {
    id: "cursor-git",
    title: "Cursor: Git at any scale",
    summary:
      "Why Git repositories resist being distributed, what GitHub's Spokes did about it, and how a write-ahead log in an object store replaces three-phase commit.",
    track: "dissection",
    subject: {
      title: "Git at any scale",
      url: "https://cursor.com/blog/git-at-any-scale",
      publisher: "Cursor",
      published: "2026-08-18",
      note: "A rare thing: a storage design explained by someone who has maintained Git internals, with throughput numbers attached and the previous generation's architecture described fairly rather than as a foil.",
    },
    topics: [
      {
        id: "cursor-packfiles",
        title: "Why a Git repository resists being distributed",
        level: "intermediate",
        body: [
          "Start with what a repository actually is on disk, because every difficulty later follows from it. Git stores content as objects addressed by the hash of their contents: a blob for a file's bytes, a tree for a directory listing, a commit pointing at a tree and its parents.",
          "Written one file per object that would be unusable at any real size, so Git periodically gathers them into a packfile, a single large binary file holding many objects, delta-compressed against one another, with a separate index file mapping each object's hash to its offset.",
          "That format is very good at what it was designed for and hostile to everything else. Reading one object means consulting the index, seeking to an offset, and then walking a chain of deltas to reconstruct the content, each step landing somewhere unpredictable in a file that may be several gigabytes. It is random access across a large binary blob, repeated thousands of times to serve one clone, and the code doing it assumes a local filesystem because that is what it was written against.",
          "So the obvious move, putting the repository on network storage and letting any server read it, performs terribly. Every one of those small random reads becomes a network round trip, and there are an enormous number of them. This is the constraint the whole article is about: Git's storage format cannot simply be moved somewhere shared, so hosting it at scale means deciding what to distribute instead.",
          "There is a second property that matters as much and is easier to miss. A push is not an append. It is a negotiation, in which the client and server work out which objects the server lacks, followed by a packfile of exactly those objects, followed by an update to a reference such as a branch tip. The reference update is the part that must be atomic and ordered, because two people pushing to one branch is a conflict that has to be resolved by somebody, and the data itself is content-addressed and therefore harmless to have twice.",
          "Holding those two facts together explains the shape of every solution in this space. The bytes are immutable and addressed by their content, so they can be copied freely and never conflict. The references are small, mutable and contended, so they need consensus. Any hosting architecture is a choice about where each of those two halves lives, and most of the differences between designs are about the second half rather than the first.",
        ],
        why:
          "The temptation is to treat this as a storage problem and reach for a network filesystem, and the packfile format is the reason that fails: it was designed for random access on a local disk, and every random read becomes a round trip. Recognising that the immutable content and the mutable references have opposite requirements is what makes the rest of the design legible, because the content can be replicated carelessly and the references cannot be replicated at all without an ordering.",
        inPractice:
          "This is the same split that appears in any content-addressed system. A container registry separates immutable layers, which can be cached anywhere and deduplicated globally, from mutable tags, which need an authoritative answer. So does a package registry, and so does the artefact store in a build system. The immutable half is a distribution problem and the mutable half is a consensus problem, and conflating them is how both end up done badly.",
        diagram: {
          caption: "Immutable content copies freely; a mutable reference needs an order",
          columns: [
            [{ id: "push", label: "git push", sub: "negotiate, then send", kind: "client" }],
            [
              { id: "objs", label: "Objects", sub: "addressed by content hash", kind: "data" },
              { id: "ref", label: "Reference update", sub: "branch tip moves", kind: "data" },
            ],
            [
              { id: "pack", label: "Packfile", sub: "delta chains, random access", kind: "service" },
              { id: "order", label: "Needs an ordering", sub: "two pushes, one branch", kind: "service" },
            ],
            [
              { id: "nfs", label: "On network storage", sub: "every read is a round trip", kind: "external", alternative: true },
              { id: "local", label: "On local NVMe", sub: "what Git was written for", kind: "external" },
            ],
          ],
          edges: [
            { from: "push", to: "objs", label: "the bytes" },
            { from: "push", to: "ref", label: "the decision" },
            { from: "objs", to: "pack", label: "gathered and compressed" },
            { from: "ref", to: "order", label: "contended" },
            { from: "pack", to: "nfs", label: "the obvious move" },
            { from: "pack", to: "local", label: "what actually performs" },
          ],
        },
        check: {
          prompt: "Why does putting a Git repository on a network filesystem perform badly?",
          options: [
            "Serving one clone means thousands of small random reads, each a round trip",
            "Packfiles exceed the maximum object size that network storage will accept",
            "Git holds an exclusive lock on the packfile, which no shared mount permits",
            "Delta compression has to be recomputed whenever the file is read remotely",
          ],
          correctIndex: 0,
          explain:
            "Reading one object means an index lookup, a seek and a walk along a delta chain, landing unpredictably in a file that may be gigabytes. That pattern is fine on a local disk and ruinous when each access crosses a network, which is why the format cannot simply be relocated.",
        },
        checks: [
          {
            prompt: "Which half of a push genuinely needs an ordering, and why?",
            options: [
              "The reference update, because two pushes to one branch conflict",
              "The packfile, because objects must be applied in dependency order",
              "The negotiation, because both sides must agree what is missing",
              "The index rebuild, because offsets shift as objects are appended",
            ],
            correctIndex: 0,
            explain:
              "Objects are addressed by their content, so having one twice is harmless and copying them anywhere is safe. Moving a branch tip is a decision about which of two concurrent pushes won, and that cannot be resolved without an authoritative order.",
          },
          {
            prompt: "What is a packfile, in one sentence?",
            options: [
              "Many objects in one binary file, delta-compressed, with a hash index",
              "A compressed snapshot of the working tree at a particular commit",
              "The list of references and the commits each of them points at",
              "A journal of the operations applied since the last full checkout",
            ],
            correctIndex: 0,
            explain:
              "Writing one file per object is unusable at scale, so Git gathers objects together, compresses them against one another as deltas, and writes a side index mapping each hash to an offset. That packing is what makes local access fast and remote access painful.",
          },
          {
            prompt: "Why can Git objects be replicated without any coordination?",
            options: [
              "Their names are hashes of their contents, so two copies agree",
              "They are written once at push time and never read concurrently",
              "Each object records the replica that created it, breaking ties",
              "The protocol resends any object whose checksum fails to verify",
            ],
            correctIndex: 0,
            explain:
              "Content addressing means the name is derived from the bytes, so the same name cannot describe two different things and a duplicate is simply a duplicate. Immutability plus content addressing is what makes the data half of the problem easy.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "The framing quoted here, that packfiles are large binary files which must exist on a filesystem for Git to access them, and that their random access pattern is what makes networked storage unsuitable.",
          },
          {
            label: "Git internals: packfiles",
            url: "https://git-scm.com/book/en/v2/Git-Internals-Packfiles",
            supports: "The object model and packfile format described here: blobs, trees and commits addressed by content hash, gathered into a pack with a separate offset index.",
          },
        ],
      },
      {
        id: "cursor-spokes",
        title: "GitHub's answer, and the wall it reaches",
        level: "advanced",
        body: [
          "GitHub's system, Spokes, has been the industry reference since around 2013, and the article is fair to it: its three central choices were correct for the problem as it stood. Replicate at the packfile level rather than trying to distribute Git itself, so ordinary Git tooling keeps working. Keep each replica as a real Git repository on local NVMe, so reads have the access pattern Git expects. And hold the replicas consistent with three-phase commit, so a push is accepted only once a majority of them acknowledge it.",
          "Three-phase commit is worth understanding rather than treating as a label, because its cost is the whole reason for the article. A coordinator asks the replicas whether they can accept the push, collects their votes, tells them to prepare, waits again, then tells them to commit. Each step is bound by the slowest server in the cluster, which means the latency of a push is set by the slowest replica in the set, not the median and not the fastest.",
          "That gives the architecture a property nobody wants: adding replicas makes writes worse. Three is the standard set, and three is plenty for a repository whose readers are humans. It is not plenty for a large enterprise monorepo whose readers are continuous integration jobs, where the read load is enormous and would happily be spread over dozens of machines. But going from three replicas to twelve means every push waits on twelve, so the thing that would fix reads directly damages writes. Read capacity and write throughput are coupled by the consistency protocol, and the coupling has the wrong sign.",
          "There is a second cost that is operational rather than architectural, and the article's phrase for it is the memorable one: the repositories are pets rather than cattle. Because a replica holds state that exists nowhere else in a directly usable form, the system has to know exactly which machines hold which repository, keep that mapping in an external database, and continuously check that each replica is healthy and in agreement. Every one of those is a component that can be wrong, and a stale mapping is a repository nobody can find.",
          "None of this is a design error. It is what happens when a set of correct decisions meets a load nobody was designing for, which in this case is two loads at once: monorepos whose CI fan-out wants many more readers than three, and a newer shape entirely, millions of small repositories created by agents, where the per-repository overhead of tracking and health-checking a pet dominates everything else about them.",
        ],
        why:
          "The lesson is not that three-phase commit is bad but that it couples two things a hosting system wants to scale independently. Because every phase waits for every replica, the replica count sets both the read capacity and the push latency, so there is no setting that serves a monorepo's CI fan-out and its developers at the same time. Any architecture with that coupling has a ceiling, and the ceiling arrives as a choice between slow pushes and insufficient read capacity.",
        inPractice:
          "The same coupling appears wherever strong replication is synchronous. A relational primary with synchronous replicas pays the slowest replica's latency on every commit, which is why the usual arrangement is one synchronous replica for durability and the rest asynchronous for reads. Consensus groups have it too, which is why systems that need both properties keep the consensus group small and put the bulk data on a separate replication path.",
        diagram: {
          caption: "Every phase waits for every replica, so more readers means slower writes",
          columns: [
            [{ id: "p", label: "Push", sub: "one branch update", kind: "client" }],
            [{ id: "coord", label: "Coordinator", sub: "three-phase commit", kind: "service" }],
            [
              { id: "r1", label: "Replica 1", sub: "real repo on NVMe", kind: "data" },
              { id: "r2", label: "Replica 2", sub: "real repo on NVMe", kind: "data" },
              { id: "r3", label: "Replica 3", sub: "the slow one today", kind: "data", alternative: true },
            ],
            [
              { id: "ci", label: "CI wants 30 readers", sub: "but each one slows the push", kind: "external", alternative: true },
              { id: "db", label: "Placement database", sub: "which machine holds what", kind: "external" },
            ],
          ],
          edges: [
            { from: "p", to: "coord", label: "can you accept?" },
            { from: "coord", to: "r1", label: "prepare, commit" },
            { from: "coord", to: "r2", label: "prepare, commit" },
            { from: "coord", to: "r3", label: "sets the latency" },
            { from: "r3", to: "ci", label: "adding replicas hurts" },
            { from: "coord", to: "db", label: "repos are pets" },
          ],
        },
        check: {
          prompt: "Under three-phase commit, why does adding replicas to serve more CI readers hurt?",
          options: [
            "Each phase waits for every replica, so push latency tracks the slowest",
            "The coordinator can hold only a fixed number of participants per commit",
            "Additional replicas must be seeded from the primary before they can read",
            "Read traffic and write traffic contend for the same NVMe on each replica",
          ],
          correctIndex: 0,
          explain:
            "The protocol makes every participant a gate on every phase, so the push cannot complete faster than the slowest machine in the set. That couples read capacity to write latency with the wrong sign: the change that would fix reads directly damages writes.",
        },
        checks: [
          {
            prompt: "What does calling the repositories pets rather than cattle mean here?",
            options: [
              "Each holds state found nowhere else, so it must be tracked and checked",
              "Each is configured by hand, so no two replicas are quite identical",
              "Each is named individually, so automation cannot address them in bulk",
              "Each is long-lived, so accumulated drift eventually requires a rebuild",
            ],
            correctIndex: 0,
            explain:
              "The consequence is the operational burden: an external database must record exactly which machines hold which repository, and something must continuously verify they are healthy and in agreement. A stale entry is a repository nobody can locate.",
          },
          {
            prompt: "Which of Spokes' three choices was about keeping Git's access pattern intact?",
            options: [
              "Storing each replica as a real repository on local NVMe",
              "Replicating at the packfile level rather than distributing Git",
              "Holding replicas strongly consistent using three-phase commit",
              "Recording replica placement in an external database of record",
            ],
            correctIndex: 0,
            explain:
              "Git expects a local filesystem and makes many small random reads, so keeping a genuine repository on fast local disk is what lets ordinary tooling perform. Packfile-level replication is about not rewriting Git, and the consensus choice is about correctness.",
          },
          {
            prompt: "Which newer workload does a pets-and-consensus design suit worst?",
            options: [
              "Millions of tiny repositories, where per-repo overhead dominates",
              "A single monorepo whose history has grown to several gigabytes",
              "A repository with very large binary files committed alongside code",
              "A team pushing continuously from many machines to one branch",
            ],
            correctIndex: 0,
            explain:
              "Tracking placement, health-checking replicas and running a consensus round per repository is affordable when a repository is a substantial thing. Spread across millions of small agent-created repositories, the fixed overhead per repository is the entire cost.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "The three architectural choices attributed to Spokes, the observation that every step's latency is bound by the slowest server in the cluster, and the pets rather than cattle framing.",
          },
          {
            label: "GitHub Engineering, Stretching Spokes",
            url: "https://github.blog/engineering/infrastructure/stretching-spokes/",
            supports: "GitHub's own account of Spokes as a Git-level replication system that uses three-phase commit to update its replicas and guarantees a quorum on every write.",
          },
        ],
      },
      {
        id: "cursor-continuity",
        title: "Continuity: a write-ahead log in a bucket",
        level: "advanced",
        body: [
          "The replacement inverts what is authoritative. Instead of the repositories on disk being the truth and the object store being a backup, an append-only write-ahead log in S3-compatible object storage is the truth, and every repository on every disk is derived from it. Each entry in that log describes one accepted change, and the packfiles it refers to are stored as their own objects beside it, so the log stays small and the bulk data is separate.",
          "That is a familiar move with an unfamiliar substrate. A database's write-ahead log records the intention before the change is applied, so recovery is a matter of replaying it; here the same idea is applied across machines rather than across a crash, so a machine that has fallen behind is not repaired, it simply replays. What makes it possible at all is that object storage acquired the one primitive the design needs.",
          "That primitive is an atomic compare-and-swap.",
          "S3 now supports conditional writes: put this object only if it does not already exist, or only if its current version matches the one I read. That turns appending to the log into a race that exactly one participant wins, which is the ordering the mutable half of Git needs. So the consensus that Spokes ran between its own replicas is delegated to the object store, which already provides it, rather than being implemented and operated.",
          "The consistency claim that follows is unusually strong for something built this way, and the article states it plainly: no push is acknowledged until it has been fully persisted, all pushes are linearizable, through a reference transaction on a local copy and an atomic update of the log, and every view of every repository is fully consistent. The order in that first clause is the important part. Persist, then acknowledge, which is the same discipline as a messaging server that stores a message before sending the tick, and for the same reason: the window between accepting and durably storing is the window in which a crash loses something the client believes is safe.",
          "The price is a round trip to object storage in the write path, and it is worth being clear that this is a real cost rather than a free lunch. What it buys is that durability and ordering both come from a service whose availability and durability are somebody else's problem, at eleven nines, with no cluster of your own to keep in agreement. For a workload where pushes are frequent but not latency-critical in the way a database commit is, that is an excellent trade, and the throughput numbers later in the piece are what make the case.",
        ],
        why:
          "The interesting move is not using object storage for bulk data, which everyone does, but making it the authority for ordering. That is only possible because conditional writes give a compare-and-swap, and it is what removes the consensus protocol from the system entirely: the ordering exists, and no cluster of yours has to agree on it. Delegating the hard guarantee to a service that already provides it is usually cheaper than implementing it, and until conditional writes existed this particular delegation was not available.",
        inPractice:
          "The same conditional-write primitive is what object-store table formats are now starting to use. Iceberg and Delta both need exactly one writer to win when advancing a table's current pointer, and conditional writes make it possible to do that without an external lock service. The pattern is worth recognising: an append-only log plus one atomically swapped pointer is enough to give a shared mutable thing a total order.",
        diagram: {
          caption: "The log in the bucket is the truth, and one writer wins the swap",
          columns: [
            [{ id: "push", label: "Push", sub: "not yet acknowledged", kind: "client" }],
            [{ id: "packs", label: "Packfile objects", sub: "immutable, written first", kind: "data" }],
            [
              { id: "cas", label: "Conditional write", sub: "compare and swap the log head", kind: "service" },
              { id: "lose", label: "Concurrent push", sub: "loses the swap, retries", kind: "service", alternative: true },
            ],
            [{ id: "wal", label: "Write-ahead log", sub: "append only, linearizable", kind: "data" }],
            [{ id: "ack", label: "Acknowledged", sub: "only after it is persisted", kind: "external" }],
          ],
          edges: [
            { from: "push", to: "packs", label: "content addressed" },
            { from: "packs", to: "cas", label: "then claim the order" },
            { from: "cas", to: "wal", label: "exactly one winner" },
            { from: "lose", to: "cas", label: "read again, retry" },
            { from: "wal", to: "ack", label: "persist, then acknowledge" },
          ],
        },
        check: {
          prompt: "Which object storage capability makes the write-ahead log design possible?",
          options: [
            "Conditional writes, which give an atomic compare-and-swap on an object",
            "Strong read-after-write consistency for newly created objects",
            "Multipart upload, which lets a large packfile be written in parallel",
            "Object versioning, which retains every previous state of the log",
          ],
          correctIndex: 0,
          explain:
            "Appending to the log has to have exactly one winner among concurrent pushes, and that is a compare-and-swap. Strong read consistency, versioning and multipart upload are all used and none of them provides an ordering, which is the guarantee the mutable half of Git actually needs.",
        },
        checks: [
          {
            prompt: "Why acknowledge a push only after it has been persisted?",
            options: [
              "A crash before persistence loses work the client believes is safe",
              "The client cannot compute the new reference until the log has advanced",
              "Object storage rejects an acknowledgement sent before the write lands",
              "Replicas cannot begin catching up until the acknowledgement is sent",
            ],
            correctIndex: 0,
            explain:
              "The window between accepting and durably storing is the window in which a failure silently loses something already confirmed. Persist then acknowledge is the same discipline a messaging server applies before showing a delivered tick.",
          },
          {
            prompt: "What is kept in the log itself rather than beside it?",
            options: [
              "An entry describing each accepted change, with packs as objects",
              "The full packfile contents, so one read recovers everything",
              "The working tree at each commit, so a checkout needs no rebuild",
              "A snapshot of every replica's state at the time of the push",
            ],
            correctIndex: 0,
            explain:
              "The log stays small because it records what changed and points at the bulk data, which lives as separate immutable objects. That separation is what keeps reading the log cheap enough to do on every request.",
          },
          {
            prompt: "What does delegating the ordering to object storage remove from the system?",
            options: [
              "A consensus protocol of its own, and the cluster that would run it",
              "The need to store packfiles anywhere other than in the bucket",
              "The requirement that any repository exist on a local disk at all",
              "The possibility of two clients pushing to one branch at once",
            ],
            correctIndex: 0,
            explain:
              "Spokes ran three-phase commit between its own replicas and had to operate it. Here the atomic operation already exists in a service with its own durability guarantees, so there is no agreement of yours to maintain. Concurrent pushes still happen; one simply loses the swap and retries.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "That Continuity persists a write-ahead log to S3-compatible storage, that pushes are linearizable through atomic compare-and-swap, and the stated guarantee that no push is acknowledged until fully persisted.",
          },
          {
            label: "AWS, Amazon S3 conditional writes",
            url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-requests.html",
            supports: "That S3 supports conditional writes, which is the compare-and-swap primitive the design depends on for ordering.",
          },
        ],
      },
      {
        id: "cursor-warm-cache",
        title: "The repository on disk is a cache",
        level: "advanced",
        body: [
          "Once the log is authoritative, the repositories on disk change status entirely. They are no longer state that must be protected, tracked and health-checked; they are a warm cache, materialised from the log when a node needs one and discardable at any moment. The article's word for what that buys is stateless: nothing on a node is irreplaceable, so a node is interchangeable with any other node.",
          "That is the change that turns pets into cattle, and the consequences are mostly about what stops being necessary. No external database recording which machine holds which repository, because any machine can hold any repository. No continuous validation that replicas agree, because agreement is checked on every read against the log rather than maintained between peers. No careful repair of a divergent replica, because a divergent replica is thrown away and rebuilt from the log, which is strictly cheaper than reconciling it.",
          "Which node materialises which repository is then decided by rendezvous hashing rather than by a lookup. Every node can compute, from the repository's name and the current node list, which nodes should hold it: hash the name together with each node's name, sort the scores, take the top few. Because it is a computation rather than a stored mapping, there is nothing to keep current and nothing to be stale, and when the node list changes only the repositories whose top scores moved need to relocate. It is consistent hashing's cousin, and it handles weighting more cleanly.",
          "The replica count then becomes a per-repository dial rather than an architectural constant, which is the payoff for all of this. A large monorepo whose CI generates enormous read load can be materialised on hundreds of nodes, because replicas no longer participate in a consensus round and therefore no longer slow pushes down. At the other end, a tiny repository created by an agent can live on exactly one node, because the object store is the availability guarantee: if that node goes away, another materialises the repository from the log.",
          "It is worth noticing what the trade actually is. A read served by a node that does not yet hold the repository must wait for it to be materialised, which is a cold start, and the cost of that is proportional to the repository's size. The design does not eliminate that cost, it relocates it: cold starts happen on the read path instead of divergence happening on the write path, and a cold start is at least a failure mode that resolves itself.",
        ],
        why:
          "Making the on-disk repository a cache is what decouples the replica count from the write path, and that single decoupling is what the whole architecture was for. Spokes could not add readers without slowing writers because replicas were consensus participants; here they are caches, so the count can be one or hundreds according to the repository. Rendezvous hashing matters for the same reason the log does: a computed placement cannot go stale, so there is no mapping to maintain and nothing to be wrong.",
        inPractice:
          "The general form is worth recognising because it appears wherever a system stops treating local state as precious. A stateless application server materialises its cache on demand and is replaced rather than repaired. A CDN edge holds a copy that can be evicted at any moment because the origin is authoritative. In every case the enabling condition is the same: something else holds the truth, cheaply enough to rebuild from, which is exactly what a log in object storage is.",
        diagram: {
          caption: "Any node can hold any repository, because none of them holds the truth",
          columns: [
            [{ id: "wal", label: "Write-ahead log", sub: "the only authority", kind: "data" }],
            [{ id: "rv", label: "Rendezvous hashing", sub: "computed, never stale", kind: "service" }],
            [
              { id: "mono", label: "Monorepo", sub: "hundreds of replicas for CI", kind: "edge" },
              { id: "tiny", label: "Agent repository", sub: "one replica is enough", kind: "edge" },
            ],
            [
              { id: "disk", label: "Warm cache on disk", sub: "a normal Git repository", kind: "external" },
              { id: "cold", label: "Cold start", sub: "materialise on first read", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "wal", to: "rv", label: "name plus node list" },
            { from: "rv", to: "mono", label: "as many as reads need" },
            { from: "rv", to: "tiny", label: "the bucket is the backup" },
            { from: "mono", to: "disk", label: "materialised" },
            { from: "tiny", to: "cold", label: "the relocated cost" },
          ],
        },
        check: {
          prompt: "What does treating the on-disk repository as a cache make possible?",
          options: [
            "Setting the replica count per repository without slowing pushes down",
            "Serving reads directly from object storage without materialising anything",
            "Removing the need for packfiles, since the log holds every object",
            "Guaranteeing that every read is served by a node that already has it",
          ],
          correctIndex: 0,
          explain:
            "Replicas are no longer consensus participants, so adding them costs nothing on the write path. That is what lets a monorepo sit on hundreds of nodes for CI while an agent's repository sits on one, which is the decoupling the design exists to deliver.",
        },
        checks: [
          {
            prompt: "Why is rendezvous hashing preferred to a stored placement mapping?",
            options: [
              "It is computed from the name and node list, so it cannot go stale",
              "It guarantees an exactly even distribution across the available nodes",
              "It allows a repository to be moved without informing the other nodes",
              "It keeps related repositories together, which improves cache locality",
            ],
            correctIndex: 0,
            explain:
              "A stored mapping is a component that can be wrong, and a stale entry is a repository nobody can find. Because every node can compute the same answer from the same inputs, there is nothing to keep current.",
          },
          {
            prompt: "How is a replica that has diverged from the log repaired?",
            options: [
              "It is discarded and rebuilt, which is cheaper than reconciling it",
              "It is reconciled against a healthy peer holding the same repository",
              "It replays only the entries it is missing, applied in commit order",
              "It is quarantined until an operator decides which version is correct",
            ],
            correctIndex: 0,
            explain:
              "Nothing on a node is irreplaceable, so divergence is not a problem to solve. Throwing the cache away and materialising it again from the log removes an entire class of repair logic that a peer-consistency design has to get right.",
          },
          {
            prompt: "What cost does making the repository a cache introduce?",
            options: [
              "A cold start when a node must materialise a repository it lacks",
              "A write amplification, since every push is stored on every node",
              "A consistency gap, because a cache may serve an older reference",
              "A larger object store bill, since packs are duplicated per node",
            ],
            correctIndex: 0,
            explain:
              "The cost is relocated rather than removed: materialising a large repository takes time proportional to its size, and that lands on a read. It is a better failure mode than divergence on the write path, because it resolves itself.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "That repositories on disk are treated as a warm cache materialised from the log, that rendezvous hashing decides node placement, and that replica counts range from one for tiny repositories to hundreds for monorepos.",
          },
          {
            label: "Thaler and Ravishankar, A name-based mapping scheme for rendezvous (1996)",
            url: "https://www.eecs.umich.edu/techreports/cse/96/CSE-TR-316-96.pdf",
            supports: "The rendezvous hashing algorithm itself: score each node against the key, take the highest, with no stored mapping and minimal disruption when the node list changes.",
          },
        ],
      },
      {
        id: "cursor-read-path",
        title: "How a read proves it is current",
        level: "intermediate",
        body: [
          "This is the part of the design that repays the most attention, because it is where the correctness actually comes from. When a replica is asked to serve a read, it does not assume that whatever it holds is up to date. It asks the object store, using a conditional GET with the ETag it already has for the log's head.",
          "There are exactly two answers and both are cheap. A 304 Not Modified means nothing has changed since the version the replica holds, so it can serve immediately from its warm on-disk repository; the article reports that this metadata-only operation takes less than 10ms on average. A 200 means the log has advanced and comes with the latest index, so the replica catches up on the entries it is missing before answering, and is then current by construction.",
          "So the guarantee is not that replication succeeded. It is that a stale replica cannot serve a stale answer, because it finds out that it is stale before it answers. That is a materially different property from the usual arrangement, where a replica serves whatever it has and the system's consistency is whatever the replication lag happens to be, and it is why the design can claim that every view of every repository is fully consistent while replicating optimistically.",
          "The cost is one small round trip to the object store per read, and this is the trade to weigh rather than skim. Ten milliseconds is a great deal next to a local disk read and almost nothing next to cloning a repository, which is what makes it acceptable here: Git operations are large enough that a fixed 10ms verification disappears into them, while the same overhead on a per-key cache lookup would be absurd. The technique is not universal; it fits because of the size of the operations it protects.",
          "It is also what makes the write path's promise mean something. Because pushes are linearizable through the log and every read verifies against the log, a client that has just been told its push succeeded will see that push from any replica it subsequently reads from, which is read-your-own-writes without pinning anybody to anything. The two halves of the design are one mechanism seen from two directions.",
        ],
        why:
          "Verifying on read rather than trusting replication is what buys consistency without a consensus protocol. The usual arrangement makes correctness depend on replication having worked, so the consistency of the system is whatever the lag is; here a replica discovers it is behind before it answers, so replication is free to be unreliable. The reason it is affordable is the ratio: a 10ms metadata check is invisible inside a Git operation and would be ruinous inside a cache lookup.",
        inPractice:
          "This is the same conditional request that HTTP caching has always used, applied to a different question. A browser sends If-None-Match and gets a 304 to avoid transferring a body it already has; here a replica sends the same thing to avoid serving content it should no longer serve. Worth remembering as a general technique: a cheap conditional check in front of an expensive operation converts a correctness assumption into a verified fact.",
        diagram: {
          caption: "Ask before answering, so a stale replica cannot serve a stale answer",
          columns: [
            [{ id: "read", label: "Read request", sub: "clone, fetch, browse", kind: "client" }],
            [{ id: "rep", label: "Replica", sub: "holds an ETag for the log head", kind: "service" }],
            [
              { id: "not", label: "304 Not Modified", sub: "under 10ms on average", kind: "data" },
              { id: "adv", label: "200: new index", sub: "the log has moved on", kind: "data" },
            ],
            [
              { id: "serve", label: "Serve from disk", sub: "warm cache, current", kind: "external" },
              { id: "catch", label: "Catch up first", sub: "then serve, current", kind: "external" },
            ],
          ],
          edges: [
            { from: "read", to: "rep", label: "arrives anywhere" },
            { from: "rep", to: "not", label: "conditional GET" },
            { from: "rep", to: "adv", label: "conditional GET" },
            { from: "not", to: "serve", label: "nothing changed" },
            { from: "adv", to: "catch", label: "replay the gap" },
          ],
        },
        check: {
          prompt: "A replica receives a read. What does it do before answering?",
          options: [
            "A conditional GET against the log, to find out whether it is stale",
            "A comparison of its reference tips against a peer holding the same repo",
            "A full re-materialisation of the repository from the log, then serves",
            "Nothing, since gossip replication will already have delivered the update",
          ],
          correctIndex: 0,
          explain:
            "Correctness comes from checking rather than from replication having worked. A 304 means the replica is current and can serve immediately; a 200 carries the new log index, so it catches up first and is then current by construction.",
        },
        checks: [
          {
            prompt: "Why is a 10ms verification per read acceptable here but not in a cache?",
            options: [
              "Git operations are large enough that a fixed check disappears into them",
              "Object storage charges nothing for requests that return 304 Not Modified",
              "The check runs in parallel with the read, so it adds no latency at all",
              "A cache can tolerate staleness, so verification is never needed there",
            ],
            correctIndex: 0,
            explain:
              "It is a ratio argument. Ten milliseconds is invisible inside a clone or a fetch and enormous next to a sub-millisecond key lookup, which is why the technique fits this workload and not every workload.",
          },
          {
            prompt: "What does verifying on read let the replication layer stop guaranteeing?",
            options: [
              "That an update actually reached every replica before it is read",
              "That updates are applied to each replica in their committed order",
              "That the log itself is durable once a push has been acknowledged",
              "That two concurrent pushes to one branch are ordered against each other",
            ],
            correctIndex: 0,
            explain:
              "Delivery becomes an optimisation rather than a correctness requirement, because a replica that missed an update discovers the gap before answering. Ordering and durability still come from the log, and are not what replication was providing.",
          },
          {
            prompt: "Why does this give read-your-own-writes without pinning a client anywhere?",
            options: [
              "Pushes are ordered in the log, and every read verifies against the log",
              "The client carries its last known log index in each subsequent request",
              "A push is broadcast synchronously to every replica before it returns",
              "Reads are routed to the same replica that accepted the client's push",
            ],
            correctIndex: 0,
            explain:
              "The acknowledgement means the push is in the log, and any replica checks the log before answering, so it cannot serve a view that predates the push. No session affinity and no client-side bookkeeping is required.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "That replicas perform a conditional GET with an ETag, that a 304 is a metadata-only operation taking less than 10ms on average, and that a 200 returns the latest log index for catch-up before the read is served.",
          },
        ],
      },
      {
        id: "cursor-gossip",
        title: "Replication that is allowed to fail",
        level: "advanced",
        body: [
          "Given that every read verifies against the log, replication no longer has a correctness job. Its only job is to make the common case fast by getting updates to replicas before anybody asks for them, and something whose only job is to be an optimisation can be built very differently from something that has to be right.",
          "So it is gossip over UDP. A node that accepts a push tells the others, best effort, in a datagram that may simply not arrive. There is no acknowledgement, no retransmission and no delivery guarantee, and the article is direct about why that is acceptable: a lost packet costs a replica one 200 instead of one 304 on its next read, which is to say it costs one catch-up that would have happened anyway. Nothing is incorrect, only slightly slower.",
          "The sentence worth taking from this section is the design goal it states: always correct when degraded, and always fast when healthy. Those two properties usually pull against each other, and the reason they do not here is that they have been assigned to different mechanisms. Correctness lives entirely in the conditional read against the log. Speed lives entirely in the gossip. Neither mechanism is trying to provide both, so neither has to be compromised for the other.",
          "That separation is the transferable idea, and it inverts the usual instinct. Most systems make replication reliable and then read from replicas hopefully; this one makes replication unreliable and reads carefully. The second arrangement is easier to build, because an unreliable broadcast has no failure modes worth the name, and it degrades better, because a replication outage produces slower reads rather than wrong ones. It is also what makes hundreds of replicas practical. Reliable delivery to hundreds of nodes is an increasingly expensive proposition, with acknowledgement tracking and retry state per peer, and it is exactly the cost that made adding replicas painful in the consensus design. Fire-and-forget datagrams cost the sender almost nothing per additional recipient, so the replica count stops being a factor in what replication costs.",
        ],
        why:
          "Assigning correctness and speed to different mechanisms is what lets each be built for one purpose. Because the conditional read makes staleness self-correcting, the replication layer can be a best-effort UDP broadcast with no acknowledgements, which has almost no failure modes and no per-peer cost. The usual arrangement, reliable replication plus hopeful reads, is harder to build and degrades worse, because a replication failure produces incorrect answers rather than slower ones.",
        inPractice:
          "The general principle is that a component's guarantees should be as weak as the system can tolerate, because weaker guarantees are cheaper and fail less interestingly. Cache invalidation messages are the everyday version: a lost invalidation is survivable if entries are versioned or expire, so the delivery mechanism can be cheap, whereas a design where correctness depends on the invalidation arriving needs that delivery to be reliable and will still be wrong occasionally.",
        diagram: {
          caption: "Correctness in one mechanism, speed in another, neither compromised",
          columns: [
            [{ id: "push", label: "Push accepted", sub: "already in the log", kind: "client" }],
            [
              { id: "gossip", label: "Gossip over UDP", sub: "no acks, no retries", kind: "queue" },
              { id: "rel", label: "Reliable delivery", sub: "per-peer state, costly at scale", kind: "queue", alternative: true },
            ],
            [
              { id: "got", label: "Packet arrives", sub: "replica already current", kind: "service" },
              { id: "lost", label: "Packet lost", sub: "replica does not know yet", kind: "service", alternative: true },
            ],
            [
              { id: "f304", label: "Next read: 304", sub: "fast when healthy", kind: "external" },
              { id: "f200", label: "Next read: 200", sub: "correct when degraded", kind: "external" },
            ],
          ],
          edges: [
            { from: "push", to: "gossip", label: "best effort" },
            { from: "push", to: "rel", label: "the usual instinct" },
            { from: "gossip", to: "got", label: "usually" },
            { from: "gossip", to: "lost", label: "sometimes" },
            { from: "got", to: "f304", label: "serve at once" },
            { from: "lost", to: "f200", label: "catch up, then serve" },
          ],
        },
        check: {
          prompt: "Why is best-effort UDP acceptable as the replication mechanism?",
          options: [
            "A lost packet costs one catch-up on the next read, not a wrong answer",
            "Packet loss between nodes in one data centre is rare enough to ignore",
            "The log retransmits any update that no replica acknowledged receiving",
            "Reads are routed away from replicas that have missed a recent update",
          ],
          correctIndex: 0,
          explain:
            "Because every read verifies against the log first, a replica that missed an update finds out before it answers. The gossip is purely an optimisation, so losing some of it degrades speed rather than correctness.",
        },
        checks: [
          {
            prompt: "What does always correct when degraded, always fast when healthy describe?",
            options: [
              "Correctness and speed assigned to two separate mechanisms",
              "A replica that falls back to the object store when peers are down",
              "A system tuned so that the degraded path is also the fast path",
              "Two consistency levels the client can choose between per request",
            ],
            correctIndex: 0,
            explain:
              "The conditional read against the log provides correctness on its own, and the gossip provides speed on its own. Because neither mechanism is trying to deliver both properties, neither has to be compromised for the other.",
          },
          {
            prompt: "Why does unreliable replication scale to hundreds of replicas better?",
            options: [
              "A fire-and-forget datagram costs the sender almost nothing per peer",
              "Fewer replicas need the update, since only the busy ones are told",
              "Replicas gossip onward to each other, so the sender contacts one",
              "The object store fans the update out rather than the accepting node",
            ],
            correctIndex: 0,
            explain:
              "Reliable delivery means acknowledgement tracking and retry state per peer, which is exactly the per-replica cost that made adding replicas painful in the consensus design. Removing the guarantee removes the per-replica bookkeeping with it.",
          },
          {
            prompt: "Which everyday mechanism has the same shape as this gossip layer?",
            options: [
              "Cache invalidation, where entries are also versioned or expiring",
              "A dead letter queue, which preserves what could not be processed",
              "A synchronous replica kept for durability rather than for reads",
              "A health check, which removes a failing node from the pool",
            ],
            correctIndex: 0,
            explain:
              "If entries carry a version or a short lifetime, a lost invalidation is survivable and the delivery mechanism can be cheap. If correctness depends on the message arriving, delivery has to be reliable and will still occasionally fail.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "That replication is optimistic, using gossip UDP packets around the cluster, that packet loss is acceptable because every read verifies consistency against the object store, and the stated goal of being always correct when degraded and always fast when healthy.",
          },
        ],
      },
      {
        id: "cursor-numbers",
        title: "The numbers, and where the bottleneck moved",
        level: "advanced",
        body: [
          "The measurements are what turn the argument into evidence, and there are three worth holding. On S3 Standard the system sustains up to 120 pushes per second while simultaneously compacting and replicating the compacted data to every other node. On S3 Express One Zone, the lower-latency variant, it exceeds 300 pushes per second. And stress testing showed linear scaling for reads up to 100 replicas with no regression in push throughput at all.",
          "That third number is the claim the whole architecture was built to make. In the consensus design, replicas and push throughput were coupled by the protocol, so reads could only be scaled by making writes worse. Here they are independent, and the measurement says so: a hundredfold increase in read capacity for no measurable write cost. Everything else in the design is machinery in service of that one property.",
          "The second number is interesting for a different reason: what it says about where the limit now sits. Moving to faster storage raised push throughput by about two and a half times and then stopped being the constraint, because the system became bottlenecked by the speed at which Git can compact the on-disk data. The bottleneck moved out of the storage layer and into Git itself, which is the honest sign that the storage problem has been solved as far as this design can solve it. Optimising the object store further would now buy nothing.",
          "Compaction is also where the design gets one more benefit that is easy to skip past. Only the primary compacts, and the result is applied to both its on-disk repository and the log at once, so every other replica downloads the already-compacted packs from the object store rather than repacking the same data itself. The article's phrase for this is trading bandwidth for CPU, and it removes a genuine hazard from the previous generation, where repacking a large repository across several nodes was an availability risk on all of them at the same time.",
          "One last property is worth naming because it comes free and is the sort of thing you only appreciate after an incident. Every push is in the log, permanently, which means the system has a complete and authoritative record of what happened without any external database keeping it. The article notes this as what lets a Git bug be analysed and remediated retrospectively, and that is a genuine operational difference: the question of what state a repository was in last Tuesday is a lookup rather than an investigation.",
        ],
        why:
          "The number that matters is the one that shows the coupling gone: a hundred read replicas with no push throughput regression. That is what the log, the warm cache and the unreliable gossip were all for, and without the measurement it would only be an argument. The second lesson is where the bottleneck went: once faster storage stopped helping and Git's own compaction became the limit, the storage problem was as solved as this design can make it, and further work on the object store would be optimising something that is no longer the constraint.",
        inPractice:
          "Watching where a bottleneck moves is the honest way to know when to stop. The pattern to copy is the compaction one: do the expensive transformation once, centrally, publish the result, and let everyone else download it rather than recompute it. A build cache does this, a CDN doing image transformation at the edge does this, and a materialised view does this. In each case the alternative is every consumer spending CPU on identical work.",
        diagram: {
          caption: "Reads scale to a hundred replicas; the limit is now Git, not storage",
          columns: [
            [{ id: "std", label: "S3 Standard", sub: "up to 120 pushes/s", kind: "data" },
             { id: "exp", label: "S3 Express One Zone", sub: "over 300 pushes/s", kind: "data" }],
            [{ id: "git", label: "Git compaction", sub: "the new bottleneck", kind: "service" }],
            [{ id: "prim", label: "Primary compacts", sub: "applied to disk and log", kind: "service" }],
            [{ id: "reps", label: "100 replicas", sub: "download compacted packs", kind: "edge" },
             { id: "reads", label: "Linear read scaling", sub: "no push regression", kind: "external" }],
          ],
          edges: [
            { from: "std", to: "git", label: "storage was the limit" },
            { from: "exp", to: "git", label: "now it is not" },
            { from: "git", to: "prim", label: "done in one place" },
            { from: "prim", to: "reps", label: "bandwidth for CPU" },
            { from: "reps", to: "reads", label: "the claim, measured" },
          ],
        },
        check: {
          prompt: "Which measurement is the one the whole architecture exists to produce?",
          options: [
            "Linear read scaling to 100 replicas with no push throughput regression",
            "Over 300 pushes per second on a lower-latency storage class",
            "A conditional metadata check completing in under 10ms on average",
            "Up to 120 pushes per second while compacting and replicating",
          ],
          correctIndex: 0,
          explain:
            "In the consensus design, read capacity and write latency were coupled with the wrong sign. Decoupling them is what the log, the warm cache and the unreliable gossip were all in service of, and this is the number that shows it worked.",
        },
        checks: [
          {
            prompt: "After moving to faster storage, what became the constraint?",
            options: [
              "Git's own speed at compacting the data on disk",
              "The bandwidth available for replicating packs to peers",
              "The rate at which conditional GETs could be issued",
              "Contention on the compare-and-swap against the log head",
            ],
            correctIndex: 0,
            explain:
              "Throughput rose by about two and a half times and then stopped responding to storage improvements, which is the sign that the storage problem is solved as far as this design solves it. Further work on the object store would optimise something that is no longer the limit.",
          },
          {
            prompt: "Why does only the primary perform compaction?",
            options: [
              "The result is published, so replicas download it instead of recomputing",
              "Compaction requires the write lock, which only the primary can hold",
              "Replicas lack the full object graph needed to compute the deltas",
              "Compacting on a replica would invalidate its ETag for the log head",
            ],
            correctIndex: 0,
            explain:
              "Doing the expensive transformation once and publishing the result means every other replica trades bandwidth for CPU. It also removes the hazard of repacking a large repository on several nodes at once, which put all of them at risk simultaneously.",
          },
          {
            prompt: "What does keeping every push in the log give operationally?",
            options: [
              "An authoritative history, so past state is a lookup not an enquiry",
              "A rollback mechanism that can revert any push after the fact",
              "A guarantee that no replica can ever diverge from the primary",
              "A way to rebuild a repository without contacting the object store",
            ],
            correctIndex: 0,
            explain:
              "The provenance comes free because the log is already the source of truth. Asking what state a repository was in at some past moment becomes a query rather than an investigation, with no external database maintaining it.",
          },
        ],
        sources: [
          {
            label: "Cursor, Git at any scale (2026)",
            url: "https://cursor.com/blog/git-at-any-scale",
            supports: "The throughput figures quoted here: up to 120 pushes per second on S3 Standard while compacting and replicating, over 300 on S3 Express One Zone before becoming bottlenecked by Git's compaction speed, and consistent linear read scaling to 100 replicas with no push throughput regression.",
          },
          {
            label: "AWS, S3 Express One Zone",
            url: "https://aws.amazon.com/s3/storage-classes/express-one-zone/",
            supports: "That the storage class used for the higher figure is a single-zone, lower-latency variant, which is why the comparison isolates storage latency as the variable.",
          },
        ],
      },
    ],
  },
  {
    id: "openai-agents",
    title: "OpenAI: ten thousand agents on a Navier-Stokes result",
    summary:
      "What was actually claimed and what was not, the shape of a ten thousand agent run, the message and token economics, and why a Lean proof settles less than it appears to.",
    track: "dissection",
    subject: {
      title: "On the Navier-Stokes Millennium Prize Problem",
      url: "https://openai.com/index/navier-stokes-solution/",
      publisher: "OpenAI",
      published: "2026-09-08",
      note: "Worth dissecting for the orchestration rather than the mathematics: it is the most detailed public account of running agents at this scale, and the caveats OpenAI states about it are as instructive as the result.",
    },
    topics: [
      {
        id: "oai-what-was-claimed",
        title: "What was claimed, and what was not",
        level: "intermediate",
        body: [
          "Start here, because the headline version of this story is wrong in a way that matters. The claim is that a proof was produced showing that the three-dimensional incompressible Navier-Stokes equations can develop a singularity in finite time, with a smooth forcing term applied. Not the unforced equations. The forcing term is in the statement, and leaving it out is the difference between a specific technical result and a claim about one of the seven Millennium Prize Problems.",
          "The distinction is not a quibble, and the reason is in how the Clay Mathematics Institute wrote the problem. Fefferman's official description offers four statements, any one of which would qualify: two assert existence and smoothness, and two assert breakdown. The breakdown statements permit a forcing term subject to decay conditions, which is why this result targets those rather than being outside the problem entirely. So the honest description is that it addresses a recognised route to the prize, and on the letter of statement C that reading is not itself seriously contested, and whether the formalisation states the route faithfully is the separate question the Lean topic returns to.",
          "The substantive dispute is about significance rather than wording. Luis Silvestre of the University of Chicago, quoted by Scientific American, put it as 'The Clay problem is settled, but the main problem for the Navier-Stokes equations is not', because most research has concerned the unforced equations. Diego Cordoba answers that all fluids we know of are under some kind of external force, so the forced setting is not artificial. Scientific American also reports that three mathematicians have posted a proof that the blowup disappears if the force is removed, so OpenAI's method cannot be extended to the unforced problem. Whether the result counts as the Millennium Problem therefore turns on a judgement about what the problem was meant to ask, which the Clay rules leave to the community over their two years.",
          "OpenAI is explicit that it does not intend to claim the prize, and the process explains why that is not modesty. The Clay rules require publication in a peer-reviewed mathematics journal, followed by at least two years, followed by general acceptance in the community. None of those has happened. A published manuscript and a machine-checked formalisation are evidence offered for scrutiny, and the scrutiny is the part that has not begun.",
          "What was published is a manuscript of around 166 pages, titled after finite-time blowup, together with a formalisation in Lean. That is a substantially more checkable artefact than a claim on its own, and it is the right thing to have released. It is also not the same as a verified solution to the Millennium Problem, and the gap between those two things is the subject of the last topic in this card.",
          "The reason to open a technical dissection with a section on framing is that this is the engineering lesson, not a disclaimer attached to one. A system that produces a result also produces a claim about that result, and the claim is where almost all of the failures live: too strong, insufficiently scoped, or stated in a way that invites a reader to hear something the evidence does not support. Getting the scope of a claim right is part of the work, and it is the part that is easiest to skip when the result is exciting.",
        ],
        why:
          "The forcing term is the whole distinction between a specific result and a solved Millennium Problem, and every summary that dropped it produced a claim the evidence does not support. The transferable point is that the scope of a claim is part of the deliverable: a system that generates a result and a system that states what the result means are the same system, and the second half is where the errors concentrate.",
        inPractice:
          "This is the same discipline as a benchmark that names its conditions. A latency figure without the percentile, the concurrency and the hardware is not a measurement, it is an advertisement, and the honest version is longer and less quotable. Anyone publishing a result from an automated system inherits this problem, because the system will produce numbers faster than anyone can qualify them.",
        diagram: {
          caption: "The claim, the conditions on it, and the process that has not run yet",
          columns: [
            [{ id: "res", label: "The result", sub: "finite-time blowup, 3D Navier-Stokes", kind: "client" }],
            [
              { id: "force", label: "With smooth forcing", sub: "what was actually proved", kind: "data" },
              { id: "unforced", label: "Without forcing", sub: "not what was proved", kind: "data", alternative: true },
            ],
            [{ id: "clay", label: "Clay C and D", sub: "breakdown, forcing permitted", kind: "service" }],
            [
              { id: "proc", label: "Journal, two years", sub: "then general acceptance", kind: "external" },
              { id: "noclaim", label: "Prize not claimed", sub: "OpenAI states this", kind: "external" },
            ],
          ],
          edges: [
            { from: "res", to: "force", label: "as stated" },
            { from: "res", to: "unforced", label: "as reported" },
            { from: "force", to: "clay", label: "targets these" },
            { from: "clay", to: "proc", label: "requires all three" },
            { from: "proc", to: "noclaim", label: "none has happened" },
          ],
        },
        check: {
          prompt: "What is the specific condition on the published result that most summaries dropped?",
          options: [
            "It concerns the equations with a smooth forcing term applied",
            "It concerns the two-dimensional rather than the three-dimensional case",
            "It establishes smoothness rather than the breakdown of a solution",
            "It holds only for the periodic domain rather than for all of space",
          ],
          correctIndex: 0,
          explain:
            "The forcing term is in the statement, and it is the difference between a specific technical result and a claim about the unforced Millennium Problem. Clay's breakdown statements do permit forcing, so this is a recognised route rather than an unrelated result, and whether the formal statement meets Fefferman's conditions is what is under review.",
        },
        checks: [
          {
            prompt: "Why does OpenAI not intend to claim the Millennium Prize?",
            options: [
              "The rules need a journal publication, two years, then acceptance",
              "The prize excludes results produced with machine assistance",
              "The proof addresses a statement Clay does not recognise at all",
              "The formalisation has not yet been checked by the Lean compiler",
            ],
            correctIndex: 0,
            explain:
              "The Clay process requires peer-reviewed publication, a waiting period of at least two years, and general acceptance in the mathematical community. None of that has happened yet, so the question is premature rather than settled either way.",
          },
          {
            prompt: "What did OpenAI publish alongside the announcement?",
            options: [
              "A manuscript of around 166 pages and a Lean formalisation",
              "The complete transcript of every message the agents exchanged",
              "The weights of the model that produced the result, for checking",
              "A dataset of the intermediate lemmas each group of agents proved",
            ],
            correctIndex: 0,
            explain:
              "A written proof plus a machine-checkable formalisation is a substantially more checkable artefact than a claim on its own, which is the right thing to have released. It is still not the same as a verified solution to the prize problem.",
          },
          {
            prompt: "What is the transferable engineering lesson from the framing?",
            options: [
              "Scoping the claim is part of the work, not a caveat added after",
              "Results from automated systems should be withheld until peer reviewed",
              "A formal proof is the only acceptable evidence for a strong claim",
              "Announcements should quote no numbers that cannot be reproduced",
            ],
            correctIndex: 0,
            explain:
              "A system that produces a result also produces a claim about it, and the claim is where the failures concentrate: too strong, insufficiently conditioned, or phrased so a reader hears more than the evidence supports. That is the same discipline as a benchmark naming its conditions.",
          },
        ],
        sources: [
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "The claim as stated, that the dynamics can develop a singularity in finite time, the accompanying writeup and Lean formalisation, and that OpenAI does not intend to claim the prize.",
          },
          {
            label: "Fefferman, Existence and smoothness of the Navier-Stokes equation (Clay Mathematics Institute)",
            url: "https://www.claymath.org/wp-content/uploads/2022/06/navierstokes.pdf",
            supports: "The four qualifying statements, and that the breakdown statements permit a forcing term subject to decay conditions while the existence statements require it to vanish.",
          },
          {
            label: "Clay Mathematics Institute, rules for the Millennium Prizes",
            url: "https://www.claymath.org/millennium-problems/millennium-prize-problems/",
            supports: "That a solution must be published in a peer-reviewed journal and have general acceptance in the mathematics community after at least two years.",
          },
        ],
      },
      {
        id: "oai-topology",
        title: "The shape of a ten thousand agent run",
        level: "advanced",
        body: [
          "The system is described as coordinating agents running on an internal model, subdivided into groups, with agents able to communicate with others in their own group. The Navier-Stokes work involved on the order of ten thousand concurrent agents. The two structural details worth extracting are that the population was partitioned rather than flat, and that communication was scoped to the partition rather than global.",
          "Both of those are the obvious engineering answer to the obvious problem, which is that a flat population of ten thousand communicating peers is not a system, it is a broadcast storm.",
          "Communication cost between n participants who can all talk to each other grows with the square of n, so ten thousand peers is on the order of fifty million possible channels and no useful signal in any of them. Partitioning into groups makes the cost linear in the number of groups and quadratic only within one, which is the same argument as sharding, and the same argument as a service mesh preferring a hierarchy to a full graph.",
          "Cross-group communication then needs a deliberate mechanism, and the account names one: Codex was used to consolidate promising intermediate ideas from different groups. That is a reduce step. Groups explore independently, something reads across them and pulls out what is worth propagating, and the result seeds further work. It is map-reduce with a language model as the reducer, and the shape is much older than the tooling.",
          "There is an earlier phase reported that is more instructive than the headline, because it shows the resource allocation being managed rather than simply spent. Nearly a hundred agents worked for about fifty hours on the related Euler equations before resources were redirected. That is a bet placed, won and then built on: OpenAI says the arm produced a disproof of regularity for the Euler equations, agents were moved over from other problems, and the result was handed to the Navier-Stokes agents as a starting point. It is what a search over an expensive space has to look like: run cheap exploratory arms, decide, and concentrate the budget on the one that is moving.",
          "The timeline gives the whole thing a scale. Training of the model began on 28 August, agents were launched on 1 September, and the result was reached on 5 September, about 88 hours after the first agents started. Then a further 17 hours of formalisation and checking. So the compute is enormous and the wall-clock is four days, which is the trade being demonstrated: an embarrassingly parallel search converts money into elapsed time at a rate no individual can match.",
        ],
        why:
          "Partitioning with scoped communication is the load-bearing decision, because all-to-all messaging between ten thousand participants is quadratic and produces no usable signal. Groups make the exploration parallel and the coordination affordable, and a separate consolidation step is then required to move an insight between them. The earlier hundred-agent arm, which succeeded after fifty hours and seeded the larger run, is the part worth copying: an expensive search needs explicit reallocation, not just scale.",
        inPractice:
          "The topology is the one every large-scale search converges on, whichever era it belongs to. Genetic algorithms use island models with occasional migration for the same reason: fully mixed populations lose diversity and cost too much to synchronise. Distributed hyperparameter search runs independent trials with a scheduler that kills the unpromising ones, which is the same reallocation decision. The scoped-communication-plus-consolidation shape is not novel here, and that is what makes it credible.",
        diagram: {
          caption: "Groups explore in parallel; a consolidation step moves ideas between them",
          columns: [
            [{ id: "prob", label: "The problem", sub: "one target, huge search space", kind: "client" }],
            [
              { id: "g1", label: "Group", sub: "agents talk within it", kind: "service" },
              { id: "g2", label: "Group", sub: "agents talk within it", kind: "service" },
              { id: "g3", label: "Group", sub: "~10,000 agents in total", kind: "service" },
              { id: "flat", label: "One flat population", sub: "quadratic, no signal", kind: "service", alternative: true },
            ],
            [{ id: "cons", label: "Consolidation", sub: "Codex reads across groups", kind: "edge" }],
            [
              { id: "euler", label: "Euler arm succeeded", sub: "~100 agents, ~50 hours", kind: "external", alternative: true },
              { id: "res", label: "Result at 88 hours", sub: "then 17 hours in Lean", kind: "external" },
            ],
          ],
          edges: [
            { from: "prob", to: "g1", label: "partitioned" },
            { from: "prob", to: "g2", label: "partitioned" },
            { from: "prob", to: "g3", label: "partitioned" },
            { from: "prob", to: "flat", label: "the naive shape" },
            { from: "g1", to: "cons", label: "promising ideas" },
            { from: "g2", to: "cons", label: "promising ideas" },
            { from: "cons", to: "res", label: "seeds further work" },
            { from: "cons", to: "euler", label: "result handed on", async: true },
          ],
        },
        check: {
          prompt: "Why partition ten thousand agents into groups with communication scoped inside each?",
          options: [
            "All-to-all messaging is quadratic and produces no usable signal",
            "Groups let each one be trained on a different mathematical subfield",
            "A group is the unit of billing, so the cost can be attributed per arm",
            "Scoping messages is required because the context window is finite",
          ],
          correctIndex: 0,
          explain:
            "Ten thousand peers who can all address each other is on the order of fifty million channels, which is a broadcast storm rather than a system. Partitioning keeps the coordination cost linear in groups and quadratic only within one, which is the same argument as sharding.",
        },
        checks: [
          {
            prompt: "How did an insight move from one group to another?",
            options: [
              "A consolidation step read across groups and propagated what mattered",
              "Groups were periodically merged, so their members became peers",
              "Every group broadcast its conclusions to all the others directly",
              "A shared scratchpad was writable by any agent in any of the groups",
            ],
            correctIndex: 0,
            explain:
              "The account describes Codex being used to consolidate promising intermediate ideas from different groups. That is a reduce step: explore independently, read across, propagate what is worth propagating, and seed further work with it.",
          },
          {
            prompt: "What does the earlier Euler arm demonstrate about the search?",
            options: [
              "Budget being reallocated deliberately after a small arm succeeded",
              "That the Euler equations turned out to be the harder problem",
              "That a hundred agents is too few to make progress on anything",
              "That the model needed retraining before the work could continue",
            ],
            correctIndex: 0,
            explain:
              "Nearly a hundred agents worked about fifty hours on the related problem and produced a result, after which resources were redirected and the result was passed to the Navier-Stokes agents. An expensive search needs explicit reallocation: run cheap exploratory arms, evaluate, and concentrate the budget on whichever is moving.",
          },
          {
            prompt: "What does the four-day wall clock against enormous compute demonstrate?",
            options: [
              "A parallel search converting money into elapsed time",
              "That the model had already solved the problem during training",
              "That coordination overhead was negligible at this scale",
              "That the same result is reachable by a single agent, more slowly",
            ],
            correctIndex: 0,
            explain:
              "Agents launched on 1 September and the result came on 5 September, roughly 88 hours later, with a further 17 hours of formalisation. The trade being demonstrated is that an embarrassingly parallel search buys elapsed time with compute.",
          },
        ],
        sources: [
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "That agents were subdivided into groups able to communicate within them, that the Navier-Stokes group involved roughly ten thousand concurrent agents, and the timeline of 88 hours to the result plus 17 hours of formalisation.",
          },
          {
            label: "VentureBeat, OpenAI solves longstanding math problem with a 10,000-agent swarm",
            url: "https://venturebeat.com/technology/openai-solves-longstanding-math-problem-with-10-000-agent-swarm-but-cant-rule-out-benefitting-from-a-researchers-private-codex-data",
            supports: "The reported detail of the earlier phase, nearly a hundred agents working about fifty hours on the related Euler equations before resources were redirected, and that Codex was used to consolidate ideas across groups.",
          },
        ],
      },
      {
        id: "oai-economics",
        title: "2.7 million messages and 130 billion tokens",
        level: "advanced",
        body: [
          "The reported figures are unusually specific and worth doing arithmetic on, because the arithmetic is where the intuition comes from. Across all of the mathematical problems attempted, the agents exchanged 4.9 million messages and generated roughly 300 billion output tokens. The Navier-Stokes work alone accounted for 2.7 million messages and approximately 130 billion output tokens. Divide those by the population and the picture sharpens considerably. Ten thousand agents and 2.7 million messages is about 270 messages per agent across the run. Ten thousand agents and 130 billion output tokens is about 13 million output tokens each. If all ten thousand agents had run for the whole 88 hours that would be roughly 40 output tokens per second each, but they did not: the early part of the window was the arm of nearly a hundred agents on the Euler equations, and OpenAI gives ten thousand only as an order of magnitude of concurrency, so the true per-agent rate is unknown and was probably higher while the full population was running.",
          "Two things follow from those numbers. The first is that this is not a chat workload, it is a batch compute workload that happens to be expressed in tokens, and it should be reasoned about the way any large batch job is: total throughput, cost per unit of work, and whether the result justified the spend. The second is that the message count is small relative to the token count, about 48,000 output tokens per message, which says the agents were producing substantial artefacts rather than conversing. That is the right shape. An agent population whose token budget goes into coordination rather than into work is a population doing very little.",
          "The ratio between the two problems is also informative: Navier-Stokes took roughly 55 per cent of the messages and 43 per cent of the output tokens of the whole programme, so it was the largest single consumer but not the only one. That is what a portfolio looks like rather than a single bet, and it is consistent with several problems being attempted in parallel: several things were being tried and the accounting reflects it.",
          "The honest caveat is that output tokens are not the cost. Input tokens are not reported, and in an agent system they usually dominate, because every step re-reads context, tool results and other agents' messages. A system generating 130 billion output tokens is plausibly reading many times that, which is why the public figure is a lower bound on the work rather than a measure of it. Anyone estimating the cost of something like this from the output count alone will be out by a large multiple, and the direction of the error is always the same.",
        ],
        why:
          "The useful move is to divide the totals by the population, because the aggregates are unintuitive and the per-agent numbers are not: roughly 270 messages and 13 million output tokens each, which would be about 40 output tokens per second if the whole population had run for all 88 hours, a figure to treat as a rough order of magnitude because the population was not constant. That reframes the run as a batch compute job rather than a conversation. The ratio matters too: 48,000 output tokens per message means the budget went into producing artefacts rather than into coordination, which is the shape a working agent population should have.",
        inPractice:
          "The lower-bound problem is the one to carry into any estimate. Output tokens are the visible number and input tokens are usually the larger one, because agent steps re-read context, tool output and each other's messages, and caching changes the price of that without removing it. Anyone sizing an agent system from a published output-token figure should expect to be low by a multiple, which is the same error as sizing a database from its write volume while ignoring reads.",
        diagram: {
          caption: "Divide by the population, and it stops being a conversation",
          columns: [
            [{ id: "total", label: "Whole programme", sub: "4.9M messages, ~300B output tokens", kind: "client" }],
            [{ id: "ns", label: "Navier-Stokes", sub: "2.7M messages, ~130B tokens", kind: "data" }],
            [
              { id: "per", label: "Per agent", sub: "~270 messages, ~13M tokens", kind: "service" },
              { id: "rate", label: "Per agent, per sec", sub: "~40 if all ran 88 hours", kind: "service" },
            ],
            [
              { id: "artefact", label: "~48k per message", sub: "producing, not chatting", kind: "external" },
              { id: "input", label: "Input unreported", sub: "usually the larger number", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "total", to: "ns", label: "the largest single arm" },
            { from: "ns", to: "per", label: "divide by 10,000" },
            { from: "per", to: "rate", label: "if sustained 88 hours" },
            { from: "per", to: "artefact", label: "tokens per message" },
            { from: "ns", to: "input", label: "a lower bound on the work" },
          ],
        },
        check: {
          prompt: "Roughly what does 130 billion output tokens across 10,000 agents work out to each?",
          options: [
            "About 13 million output tokens per agent over the whole run",
            "About 130 million output tokens per agent over the whole run",
            "About 1.3 million output tokens per agent over the whole run",
            "About 130,000 output tokens per agent over the whole run",
          ],
          correctIndex: 0,
          explain:
            "130 billion divided by ten thousand is 13 million each. Spread over 88 hours that would be roughly 40 output tokens per second per agent, but only as an order of magnitude since the population was not constant across the window, which is why this is better reasoned about as a batch compute job than as a conversation.",
        },
        checks: [
          {
            prompt: "What does about 48,000 output tokens per message suggest about the run?",
            options: [
              "The budget went into producing artefacts rather than coordinating",
              "Messages were batched, so each one carried many agents' output",
              "Agents were mostly idle, waiting on a small number of long messages",
              "Coordination dominated, which is why the message count is so high",
            ],
            correctIndex: 0,
            explain:
              "A high token-to-message ratio means each exchange carried substantial work rather than conversational back-and-forth. An agent population spending its budget on coordination rather than on output is a population achieving very little.",
          },
          {
            prompt: "Why is the output token figure a lower bound on the work done?",
            options: [
              "Input tokens are unreported and usually dominate in agent systems",
              "Tokens rejected by the sampler are not counted in the total",
              "Only messages between agents were counted, not tool invocations",
              "The figure covers the Navier-Stokes arm rather than the programme",
            ],
            correctIndex: 0,
            explain:
              "Every agent step re-reads context, tool results and other agents' messages, so input volume is typically a large multiple of output. Estimating the cost of such a system from the published output count alone will be low, and always in the same direction.",
          },
          {
            prompt: "What does the split between the two figures indicate about the programme?",
            options: [
              "A portfolio: Navier-Stokes was the largest arm, not the only one",
              "That the other problems were attempted after this one succeeded",
              "That messages and tokens are measured on different populations",
              "That the remaining budget went entirely to Lean formalisation",
            ],
            correctIndex: 0,
            explain:
              "Navier-Stokes accounted for roughly 55 per cent of the messages and 43 per cent of the output tokens of the whole programme. Several things were being attempted, which is consistent with several problems being attempted in parallel.",
          },
        ],
        sources: [
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "The figures quoted here, that the Navier-Stokes work accounted for 2.7 million messages and roughly 130 billion output tokens.",
          },
          {
            label: "VentureBeat, OpenAI solves longstanding math problem with a 10,000-agent swarm",
            url: "https://venturebeat.com/technology/openai-solves-longstanding-math-problem-with-10-000-agent-swarm-but-cant-rule-out-benefitting-from-a-researchers-private-codex-data",
            supports: "The programme-wide totals of 4.9 million messages and roughly 300 billion output tokens across all problems attempted, which is what the Navier-Stokes share is computed against.",
          },
        ],
      },
      {
        id: "oai-tools",
        title: "Tools: running code, and a cached internet",
        level: "intermediate",
        body: [
          "The agents are described as having two capabilities beyond talking to each other: they could run code, and they could consult a cached version of the internet. Both choices are more interesting than they sound, and the second is the one worth pausing on.",
          "Code execution is what makes a search over mathematics tractable rather than merely fluent. A conjecture can be tested numerically, a counterexample can be looked for by brute force, an algebraic manipulation can be checked by a computer algebra system, and a candidate construction can be simulated. That converts a large class of questions from things an agent asserts into things an agent finds out, and the difference in reliability between those two is the entire reason tool use exists.",
          "A cached internet rather than a live one is a deliberate constraint and it buys three things at once. Reproducibility: ten thousand agents hitting live sources would each see a slightly different web, so the corpus would not be a fixed input and the run would not be repeatable. Rate limiting: ten thousand concurrent agents making live requests is a denial of service against whatever they are reading, and would be blocked within minutes. And determinism of the boundary: with a snapshot, the question of what the system had access to has an answer, which matters enormously for a claim about novelty and matters again for the provenance dispute this card returns to later.",
          "That last point is worth stating as a general principle, because it applies well outside this. Freezing an external dependency turns an unbounded question into a bounded one. What did the system know is unanswerable against a live internet and answerable against a snapshot, and any system whose output will be scrutinised for originality wants that property before it produces anything rather than after. The pairing is also the standard shape for this kind of work, and recognising it is more useful than treating it as novel. A generator proposes, a cheap checker rejects most proposals, and only what survives is worth an expensive step. Code execution is the cheap checker here and Lean is the expensive one, and the whole run is a funnel with those two filters in it. Without a checker, scaling a generator up just produces more unverified output, which is not progress in any direction.",
        ],
        why:
          "A cached corpus is the choice that does the most work: it makes the run reproducible, prevents ten thousand agents from behaving as a denial of service against live sources, and gives the question of what the system had access to an actual answer. That last property is what a claim of novelty depends on, and it has to be arranged before the run rather than reconstructed afterwards. Code execution matters for a different reason, which is that it converts assertions into findings.",
        inPractice:
          "Every serious agent system ends up with the generate-and-check shape, because a generator alone scales into more unverified output rather than into more correct output. The cheap checker is whatever is available: a compiler, a test suite, a type checker, a schema validator, a numerical simulation. The rule of thumb is that the value of scaling the generator is capped by the strength of the checker, so effort spent making the checker stronger usually beats effort spent making the generator larger.",
        diagram: {
          caption: "Generate, check cheaply, and only then spend the expensive verification",
          columns: [
            [{ id: "agents", label: "Agents", sub: "propose constructions and lemmas", kind: "client" }],
            [
              { id: "code", label: "Run code", sub: "simulate, brute force, check algebra", kind: "service" },
              { id: "web", label: "Cached internet", sub: "a fixed, reproducible corpus", kind: "data" },
            ],
            [{ id: "surv", label: "What survives", sub: "a small fraction of proposals", kind: "edge" }],
            [{ id: "lean", label: "Lean", sub: "the expensive checker", kind: "external" },
             { id: "live", label: "A live internet", sub: "irreproducible, and a DoS", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "agents", to: "code", label: "test it" },
            { from: "agents", to: "web", label: "read it" },
            { from: "code", to: "surv", label: "most proposals die here" },
            { from: "surv", to: "lean", label: "worth the expense" },
            { from: "web", to: "live", label: "the alternative" },
          ],
        },
        check: {
          prompt: "Why give the agents a cached snapshot of the internet rather than live access?",
          options: [
            "It is reproducible, it avoids overwhelming sources, and access is knowable",
            "Cached pages can be pre-processed into a format the model reads faster",
            "Live access would require credentials that cannot be shared per agent",
            "A snapshot can be filtered to remove mathematics the model already knew",
          ],
          correctIndex: 0,
          explain:
            "A snapshot makes the corpus a fixed input, so the run is repeatable; it prevents ten thousand concurrent agents from acting as a denial of service against whatever they read; and it means the question of what the system had access to has an answer, which is what a novelty claim depends on.",
        },
        checks: [
          {
            prompt: "What does code execution change about what an agent produces?",
            options: [
              "Claims become findings, because a conjecture can be tested",
              "Output becomes shorter, because results replace explanations",
              "The model no longer needs mathematical knowledge, only tooling",
              "Errors become impossible, since every step is verified as it runs",
            ],
            correctIndex: 0,
            explain:
              "A conjecture can be tested numerically, a counterexample searched for, an algebraic step checked. That converts a class of questions from things asserted into things found out, which is the whole reason tool use is worth the complexity.",
          },
          {
            prompt: "In the generate-and-check shape, what caps the value of a bigger generator?",
            options: [
              "The strength of the checker, since unchecked output is not progress",
              "The size of the context window each generated proposal must fit in",
              "The number of concurrent agents the coordination layer can address",
              "The rate at which the cached corpus can be searched by the agents",
            ],
            correctIndex: 0,
            explain:
              "Scaling a generator without a stronger checker produces more unverified output, which is not progress in any direction. That is why effort spent on the checker usually beats effort spent making the generator larger.",
          },
          {
            prompt: "Which two filters did this run put in its funnel?",
            options: [
              "Code execution as the cheap check, Lean as the expensive one",
              "Group consensus as the cheap check, human review as the expensive one",
              "A cached corpus as the cheap check, code execution as the expensive one",
              "Consolidation as the cheap check, retraining as the expensive one",
            ],
            correctIndex: 0,
            explain:
              "Running code rejects most proposals for very little cost, and formalisation in Lean is applied only to what survives. Both are checkers rather than generators, which is what makes the funnel a funnel.",
          },
        ],
        sources: [
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "That agents had access to tools including running code and reading from a cached version of the internet, and that they communicated with other agents within their groups.",
          },
        ],
      },
      {
        id: "oai-lean",
        title: "Lean as the referee, and what it does not settle",
        level: "advanced",
        body: [
          "After the agents reached their result, a further 17 hours went into formalising and checking the proof in Lean. Lean is an interactive theorem prover with a small trusted kernel: you write a statement and a proof in its language, and the kernel mechanically verifies that the proof establishes the statement from the axioms. It does not read prose, it does not accept a gap, and it does not get tired at page 140 of 166.",
          "That is a genuinely strong guarantee and it is precisely bounded, which is why it deserves stating carefully. What a Lean check establishes is that the formal statement follows from the axioms by the rules of the logic. Every step is present and every step is valid. For a long analytic argument, where the traditional failure mode is a lemma that is true in the cases the author considered and false in one they did not, this closes off the most likely way for a claimed proof to be wrong.",
          "What it does not establish is that the formal statement is the theorem anyone cares about.",
          "Between Fefferman's problem description and a Lean statement sits a translation, and the translation is done by humans and machines with no formal check of its own. Getting the function spaces right, the decay conditions right, the quantifiers in the right order, the notion of solution matching the one specified: each is an opportunity to formalise something adjacent to the intended claim and prove that instead. Nothing in the Lean toolchain can catch it, because the toolchain's job starts after the statement is written.",
          "So the verification is real and the gap is in a specific place, and naming that place is more useful than either dismissing the check or over-reading it. The proof is machine-verified. Whether the machine verified the right proposition is a question for mathematicians reading the statement, which is exactly what the review period exists for, and it is why the Lean artefact accelerates the scrutiny rather than replacing it.",
          "Terence Tao's objection is aimed somewhere else again and is worth carrying, because it is about value rather than validity. He has said that technically all the plot lines are resolved but most of the value of the experience was lost, called the dynamic one of frenetic competition, and quoted Thurston on the measure of mathematical success being whether it helps people understand and think more clearly. A verified proof that nobody can extract a technique from settles one question and teaches nothing, and for a field whose output is understanding rather than answers, that is a real deficiency rather than a philosophical complaint.",
        ],
        why:
          "A machine-checked proof closes the most likely failure mode of a long analytic argument, which is a gap nobody noticed, and leaves untouched the one nothing in the toolchain can check: whether the formalised statement is the intended one. That translation from an informal problem description into a formal statement is where the remaining risk lives, and knowing exactly where it lives is what makes the artefact useful rather than either conclusive or worthless.",
        inPractice:
          "The pattern is the same as any verification whose scope is narrower than its reputation. A type checker proves internal consistency and says nothing about whether the types describe reality, which is why data from a network still needs validating. A passing test suite proves the assertions hold and says nothing about whether the assertions were the right ones. In each case the technique is sound and the gap sits at the boundary where an informal intention becomes a formal statement, and that boundary is always checked by a person.",
        diagram: {
          caption: "The proof is checked mechanically; the statement is checked by people",
          columns: [
            [{ id: "prob", label: "Fefferman's spec", sub: "informal, with conditions", kind: "client" }],
            [
              { id: "trans", label: "Translation", sub: "spaces, decay, quantifiers", kind: "service", alternative: true },
            ],
            [{ id: "stmt", label: "Lean statement", sub: "formal, and possibly adjacent", kind: "data" }],
            [
              { id: "kernel", label: "Kernel check", sub: "17 hours, no gaps permitted", kind: "external" },
              { id: "review", label: "Human review", sub: "is this the right statement?", kind: "external" },
            ],
          ],
          edges: [
            { from: "prob", to: "trans", label: "unchecked step" },
            { from: "trans", to: "stmt", label: "written by hand" },
            { from: "stmt", to: "kernel", label: "mechanically verified" },
            { from: "stmt", to: "review", label: "the remaining question" },
          ],
        },
        check: {
          prompt: "What does a successful Lean check establish, and what does it leave open?",
          options: [
            "That the proof follows from the axioms, not that the statement is the right one",
            "That the statement matches the problem, not that every step was verified",
            "That the result is novel, not that the argument avoids circular reasoning",
            "That the argument is readable, not that the conclusion actually holds",
          ],
          correctIndex: 0,
          explain:
            "The kernel verifies mechanically that every step is present and valid, which closes off the usual way a long analytic proof goes wrong. The translation from an informal problem description into a formal statement has no formal check of its own, and that is where the remaining risk sits.",
        },
        checks: [
          {
            prompt: "Which failure does formalisation most effectively rule out?",
            options: [
              "A lemma that holds in the cases considered and fails in one that was not",
              "A statement formalised with the wrong decay conditions on the forcing",
              "A result that is correct but was already known to the literature",
              "A proof whose steps are valid but whose technique teaches nothing",
            ],
            correctIndex: 0,
            explain:
              "That is exactly the gap a human referee misses at page 140 and a kernel cannot miss at all. The other three are real concerns and none of them is something a proof checker is able to evaluate.",
          },
          {
            prompt: "What is Tao's objection actually about?",
            options: [
              "Value: the result is verified but much of the insight was lost",
              "Validity: a machine-checked proof may still contain an error",
              "Priority: the same result was under development elsewhere",
              "Provenance: the training data may have included private work",
            ],
            correctIndex: 0,
            explain:
              "He has said the plot lines are technically resolved but most of the value of the experience was lost, and he draws on Thurston's view that mathematics exists to help people understand. That is a complaint about what the field gains, not about whether the proof holds.",
          },
          {
            prompt: "Which everyday verification has the same bounded scope?",
            options: [
              "A type checker, which proves consistency and not correspondence",
              "A linter, which enforces a style guide across a whole codebase",
              "A load test, which measures behaviour under a chosen traffic shape",
              "A code review, which relies on a second person reading carefully",
            ],
            correctIndex: 0,
            explain:
              "Types prove the program is internally consistent and say nothing about whether they describe the data that will arrive, which is why external input still needs validating. The gap is at the boundary where an informal intention becomes a formal statement.",
          },
        ],
        sources: [
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "That a formalisation in Lean was produced and released alongside the written proof, and the reported further 17 hours spent formalising and checking it.",
          },
          {
            label: "IBM Think, Will AI solve math too fast? Terence Tao on Navier-Stokes",
            url: "https://www.ibm.com/think/news/will-ai-solve-math-too-fast-navier-stokes-terence-tao",
            supports: "Tao's remarks that technically all the plot lines are resolved but most of the value of the experience was lost, and his citation of Thurston on mathematics as helping people understand.",
          },
          {
            label: "Lean: theorem proving in Lean 4",
            url: "https://leanprover.github.io/theorem_proving_in_lean4/",
            supports: "What a Lean check establishes: that a proof term inhabits the stated type, verified by a small trusted kernel, which is a statement about the formalised proposition rather than about its faithfulness to an informal one.",
          },
        ],
      },
      {
        id: "oai-disputes",
        title: "The disputes, and why provenance is an engineering problem",
        level: "advanced",
        body: [
          "Two mathematicians, Tristan Buckmaster at NYU and Levent Alpoge, then at Anthropic, had spent months working with AI systems on a closely related line of research on forced Euler equations. The overlap in subject and timing produced a question about where OpenAI's result came from, and the question has not been settled independently. Buckmaster has said plainly that he has not seen the proof and does not know what the model did or how it worked.",
          "OpenAI's position is that its researchers and agents did not see the mathematicians' work until it was public and that no specific user data was accessed. Its first statement, as reported by VentureBeat rather than in the write-up itself, added that it could not rule out de-identified usage data having helped improve its models, while calling that unlikely. On 10 September it updated the account to say that an investigation found Buckmaster's Codex prompts from the two months before the announcement could not have influenced the system in any way, including through training. Buckmaster says he does not know whether his data was used and is not accusing anyone, and the investigation's finding has not been independently checked. The first statement is still the instructive one, because it describes a system property rather than an incident: if product data flows into training in de-identified form, then unless lineage was recorded, whether a particular user's work influenced a particular output rests on the developer's word.",
          "That is what makes this an engineering topic rather than a news item. Provenance of inputs is a property you build in or lack permanently, and it cannot be reconstructed after the fact. The cached corpus discussed earlier is the good version: a frozen snapshot means the question of what the system could read has an answer. The training data is the weaker version, not because anything improper is established, but because a pipeline not designed to answer questions of this shape can only answer them by assertion.",
          "The priority dimension is separate and simpler. Two groups working the same problem is ordinary in mathematics and the discipline has machinery for it: preprints with dates, journal submission records, seminar talks. What is new is the possibility that one party's tooling saw the other's unpublished work, which the existing machinery has no answer for, because it was designed for a world where reading someone's drafts required them to hand them to you.",
          "The transferable rule is short and unpopular. If a system's outputs will be scrutinised for originality, the provenance of its inputs has to be a designed property with an audit trail, decided before the system runs. Everything else, including a completely honest denial, reduces to a claim that cannot be checked, and a claim that cannot be checked is worth very little precisely when it matters most. The cached internet in this same system shows that OpenAI knows how to do this; the training pipeline shows what it costs when a component was not built for the question later asked of it.",
        ],
        why:
          "OpenAI's hedge that de-identified usage data cannot be wholly ruled out, set beside its later finding that the specific prompts could not have mattered, shows the design point: a pipeline that anonymises inputs and keeps no lineage can only answer whether a specific person's work influenced a specific output by assertion. That is why provenance has to be designed in rather than investigated later. The same system shows both answers, since the frozen corpus makes what the agents could read a knowable fact and the training data does not.",
        inPractice:
          "The general requirement is a lineage trail: for any output, which inputs contributed and under what licence or consent. Data platforms have converged on this because regulators asked, and machine learning systems are being asked the same questions later and with weaker foundations. The practical test is whether you could answer, in writing, which customer data contributed to a given model artefact. If the answer needs an investigation, the property does not exist.",
        diagram: {
          caption: "One system, two answers: a frozen corpus is knowable, training data is not",
          columns: [
            [{ id: "out", label: "A published result", sub: "scrutinised for originality", kind: "client" }],
            [
              { id: "cache", label: "Cached corpus", sub: "frozen, enumerable", kind: "data" },
              { id: "train", label: "Training data", sub: "de-identified, not traceable", kind: "data", alternative: true },
            ],
            [
              { id: "ans", label: "What could it read?", sub: "answerable", kind: "service" },
              { id: "unans", label: "Whose work?", sub: "unanswerable by construction", kind: "service", alternative: true },
            ],
            [{ id: "claim", label: "An honest denial", sub: "that nobody can check", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "out", to: "cache", label: "one input" },
            { from: "out", to: "train", label: "the other input" },
            { from: "cache", to: "ans", label: "designed in" },
            { from: "train", to: "unans", label: "not designed in" },
            { from: "unans", to: "claim", label: "all that remains" },
          ],
        },
        check: {
          prompt: "Why is not being able to rule out de-identified training data a design problem?",
          options: [
            "A pipeline that anonymises inputs cannot later trace one to an output",
            "De-identification is reversible, so the data was never really anonymous",
            "Training on product data is prohibited unless users have opted in first",
            "The model weights would have to be published for anyone to check it",
          ],
          correctIndex: 0,
          explain:
            "It is a statement about the architecture rather than about an incident. Once inputs have been de-identified and mixed, whether a particular person's work influenced a particular output is not answerable, and no amount of good faith afterwards makes it answerable.",
        },
        checks: [
          {
            prompt: "What does the cached corpus demonstrate that the training data does not?",
            options: [
              "That what the system could read is knowable when it is designed to be",
              "That a frozen snapshot contains no unpublished work by anyone",
              "That reproducibility and provenance are the same requirement",
              "That live access would have made the provenance question moot",
            ],
            correctIndex: 0,
            explain:
              "The same system contains both answers. A frozen, enumerable snapshot makes the question of access a lookup, and the training pipeline was not built to answer questions of that shape, so it cannot answer them now.",
          },
          {
            prompt: "Why does existing academic priority machinery not settle this dispute?",
            options: [
              "It assumes reading someone's drafts requires them to hand them over",
              "It requires both parties to have submitted to the same journal",
              "It cannot establish dates for work that was never made public",
              "It applies to published results rather than to formal proofs",
            ],
            correctIndex: 0,
            explain:
              "Preprints, submission records and seminar talks establish who had what and when among people who publish. None of it addresses the possibility that one party's tooling saw the other's unpublished drafts, because that was not previously possible.",
          },
          {
            prompt: "What is the practical test for whether input provenance exists?",
            options: [
              "Whether you could state in writing which data shaped an artefact",
              "Whether the training data was collected with explicit consent",
              "Whether the model can be retrained from scratch on demand",
              "Whether outputs are checked against the corpus for similarity",
            ],
            correctIndex: 0,
            explain:
              "If answering requires an investigation, the property does not exist. A lineage trail is either built in, so the answer is a query, or absent, in which case all that remains is a claim nobody can verify.",
          },
        ],
        sources: [
          {
            label: "VentureBeat, OpenAI solves longstanding math problem with a 10,000-agent swarm",
            url: "https://venturebeat.com/technology/openai-solves-longstanding-math-problem-with-10-000-agent-swarm-but-cant-rule-out-benefitting-from-a-researchers-private-codex-data",
            supports: "That OpenAI denies direct access to the researchers' work while reporting its statement that it could not rule out de-identified data helping improve its models, and that Buckmaster and Alpoge had been working on a related line of research on forced Euler equations.",
          },
          {
            label: "OpenAI, On the Navier-Stokes Millennium Prize Problem (2026)",
            url: "https://openai.com/index/navier-stokes-solution/",
            supports: "OpenAI's own account of the run, against which the provenance question is being asked.",
          },
        ],
      },
    ],
  },
  {
    id: "openai-postgres",
    title: "OpenAI: one Postgres primary, 800 million users",
    summary:
      "Why OpenAI kept one unsharded PostgreSQL writer behind ChatGPT, what it did to the write path instead, the mechanisms that make that hard, and the incidents and limits the post leaves in.",
    track: "dissection",
    subject: {
      title: "Scaling PostgreSQL to power 800 million ChatGPT users",
      url: "https://openai.com/index/scaling-postgresql/",
      publisher: "OpenAI",
      published: "2026-01-22",
      note: "A rare account of refusing to shard, written by someone running the system, with the constraints that made it work and the problems still open left in rather than edited out. The honest reading is a catalogue of what one writer costs, not a template for avoiding sharding.",
    },
    topics: [
      {
        id: "oaipg-one-writer",
        title: "Why one unsharded primary was judged the cheaper risk",
        level: "advanced",
        body: [
          "The architecture is easy to state and unusual to find at this size. On Azure PostgreSQL flexible server there is one primary, running in high-availability mode with a hot standby, and nearly 50 read replicas spread over multiple regions. The system remained unsharded. The post reports that load grew by more than 10x over the past year, with read-heavy workloads at millions of queries per second, and all of it still funnels every write through one machine.",
          "What that buys is mostly the absence of things. There is no routing layer deciding which shard owns a row, no cross-shard transaction, no resharding when a shard runs hot, and no application code that has to know the data is split. Reads fan out to the replicas, a caching layer answers most of them before they reach a database at all, and reads that sit inside a write transaction stay on the primary so they see their own writes.",
          "What it costs is stated without softening: with only one writer, a single-primary setup cannot scale writes. Every improvement in the post is therefore a way of sending fewer writes to the primary, because no setting makes it accept more than one machine can take. If the primary goes down, the standby can be promoted quickly, but in the meantime writes fail while reads from the replicas carry on, which is a smaller outage rather than none.",
          "The decision not to shard is the interesting part, and the post gives a cost argument rather than a principle. Sharding the existing workloads would mean changes to hundreds of application endpoints and potentially take months or even years. That is a migration which itself puts a production system at risk for a long time, so the judgement is that a known, bounded limitation on writes is cheaper than a long, uncertain move away from it.",
          "The way this breaks in production is the one the post concedes: periods of high write traffic still cause trouble. The stance is also explicitly not permanent. The authors say they are not ruling out sharding PostgreSQL in the future but that it is not a near-term priority, which is a statement about ordering of work and not a claim that one writer is enough forever.",
        ],
        why:
          "The useful lesson is how the decision was framed. Sharding was compared against the cost and risk of the migration, not against an ideal end state, and on that basis it lost for now. A team that skips that comparison either shards early and pays for routing and resharding it did not yet need, or refuses to shard on principle and discovers the write ceiling during an outage.",
        inPractice:
          "The shape is a read-scaled single writer: one primary with a hot standby, replicas for reads, a cache in front. The post is explicit that this is only a stopping point, because the hardest-to-shard write workloads are still being moved, and that the single writer remains a single point of failure for writes.",
        diagram: {
          caption: "One writer, many readers, and the migration they chose not to start",
          columns: [
            [
              { id: "app", label: "Application", sub: "writes and reads", kind: "client" },
              { id: "cache", label: "Caching layer", sub: "answers most reads", kind: "edge" },
            ],
            [
              { id: "prim", label: "Primary", sub: "the only writer", kind: "data" },
              { id: "shard", label: "Shard it all", sub: "months or even years", kind: "service", alternative: true },
            ],
            [
              { id: "stby", label: "Hot standby", sub: "promoted on failure", kind: "data" },
              { id: "reps", label: "Nearly 50 replicas", sub: "across several regions", kind: "data" },
            ],
          ],
          edges: [
            { from: "app", to: "cache", label: "read first" },
            { from: "app", to: "prim", label: "every write" },
            { from: "prim", to: "stby", label: "HA pair" },
            { from: "prim", to: "reps", label: "streams changes" },
            { from: "app", to: "shard", label: "the rejected move" },
          ],
        },
        check: {
          prompt: "What is the main argument the post gives for not sharding the existing workloads?",
          options: [
            "The migration would touch hundreds of endpoints and take months or years",
            "Sharded systems cannot match Postgres on read latency for hot queries",
            "Azure PostgreSQL flexible server has no supported way to split a database",
            "A single primary has no ceiling on write throughput that sharding relieves",
          ],
          correctIndex: 0,
          explain:
            "The argument is about the cost and risk of migrating, not about sharding being bad. The post also admits that one writer cannot scale writes, so the decision is to accept that limit for now rather than start a long move.",
        },
        checks: [
          {
            prompt: "Why do reads inside a write transaction stay on the primary?",
            options: [
              "They are part of the transaction and need to see its own writes",
              "Replicas reject any query issued from inside an open transaction",
              "The cache layer cannot serve queries that belong to a transaction",
              "The standby only accepts reads when a transaction is in progress",
            ],
            correctIndex: 0,
            explain:
              "A read in the middle of a write transaction has to observe what that transaction has already written, and a replica that is behind cannot guarantee that. The cost is that those reads still land on the one machine the design is trying to protect.",
          },
          {
            prompt: "What happens to writes if the primary fails and the standby is not yet promoted?",
            options: [
              "Writes fail while reads from the replicas stay available",
              "Writes are queued on the replicas and applied after promotion",
              "Both reads and writes stop until the standby takes over",
              "Writes continue by being routed to the nearest read replica",
            ],
            correctIndex: 0,
            explain:
              "Replicas are read-only, so there is nowhere else for a write to go. The post's point is that keeping reads up reduces the severity of the outage, not that writes survive it.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "The topology of one primary with a hot standby and nearly 50 replicas, the 10x load growth, that one writer cannot scale writes, and that sharding would take months or even years across hundreds of endpoints.",
          },
        ],
      },
      {
        id: "oaipg-write-path",
        title: "What replaces sharding: send the primary fewer writes",
        level: "advanced",
        body: [
          "If the primary cannot take more writes, the only lever left is to reduce the number it is asked to take, and the post lists the ways in roughly descending order of ambition. The largest is moving workloads off entirely: shardable, write-heavy workloads were migrated to Azure Cosmos DB, a sharded system. The workloads that are harder to shard are a different matter, and the post says that process is still ongoing.",
          "Then come the small fixes that an old, fast-grown application tends to accumulate. The post describes fixing application bugs that caused redundant writes, the same row being written repeatedly for no change in meaning. These are cheap to find once someone looks at write volume rather than read volume, and every one removed is capacity the primary gets back without any architectural change.",
          "Next is smoothing. Lazy writes are introduced where appropriate, so a write that does not need to land immediately can be deferred and spread out instead of arriving in a spike. A write spike is the thing a single writer handles worst, because it has no spare shard to absorb the excess.",
          "Backfills, the bulk rewrites of existing data that every long-lived system eventually needs, are put under strict rate limits. The post notes that a backfill can sometimes take over a week, which is the visible price of the rule: the job that could have finished in an hour is deliberately stretched so that it cannot starve the live traffic sharing the same single writer.",
          "The final measure is a rule rather than a technique. New tables are no longer allowed in this PostgreSQL deployment, and new workloads default to sharded systems. It is a blunt instrument, but it stops the problem from growing while the existing workloads are slowly migrated, and it needs no cleverness to enforce.",
          "The way this goes wrong in production is the one the post admits: the migration of the harder workloads is incomplete, so the primary still carries write load that nobody has found a clean way to move. The measures above buy time and headroom. They do not make the single writer scale.",
        ],
        why:
          "Each measure treats write capacity as a budget that can be overspent by accident. Redundant writes and unthrottled backfills are not design decisions, they are leaks, and with one writer a leak is felt by every user at once. Making the budget visible, and refusing new claims on it, is what stops a single primary from being used up by ordinary development.",
        inPractice:
          "The rate-limited backfill is the pattern worth copying, because the temptation is always to run a data fix as fast as possible. A backfill that takes a week is slow and safe, and one that takes an hour is fast and a candidate for the next incident review.",
        diagram: {
          caption: "Four ways to shrink the write load, and the one rule that stops it growing",
          columns: [
            [{ id: "load", label: "Write load", sub: "all of it hits one primary", kind: "client" }],
            [
              { id: "move", label: "Move off", sub: "shardable work to Cosmos DB", kind: "service" },
              { id: "fix", label: "Redundant writes", sub: "bugs, repeated rows", kind: "service" },
              { id: "lazy", label: "Lazy writes", sub: "defer and smooth spikes", kind: "service" },
            ],
            [
              { id: "fill", label: "Throttled backfills", sub: "can take over a week", kind: "queue" },
              { id: "rule", label: "No new tables", sub: "new work defaults to sharded", kind: "edge" },
            ],
          ],
          edges: [
            { from: "load", to: "move", label: "largest win" },
            { from: "load", to: "fix", label: "cheap win" },
            { from: "load", to: "lazy", label: "flatten peaks" },
            { from: "load", to: "fill", label: "strict limits" },
            { from: "fill", to: "rule", label: "stop the growth" },
          ],
        },
        check: {
          prompt: "Why are backfills rate limited even when that makes them take over a week?",
          options: [
            "A fast backfill would starve live traffic sharing the single writer",
            "Replicas cannot apply a backfill's changes any faster than that",
            "Cosmos DB only accepts bulk loads at a fixed and slow throughput",
            "A slow backfill is easier to roll back if the data turns out wrong",
          ],
          correctIndex: 0,
          explain:
            "With one writer there is no spare capacity to absorb a bulk rewrite, so the job is stretched out to stay beneath what the live traffic needs. The week is the cost of protecting everyone else.",
        },
        checks: [
          {
            prompt: "Which part of the write path is the post explicit is not yet finished?",
            options: [
              "Moving the write-heavy workloads that are harder to shard",
              "Fixing the application bugs that caused redundant writes",
              "Adding rate limits to the bulk rewrites known as backfills",
              "Stopping new tables from being created in the deployment",
            ],
            correctIndex: 0,
            explain:
              "The shardable workloads have moved to Cosmos DB, while the harder ones are described as still ongoing. The other three are things the post presents as done.",
          },
          {
            prompt: "What does the rule about new tables achieve that a guideline would not?",
            options: [
              "It stops the primary's workload growing while the old work is moved",
              "It lets every existing table be migrated to Cosmos DB overnight",
              "It removes the need for any rate limiting on the remaining writes",
              "It guarantees all new workloads are cheaper than the ones before",
            ],
            correctIndex: 0,
            explain:
              "Migration only helps if the load is not being replaced as fast as it is removed. A flat ban is cheap to enforce and means new work defaults to sharded systems from the start.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "The move of shardable write workloads to Azure Cosmos DB, redundant-write fixes, lazy writes, rate-limited backfills that can take over a week, and the ban on new tables.",
          },
        ],
      },
      {
        id: "oaipg-mvcc",
        title: "Why one Postgres writer is harder than one writer",
        level: "advanced",
        body: [
          "A single writer is not intrinsically fragile. What makes this one hard is how PostgreSQL implements concurrent access, multi-version concurrency control, and the post presents it as the mechanism behind most of what follows. When a row is updated, PostgreSQL does not change the row in place. It writes a new version of the whole row and leaves the old one behind for any transaction that might still need to see it.",
          "Two consequences follow from copying the whole row. Writes are amplified, because changing one small column produces a full new row and the index entries that point at it, so the work done is larger than the change made. Reads are amplified too, because a query may have to step over dead versions that have not yet been cleaned up before it finds the live one.",
          "The old versions are the debt. They accumulate as bloat in both tables and indexes, which makes everything larger and slower to scan, and they are reclaimed by autovacuum. The post lists the tuning of that process as a source of complexity. The way this breaks in production is that vacuum is a background job competing with the traffic it is cleaning up after, so on a busy primary it can fall behind precisely when the write rate is highest.",
          "For a full treatment the post points readers to a piece titled The Part of PostgreSQL We Hate the Most, posted on Andy Pavlo's Carnegie Mellon page in April 2023 and, by its own note, written in collaboration with Bohan Zhang. Zhang is the author of the OpenAI post, so this is an engineer citing a critique of PostgreSQL that he helped write before taking on the job of running it at this scale. It explains why the post is candid about the storage engine in a way that vendor engineering writing rarely is.",
        ],
        why:
          "This is the reason the post is cautious about writes and relaxed about reads. Replicas can be added to absorb read load, but the work of producing row versions and cleaning them up happens on the writer, so it cannot be spread across machines. Everything the primary is asked to do is amplified by the storage design.",
        inPractice:
          "In practice this shows up as the rules in later topics: keep the write volume low, avoid operations that rewrite whole tables, and treat long-lived idle transactions as hazards, since an open transaction is what stops old row versions from being reclaimed.",
        diagram: {
          caption: "An update writes a new row, and the old one becomes debt",
          columns: [
            [{ id: "upd", label: "UPDATE one column", sub: "a small logical change", kind: "client" }],
            [
              { id: "newrow", label: "New full row", sub: "plus new index entries", kind: "data" },
              { id: "oldrow", label: "Old row version", sub: "kept for open readers", kind: "data", alternative: true },
            ],
            [
              { id: "amp", label: "Write amplification", sub: "more work than the change", kind: "service" },
              { id: "bloat", label: "Table, index bloat", sub: "dead versions pile up", kind: "service" },
            ],
            [{ id: "vac", label: "Autovacuum", sub: "tuning is its own problem", kind: "queue" }],
          ],
          edges: [
            { from: "upd", to: "newrow", label: "copy whole row" },
            { from: "upd", to: "oldrow", label: "leave behind" },
            { from: "newrow", to: "amp", label: "costs writes" },
            { from: "oldrow", to: "bloat", label: "costs space and reads" },
            { from: "bloat", to: "vac", label: "reclaimed by" },
          ],
        },
        check: {
          prompt: "What does it mean that an update causes write amplification in PostgreSQL?",
          options: [
            "A whole new row version is written, so the work exceeds the change",
            "Every update is also copied to each of the read replicas in turn",
            "The write is repeated until the standby confirms that it arrived",
            "Each update is logged twice, once to the table and once to a cache",
          ],
          correctIndex: 0,
          explain:
            "Updating one column writes a complete new row, along with index entries pointing at it, so the physical work is larger than the logical change. Replica copying is a separate mechanism and is not what the term describes here.",
        },
        checks: [
          {
            prompt: "Who wrote The Part of PostgreSQL We Hate the Most, which the post links to?",
            options: [
              "Andy Pavlo, with the author of the OpenAI post itself",
              "The OpenAI engineers who run the PostgreSQL deployment",
              "The Azure PostgreSQL team that helped with the post",
              "The maintainers of the PostgreSQL project itself",
            ],
            correctIndex: 0,
            explain:
              "It was posted on Pavlo's Carnegie Mellon page in 2023 and names Bohan Zhang as a collaborator, and Zhang went on to write the OpenAI post that links to it. The critique came first and is not OpenAI material, which is why the attribution is worth keeping straight.",
          },
          {
            prompt: "Why does adding read replicas not relieve the cost of MVCC?",
            options: [
              "Row versions are produced and cleaned up on the writer",
              "Replicas cannot hold row versions that are older than the primary",
              "Replicas disable autovacuum to keep up with the replication stream",
              "Reads on a replica are always slower than reads on the primary",
            ],
            correctIndex: 0,
            explain:
              "The amplification comes from writing versions and later reclaiming them, which are writer-side work. Replicas help with reads and do nothing for that, which is why the post focuses on reducing the writes themselves.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "That an update copies the whole row, causing write and read amplification, table and index bloat and autovacuum tuning complexity, and the link to the Pavlo piece.",
          },
        ],
      },
      {
        id: "oaipg-replica-fanout",
        title: "Replication is what caps the replica count",
        level: "advanced",
        body: [
          "Adding replicas looks free, since reads are the cheap side, but the primary pays for each one. It streams its write-ahead log, the record of every change, to every replica so that each can replay it, and that streaming is work done by the one machine already carrying all the writes. The post states the consequence directly: replicas cannot be added indefinitely without eventually overloading the primary. Nearly 50 is therefore not an arbitrary figure, it is a point on a curve.",
          "The proposed answer is cascading replication, in which intermediate replicas relay the log to downstream replicas, so the primary streams to a few and they stream to the rest. The post says OpenAI is working with the Azure PostgreSQL team on it, and that it could let them go to potentially over a hundred replicas without the primary carrying the full fan-out.",
          "It is described as still in testing, and the post is candid about why it is not simply switched on. Cascading introduces additional operational complexity, particularly around failover management. A replica that relays changes to others is now load-bearing, so if it fails, everything downstream of it loses its source and has to be pointed somewhere else, which is a topology problem that does not exist when every replica reads directly from the primary.",
          "The way this breaks in production is therefore a trade of one limit for another. Flat replication fails by overloading the primary as the count rises, and cascading fails by making a single replica failure a regional event for its children. Neither is free, and the post presents the second as the preferable problem rather than a solved one.",
          "The word that matters in the post is still. This is a stated current limit with a proposed fix that has not shipped, and a reader should treat the over-a-hundred figure as the target of testing, not as a number OpenAI has achieved.",
        ],
        why:
          "Read scaling is usually described as horizontal and unbounded, and this is the cost that makes it bounded. The reason it matters is that the constraint is on the primary, so it lands on exactly the component the design cannot replicate. Adding the fiftieth replica makes the writer slightly worse at the one thing only it can do.",
        inPractice:
          "Cascading replication is a feature of PostgreSQL itself, where a standby can serve as the upstream for other standbys. What the post adds is the honest accounting: the feature is available, and the work is in managing failover across a tree rather than a flat set.",
        diagram: {
          caption: "Flat replication loads the primary; cascading moves the load and adds a failure mode",
          columns: [
            [{ id: "prim", label: "Primary", sub: "streams WAL to replicas", kind: "data" }],
            [
              { id: "flat", label: "Direct replicas", sub: "nearly 50 today", kind: "data" },
              { id: "mid", label: "Relay replica", sub: "relays WAL downstream", kind: "data", alternative: true },
            ],
            [
              { id: "limit", label: "Primary overload", sub: "cannot add indefinitely", kind: "external" },
              { id: "down", label: "Downstream replicas", sub: "possibly over a hundred", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "prim", to: "flat", label: "every replica" },
            { from: "prim", to: "mid", label: "a few relays" },
            { from: "flat", to: "limit", label: "fan-out cost" },
            { from: "mid", to: "down", label: "relays onward" },
          ],
        },
        check: {
          prompt: "Why does adding replicas eventually overload the primary?",
          options: [
            "It must stream its write-ahead log to every replica it has",
            "Each replica sends its read queries back to the primary to check",
            "Replicas take locks on the primary's tables while they replay",
            "The primary must re-run every query that a replica has answered",
          ],
          correctIndex: 0,
          explain:
            "Streaming changes to each replica is work performed by the primary, and it grows with the number of replicas. That is why a cheap-looking read scaling lever eventually presses on the single writer.",
        },
        checks: [
          {
            prompt: "What operational complexity does cascading replication add?",
            options: [
              "Failover management, since a relaying replica downstream depends on",
              "Slower reads, because each query has to pass through a relay first",
              "A requirement that every replica use the same Azure region",
              "Loss of the hot standby, which must be repurposed as a relay",
            ],
            correctIndex: 0,
            explain:
              "An intermediate replica is now a source for others, so its failure orphans everything beneath it. The post names failover management as the specific difficulty.",
          },
          {
            prompt: "What is the status of cascading replication in the post?",
            options: [
              "Still in testing, aimed at potentially over a hundred replicas",
              "In production, and already serving over a hundred replicas",
              "Rejected, because it cannot be combined with the hot standby",
              "Deployed in one region and pending rollout to the others",
            ],
            correctIndex: 0,
            explain:
              "The post describes it as work with the Azure PostgreSQL team that is still in testing. The hundred-replica figure is a target, not a reported result.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "That the primary streams WAL to every replica, that replicas cannot be added indefinitely, and that cascading replication is in testing with added failover complexity.",
          },
        ],
      },
      {
        id: "oaipg-connections",
        title: "Connections are a scaling limit of their own",
        level: "intermediate",
        body: [
          "A database instance has a ceiling on how many clients can be connected at once, and in Azure PostgreSQL the post gives it as 5,000 per instance. Opening a connection is also not free, and a large application fleet that opens and closes them constantly spends real time and memory on the handshake. The way this breaks in production is a connection storm, where a spike in application load exhausts the limit and the database refuses new clients even though it has CPU to spare.",
          "The fix is PgBouncer, a proxy that holds a small pool of real connections to Postgres and lets many client connections share it, in statement or transaction pooling mode. The post reports the effect on latency: the average connection time dropped from 50 milliseconds to 5. Pooling mode names a trade, since the more aggressively the proxy reuses a connection the less each client can rely on session state staying put.",
          "The topology is deliberate. Each read replica has its own Kubernetes deployment running multiple PgBouncer pods, and several such deployments sit behind one Kubernetes Service. The proxy, its clients and the replicas are co-located in the same region, which keeps the extra hop short. The post also names idle_in_transaction_session_timeout as a setting worth configuring, since a client that opens a transaction and then does nothing holds a connection hostage.",
        ],
        why:
          "Connection count is the limit that arrives before CPU does. A pooler turns thousands of application connections into a handful of server ones, so the cost of the fleet's size is paid in the proxy tier, which can be scaled sideways, instead of in the database.",
        inPractice:
          "The structure is one proxy deployment per replica. A failure in one pooler fleet then affects one replica's traffic rather than all of it, at the price of running and tuning a proxy tier next to every database.",
        diagram: {
          caption: "A proxy tier per replica turns many client connections into few",
          columns: [
            [{ id: "cli", label: "Application pods", sub: "thousands of connections", kind: "client" }],
            [{ id: "svc", label: "Kubernetes Service", sub: "one address for proxies", kind: "edge" }],
            [
              { id: "pgb1", label: "PgBouncer pods A", sub: "deployment for replica A", kind: "service" },
              { id: "pgb2", label: "PgBouncer pods B", sub: "deployment for replica B", kind: "service" },
            ],
            [
              { id: "ra", label: "Read replica A", sub: "limit of 5,000", kind: "data" },
              { id: "rb", label: "Read replica B", sub: "same region as proxy", kind: "data" },
            ],
          ],
          edges: [
            { from: "cli", to: "svc", label: "many clients" },
            { from: "svc", to: "pgb1", label: "spread" },
            { from: "svc", to: "pgb2", label: "spread" },
            { from: "pgb1", to: "ra", label: "few pooled" },
            { from: "pgb2", to: "rb", label: "few pooled" },
          ],
        },
        check: {
          prompt: "What does the post report PgBouncer did to average connection time?",
          options: [
            "Cut it from 50 milliseconds to 5 milliseconds",
            "Cut it from 500 milliseconds to 50 milliseconds",
            "Cut it from 5 milliseconds to 0.5 milliseconds",
            "Cut it from 50 seconds to 5 seconds on average",
          ],
          correctIndex: 0,
          explain:
            "The post gives the average connection time falling from 50 ms to 5 ms after pooling was introduced. The other figures are the same ratio at a different scale, which is exactly why the number has to come from the source.",
        },
        checks: [
          {
            prompt: "Why co-locate the proxy, its clients and the replicas in one region?",
            options: [
              "To keep the added network hop short and cheap",
              "Because PgBouncer cannot pool across regional boundaries",
              "To let all the replicas share one set of pooled connections",
              "Because Azure allows only one proxy per region per database",
            ],
            correctIndex: 0,
            explain:
              "The proxy adds a hop to every query, and a cross-region hop would add latency on every one. Keeping the three together limits that cost.",
          },
          {
            prompt: "What does idle_in_transaction_session_timeout guard against?",
            options: [
              "A client holding a connection open inside an unfinished transaction",
              "A replica falling behind the primary while a query is running",
              "A schema change that rewrites a table and blocks other writers",
              "A pooler restarting while clients still have queries in flight",
            ],
            correctIndex: 0,
            explain:
              "A transaction left open and idle holds a connection and delays cleanup of old row versions. The timeout ends it automatically so that one careless client cannot hold either.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "The 5,000 connection limit, statement or transaction pooling, the 50 ms to 5 ms drop, the per-replica Kubernetes deployments behind one Service, region co-location and idle_in_transaction_session_timeout.",
          },
        ],
      },
      {
        id: "oaipg-discipline",
        title: "Rules, not advice, keep a single primary alive",
        level: "intermediate",
        body: [
          "A single primary has no slack, so the post is largely a list of things that engineers on the other side of the database are not allowed to do. Schema changes are restricted to lightweight ones, meaning nothing that rewrites a whole table, and they run under a strict 5-second timeout so that a change that cannot finish quickly is abandoned rather than allowed to hold a lock and queue every write behind it. Creating and dropping indexes concurrently is permitted, and changes are limited to existing tables.",
          "The query rules are as specific. Multi-table joins are avoided, and the join logic is moved into the application, which turns one heavy database query into several light ones whose cost lands on a tier that scales. The post gives the cautionary instance: one extremely costly query that joined 12 tables, which had caused past SEVs. ORM-generated SQL is reviewed too, because object-relational mappers write queries that nobody on the team typed.",
          "Rate limiting is applied at several layers: the application, the connection pooler, the proxy and the query layer. The ORM layer was extended to support rate limiting and, when needed, to block a specific query digest entirely, so a query that is hurting the primary can be switched off without a deploy.",
          "Workload isolation sits alongside. Requests are split into low-priority and high-priority tiers and routed to separate instances, so a noisy, unimportant workload cannot take capacity from the important ones.",
          "What these have in common is that none of them is a technique. They are constraints that remove a class of mistake, and the reason to write them down as rules rather than advice is how organisations behave as they grow. A guideline depends on every engineer having read it, remembered it and agreed with it, and the number of people for whom that is true falls as headcount rises.",
          "A rule enforced by a timeout, a blocked digest or a review gate does not depend on anyone's memory, and it fails loudly at the moment of the mistake rather than weeks later in an incident. The way this breaks in production without them is mundane: a well-meaning change, such as an index added without the concurrent option or a convenient join, takes a lock or a CPU that the only writer cannot spare.",
          "The cost is also real and the post does not hide it. Moving joins into the application shifts complexity onto application developers, and a 5-second limit will sometimes reject a change that was perfectly safe. Constraints like these are paid for in friction and in a slower development loop, which is the price of a single point that cannot absorb an error.",
        ],
        why:
          "The argument is about enforcement more than about any single rule. Advice scales with the number of people who read it, while an automated limit scales with the number of people who make mistakes, and the second group is always larger. For a component with no spare capacity, only the constraints that are built into the system survive turnover and growth.",
        inPractice:
          "A short lock timeout on schema changes and concurrent index builds are ordinary PostgreSQL features. The post's contribution is applying them as policy: a change that cannot meet the limit does not run, and a query can be blocked by digest at the ORM layer without redeploying.",
        diagram: {
          caption: "Each rule removes a class of mistake before it reaches the primary",
          columns: [
            [{ id: "eng", label: "Engineers", sub: "a growing organisation", kind: "client" }],
            [
              { id: "schema", label: "Schema rules", sub: "light changes, 5 s timeout", kind: "edge" },
              { id: "query", label: "Query rules", sub: "no wide joins, review ORM", kind: "edge" },
              { id: "rate", label: "Rate limits", sub: "app, pooler, proxy, query", kind: "edge" },
            ],
            [{ id: "prim", label: "Primary", sub: "no slack to spare", kind: "data" }],
          ],
          edges: [
            { from: "eng", to: "schema", label: "changes" },
            { from: "eng", to: "query", label: "queries" },
            { from: "eng", to: "rate", label: "traffic" },
            { from: "schema", to: "prim", label: "safe ones only" },
            { from: "query", to: "prim", label: "cheap ones only" },
            { from: "rate", to: "prim", label: "capped load" },
          ],
        },
        check: {
          prompt: "Why does the post limit schema changes to a strict 5-second timeout?",
          options: [
            "A change that cannot finish quickly is abandoned instead of holding locks",
            "A longer change would be replicated to the standby before it completes",
            "The Azure service refuses any schema change that runs for longer",
            "A slow change would force every replica to be rebuilt from scratch",
          ],
          correctIndex: 0,
          explain:
            "A long-running change can hold a lock and queue every write behind it, and with one writer that stalls the product. A timeout turns a potential incident into a failed change that can be retried.",
        },
        checks: [
          {
            prompt: "What does moving join logic into the application achieve?",
            options: [
              "It replaces one heavy database query with lighter ones on a scalable tier",
              "It lets the cache layer store the joined result for every user at once",
              "It removes the need to review any of the SQL the ORM generates",
              "It allows joins to run on the standby rather than on the primary",
            ],
            correctIndex: 0,
            explain:
              "The database is the single resource that cannot scale out, so work that can be done in the application tier is moved there. The 12-table query is the example of what the move is meant to prevent.",
          },
          {
            prompt: "Why is a rule more durable than a guideline as an organisation grows?",
            options: [
              "It is enforced mechanically and needs nobody to remember it",
              "It is easier to read, so new engineers adopt it more quickly",
              "It is reviewed by a committee, which keeps the standard consistent",
              "It is written by the most senior engineer, so it carries authority",
            ],
            correctIndex: 0,
            explain:
              "A guideline depends on each person knowing and agreeing with it, which fails as headcount grows. A limit enforced by the system acts at the moment of the mistake regardless of who made it.",
          },
          {
            prompt: "What can blocking a query digest at the ORM layer do?",
            options: [
              "Switch off one harmful query shape without deploying new code",
              "Rewrite the query automatically into a cheaper equivalent form",
              "Route the query to a replica where it cannot affect the primary",
              "Cache the result of the query for later callers to reuse",
            ],
            correctIndex: 0,
            explain:
              "A digest groups queries of the same shape, so blocking it stops that shape entirely. That gives operators a fast off switch when one query is hurting the only writer.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "The lightweight-schema rule with a 5-second timeout, concurrent indexes, avoiding multi-table joins, the 12-table query, ORM review, layered rate limiting, digest blocking and priority tiers.",
          },
        ],
      },
      {
        id: "oaipg-the-sev",
        title: "The one SEV-0, and what a retry does to a struggling database",
        level: "advanced",
        body: [
          "The post reports five-nines availability in production and low double-digit millisecond p99 client-side latency, with only one SEV-0 PostgreSQL incident in the past 12 months. That incident came during the ChatGPT ImageGen launch, when write traffic suddenly surged by more than 10x and over 100 million new users signed up within a week. It is the case the whole design was exposed to, and it is the one the post chooses to describe.",
          "The post is general about the mechanism of such incidents. Overload can come from a caching-layer failure causing widespread cache misses, from a surge of expensive multi-way joins saturating the CPU, or from a write storm after a feature launch. As the load rises, latency rises, and requests start to time out.",
          "The failure then feeds itself. Timed-out requests are retried, and the post's phrase is that retries further amplify the load, triggering a vicious cycle. The database is slow, so clients retry, so the database receives more work than before, so it is slower still. The traffic that arrives is no longer the traffic users intended, it is that traffic multiplied by the number of attempts each request makes.",
          "That is the argument for the rate limiting and load shedding in the post: a limit at the application, pooler, proxy or query layer cuts the loop by refusing work early, rather than letting every attempt queue. ",
          "A coda from outside the post concerns the same kind of machinery. A status page write-up from OpenAI, which dates itself to 21 November without giving a year, describes an incident between 1:48 and 5:21 PT caused by maintenance on a PostgreSQL service used by the Primary API service, which made both of its read replicas fail at once. The replicas were load-bearing, so the request paths that depended on them also failed, with a 75% failure rate on paid and free ChatGPT, and the Primary API provides user and service-to-service authentication across the entire stack. The write-up does not say that this is the same deployment the January post describes, and the post does not discuss it.",
        ],
        why:
          "Retry amplification is how a recoverable slowdown becomes an outage. A system that is merely slow is usually survivable, but one that responds to slowness by sending more work is in a feedback loop that needs something external to break it, which is what shedding load at the edge does.",
        inPractice:
          "The status write-up shows the same shape from a different side: replicas treated as optional capacity were in fact load-bearing, and a dependency shared by authentication turned a database problem into a product-wide one. A shared dependency is a blast radius, whatever the architecture diagram says.",
        diagram: {
          caption: "Slowness causes retries, retries cause load, and load causes more slowness",
          columns: [
            [{ id: "trig", label: "Trigger", sub: "cache miss, joins, or writes", kind: "client" }],
            [{ id: "slow", label: "Database slows", sub: "latency climbs, timeouts", kind: "data" }],
            [
              { id: "retry", label: "Clients retry", sub: "each request tried again", kind: "service", alternative: true },
              { id: "shed", label: "Shed load early", sub: "limits at app and proxy", kind: "edge" },
            ],
            [{ id: "more", label: "More load arrives", sub: "traffic times attempts", kind: "external" }],
          ],
          edges: [
            { from: "trig", to: "slow", label: "overload" },
            { from: "slow", to: "retry", label: "timeouts" },
            { from: "retry", to: "more", label: "amplifies" },
            { from: "more", to: "slow", label: "vicious cycle" },
            { from: "slow", to: "shed", label: "how to break it" },
          ],
        },
        check: {
          prompt: "What does the post say happens when a slow database causes clients to retry?",
          options: [
            "Retries amplify the load and trigger a vicious cycle",
            "Retries are absorbed by the read replicas without any effect",
            "Retries are dropped by the pooler once the limit is reached",
            "Retries succeed because the cache serves the repeated request",
          ],
          correctIndex: 0,
          explain:
            "Each timed-out request returns as another attempt, so the database receives more work precisely when it is least able to handle it. The loop needs an external limit to break it.",
        },
        checks: [
          {
            prompt: "What triggered the one SEV-0 PostgreSQL incident the post reports?",
            options: [
              "A surge of more than 10x in write traffic at the ImageGen launch",
              "A failed schema change that rewrote a very large table in place",
              "The loss of the hot standby during a scheduled maintenance window",
              "A bug in the ORM that generated a join across twelve tables",
            ],
            correctIndex: 0,
            explain:
              "The post describes write traffic surging by more than 10x as over 100 million new users signed up within a week. That is the single-writer weakness the post admits to elsewhere.",
          },
          {
            prompt: "In the status write-up, why did a replica failure take down more than the replicas?",
            options: [
              "The replicas were load-bearing for the Primary API's request paths",
              "The replicas held the only copy of the user authentication keys",
              "The primary database was shut down automatically alongside them",
              "The maintenance also removed the cache that sat in front of them",
            ],
            correctIndex: 0,
            explain:
              "The write-up says the read replicas were load-bearing, so paths that depended on them failed, and that the Primary API handles authentication across the whole stack. The replicas were not a backup, they were in the request path.",
          },
        ],
        sources: [
          {
            label: "OpenAI, Scaling PostgreSQL to power 800 million ChatGPT users (2026)",
            url: "https://openai.com/index/scaling-postgresql/",
            supports: "The single SEV-0 during the ImageGen launch, the 10x write surge and 100 million sign-ups, the causes of overload, and the retry-driven vicious cycle.",
          },
          {
            label: "OpenAI status page, Elevated Errors on API and ChatGPT",
            url: "https://status.openai.com/incidents/01JMYB602A6H2E04Y1497J434X/write-up",
            supports: "The 1:48 to 5:21 PT window, maintenance on a Primary API PostgreSQL service, both read replicas failing together, the 75% failure rate on ChatGPT, and the Primary API's authentication role.",
          },
        ],
      },
    ],
  },
  {
    id: "figma-materializer",
    title: "Figma: replacing a system that had grown nine years of exceptions",
    summary:
      "Why Figma's component instance runtime became the bottleneck, what a generic derived-subtree framework changed, why push invalidation beat pull, and how both runtimes were run side by side before cutover.",
    track: "dissection",
    subject: {
      title: "How we rebuilt the foundations of component instances",
      url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
      publisher: "Figma",
      published: "2026-03-17",
      note: "Unusually willing to name the design it rejected and give the reason, rather than presenting the chosen architecture as the only possible one. The verification strategy is described in enough detail to copy, and the costs of the new approach are admitted in the same breath as the gains.",
    },
    topics: [
      {
        id: "mat-accreted-system",
        title: "How a sensible 2016 design became the bottleneck",
        level: "intermediate",
        body: [
          "The old system was called Instance Updater, and the post is careful to say that its design made sense in 2016. It was a self-contained runtime that resolved the properties of a component instance, managed the instance's structure and kept it in sync with its main component. Whenever one of Figma's layout engines met an instance, it delegated to Instance Updater rather than reasoning about it, which kept the knowledge of what an instance is in exactly one place.",
          "Then the features arrived. Auto layout in 2019, variants in 2020, component properties in 2022 and variables in 2023 each had to interact with instances, and the runtime that owned instances had no notion of any of them. Each got a bespoke integration, which the post describes as a careful dance that was powerful when it worked, but increasingly fragile and slow. Nobody made a bad decision at any step. Each integration was the cheapest correct thing to do given what already existed.",
          "That is what makes this the general shape of accreted complexity rather than a Figma anecdote. When every subsystem defers to one central component, that component is the cheapest place to put each new exception, because adding it there requires changing nothing else. The cost does not show up in the component. It shows up in the seams, and in the end the integrations, not the core, were the fragile part.",
          "The way this breaks in production is that the interaction between two features becomes a property of neither. A variable binding that behaves one way on a plain frame and another inside a nested variant is not a bug in variables or in variants, it is a bug in a dance step that only one engineer remembers. Fixes then get written as more bespoke logic, which is how the system keeps growing in the direction that hurts.",
          "The framing in the post is worth borrowing. It credits the original design instead of treating the old system as a foil, and it names the real defect as the way the integrations multiplied rather than any single mistake. That is a more useful diagnosis than saying the code was bad, because it points at what to change: make the seams explicit and shared, instead of rewriting the core and growing new seams around it.",
        ],
        why: "A central runtime that every subsystem defers to is a sound design until the number of subsystems grows, and nothing in it warns you when it stops being sound. The signal is that new features are mostly integration work, and that bugs cluster where two features meet rather than inside either one.",
        inPractice: "The same pattern turns up in a monolithic billing service that every product team adds a special case to, and in a build configuration file that has a flag per customer. In each, the first exception was cheap and the hundredth is where the incident happens.",
        diagram: {
          caption: "Each feature bolted its own integration onto a runtime that predated it",
          columns: [
            [
              { id: "layout", label: "Layout engines", sub: "delegate on every instance", kind: "client" },
            ],
            [
              { id: "iu", label: "Instance Updater", sub: "self-contained, from 2016", kind: "service" },
            ],
            [
              { id: "al", label: "Auto layout", sub: "bespoke logic, 2019", kind: "data" },
              { id: "var", label: "Variants", sub: "bespoke logic, 2020", kind: "data" },
              { id: "props", label: "Properties", sub: "bespoke logic, 2022", kind: "data" },
              { id: "vars", label: "Variables", sub: "bespoke logic, 2023", kind: "data" },
            ],
          ],
          edges: [
            { from: "layout", to: "iu", label: "delegate" },
            { from: "iu", to: "al", label: "careful dance" },
            { from: "iu", to: "var", label: "careful dance" },
            { from: "iu", to: "props", label: "careful dance" },
            { from: "iu", to: "vars", label: "careful dance" },
          ],
        },
        check: {
          prompt: "Where did the fragility of the old system mainly live?",
          options: [
            "In the integrations that each new feature added to the core",
            "In the core algorithm that resolved properties on instances",
            "In the storage format used to save instances inside files",
            "In the rendering code that painted instances onto the canvas",
          ],
          correctIndex: 0,
          explain:
            "The core was designed sensibly for 2016. Each later feature needed a bespoke integration with it, and those seams, not the core itself, became fragile and slow.",
        },
        checks: [
          {
            prompt: "Why do exceptions collect in a component that everything defers to?",
            options: [
              "Adding one there is the cheapest change, touching nothing else",
              "The component is the only place that has access to all the data",
              "Exceptions are required there by the layout engines that call it",
              "The component was written first, so reviewers trust its tests",
            ],
            correctIndex: 0,
            explain:
              "Each exception is cheap to add in the central place and expensive to add anywhere else, so the costs hide until they appear as fragile seams between features.",
          },
        ],
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "That Instance Updater was a self-contained runtime from a design that made sense in 2016, that layout engines delegated to it, and that features added in 2019, 2020, 2022 and 2023 each needed a careful dance of integration.",
          },
        ],
      },
      {
        id: "mat-update-granularity",
        title: "Why one edit could lock up the editor for seconds",
        level: "advanced",
        body: [
          "The defect fits in one sentence of the post: the old system updated entire instances whenever anything changed. An instance can contain other instances, and those can contain more, so a design system with deeply nested components has a tree of instances several levels deep. Changing one property anywhere in that tree meant re-resolving a whole instance, which meant re-resolving the instances nested inside it, each of which did the same. The post calls the result a recursive cascade.",
          "The unit of invalidation was the problem, not the speed of any individual step. If the change touches one property and the system redoes the whole instance, the work done is proportional to the size of the instance rather than to the size of the change. In a flat document that gap is small. In a nested design system it is the difference between touching a handful of nodes and touching thousands, and nobody can see from the edit which one they are about to get.",
          "Variables made it worse. A single variable mode change, such as switching a file from light to dark, can reach every node that binds to a variable in that collection. In the old system that cascaded into instance updates and then into layout recalculation across thousands of nodes. The post also describes systems fighting over the same subtree, each invalidating the other's work, so the same region was recomputed repeatedly. The way this breaks in production is that cost grows with how connected the document is, not with how much the user changed.",
          "What the user saw was the editor locking up. Swapping instances or changing properties would sometimes take seconds, which is long enough that the interaction stops feeling like direct manipulation. Perceived performance tracks the work done between input and the next screen update, so a system whose work scales with the invalidated set rather than the changed set feels fast on small files and unusable on the large design systems that matter most to the product.",
        ],
        why: "Granularity of invalidation sets the ceiling on responsiveness. Making each step faster only moves the constant, while recomputing less is what changes the shape of the cost, and that is why the fix was a different model of what gets invalidated rather than optimising the old one.",
        inPractice: "The post reports that common operations in large design systems got up to 50% faster, and that variable mode changes, one of the most expensive cases, improved by 40-50% in large files in internal benchmarks. It gives no absolute timings, so those are relative improvements on Figma's own measurements.",
        diagram: {
          caption: "The unit of invalidation decides how much work one edit costs",
          columns: [
            [{ id: "edit", label: "One edit", sub: "a property or a variable mode", kind: "client" }],
            [
              { id: "whole", label: "Whole instance", sub: "everything re-resolved", kind: "service", alternative: true },
              { id: "fine", label: "Only dependents", sub: "what read the changed data", kind: "service" },
            ],
            [
              { id: "casc", label: "Recursive cascade", sub: "nested instances redone", kind: "data", alternative: true },
              { id: "small", label: "Small update", sub: "work follows the change", kind: "data" },
            ],
            [{ id: "lock", label: "Editor locks up", sub: "seconds on large files", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "edit", to: "whole", label: "old system" },
            { from: "edit", to: "fine", label: "new system" },
            { from: "whole", to: "casc", label: "recursion" },
            { from: "fine", to: "small", label: "bounded" },
            { from: "casc", to: "lock", label: "plus layout" },
          ],
        },
        check: {
          prompt: "Why did a single variable mode change cascade so far?",
          options: [
            "It reached many bound nodes, each triggering whole-instance updates",
            "It forced the file to be reloaded from storage before it applied",
            "It was applied on the server and then synced back to each client",
            "It rebuilt the document tree from scratch to keep ordering stable",
          ],
          correctIndex: 0,
          explain:
            "A mode change touches every node bound to the variable, and with whole-instance updates each of those became instance updates and layout recalculation across thousands of nodes.",
        },
        checks: [
          {
            prompt: "What does coarse invalidation make the cost proportional to?",
            options: [
              "The size of the invalidated unit, not the size of the change",
              "The number of people editing the same file at the same time",
              "The number of undo steps stored in the current editing session",
              "The length of the delay between the input and its rendering",
            ],
            correctIndex: 0,
            explain:
              "Redoing a whole instance for a one-property edit means the work follows the instance, so the same edit costs very different amounts depending on how nested the document is.",
          },
          {
            prompt: "What does the post give for how much faster operations became?",
            options: [
              "Relative figures only, with no absolute timings stated",
              "Absolute timings in milliseconds for a set of benchmark files",
              "A percentile latency table for swapping instances in the editor",
              "Only a statement that the new system felt faster to testers",
            ],
            correctIndex: 0,
            explain:
              "The figures are up to 50% for common operations and 40-50% for variable mode changes in large files. No absolute timings are published, so none should be quoted.",
          },
        ],
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "That the old system updated entire instances whenever anything changed, that variable mode changes cascaded across thousands of nodes, that updates could take seconds and lock up the editor, and the 50% and 40-50% improvements.",
          },
        ],
      },
      {
        id: "mat-generic-framework",
        title: "What a framework that knows nothing about instances looks like",
        level: "advanced",
        body: [
          "Materializer is the replacement, and its defining choice is what it leaves out. It is a generic system that operates on Figma's document tree, and it has no concept of a component instance. What it understands is a derived subtree: a subtree whose structure and properties are computed from other sources of truth. An instance is one example, because its children and properties are derived from a main component plus overrides. Nothing in the framework says so.",
          "Feature code supplies a blueprint, a description of what the subtree should be. For an instance, the blueprint covers the inherited properties, the overrides that apply and which children exist. The framework then owns the mechanics that used to be tangled into every feature: in the post's words, it will track dependencies, invalidate stale data, and re-materialize only what is necessary. Feature authors say what the result should be and stop thinking about when to recompute it.",
          "The division matters because it moves the hard part into one place that can be made correct once. Under the old model each feature carried its own idea of when something was stale, and the disagreements between those ideas were the fragile seams. With a single owner of dependency tracking, invalidation and ordering, a feature cannot get the staleness logic wrong by itself, because it does not contain any.",
          "The test of whether the framework is really generic is whether it can host things that are not instances. The post gives two. Rich text nodes, synced with content in an external CMS, map blocks such as h1, p and img onto text or image nodes, and the post calls this the first net-new feature built directly on the new foundation. Slots were built by composing on top of the new architecture rather than introducing another bespoke system.",
          "This is incremental computation, which a backend engineer already knows under other names. A materialised view maintains a derived table from base tables, a build system maintains outputs from sources, and a query planner decides which results can be reused. Each has the same split: the author states what the derived thing is, and the engine decides what to recompute when an input changes. Materializer applies that contract to a design document.",
          "The way this breaks in production is the usual cost of any generic layer: the framework has to be right for every client at once. A bug in invalidation is no longer one feature's bug, and a blueprint that is expensive to evaluate is paid for on every re-materialisation. The post presents that trade as worth making, and the evidence offered is that new features were built by composing on the foundation, not by growing another special case.",
        ],
        why: "Keeping the framework ignorant of instances is what stops the old accretion from restarting. If it had a special case for instances, every later client would be tempted to ask for its own, and the framework would drift back toward Instance Updater with a nicer name.",
        inPractice: "Rich text blocks syncing with an external CMS and slots are the two named clients beyond instances. The post says other Figma teams are also building on Materializer, which is the same claim stated about the future and not something it measures.",
        diagram: {
          caption: "Feature code says what the subtree is, and the framework decides when",
          columns: [
            [
              { id: "inst", label: "Instances", sub: "blueprint: inherited, overrides", kind: "client" },
              { id: "rich", label: "Rich text", sub: "blueprint: h1, p, img blocks", kind: "client" },
              { id: "slots", label: "Slots", sub: "composed on the new base", kind: "client" },
            ],
            [{ id: "fw", label: "Materializer", sub: "knows no feature by name", kind: "service" }],
            [
              { id: "dep", label: "Dependency tracking", sub: "who read what", kind: "data" },
              { id: "inv", label: "Invalidation", sub: "mark dependents dirty", kind: "data" },
              { id: "re", label: "Re-materialise", sub: "only what is necessary", kind: "data" },
            ],
          ],
          edges: [
            { from: "inst", to: "fw", label: "blueprint" },
            { from: "rich", to: "fw", label: "blueprint" },
            { from: "slots", to: "fw", label: "blueprint" },
            { from: "fw", to: "dep" },
            { from: "fw", to: "inv" },
            { from: "fw", to: "re" },
          ],
        },
        check: {
          prompt: "What does feature code supply to Materializer?",
          options: [
            "A blueprint describing what the derived subtree should be",
            "A schedule saying when each subtree is to be recomputed",
            "A hand-written list of every dependency the subtree has",
            "A diff between the previous and the next form of the tree",
          ],
          correctIndex: 0,
          explain:
            "The blueprint states the result, for instance inherited properties, applicable overrides and which children exist. Dependency tracking, invalidation and re-materialisation belong to the framework.",
        },
        checks: [
          {
            prompt: "Why does the framework deliberately know nothing about instances?",
            options: [
              "So no client can pull instance-style special cases back into it",
              "So that instances can be stored in a different file format",
              "So the layout engines no longer need to understand instances",
              "So rendering can run without waiting for the document tree",
            ],
            correctIndex: 0,
            explain:
              "A framework with a special case for instances would invite one for each later client and drift back into a bespoke runtime. Genericity is what keeps the contract narrow.",
          },
          {
            prompt: "Which backend system has the same contract as a blueprint?",
            options: [
              "A materialised view, defined by a query over its base tables",
              "A message queue, which holds work until a consumer is ready",
              "A load balancer, which spreads requests over a set of servers",
              "A write-ahead log, which records changes before applying them",
            ],
            correctIndex: 0,
            explain:
              "Both state what the derived thing is and leave the engine to decide what to recompute when an input changes. That split is what incremental computation systems share.",
          },
          {
            prompt: "Which pair are named as clients beyond instances?",
            options: [
              "Rich text nodes synced to a CMS, and slots",
              "Auto layout, and the constraint enforcers",
              "Variables, and the variable resolvers",
              "Comments, and the multiplayer cursors",
            ],
            correctIndex: 0,
            explain:
              "The post names rich text nodes, as the first net-new feature on the foundation, and slots, built by composing on top of it. Layout and variables are systems the orchestration layer coordinates, not Materializer clients.",
          },
        ],
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "The definition of a derived subtree, the blueprint for instances and rich text, the framework's duties to track dependencies, invalidate stale data and re-materialise only what is necessary, and rich text and slots as clients.",
          },
        ],
      },
      {
        id: "mat-push-vs-pull",
        title: "Why push invalidation beat the pull model everyone knows",
        level: "advanced",
        body: [
          "The post is explicit about the design it did not choose. Pull-based invalidation checks whether something is stale at the moment it is read. It is the familiar model, and the post compares it to React, where a value is recomputed from its inputs when it is needed. It is attractive because nothing has to be tracked ahead of time: the reader decides, at the point of use, whether what it holds is still good.",
          "It loses here because of the shape of the data. Cross-tree references mean a node can depend on something far from it in the document, and deep dependencies mean the chain from a source of truth to a derived node can be long. If staleness is checked on read, each read has to walk that chain to find out whether anything upstream moved, and when something did, rebuild large parts of it. The post says this forces rebuilding large parts of the dependency chain on every read.",
          "So Materializer pushes. It keeps an explicit dependency graph, and when a source changes, its dependents are marked dirty and recomputed later. The work is moved from the read, which happens constantly and in the interactive path, to the write, which happens once per change. A read of an up-to-date derived subtree is then just a read. The cost of an edit is the size of the dirty set, which is the granularity argument from the previous topic seen from the other side.",
          "The harder question is how the graph gets built, and the post's answer is the part most worth copying. Developers do not declare dependencies by hand; the system learns them as it runs. When a node reads data while it is being materialised, that read is recorded as a relationship, so the dependency edges are exactly the reads that actually happened.",
          "What that buys is the removal of a whole category of mistake. A hand-written dependency list is wrong the day someone adds a read and forgets the declaration, and the symptom is a derived node that silently fails to update. Recorded reads cannot go stale in that way, because they are produced by the code that does the reading. Build systems that discover dependencies as a build runs, rather than trusting a static manifest, make the same bet for the same reason.",
          "It has costs, and the post admits one. The system has to store what it learned, and those dependency caches improved interactive performance but carried potential costs in file load time and memory usage. There is also a risk that follows from the mechanism, which the post does not discuss and which is therefore analysis rather than reporting: a dependency is whatever was read, so a blueprint that reads more than it needs will be invalidated more often than it should.",
          "This is the same trade a database makes between maintaining a materialised view eagerly and recomputing a query on every read. Eager maintenance wins when reads are frequent, derivations are expensive and the graph of inputs is deep, which describes an editor redrawing at interactive rates. It is not a verdict on pull in general. A pull model is simpler, and where dependency chains are short and cheap it remains the better choice.",
        ],
        why: "The decision turns on where the cost lands. Pull puts it on every read and push puts it on every write, so the right answer depends on how often each happens and how long the dependency chains are. For an editor with cross-tree references and deep chains, pushing the cost to the rare event was the sound choice.",
        inPractice: "A build tool that records which files a compiler actually opened, instead of relying on a declared list, is the closest everyday cousin of Figma's learn-by-running approach. The tracking removes the forgotten-declaration bug and replaces it with an inferred graph that has to be stored and trusted.",
        diagram: {
          caption: "Push marks dependents dirty when a source changes, pull rechecks on every read",
          columns: [
            [{ id: "src", label: "Source changes", sub: "main component or variable", kind: "client" }],
            [
              { id: "pull", label: "Pull on read", sub: "check staleness each read", kind: "service", alternative: true },
              { id: "graph", label: "Dependency graph", sub: "learned from reads", kind: "data" },
            ],
            [
              { id: "walk", label: "Rebuild the chain", sub: "cross-tree, deep, per read", kind: "external", alternative: true },
              { id: "dirty", label: "Mark dependents", sub: "dirty, recompute later", kind: "service" },
            ],
          ],
          edges: [
            { from: "src", to: "pull", label: "rejected" },
            { from: "src", to: "graph", label: "chosen" },
            { from: "pull", to: "walk", label: "every read" },
            { from: "graph", to: "dirty", label: "once per edit" },
          ],
        },
        check: {
          prompt: "Why did pull-based invalidation lose for Figma's document tree?",
          options: [
            "Cross-tree references and deep chains force large rebuilds on reads",
            "Reads could not be made atomic with respect to concurrent edits",
            "Pull needs every dependency to be declared by hand in advance",
            "The model cannot represent a node that has several parents",
          ],
          correctIndex: 0,
          explain:
            "Checking staleness on read means walking and often rebuilding a long dependency chain each time. Push does that work once per change, outside the interactive read path.",
        },
        checks: [
          {
            prompt: "How does Materializer learn what a derived node depends on?",
            options: [
              "It records the reads a node makes while it is being materialised",
              "It parses each blueprint ahead of time for the properties it names",
              "It asks the feature authors to list the sources in a manifest",
              "It infers the edges from the parent and child links in the tree",
            ],
            correctIndex: 0,
            explain:
              "Relationships are captured as nodes read data during materialisation, so the graph consists of the reads that actually occurred and cannot drift from the code doing them.",
          },
          {
            prompt: "Which cost of the new approach does the post admit?",
            options: [
              "Dependency caches that could raise file load time and memory use",
              "A permanent loss of the ability to open older design files",
              "A requirement that every edit be applied on a server first",
              "A fixed delay added before any change becomes visible",
            ],
            correctIndex: 0,
            explain:
              "The caches improved interactive performance but carried potential costs in load time and memory, which the post says are monitored and optimised and not claimed to be gone.",
          },
        ],
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "That pull-based invalidation was rejected and compared to React, that push with an explicit dependency graph was chosen, that dependencies are learned as nodes read data, and that dependency caches carry load time and memory costs.",
          },
        ],
      },
      {
        id: "mat-orchestration",
        title: "Making the order of systems explicit exposed the loops",
        level: "advanced",
        body: [
          "Instances were only part of the problem. Layout engines, variable resolvers and constraint enforcers each had their own idea of when to run, and they scheduled themselves ad hoc. Nothing in the runtime said that variables resolve before layout, or that constraints apply after, so the order was whatever the calls happened to produce on that edit. The fix was a shared runtime orchestration layer that unifies them under one schedule.",
          "Running the systems in a predictable order made a hidden problem visible: back-dirties. A back-dirty is when a later system invalidates work an earlier system already did, forcing the earlier one to run again. A layout pass that changes a size which a constraint depends on is a plausible example of the kind, though the post does not give one. The way this breaks in production is that two systems keep invalidating each other, which is the fighting over a subtree the post describes.",
          "Order was the diagnostic. While scheduling was ad hoc, a back-dirty looked like ordinary extra work, a recompute that happened sometimes for no clear reason. Once there was a fixed order, a later system dirtying an earlier one was a visible event that went against the flow, and each one could be counted and examined as a unit instead of being lost in the noise.",
          "Making them explicit is what allowed the team to reduce them. The post says it helped eliminate many of them and moved the flow closer to one-directional, and that wording matters: reduced, not eliminated. The post also claims that the rebuild eliminated entire classes of subtle bugs and that systems no longer fight over the same subtree. Those are the authors' claims, and the post does not attach a measurement to either.",
        ],
        why: "A feedback loop between systems is a correctness and a performance problem at once, and it cannot be fixed while it is invisible. Imposing an order turns each loop into a counted exception that can be argued about, which is why explicit scheduling came before removing any of them.",
        inPractice: "A build system that detects a dependency cycle between targets is doing the same thing at a smaller scale: a fixed evaluation order turns a loop from a slow build that sometimes converges into a named error that someone has to resolve.",
        diagram: {
          caption: "A fixed order makes the later system dirtying the earlier one visible",
          columns: [
            [
              { id: "adhoc", label: "Ad hoc scheduling", sub: "each system picks its moment", kind: "service", alternative: true },
              { id: "orch", label: "Orchestration", sub: "one shared runtime layer", kind: "service" },
            ],
            [
              { id: "vr", label: "Variable resolvers", sub: "earlier in the order", kind: "data" },
              { id: "le", label: "Layout engines", sub: "run after variables", kind: "data" },
              { id: "ce", label: "Constraint systems", sub: "run after layout", kind: "data" },
            ],
            [{ id: "bd", label: "Back-dirty", sub: "later system forces a re-run", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "adhoc", to: "le", label: "hidden loops" },
            { from: "orch", to: "vr", label: "ordered" },
            { from: "vr", to: "le" },
            { from: "le", to: "ce" },
            { from: "ce", to: "bd", label: "reduced, not gone" },
          ],
        },
        check: {
          prompt: "What is a back-dirty?",
          options: [
            "A later system invalidating work that an earlier one already did",
            "A change that is rolled back after it has been applied to a file",
            "A stale cache entry that is served after its source has changed",
            "An edit that is queued while a slower update is still running",
          ],
          correctIndex: 0,
          explain:
            "It forces the earlier system to run again, so the data flows backwards against the intended order. With a predictable order these become visible and can be reduced.",
        },
        checks: [
          {
            prompt: "What does the post say happened to back-dirties?",
            options: [
              "Many were eliminated and the flow moved closer to one-directional",
              "All were eliminated, and the flow is now strictly one-directional",
              "They were kept, but each is now logged for later analysis",
              "They were replaced by a lock that stops any system re-running",
            ],
            correctIndex: 0,
            explain:
              "The wording is helped us eliminate many of them and closer to one-directional. That is a reduction, and describing it as complete would overstate what the post says.",
          },
        ],
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "That layout engines, variable resolvers and constraint enforcers previously scheduled themselves ad hoc, that a shared orchestration layer exposed back-dirties, and that making them explicit eliminated many and moved the flow closer to one-directional.",
          },
        ],
      },
      {
        id: "mat-shadow-verification",
        title: "Replacing a load-bearing system without breaking millions of files",
        level: "intermediate",
        body: [
          "The risk was stated plainly in the post: small behavioural differences could disrupt critical workflows across millions of files. Porting the behaviour introduced subtle differences in execution order, and many of them only surfaced in edge cases that were not yet covered by unit tests. Unit tests describe the cases someone already thought of, and an inherited system has nine years of behaviour that nobody wrote down, so the tests were the wrong instrument for the question being asked.",
          "The instrument they used was the old system itself. The old and new runtimes ran in parallel for months, side by side across hundreds of thousands of real production files, comparing three things: the data models they produced, the rendered output, and performance. Real files supply the edge cases that nobody would have invented, and a comparison against the old runtime needs no specification of what the right answer is, only agreement with the system whose behaviour users already depend on.",
          "Rollout was gradual and gated on both axes: only once the systems matched across correctness and performance did it proceed. The cost the post admits is the dependency caches, which improved interactive performance but carried potential costs in file load time and memory usage, monitored and optimised and not claimed eliminated. The way this approach breaks in production is by agreeing on files that do not exercise the difference, so its strength is the diversity of the sample, and the post's own figure is hundreds of thousands of files.",
        ],
        why: "Replacing a system whose behaviour is the specification is a comparison problem, not a testing problem. Running both and diffing outputs on real inputs finds the differences nobody would have thought to assert, and requiring a match on performance as well as correctness stops a faster-looking rewrite from regressing load time unnoticed.",
        inPractice: "Database teams call this shadow traffic or dual running, and query engines do the same by running a new planner alongside the old one and comparing results. The post describes it for a client-side runtime, comparing data models and rendered output instead of query results.",
        diagram: {
          caption: "Both runtimes run on real files, and rollout waits for a match",
          columns: [
            [{ id: "files", label: "Production files", sub: "hundreds of thousands", kind: "data" }],
            [
              { id: "old", label: "Old runtime", sub: "Instance Updater", kind: "service", alternative: true },
              { id: "new", label: "New runtime", sub: "Materializer", kind: "service" },
            ],
            [{ id: "cmp", label: "Compare", sub: "models, output, performance", kind: "queue" }],
            [{ id: "roll", label: "Gradual rollout", sub: "only once they match", kind: "external" }],
          ],
          edges: [
            { from: "files", to: "old", label: "same input" },
            { from: "files", to: "new", label: "same input" },
            { from: "old", to: "cmp" },
            { from: "new", to: "cmp" },
            { from: "cmp", to: "roll", label: "matched on both" },
          ],
        },
        check: {
          prompt: "What were the two runtimes compared on during the parallel run?",
          options: [
            "Data models, rendered output and performance metrics",
            "Source size, build time and the count of lines changed",
            "Test coverage, crash reports and the volume of user tickets",
            "Memory use, network traffic and the size of saved files",
          ],
          correctIndex: 0,
          explain:
            "The post names data models, rendered output and performance, and says rollout began only once the systems matched across correctness and performance.",
        },
        sources: [
          {
            label: "Figma, How we rebuilt the foundations of component instances",
            url: "https://www.figma.com/blog/how-we-rebuilt-the-foundations-of-component-instances/",
            supports:
              "That both runtimes ran in parallel for months across hundreds of thousands of production files, comparing data models, rendered output and performance, that rollout was gradual, and that dependency caches carried load time and memory costs.",
          },
        ],
      },
    ],
  },
  {
    id: "meta-ai-storage",
    title: "Meta: the storage layer that must not stall a GPU",
    summary:
      "Why storage became the constraint on a synchronised GPU fleet, how Meta flattened its metadata path, removed the proxy, went regional and tiered its caches, and what the post leaves unsolved and unmeasured.",
    track: "dissection",
    subject: {
      title: "Meta's AI Storage Blueprint at Scale",
      url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
      publisher: "Meta",
      published: "2026-07-01",
      note: "The architecture is described clearly, down to the layers that were removed and the calls that replaced them, which makes it unusually easy to redraw. The headline claim, a stack capable of serving AI workloads without causing GPU stalls, arrives with no measured number beside it, so the design is credible and the result is asserted.",
    },
    topics: [
      {
        id: "mas-gpu-stall",
        title: "Why one slow read can idle a whole training fleet",
        level: "advanced",
        body: [
          "Meta opens with a comparison of growth rates rather than a feature. AI compute performance has roughly tripled every two years, the post says, while storage and interconnect growth has been more modest, and the gap between frontier model releases has fallen from months to weeks. Those trends meet at the GPUs, which are the expensive part of the cluster, so anything that makes them wait is the most expensive inefficiency in it. The post names storage bottlenecks as one of the primary contributors to GPU stalls, which is a claim about where idle accelerator time comes from, not a claim that storage is slow in general.",
          "A stall is worse than it sounds because of synchronisation. A training run has hundreds of thousands of GPUs iterating over the data for multiple epochs and synchronising periodically, so a step finishes when its slowest participant finishes. One GPU whose read takes longer than its peers' holds all of them at the barrier. This is the tail-at-scale argument, covered in its own card, applied to a workload where the fan-out is the whole fleet: with enough readers, a read that is rarely slow is slow somewhere in nearly every step.",
          "So the figure of merit is not average throughput. A storage system with a superb mean and an occasional slow read looks excellent on a dashboard and stalls every step. What predicts idle time is the latency of the slowest read in each synchronised step, a high percentile taken across the fleet. The dataloader's defence is prefetch: while the GPUs compute on the current batch, it fetches the next, so a read becomes a stall only if it outlasts the compute step it hides behind. Prefetch turns a latency problem into a slack problem, and the slack is finite.",
          "The way this breaks in production is that prefetch hides ordinary variation and nothing larger. A read slower than the compute step, or a burst that slows everyone's reads at once, exceeds the slack, and the job idles while the hourly bill continues. That is why the rest of the post is about making the slow case rare and bounded, not about making the typical case faster.",
        ],
        why: "Average throughput is the number storage teams are practised at optimising, and it is the wrong one here. Because a synchronous step waits for its slowest reader, the tail predicts GPU idle time, and a system tuned for the mean can meet its throughput target while stalling every step.",
        inPractice:
          "The post gives no figure for how much GPU time stalls actually cost, so the size of the prize is asserted rather than measured. In PyTorch the prefetch depth is a dataloader setting, prefetch_factor, and that single number is how much slack each read gets before it turns into a stall.",
        diagram: {
          caption: "A synchronised step runs at the speed of its slowest read",
          columns: [
            [{ id: "step", label: "Training step", sub: "every GPU waits for all", kind: "client" }],
            [
              { id: "fast", label: "GPU reads fast", sub: "data is ready in time", kind: "data" },
              { id: "slow", label: "One slow read", sub: "outlasts the compute step", kind: "data", alternative: true },
            ],
            [
              { id: "pre", label: "Prefetch", sub: "next batch fetched in compute", kind: "service" },
              { id: "stall", label: "Barrier stall", sub: "every GPU sits idle", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "step", to: "fast", label: "usual case" },
            { from: "step", to: "slow", label: "rare, but fleet wide" },
            { from: "fast", to: "pre", label: "hidden behind compute" },
            { from: "slow", to: "stall", label: "slack is used up" },
          ],
        },
        check: {
          prompt: "Why does one slow reader matter so much in synchronous training?",
          options: [
            "The step ends only when the slowest GPU has its data and syncs",
            "A late read corrupts the gradients the other GPUs have computed",
            "Each GPU re-reads whatever a slower neighbour has failed to fetch",
            "The scheduler restarts any job that records one late storage read",
          ],
          correctIndex: 0,
          explain:
            "Participants synchronise periodically, so the step cannot complete until every one of them has what it needs. A single late read therefore holds hundreds of thousands of GPUs at the barrier, which is why the tail rather than the mean sets idle time.",
        },
        checks: [
          {
            prompt: "Which metric predicts GPU idle time better than average throughput?",
            options: [
              "The latency of the slowest read in each step, a tail percentile",
              "The mean read latency averaged over every GPU in the fleet",
              "The total bytes per second the storage cluster can deliver",
              "The cache hit rate measured across one complete training epoch",
            ],
            correctIndex: 0,
            explain:
              "A synchronised step waits for its slowest reader, so what matters is the high end of the latency distribution across the fleet. A system can have an excellent mean and still stall every step on its worst read.",
          },
          {
            prompt: "What does a dataloader's prefetch actually hide?",
            options: [
              "Read latency, up to the length of the compute step it overlaps",
              "Any storage slowness at all, since the next batch is queued early",
              "Only metadata lookups, because the data reads are never slow",
              "Network congestion, because prefetched reads use a reserved path",
            ],
            correctIndex: 0,
            explain:
              "Fetching the next batch during compute gives each read the length of that step as slack. Variation inside the slack is invisible, and anything beyond it is a stall, which is why prefetch alone cannot protect against a genuinely slow or congested system.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "That compute performance has roughly tripled every two years against more modest storage growth, that storage is one of the primary contributors to GPU stalls, and that one GPU's IO stall delays the synchronised fleet.",
          },
        ],
      },
      {
        id: "mas-metadata-path",
        title: "Three layers of metadata, each reasonable, together a stall",
        level: "advanced",
        body: [
          "Before the redesign, reading an object meant working out where its bytes lived by asking three separate services in turn. The getObject path did metadata lookups across the namelayer, the volumeslayer and the containerlayer, and the result of that walk was a set of (blockId, offset, size) tuples saying which blocks held the requested range. Only then did the API server fetch the data. Each of those layers kept its own stateful metadata store, so one read touched three stores in sequence, each with its own latency, its own load and its own failure behaviour.",
          "The lesson is accumulated indirection. Each layer was a sensible answer to a question when it was added: names map to containers, containers to volumes, volumes to blocks. Nobody designed a three hop lookup; it is what three reasonable abstractions add up to when a client finally pays for all of them in one request. Sequential dependence is what makes it expensive, because the second lookup cannot begin until the first returns, so the latencies add instead of overlapping.",
          "The post adds the detail that makes this bad for training: some of those lookups crossed regions. A round trip between regions is bounded below by distance, and the post reports that lookup latencies could reach hundreds of milliseconds. For a general object store answering a web request that is merely slow. For a dataloader whose reads must finish inside one compute step, a lookup that long is a stall in itself, before a single data byte has moved.",
          "The fix was to collapse the three layers into one flat metadata schema on ZippyDB, giving what the post calls an O(1) lookup from a path to a storage address. One key resolves to the block locations directly, with no walk through intermediate layers. A separate cache of read plans, described as similar to memcache, sits in front and gives 1-2 ms access to metadata. A read plan is the resolved answer to where a given range lives, so a repeat read of the same data skips even the single lookup.",
          "Flattening is not free, and the post does not dwell on the cost. A flat record holds the storage address directly, so anything that relocates data has to keep that record current. The way this breaks in production is a stale read plan: a cached plan that points at a block which has since moved sends a client to the wrong place, so the cache needs an invalidation or retry story. The post does not describe one, and I am inferring the risk from the design, not reporting something it says.",
        ],
        why: "Every extra metadata hop is a serial dependency, so latencies add and each hop brings its own tail. Removing hops, not tuning them, is what makes the lookup both fast and predictable, and a flat lookup also gives the cache a single clean thing to store.",
        inPractice:
          "The post's concrete instance is ZippyDB as the one store behind an O(1) lookup, with a memcache-like read plan cache at 1-2 ms. Both are Meta's reported figures without a distribution, so they read as typical numbers and not tail ones, which matters given the previous topic.",
        diagram: {
          caption: "Three serial lookups become one keyed lookup and a cache",
          columns: [
            [{ id: "read", label: "getObject", sub: "path in, bytes out", kind: "client" }],
            [
              { id: "nl", label: "namelayer", sub: "own stateful store", kind: "service", alternative: true },
              { id: "vl", label: "volumeslayer", sub: "own stateful store", kind: "service", alternative: true },
              { id: "cl", label: "containerlayer", sub: "own stateful store", kind: "service", alternative: true },
            ],
            [
              { id: "flat", label: "Flat schema", sub: "ZippyDB, O(1) by path", kind: "data" },
              { id: "plan", label: "Read plan cache", sub: "memcache-like, 1-2 ms", kind: "data" },
            ],
            [{ id: "addr", label: "Storage address", sub: "blockId, offset, size", kind: "external" }],
          ],
          edges: [
            { from: "read", to: "nl", label: "old: hop one" },
            { from: "nl", to: "vl", label: "hop two" },
            { from: "vl", to: "cl", label: "hop three, maybe remote" },
            { from: "read", to: "plan", label: "new: repeat reads" },
            { from: "plan", to: "flat", label: "on a miss" },
            { from: "flat", to: "addr", label: "constant time" },
          ],
        },
        check: {
          prompt: "Why did three metadata layers cost so much latency on one read?",
          options: [
            "Each lookup waited on the one before it, so the delays added up",
            "Each layer re-verified the data checksum before passing it along",
            "The layers shared one store, which serialised all of the writes",
            "Each layer fetched the data itself and discarded all but one copy",
          ],
          correctIndex: 0,
          explain:
            "The second lookup needed the answer to the first, so nothing overlapped, and some hops crossed regions. The post reports that the total could reach hundreds of milliseconds, which on its own outlasts a compute step.",
        },
        checks: [
          {
            prompt: "What does a flat schema keyed by path give that layers did not?",
            options: [
              "A single constant-time lookup from path to storage address",
              "A guarantee that no cached metadata can ever be out of date",
              "Automatic replication of the metadata into every AI region",
              "Removal of the need for any cache in front of the metadata",
            ],
            correctIndex: 0,
            explain:
              "One key resolves directly to block locations, so the walk disappears. The post still adds a read plan cache for repeat reads, and a flat record makes staleness something the design has to manage, not something it removes.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "The three-layer getObject path with separate stateful stores, hundreds of milliseconds from cross-region lookups, the flat ZippyDB schema with O(1) lookup, and the memcache-like read plan cache at 1-2 ms.",
          },
        ],
      },
      {
        id: "mas-remove-the-proxy",
        title: "Deleting the proxy, and what the client now owns",
        level: "advanced",
        body: [
          "In the old design the API server sat in the data path. It resolved the metadata and then proxied the bytes, so every byte a GPU host read passed through a server that was neither the client nor the storage node. A proxy like that costs three things. It adds a network hop, and so latency, to every read. It needs hardware sized for the full read bandwidth of everything behind it. And it draws power, which the post singles out: datacentres are increasingly power constrained, and that was part of why the proxy went.",
          "The replacement is a fat client. The SDK linked into the training job embeds the Tectonic BlockClient and streams bytes directly from the storage servers. The flow has two steps, and it is worth stating exactly. The SDK calls getReadPlan(path). The API server does a constant-time lookup per chunk and returns a ReadPlanResult. The SDK then reads the blocks itself, straight from Tectonic. The API server stays on the control path and is out of the data path.",
          "That split is the transferable idea: a thin control plane that answers where, and a data plane that moves bytes with nobody in between. The control plane now handles small requests whose size does not grow with the data, so it scales with the number of reads and not with the number of bytes. The bytes flow over as many parallel paths as there are clients and storage servers, with no shared forwarding tier to saturate.",
          "What you give up is everything the proxy was doing on the client's behalf, and the post is quiet about that list. A proxy is a place to enforce quotas, retry against another replica, throttle a misbehaving tenant and change protocols without touching clients. Delete it and each of those moves into the client, so it ships with the SDK, upgrades with the training job, and can only be fixed by getting a new version into running jobs. Hedged reads and concurrency control, in a later topic, are exactly such policies now living client side.",
          "The post says the design adds zero overhead on top of Tectonic. That is a claim with no measurement beside it, and it deserves a careful reading. Presumably it means no overhead on the data path, since the plan lookup is still a round trip before the first byte, and the read plan cache from the previous topic is what keeps that round trip cheap. Read it as an architectural statement that no extra hop was added, not as a benchmark result.",
          "The way this breaks in production is the fat client's blast radius. A bug in the SDK is a bug inside every training job at once, and a retry policy that is too eager, multiplied by hundreds of thousands of clients with no proxy to absorb it, is an overload the clients inflict on the storage servers themselves. Those are inferences from the architecture and not incidents the post reports, but they are the standard price of moving logic to the edge.",
        ],
        why: "Removing the proxy trades a shared bottleneck for distributed responsibility. Latency, hardware and power all fall, but policy that used to live in one place now lives in every client, and a fleet this large will find every weakness in that policy at the same moment.",
        inPractice:
          "The names to look for are in the post: getReadPlan(path) on the control path, a ReadPlanResult back, and then BlockClient reads straight from Tectonic. The power argument is stated qualitatively, as datacentres being increasingly power constrained rather than space constrained, with no wattage attached.",
        diagram: {
          caption: "The API server answers where, and the client moves the bytes",
          columns: [
            [{ id: "sdk", label: "Training job", sub: "fat SDK with BlockClient", kind: "client" }],
            [
              { id: "api", label: "API server", sub: "getReadPlan, O(1) per chunk", kind: "service" },
              { id: "proxy", label: "Data plane proxy", sub: "forwarded every byte", kind: "service", alternative: true },
            ],
            [{ id: "tect", label: "Tectonic servers", sub: "blocks on flash and HDD", kind: "data" }],
          ],
          edges: [
            { from: "sdk", to: "api", label: "1: ask for a plan" },
            { from: "sdk", to: "tect", label: "2: read blocks directly" },
            { from: "sdk", to: "proxy", label: "old: bytes via proxy" },
            { from: "proxy", to: "tect", label: "extra hop and power" },
          ],
        },
        check: {
          prompt: "In the new read flow, what does the API server return to the SDK?",
          options: [
            "A ReadPlanResult, after a constant-time lookup for each chunk",
            "The requested bytes, streamed back after it fetches the blocks",
            "A lease on a storage server that the SDK must hold while reading",
            "A signed URL for each object, valid for a short fixed period",
          ],
          correctIndex: 0,
          explain:
            "The API server answers where, and the SDK then reads the blocks itself straight from Tectonic. Returning bytes would put the server back in the data path, which is exactly what the redesign removed.",
        },
        checks: [
          {
            prompt: "Which cost of a data plane proxy does the post call out specifically?",
            options: [
              "Power, since datacentres are increasingly power constrained",
              "Licence fees, since the proxy tier ran on commercial software",
              "Security risk, since the proxy held credentials for every tenant",
              "Cooling, since the proxy hardware ran hotter than the storage",
            ],
            correctIndex: 0,
            explain:
              "Alongside latency and the hardware itself, the post ties the removal partly to power, noting that datacentres are increasingly power constrained rather than space constrained. It gives the argument qualitatively and attaches no wattage to it.",
          },
          {
            prompt: "What moves into the client when the proxy is deleted?",
            options: [
              "Policy the proxy applied for it, such as retries and throttling",
              "The metadata store, which each client now keeps its own copy of",
              "The erasure coding, which the client must now compute on reads",
              "The cache of read plans, which clients now reconcile among peers",
            ],
            correctIndex: 0,
            explain:
              "A proxy is a convenient place to enforce limits and retry elsewhere. Without one, those behaviours ship inside the SDK, which is why they are only as current as the version running in each training job.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "The fat client SDK embedding the Tectonic BlockClient, the getReadPlan and ReadPlanResult flow, the zero overhead claim, and datacentres being increasingly power constrained.",
          },
        ],
      },
      {
        id: "mas-regional-tradeoff",
        title: "Global replication by default no longer holds",
        level: "advanced",
        body: [
          "Underneath the caching and metadata work sits a reversal the post states plainly: global replication by default no longer holds. The AI workload cuts against it. GPUs are increasingly geo-distributed, while training needs its data colocated with the GPUs for performance, so the post builds a regional BLOB-storage stack beside the GPUs in every AI region, with availability and durability now regional properties of that stack. The spinning-disk fabric behind it is still described as global and as the ultimate source of truth.",
          "Colocation wins because the alternative is distance on the hot path. A read that crosses a region pays a round trip that no cache tuning can shorten, and the post's research-velocity goal makes the cost concrete: steps in a researcher's workflow can take hours, and the aim is to iterate in minutes and not hours. What is traded away is the guarantee. The way this breaks in production is a regional loss taking out the warm copy of a dataset, leaving the job to wait for a refill, and the post does not say how quickly a region's data is rebuilt.",
          "The post is open about the price on two fronts. For large jobs it accepts that researchers copy snapshots of their datasets next to the GPUs before starting, which is deliberate duplication paid in storage and transfer time. For the smaller majority of jobs it says the researchers are willing to trade off occasional performance degradation for iteration speed, so a modest job takes the odd slow read instead of waiting for a copy. That is a sensible trade, honestly stated, and it is a trade: durability by default has become durability by region, and speed has been bought with it.",
        ],
        why: "Durability and locality pull in opposite directions, and a default that favours one is wrong for the workload that needs the other. Naming what was given up, the global guarantee for the hot path, is what separates a considered reversal from a quiet regression.",
        inPractice:
          "The post names two accepted costs. Large jobs still get dataset snapshots copied next to the GPUs, which it treats as the best-performing approach for long runs, and the smaller majority accepts occasional slow reads. It reports no measured effect for either choice.",
        diagram: {
          caption: "Data moves next to the GPUs, and the guarantee follows it",
          columns: [
            [{ id: "gpu", label: "GPUs in a region", sub: "need data nearby", kind: "client" }],
            [
              { id: "reg", label: "Regional stack", sub: "colocated BLOB storage", kind: "data" },
              { id: "far", label: "Cross-region reads", sub: "round trip on hot path", kind: "external", alternative: true },
            ],
            [{ id: "glob", label: "Global HDD fabric", sub: "ultimate source of truth", kind: "data" }],
          ],
          edges: [
            { from: "gpu", to: "reg", label: "reads stay local" },
            { from: "gpu", to: "far", label: "rejected default" },
            { from: "reg", to: "glob", label: "hydrated from" },
            { from: "far", to: "glob", label: "global replication" },
          ],
        },
        check: {
          prompt: "What does the post say about availability and durability now?",
          options: [
            "They are regional, since global-by-default replication no longer holds",
            "They are unchanged, because every dataset still replicates worldwide",
            "They are per job, since each researcher chooses a replica count",
            "They are dropped, because training data can always be regenerated",
          ],
          correctIndex: 0,
          explain:
            "Placing a stack beside the GPUs in each AI region makes that stack the unit of availability and durability. The post presents this as a deliberate departure from global replication by default, in exchange for locality.",
        },
        checks: [
          {
            prompt: "How do the large jobs and the smaller majority differ in the post?",
            options: [
              "Large jobs copy datasets next to GPUs, the rest accept slow reads",
              "Large jobs accept slow reads, the rest copy datasets to the GPUs",
              "Large jobs use the global fabric, the rest use only the regional one",
              "Large jobs are cached in memory, the rest are read from the disks",
            ],
            correctIndex: 0,
            explain:
              "Copying a snapshot before the job starts is the best-performing option for long runs and is still accepted there. Most jobs are much smaller, and their owners would take occasional performance degradation to iterate faster.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "That global-by-default replication no longer holds, the regional colocated stack, steps that can take hours against a goal of minutes, and the accepted trade of occasional performance degradation for iteration speed.",
          },
        ],
      },
      {
        id: "mas-tiered-cache",
        title: "A CPU's memory hierarchy, rebuilt across a datacentre",
        level: "intermediate",
        body: [
          "The cache hierarchy is a processor's, rebuilt over a network. A CPU keeps the hottest data in a small fast cache, a larger slower one behind it, and main memory behind that. The post lays out the same shape. L1 and L2 are GPU host memory and flash, close to the accelerators. L3 is the regional flash-backed BLOB-storage fabric. Spinning disks remain, in the post's words, the ultimate source of truth. Each step down is larger, cheaper per byte and slower, and each exists because the one below it cannot keep up with the GPUs.",
          "The near tier is the interesting one because its capacity is free. GPU hosts have memory the training job does not use, and the post turns that spare capacity into a distributed data cache, reusing components from Meta's Owl subsystem. Owl peers are built into the client SDK and all access goes through it, so a host asks its peers before it asks the fabric. The post reports an average cache hit rate of 80%. That is an average, and the first topic established that the average is not the number GPUs wait on.",
          "The middle tier is where prediction happens. An explicit prefetch() API in the SDK lets a job say what it will read next. The system then hydrates data for the next few minutes from remote storage into the regional L3 cache and prewarms the metadata alongside it. Training suits this unusually well: the job is iterating over a known dataset, so the cache can be filled ahead of demand instead of reacting to misses, and a miss that never reaches the GPU never becomes a stall.",
          "Eviction is the third mechanism. The post says it supports policies including TTL and LRU, that they are capacity and quota aware, and that they are meant to hold data long enough for reuse across epochs. Time to live bounds how long cold data occupies space, and least recently used drops what has not been touched. A naive LRU can do badly on a job that re-reads a dataset larger than the cache once per epoch, because each item is displaced just before it is needed again, so holding data for reuse is a tuning target in its own right.",
          "Quota awareness exists because the tenants are not equal. Tectonic is multi-tenant, and a cache shared by a very large training run and a small experiment is a place where the large job's working set can evict everyone else's. A quota-aware policy treats each tenant's share as a boundary, so a big job cannot flush a neighbour's hot data simply by being big. The way this breaks in production is the absence of that boundary: one tenant scans a dataset, evicts the others, and turns their next reads into misses and their next steps into stalls.",
          "Put together, a read has a short list of places to be satisfied. Peer memory or local flash first, then the regional fabric already hydrated by prefetch, then the disks. The design bets that by the time a read would reach the disks, prefetch has long since moved the data up, so the disks act as the source of truth and not as a serving tier. That is why both the hit rate and the prefetch matter: the first measures what the near tiers absorb, and the second keeps the remaining misses from being demand misses.",
          "Two caveats keep this honest. The 80% hit rate is a mean, reported without a distribution or a workload, so it says nothing about the worst step. And a prefetch API is only as good as the job's willingness to call it, since a dataloader that does not announce its reads gets the reactive cache and its misses. The post also says that what it had described so far got them 80% of the way. That is a statement about progress on the work and not a performance gain against a baseline, and it should not be quoted as one.",
        ],
        why: "A cache hierarchy works only if misses are rare and predictable at the tier that matters. Prediction through prefetch, and fairness through quota-aware eviction, are what make a shared cache behave for a synchronised fleet, where one tenant's thrashing becomes another tenant's stall.",
        inPractice:
          "The names to look for in the post are Owl peers inside the SDK for the near tier, prefetch() to hydrate the regional tier minutes ahead, and capacity and quota aware TTL and LRU eviction. The 80% figure is Meta's reported average hit rate for the distributed data cache.",
        diagram: {
          caption: "Near tiers absorb reads, and prefetch fills the regional tier early",
          columns: [
            [{ id: "job", label: "Training job", sub: "SDK with Owl peers", kind: "client" }],
            [
              { id: "l12", label: "L1/L2 host cache", sub: "GPU host memory and flash", kind: "data" },
              { id: "pre", label: "prefetch()", sub: "hydrates minutes ahead", kind: "service" },
            ],
            [{ id: "l3", label: "L3 regional fabric", sub: "flash-backed BLOB storage", kind: "data" }],
            [{ id: "hdd", label: "HDD fabric", sub: "ultimate source of truth", kind: "external" }],
          ],
          edges: [
            { from: "job", to: "l12", label: "80% average hit rate" },
            { from: "job", to: "pre", label: "announce next reads" },
            { from: "pre", to: "l3", label: "hydrate, prewarm metadata" },
            { from: "l12", to: "l3", label: "on a miss" },
            { from: "l3", to: "hdd", label: "on a miss" },
          ],
        },
        check: {
          prompt: "What does the prefetch() API let the SDK do?",
          options: [
            "Hydrate the next few minutes of data into the regional tier early",
            "Pin a whole dataset in GPU host memory for the length of the job",
            "Skip the metadata lookup by guessing storage addresses in advance",
            "Replace the disks as the source of truth for the hottest datasets",
          ],
          correctIndex: 0,
          explain:
            "The job announces its upcoming reads, and the system pulls that data from remote storage into the regional L3 cache and prewarms metadata. The disks remain the source of truth, and nothing is pinned or guessed.",
        },
        checks: [
          {
            prompt: "Why must eviction be quota aware in this cache?",
            options: [
              "Tenants are unequal, so a big job could evict everyone else's data",
              "Quotas make the cache faster, because lookups skip the eviction scan",
              "Regulations require each tenant's data to sit in a separate tier",
              "Quota limits stop a tenant from reading the same data twice in a row",
            ],
            correctIndex: 0,
            explain:
              "A shared cache without per-tenant boundaries lets whoever scans the most data flush everyone else's hot set, and their next reads become misses and then stalls. Quota awareness makes each share something the policy respects.",
          },
          {
            prompt: "Which tier does the post describe as the ultimate source of truth?",
            options: [
              "The spinning disks behind the regional flash-backed fabric",
              "The regional flash-backed fabric that sits beside the GPUs",
              "The spare memory on the hosts that the GPUs are attached to",
              "The read plan cache that holds the resolved storage addresses",
            ],
            correctIndex: 0,
            explain:
              "Flash and memory are caches in front of the disks, which keep the authoritative copy. Everything above them can be evicted and rebuilt, which is exactly what makes them caches.",
          },
          {
            prompt: "How should the post's 80% of the way statement be read?",
            options: [
              "As progress on the work, not a gain measured against a baseline",
              "As an 80% reduction in GPU stall time over the previous design",
              "As the share of reads that the regional fabric now serves directly",
              "As the improvement in dataset ingestion time after the rollout",
            ],
            correctIndex: 0,
            explain:
              "The phrase describes how far the described work had got the team, and the post attaches no baseline to it. It is separate from the 80% cache hit rate, which is a different and narrower figure.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "The L1, L2 and L3 tiers, HDDs as the ultimate source of truth, Owl peers in the SDK, the 80% average hit rate, the prefetch() API, and capacity and quota aware TTL and LRU eviction.",
          },
        ],
      },
      {
        id: "mas-spikes-and-laggards",
        title: "Two failures left, and the honest list of what is unsolved",
        level: "advanced",
        body: [
          "Caches and flat metadata make the typical read fast. Two failure modes remain, and the post gives each its own mechanism. The first is the laggard: a storage node that is slow for some reason, holding up one read and with it a synchronised step. The post's answer is hedged reads on the client. If a read has not returned within a short wait, the client sends the same read to another source and takes whichever answer arrives first, which is the technique from the tail-at-scale literature, now living in the SDK.",
          "A hedge buys protection from a slow node at the price of duplicated work, so it is affordable only when applied to the slow minority. Hedge every read at once and the storage fleet carries double the load. Hedge only after a read has outrun most of its peers and the extra load is small. The way a hedge breaks in production is under overload: when the whole system is slow, every read looks like a laggard, the hedges multiply the traffic, and a slowdown becomes a collapse. That makes the threshold matter, and the post gives none.",
          "The second failure mode is the spike, and here the source is the training job itself. The post says it is common for the client to create sharp egress spikes during checkpointing, and during data and checkpoint loading hundreds of GPUs read concurrently, model weights are hot, and a GPU restart triggers sharp traffic spikes. A synchronised fleet produces synchronised demand, with every GPU wanting the same bytes at the same moment. The spike causes congestion, timeouts and retries, and the retries add load to a system already in trouble, which stalls GPUs.",
          "The mechanism is dynamic concurrency control in the SDK, tuned from application-level congestion signals. Instead of every client issuing as many parallel reads as it can, each adjusts how many reads it keeps in flight according to the congestion it observes, backing off when the system strains and ramping up when it clears. It is the idea behind TCP's congestion window, applied a layer up, where the application and not the network stack knows what congestion means for it. Because the control sits in the client, no central coordinator has to notice that the fleet is spiking.",
          "The post ends with what is not solved. Its future work is scaling storage to network limits, supporting checkpointing without stalling GPUs at even higher scale, and inference workloads, where it says only that there are new challenges it is starting to tackle. Checkpointing being on that list is the honest part: the mechanism described limits the damage of a spike, and the post stops short of claiming to remove it. The stack is called capable of serving AI workloads without causing GPU stalls, and no figure accompanies that, so it reads as a design goal reported as met and not as a measured result.",
        ],
        why: "A hedge handles a rare slow node and concurrency control handles a self-inflicted surge, and they are different problems with different fixes. Treating a spike as a laggard and hedging makes it worse, because the duplicate reads add the very load that caused the slowness.",
        inPractice:
          "The post names hedged reads for laggards and dynamic concurrency control for egress spikes, and it lists checkpointing at higher scale as future work. It states no hedging threshold and no stall rate, so neither mechanism can be assessed from the post alone.",
        diagram: {
          caption: "Each residual failure mode gets a client-side mechanism",
          columns: [
            [{ id: "read", label: "Client SDK", sub: "every read goes through it", kind: "client" }],
            [
              { id: "lag", label: "Slow storage node", sub: "one read is late", kind: "data", alternative: true },
              { id: "spk", label: "Egress spike", sub: "checkpoint or GPU restart", kind: "data", alternative: true },
            ],
            [
              { id: "hedge", label: "Hedged read", sub: "ask elsewhere, first wins", kind: "service" },
              { id: "cc", label: "Concurrency control", sub: "back off on congestion", kind: "service" },
            ],
            [{ id: "open", label: "Still unsolved", sub: "checkpoints at larger scale", kind: "external" }],
          ],
          edges: [
            { from: "read", to: "lag", label: "laggard" },
            { from: "read", to: "spk", label: "synchronised demand" },
            { from: "lag", to: "hedge", label: "duplicate the read" },
            { from: "spk", to: "cc", label: "congestion signals" },
            { from: "cc", to: "open", label: "reduces, not removes" },
          ],
        },
        check: {
          prompt: "Which mechanism does the post use for sharp egress spikes?",
          options: [
            "Dynamic concurrency control in the SDK, using congestion signals",
            "Hedged reads sent to a second replica after a short timeout",
            "A larger cache so that checkpoint data is always held in memory",
            "A central scheduler that staggers the checkpoint time of each job",
          ],
          correctIndex: 0,
          explain:
            "Spikes come from the clients themselves, so each client adjusts how many reads it has in flight according to the application-level congestion it sees. Hedging is the answer to laggards, and adding more requests during a spike would worsen it.",
        },
        checks: [
          {
            prompt: "Why can hedged reads backfire when the whole system is slow?",
            options: [
              "Every read looks late, so duplicates multiply the load and deepen it",
              "The hedged copy always arrives second and is therefore discarded",
              "The client runs out of memory holding two answers to each read",
              "Storage servers refuse any request that they have already seen",
            ],
            correctIndex: 0,
            explain:
              "A hedge is extra work spent on the slow minority. If slowness is everywhere, the minority becomes the majority, and the duplicates add the load that caused the problem. The post gives no threshold, so how it avoids this is not stated.",
          },
          {
            prompt: "What does the post list as future work?",
            options: [
              "Network-limit scaling, checkpointing at higher scale and inference",
              "Moving back to global replication, and a proxy for the inference path",
              "Replacing Tectonic, and caching inference key-value state in memory",
              "Removing hedged reads, and a larger regional flash tier for training",
            ],
            correctIndex: 0,
            explain:
              "Three items: scaling storage to network limits, supporting checkpointing without stalling GPUs at even higher scale, and new challenges for inference workloads. The post says nothing about caching for inference beyond that single line.",
          },
        ],
        sources: [
          {
            label: "Meta Engineering, Meta's AI Storage Blueprint at Scale (2026)",
            url: "https://engineering.fb.com/2026/07/01/data-infrastructure/metas-ai-storage-blueprint-at-scale/",
            supports: "Hedged reads for laggards, dynamic concurrency control from application-level congestion signals, the checkpoint and restart egress spikes, and the three future work items.",
          },
        ],
      },
    ],
  },
];
