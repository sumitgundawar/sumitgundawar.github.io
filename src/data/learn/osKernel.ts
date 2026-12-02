import type { Card } from "./types";

export const osKernel: Card[] = [
  {
    id: "operating-systems",
    title: "The operating system underneath",
    summary:
      "What the kernel does beneath every service: system calls, scheduling, virtual memory, the page cache, descriptors and signals, and why each one shows up as a production symptom rather than an error.",
    track: "foundations",
    topics: [
      {
        id: "os-syscall-cost",
        title: "A system call is cheap until it is made a million times",
        level: "intermediate",
        body: [
          "User code cannot touch hardware or another process's memory, so anything that needs either has to ask the kernel. On x86-64 that request is made with the syscall instruction, with the call number in eax and the arguments in rdi, rsi, rdx, r10, r8 and r9. The result comes back in rax, with minus one and errno signalling failure. The CPU raises its privilege level and jumps to a fixed kernel entry point. No new process is created and the scheduler is not involved.",
          "That crossing costs more than a function call, because registers are saved, the kernel stack is entered and the arguments are validated. But the crossing is rarely what a call spends its time on. A read that hits the page cache copies bytes, a write to a socket runs the network stack, and a call that only returns the process id does almost nothing. The cost of a system call is mostly the work it was asked to do, and the boundary is a fixed tax on top of that work.",
          "Meltdown made that tax larger. Page table isolation keeps a separate set of page tables for user mode and switches to the full kernel copy on every entry, and the kernel documentation puts a move to CR3 at about a hundred cycles, paid on entry and again on exit. Without PCID, every CR3 write flushes the whole TLB. Brendan Gregg's 2018 measurements found the cost ranged from 1% to over 800% depending on syscall rate, context switches, page faults and working set. MySQL at 75 thousand calls a second per CPU lost 5%, and a stress test at 210 thousand lost 25%.",
          "Spectre mitigations are a different kind of cost. Retpolines, IBRS and the per-process controls act on indirect branch prediction rather than on the crossing, and the kernel documentation gives no figures, only that programs which disable indirect branch speculation run slower. The shared effect is that the fixed price per crossing rose, so the arithmetic moved towards making fewer crossings, each carrying more work.",
          "Batching is the remedy. readv and writev move several buffers in one call, and writev lands as a single block that is not intermingled with other processes' output, so a log record assembled from three pieces should be one call and not three. The way this breaks in production is a service with high system CPU time and modest throughput, reading or writing a few bytes at a time on an unbuffered descriptor. Nothing is slow individually, and every call pays the crossing.",
        ],
        why: "Engineers who learned that system calls are expensive tend to avoid them in the wrong places, and engineers who learned they are free tend to issue them per byte. The honest position is that cost scales with call rate, so the question is how many crossings a request makes.",
        inPractice:
          "Gregg's analysis found many Netflix services below 10 thousand syscalls a second per CPU, where he expected the overhead to be negligible, under 0.5%. Linux 4.14 added PCID support for page table isolation, which cut his 5 thousand per second, 100 MB working set case from about 2.1% to about 0.5%.",
        diagram: {
          caption:
            "One write request crossing into the kernel. The mode switch is the fixed part, and the work behind it is the variable part.",
          columns: [
            [
              {
                id: "app",
                label: "Application",
                sub: "Calls write with a buffer",
                kind: "client",
              },
            ],
            [
              {
                id: "entry",
                label: "Kernel entry",
                sub: "Privilege switch, page tables",
                kind: "edge",
                why: "This is the fixed tax: registers saved, page tables swapped under page table isolation, arguments checked.",
              },
            ],
            [
              {
                id: "vfs",
                label: "File or socket",
                sub: "The work that varies",
                kind: "service",
              },
              {
                id: "batch",
                label: "writev batch",
                sub: "Several buffers, one crossing",
                kind: "service",
                alternative: true,
              },
            ],
            [
              {
                id: "dev",
                label: "Cache or device",
                sub: "Page cache, NIC or disk",
                kind: "data",
              },
            ],
          ],
          edges: [
            { from: "app", to: "entry", label: "syscall" },
            { from: "entry", to: "vfs", label: "dispatch" },
            { from: "app", to: "batch", label: "fewer calls", async: true },
            { from: "vfs", to: "dev", label: "copy" },
            { from: "batch", to: "dev" },
          ],
        },
        check: {
          prompt: "Why did page table isolation make a system call more expensive?",
          options: [
            "Each entry and exit switches page tables, which can flush the TLB",
            "The kernel now copies every argument buffer before it runs a call",
            "Each call must now be queued behind the scheduler before it runs",
            "The syscall instruction itself was replaced by a slower software trap",
          ],
          correctIndex: 0,
          explain:
            "Page table isolation switches to the kernel page tables on entry and back on exit. That CR3 write costs about a hundred cycles and, without PCID, flushes the entire TLB.",
        },
        checks: [
          {
            prompt: "A service shows high system CPU time and low throughput. What is the likeliest cause?",
            options: [
              "Many tiny reads and writes, each paying the crossing cost",
              "Too few threads waiting on sockets that are not yet ready",
              "A page cache so large that it crowds out the application",
              "Huge pages enabled on a heap that is rarely ever touched",
            ],
            correctIndex: 0,
            explain:
              "The boundary cost is fixed per call, so a high rate of small calls turns it into the dominant cost. Batching with writev or larger buffers reduces the number of crossings.",
          },
        ],
        sources: [
          {
            label: "man7.org, syscall(2)",
            url: "https://man7.org/linux/man-pages/man2/syscall.2.html",
            supports:
              "The syscall instruction on x86-64, the registers used for the number and arguments, and the return convention with errno.",
          },
          {
            label: "Linux kernel documentation, Page Table Isolation",
            url: "https://docs.kernel.org/arch/x86/pti.html",
            supports:
              "Page tables switch on every kernel entry and exit, a CR3 move costs about a hundred cycles, and without PCID each write flushes the TLB.",
          },
          {
            label: "Linux kernel documentation, Spectre side channels",
            url: "https://docs.kernel.org/admin-guide/hw-vuln/spectre.html",
            supports:
              "The mitigations are described qualitatively, with no benchmark figures, and programs that disable indirect branch speculation run slower.",
          },
          {
            label: "Brendan Gregg, KPTI/KAISER Meltdown Initial Performance Regressions",
            url: "https://brendangregg.com/blog/2018-02-09/kpti-kaiser-meltdown-performance.html",
            supports:
              "The 1% to over 800% range, the MySQL and stress test figures, the PCID improvement and the sub 0.5% expectation for Netflix services.",
          },
          {
            label: "man7.org, readv(2)",
            url: "https://man7.org/linux/man-pages/man2/readv.2.html",
            supports:
              "readv and writev operate on several buffers in one call, and writev output is not intermingled with other processes' writes.",
          },
        ],
      },
      {
        id: "os-scheduler",
        title: "Why a service at 20% CPU can still be waiting for its turn",
        level: "advanced",
        body: [
          "A scheduler only arbitrates between tasks that could run right now. A task is runnable when nothing but a CPU is missing, and blocked when it is waiting for something else, such as a socket to become readable, a lock, or a timer. Blocked tasks sit off the run queue and cost nothing, which is why ten thousand threads parked on idle connections do not compete for CPU. The getrusage page describes a voluntary context switch as a task giving up the processor before its time slice ends, usually to wait for a resource.",
          "The general purpose scheduler on Linux was the Completely Fair Scheduler from 2.6.23. Linux 6.6 replaced it with EEVDF, Earliest Eligible Virtual Deadline First, and the kernelnewbies release notes say the change removed many of CFS's heuristics and tunables. The sched(7) man page still describes CFS as the default, so documentation and kernel have drifted apart. Anyone tuning from older advice should check the running kernel first.",
          "EEVDF gives each task a lag, the difference between the CPU time it was owed and the time it received. Tasks with lag of zero or more are eligible, each is assigned a virtual deadline, and the earliest deadline runs next. Shorter time slices produce earlier deadlines, so latency sensitive tasks can be favoured, and a task can request a slice through sched_setattr. A sleeping task stays on the queue with its lag decaying, which stops a task clearing a debt by sleeping briefly.",
          "Switches come in two kinds, and the split is diagnostic. A voluntary switch means the task blocked. An involuntary switch means it still wanted the CPU and lost it, either because its slice ran out or because a higher priority task became runnable. Both counts appear in the status file of every process as voluntary_ctxt_switches and nonvoluntary_ctxt_switches. A thread with many voluntary switches is waiting on the world, and one with many involuntary switches is waiting on other threads for its turn.",
          "The symptom that fools dashboards is a slow service with low average CPU. One cause is a run queue longer than the core count for short bursts, which an averaged utilisation graph smooths away. The other is cgroup bandwidth control. A group is given a quota of CPU time per period, and once the quota is spent, its threads cannot run until the next period. A multithreaded service on many cores can spend its quota early in a period and then stand still, with usage over the whole period below the limit.",
          "The way this breaks in production is a latency distribution with a hard shelf: requests that land just after the quota runs out wait for the rest of the period, so tail latency clusters around the period length while CPU graphs look healthy. The counters that settle it are nr_throttled and throttled_time in the group's cpu.stat file. Adding threads makes it worse, since more threads spend the quota faster, whereas a higher limit or fewer runnable threads fixes it.",
        ],
        why: "CPU utilisation answers how busy the cores were, and a latency problem asks how long a task waited to be given one. Those are different questions, and the gap between them is where throttled containers and oversubscribed hosts hide.",
        inPractice:
          "The cpu.stat file of a cgroup reports nr_periods, nr_throttled and throttled_time. A throttled count that rises while average utilisation sits well under the limit is the signature. In a pod, that file is the first place to look before raising replicas.",
        check: {
          prompt: "A thread shows a high nonvoluntary_ctxt_switches count. What does that suggest?",
          options: [
            "It repeatedly lost the CPU while still wanting to run",
            "It spent most of its time blocked waiting on network IO",
            "It was swapped out and then faulted its pages back in",
            "It called sched_yield on every pass through its main loop",
          ],
          correctIndex: 0,
          explain:
            "An involuntary switch means the task was preempted, because its slice expired or a higher priority task became runnable. Blocking on IO produces voluntary switches instead.",
        },
        checks: [
          {
            prompt: "Why can a throttled container be slow while its average CPU is below its limit?",
            options: [
              "Quota is spent early in a period and threads wait for the next",
              "The scheduler averages usage over a minute and then penalises it",
              "Blocked threads still draw quota while they wait for socket data",
              "Throttling only starts once memory usage passes the group's limit",
            ],
            correctIndex: 0,
            explain:
              "Quota is allocated per period. Once it is used up, threads are throttled until the period ends, so a burst can freeze the group while the longer average stays low.",
          },
        ],
        sources: [
          {
            label: "kernelnewbies, Linux 6.6",
            url: "https://kernelnewbies.org/Linux_6.6",
            supports:
              "In Linux 6.6 CFS, merged in 2.6.23, was replaced by code using the EEVDF algorithm, removing many heuristics and tunables.",
          },
          {
            label: "Linux kernel documentation, EEVDF Scheduler",
            url: "https://docs.kernel.org/scheduler/sched-eevdf.html",
            supports:
              "Lag, eligibility, virtual deadlines, shorter slices favouring latency, deferred dequeue for sleeping tasks and slice requests through sched_setattr.",
          },
          {
            label: "man7.org, sched(7)",
            url: "https://man7.org/linux/man-pages/man7/sched.7.html",
            supports:
              "The page still names CFS as the default scheduler since 2.6.23 and does not mention EEVDF.",
          },
          {
            label: "man7.org, getrusage(2)",
            url: "https://man7.org/linux/man-pages/man2/getrusage.2.html",
            supports:
              "Voluntary context switches are a task giving up the CPU to await a resource, involuntary ones come from preemption or an expired slice.",
          },
          {
            label: "Linux kernel documentation, CFS Bandwidth Control",
            url: "https://docs.kernel.org/scheduler/sched-bwc.html",
            supports:
              "A group gets quota per period, throttled threads wait for the next period, and nr_throttled and throttled_time are exposed.",
          },
        ],
      },
      {
        id: "os-virtual-memory",
        title: "Memory access cost follows locality, and swap makes a service slow before it makes it dead",
        level: "advanced",
        body: [
          "Every process sees its own address space, and page tables map it onto physical memory in levels, each level indexed by a different slice of the address. Walking those levels on every load would multiply the cost of memory, so the CPU caches recent translations in the translation lookaside buffer. The TLB is small. The kernel documentation says applications with a large working set slow down from TLB misses, which is a statement about how much memory is touched, not how much is allocated.",
          "That is why access cost depends on locality and not on size. A program that streams through a huge array hits the TLB and the caches almost every time, while one that jumps randomly across a working set larger than the TLB covers pays a page walk repeatedly. Huge pages attack this directly: on x86 a 2 MB or 1 GB entry replaces many 4 KB ones, so each TLB entry covers more. They cost memory when a program touches one byte of a region, and a stall when the kernel must compact memory to find one. Gregg's page table isolation tests turned one 100 MB case from a loss into a gain of 3.0% with huge pages.",
          "Virtual size and resident size measure different things, because pages arrive on demand. Allocating or mapping memory reserves address space, and a real page appears on first write, while a read of untouched anonymous memory maps a shared zero page. A minor fault is serviced without IO. A major fault needs IO to be satisfied. VmSize is the reserved range and VmRSS is the sum of anonymous, file and shared resident pages, so a large virtual size alone is not evidence of a leak.",
          "Swap turns memory pressure into latency. When the kernel reclaims a dirty anonymous page, it writes it to swap, and the next access is a major fault that waits for a device read in place of a memory load. The process keeps running, its threads simply spend time blocked inside faults, so CPU stays low and nothing crashes. The way this breaks in production is a tail latency that climbs with major faults while every health check still passes, because the service is slow rather than dead.",
        ],
        why: "Alerting on virtual size produces false alarms, and alerting only on out of memory kills produces silence during the long slow phase before them. The signals that matter are resident size, major fault rate and swap in activity.",
        inPractice:
          "getrusage reports ru_minflt and ru_majflt per process, and the status file of a process exposes VmSize, VmRSS, RssAnon and RssFile. The vm.swappiness setting defaults to 60 and expresses the relative IO cost of swapping against filesystem paging, on a scale from 0 to 200.",
        check: {
          prompt: "What separates a major page fault from a minor one?",
          options: [
            "A major fault needs IO to be served, and a minor fault does not",
            "A major fault kills the process and a minor fault only warns it",
            "A major fault touches kernel memory and a minor fault user memory",
            "A major fault is always caused by swap and a minor fault by files",
          ],
          correctIndex: 0,
          explain:
            "getrusage defines a minor fault as one serviced without IO and a major fault as one that required it. Swap is one cause of major faults, and reading a file page that is not cached is another.",
        },
        checks: [
          {
            prompt: "When is enabling huge pages most likely to help a service?",
            options: [
              "A large working set accessed unpredictably, with frequent TLB misses",
              "A small working set that fits in the cache and is read in order",
              "A service whose heap is mostly reserved and almost never touched",
              "A host that is already low on memory and compacting constantly",
            ],
            correctIndex: 0,
            explain:
              "Huge pages reduce TLB pressure, which matters when many scattered pages are in use. They waste memory on sparse regions and can stall allocation while the kernel compacts.",
          },
        ],
        sources: [
          {
            label: "Linux kernel documentation, Concepts overview",
            url: "https://docs.kernel.org/admin-guide/mm/concepts.html",
            supports:
              "Page tables, the TLB and its miss cost for large working sets, 2M and 1G mappings, demand paging, the zero page and swapping of dirty anonymous pages.",
          },
          {
            label: "Linux kernel documentation, Transparent Hugepage Support",
            url: "https://docs.kernel.org/admin-guide/mm/transhuge.html",
            supports:
              "Huge pages make each TLB entry cover more memory, but can waste memory and stall allocation during compaction.",
          },
          {
            label: "man7.org, getrusage(2)",
            url: "https://man7.org/linux/man-pages/man2/getrusage.2.html",
            supports:
              "A minor fault is serviced without IO and a major fault required IO.",
          },
          {
            label: "man7.org, proc_pid_status(5)",
            url: "https://man7.org/linux/man-pages/man5/proc_pid_status.5.html",
            supports:
              "VmRSS is the sum of RssAnon, RssFile and RssShmem, distinct from VmSize.",
          },
        ],
      },
      {
        id: "os-page-cache",
        title: "Why the disk is rarely touched, and why free memory is the wrong number to watch",
        level: "intermediate",
        body: [
          "A read of a file does not go to the disk if the kernel already holds the data. File contents are kept in RAM, in the page cache, so that later accesses avoid IO, and only a miss reaches the device. This is why the second run of a benchmark is faster than the first and why a database restarted on a warm host recovers its speed immediately. The cache belongs to the kernel and not to the process, so it outlives the process that filled it.",
          "The kernel fills otherwise unused memory with cache, which is why a healthy host shows almost no free memory. The free tool reports buff and cache separately, and its available column is an estimate of the memory that could go to new applications without swapping, counting reclaimable cache. Alerting on free memory fires continuously on hosts that are fine, and the useful question is whether available memory is falling alongside rising major faults.",
          "A write is just as indirect. The call copies data into the page cache, marks the pages dirty and returns. Background flusher threads write them out later, governed by vm settings such as dirty_expire_centisecs, dirty_writeback_centisecs and the dirty ratios. Past the dirty_ratio threshold the writing process is made to flush dirty data itself, which stalls it. A write that returned successfully therefore says nothing about whether the bytes are on a device.",
          "fsync is what closes that gap. It flushes the file's data and metadata, flushes the disk cache if one is present, and blocks until the device reports the transfer complete. The manual page warns that it does not necessarily make the directory entry durable, so a newly created file needs an fsync on its directory too. fdatasync skips metadata that a later read does not need. The way this breaks in production is a process that wrote, was told success, and lost the file when the host lost power.",
          "Direct IO is the opposite choice. With O_DIRECT, transfers go straight between user buffers and the device, skipping the page cache. A database picks it when it keeps its own buffer pool and would otherwise hold each page twice, and it prefers its own eviction policy over the kernel's general one. The price is real: alignment rules on buffer address, length and offset, no help from kernel readahead, and no mixing with ordinary IO or mmap on the same file. O_DIRECT alone is not O_SYNC.",
          "Containers add a second owner. Page cache is charged to the cgroup that first brought a page in and counts towards memory.current, and when usage meets memory.max the kernel reclaims, with cache the easiest thing to give back. A container limited to roughly its heap size has no room for the files it reads, so its cache is evicted continuously, reads go to disk and latency rises. There is no out of memory kill, because reclaim succeeded, which makes the failure easy to miss.",
          "The consequence for sizing is that a limit has to cover the heap and the file working set that makes the service fast. Memory usage sitting near the limit is normal for a container that reads files and is not by itself a leak. The memory.stat file separates the file field from anonymous memory, and that split is how to tell a leak from a cache doing its job.",
        ],
        why: "Misreading the page cache produces two opposite mistakes. One is paging someone over free memory that is merely being used well, and the other is trusting a returned write for durability. Both come from treating RAM as something a process owns outright.",
        inPractice:
          "The memory.high setting throttles a cgroup and applies heavy reclaim without ever invoking the OOM killer, which makes cache thrash a likely symptom there too. memory.events counts oom_kill, and it staying at zero while latency worsens points to reclaim and not to a kill.",
        diagram: {
          caption:
            "The write path. A write returns once the page cache holds the data, and only fsync waits for the device. Direct IO is the path that skips the cache.",
          columns: [
            [
              {
                id: "app",
                label: "Application",
                sub: "write, then maybe fsync",
                kind: "client",
              },
            ],
            [
              {
                id: "cache",
                label: "Page cache",
                sub: "Dirty pages held in RAM",
                kind: "data",
                why: "Charged to the cgroup that brought the page in, and reclaimed first under memory pressure.",
              },
              {
                id: "direct",
                label: "O_DIRECT",
                sub: "Skips the cache entirely",
                kind: "service",
                alternative: true,
              },
            ],
            [
              {
                id: "flush",
                label: "Flusher threads",
                sub: "Write back on a timer",
                kind: "service",
              },
            ],
            [
              {
                id: "disk",
                label: "Storage device",
                sub: "Durable once flushed",
                kind: "data",
              },
            ],
          ],
          edges: [
            { from: "app", to: "cache", label: "write" },
            { from: "app", to: "direct", label: "own cache", async: true },
            { from: "cache", to: "flush", label: "dirty", async: true },
            { from: "flush", to: "disk", label: "write-back", async: true },
            { from: "direct", to: "disk", label: "aligned IO" },
          ],
        },
        check: {
          prompt: "A write call returns success. What does that guarantee about the data?",
          options: [
            "It reached the page cache, and is not yet guaranteed durable",
            "It reached the storage device, and survives a power failure",
            "It reached the disk cache, and survives a process restart only",
            "It reached the directory entry, and survives a filesystem check",
          ],
          correctIndex: 0,
          explain:
            "write copies into the page cache and marks the pages dirty. Durability needs fsync, plus an fsync on the directory when the file is newly created.",
        },
        checks: [
          {
            prompt: "Why can a container with a tight memory limit slow down without any OOM kill?",
            options: [
              "Its file cache is reclaimed to stay under the limit, forcing disk reads",
              "Its anonymous memory is moved out of the cgroup when usage nears the limit",
              "Its page cache is charged to the host so the limit has no effect on it",
              "Its processes are throttled by CPU quota whenever memory usage runs high",
            ],
            correctIndex: 0,
            explain:
              "Cache counts towards the cgroup and is reclaimable, so reclaim succeeds by evicting it. No kill is needed, and each read that would have hit cache now goes to disk.",
          },
          {
            prompt: "Why might a database open its data files with O_DIRECT?",
            options: [
              "It manages its own buffer pool and avoids caching each page twice",
              "It wants every write to be durable without calling fsync afterwards",
              "It needs the kernel to read ahead through the file on its behalf",
              "It wants the page cache to evict its pages sooner than other data",
            ],
            correctIndex: 0,
            explain:
              "O_DIRECT bypasses the page cache, so a database that already caches pages itself avoids double buffering. It does not provide durability on its own and gives up kernel readahead.",
          },
        ],
        sources: [
          {
            label: "Linux kernel documentation, Concepts overview",
            url: "https://docs.kernel.org/admin-guide/mm/concepts.html",
            supports:
              "File data is kept in RAM so later accesses avoid IO, dirty pages are written back before reuse, and cache is reclaimable.",
          },
          {
            label: "man7.org, free(1)",
            url: "https://man7.org/linux/man-pages/man1/free.1.html",
            supports:
              "available estimates memory for new applications without swapping and accounts for page cache, unlike the free column.",
          },
          {
            label: "Linux kernel documentation, Documentation for /proc/sys/vm",
            url: "https://docs.kernel.org/admin-guide/sysctl/vm.html",
            supports:
              "The dirty_ratio, dirty_expire_centisecs and dirty_writeback_centisecs behaviour for writeback.",
          },
          {
            label: "man7.org, fsync(2)",
            url: "https://man7.org/linux/man-pages/man2/fsync.2.html",
            supports:
              "fsync flushes data and metadata and the disk cache, blocks until the device reports completion, and does not necessarily make the directory entry durable.",
          },
          {
            label: "man7.org, open(2)",
            url: "https://man7.org/linux/man-pages/man2/open.2.html",
            supports:
              "O_DIRECT bypasses cache effects, has alignment restrictions, is not O_SYNC, and should not be mixed with ordinary IO or mmap on the same file.",
          },
          {
            label: "Linux kernel documentation, Control Group v2",
            url: "https://docs.kernel.org/admin-guide/cgroup-v2.html",
            supports:
              "Page cache is charged to the cgroup and counted in memory.current, memory.high never invokes the OOM killer, and memory.stat has a file field.",
          },
        ],
      },
      {
        id: "os-fds",
        title: "Everything is a descriptor, and the table that holds them has a ceiling",
        level: "intermediate",
        body: [
          "A file descriptor is a small integer that indexes a per-process table of open resources, and the design bet is that one interface can front many kinds of thing. Files, sockets and pipes all use read, write and close, and calls such as timerfd_create and eventfd make timers and events descriptors too. The payoff is that a single readiness mechanism can wait on all of them at once, which is what an event loop does.",
          "The table is bounded. RLIMIT_NOFILE is one greater than the highest descriptor number a process may hold, and open, pipe and dup fail with EMFILE past it. The limit is per process, shared by all its threads, inherited across fork and kept across exec, and readable from /proc/PID/limits. A leak presents as an outage with no resource pressure: new connections fail with Too many open files while CPU and memory look idle, and the count of entries in /proc/PID/fd only ever rises.",
          "Blocking calls park the thread until data arrives, and non-blocking calls return EAGAIN instead, leaving the caller to ask when to try again. select answers that but only for descriptors below FD_SETSIZE, 1024, and the man page says modern applications should use poll or epoll. epoll keeps a persistent interest list in the kernel, so epoll_wait returns ready descriptors without rescanning the set. Edge-triggered mode reports changes only, so descriptors must be non-blocking and drained until EAGAIN. O_NONBLOCK has no effect on regular files, so readiness does not make disk reads non-blocking.",
        ],
        why: "The descriptor limit is a configured number that nobody remembers setting, and it is hit by the success of the service, not by a fault. A leak that is harmless at ten connections an hour becomes a full outage at ten thousand.",
        inPractice:
          "Reading /proc/PID/limits shows the soft and hard Max open files for a running process, and listing /proc/PID/fd shows what is held. A count that grows steadily and never falls back after load drops identifies a leak, as opposed to a limit that was simply set too low.",
        diagram: {
          caption:
            "How an event loop waits on many descriptors with one call, without scanning them one by one.",
          columns: [
            [
              {
                id: "socks",
                label: "Client sockets",
                sub: "Thousands of connections",
                kind: "external",
              },
              {
                id: "timer",
                label: "Timer descriptor",
                sub: "Fires on a deadline",
                kind: "external",
              },
            ],
            [
              {
                id: "interest",
                label: "Interest list",
                sub: "Kept by the kernel",
                kind: "data",
              },
              {
                id: "ready",
                label: "Ready list",
                sub: "Only descriptors with events",
                kind: "queue",
              },
            ],
            [
              {
                id: "loop",
                label: "Event loop",
                sub: "One epoll_wait per turn",
                kind: "service",
              },
            ],
          ],
          edges: [
            { from: "socks", to: "interest", label: "registered" },
            { from: "timer", to: "interest", label: "registered" },
            { from: "interest", to: "ready", label: "becomes ready", async: true },
            { from: "ready", to: "loop", label: "epoll_wait" },
          ],
        },
        check: {
          prompt: "Why does epoll scale better than select across many descriptors?",
          options: [
            "The kernel keeps the interest list and returns only ready entries",
            "It copies the data from each descriptor into a shared user buffer",
            "It raises the per-process descriptor limit above the usual ceiling",
            "It makes reads from regular files non-blocking for the caller",
          ],
          correctIndex: 0,
          explain:
            "epoll keeps a persistent interest list and a ready list in the kernel, so each wait fetches ready items rather than rescanning the whole set the way select does.",
        },
        sources: [
          {
            label: "man7.org, getrlimit(2)",
            url: "https://man7.org/linux/man-pages/man2/getrlimit.2.html",
            supports:
              "RLIMIT_NOFILE semantics, EMFILE from open, pipe and dup, per-process scope, inheritance across fork and exec, and /proc/PID/limits.",
          },
          {
            label: "man7.org, epoll(7)",
            url: "https://man7.org/linux/man-pages/man7/epoll.7.html",
            supports:
              "The interest list and ready list, level and edge triggering, and the non-blocking requirement for edge-triggered use.",
          },
          {
            label: "man7.org, select(2)",
            url: "https://man7.org/linux/man-pages/man2/select.2.html",
            supports:
              "select monitors only descriptors below FD_SETSIZE (1024) and modern applications should use poll or epoll.",
          },
          {
            label: "man7.org, open(2)",
            url: "https://man7.org/linux/man-pages/man2/open.2.html",
            supports:
              "O_NONBLOCK has no effect on regular files and block devices.",
          },
        ],
      },
      {
        id: "os-signals",
        title: "A container that takes the full grace period to stop never heard SIGTERM",
        level: "advanced",
        body: [
          "A signal is an asynchronous notification that interrupts a thread at whatever instruction it happens to be on. SIGTERM asks a process to terminate, and a process may catch it. SIGKILL cannot be caught, blocked or ignored, so it is the deadline rather than the request. Graceful shutdown is a two step protocol built on that pair: SIGTERM starts the drain, and SIGKILL arrives if the drain overruns. A process-directed signal goes to any thread that has not blocked it, chosen arbitrarily.",
          "What a handler may do is narrow. Only async-signal-safe functions may be called, because the handler can interrupt the main program in the middle of a non-reentrant call. The signal-safety page's example is printf: if the interrupted code was inside it, the handler's own call works on inconsistent data. malloc is not on the list either. The usual handler therefore sets a flag or writes a byte to a pipe, and the main loop does the shutdown, saving and restoring errno around any call that could change it.",
          "Container shutdown is these two facts plus a timer. Docker stop sends SIGTERM to the container's main process and SIGKILL after the grace period, which defaults to 10 seconds for Linux containers. Kubernetes sends TERM to the main process of each container and KILL after terminationGracePeriodSeconds, 30 by default. The catch is that the main process is PID 1 of its namespace, and PID 1 is sent a signal, by namespace members or by the runtime outside, only if it has installed a handler for it, SIGKILL and SIGSTOP excepted. With no handler for SIGTERM, the signal is discarded.",
          "The way this breaks in production is a shell script or wrapper that starts the real service as a child and stays on as PID 1. The signal reaches the wrapper, which neither handles nor forwards it. The service never hears the request, and every deploy waits the full grace period before SIGKILL ends everything, dropping in-flight work as it goes. Using exec so the service replaces the wrapper, or running a small init that forwards signals, fixes it. The process-group form kill(-pgid) reaches every member, and a forked child inherits its parent's group.",
          "Children raise a second problem. A child that exits but has not been waited for becomes a zombie, holding only its pid, exit status and usage, and consuming a process table slot until the parent collects it. When a parent exits, its children are reparented to init or to the nearest subreaper, and init waits for them automatically. In a container the application is that init, so it inherits every orphan and must wait for them. If PID 1 dies, the kernel sends SIGKILL to every process in the namespace.",
        ],
        why: "Slow shutdowns look like a platform problem, as a rollout that takes thirty seconds per pod or a node drain that never finishes. They are almost always an application that never installed a SIGTERM handler or a wrapper that swallowed the signal.",
        inPractice:
          "Checking which process is PID 1 inside a running container settles most cases, because a shell there is the usual culprit. A pod whose termination time is exactly terminationGracePeriodSeconds, every time, is being killed rather than stopping.",
        diagram: {
          caption:
            "Where SIGTERM goes when a wrapper script is PID 1, compared with a service that is PID 1 itself.",
          columns: [
            [
              {
                id: "kubelet",
                label: "Kubelet or Docker",
                sub: "Sends SIGTERM, then SIGKILL",
                kind: "edge",
              },
            ],
            [
              {
                id: "wrapper",
                label: "Wrapper as PID 1",
                sub: "No handler, no forwarding",
                kind: "service",
                alternative: true,
              },
              {
                id: "direct",
                label: "Service as PID 1",
                sub: "Handler drains and exits",
                kind: "service",
              },
            ],
            [
              {
                id: "child",
                label: "Child service",
                sub: "Never sees the signal",
                kind: "service",
                alternative: true,
              },
              {
                id: "done",
                label: "Clean exit",
                sub: "Within the grace period",
                kind: "data",
              },
            ],
          ],
          edges: [
            { from: "kubelet", to: "wrapper", label: "SIGTERM" },
            { from: "kubelet", to: "direct", label: "SIGTERM" },
            { from: "wrapper", to: "child", label: "nothing", async: true },
            { from: "direct", to: "done", label: "drain" },
          ],
        },
        check: {
          prompt: "Why does a PID 1 without a SIGTERM handler ignore a docker stop request?",
          options: [
            "Init is sent signals only if it has installed a handler for them",
            "SIGTERM is always blocked for the first process in any new namespace",
            "The runtime sends SIGKILL first, so SIGTERM never gets a chance to run",
            "Init is exempt from every signal except the ones a user sends by hand",
          ],
          correctIndex: 0,
          explain:
            "The pid_namespaces page says init can be sent only signals it has a handler for, whether from its own namespace or an ancestor. Without one, SIGTERM is dropped and the grace period runs out.",
        },
        checks: [
          {
            prompt: "What is a handler most safely allowed to do when a signal arrives?",
            options: [
              "Set a flag or write to a pipe, and let the main loop act on it",
              "Flush buffered logs with printf and then free the open connections",
              "Allocate a fresh buffer with malloc and copy the pending work into it",
              "Take a lock on shared state and walk the list of active requests",
            ],
            correctIndex: 0,
            explain:
              "Only async-signal-safe calls are permitted. printf and malloc are not, and a lock may already be held by the code the handler interrupted.",
          },
          {
            prompt: "What does a zombie process consume until its parent waits for it?",
            options: [
              "A process table slot holding its pid and exit status",
              "A full copy of its address space and open descriptors",
              "A share of CPU time on the core it last ran on",
              "A slot in the descriptor table of its parent process",
            ],
            correctIndex: 0,
            explain:
              "The kernel keeps only the pid, termination status and resource usage. If enough zombies accumulate, the process table fills and no further processes can be created.",
          },
        ],
        sources: [
          {
            label: "man7.org, signal(7)",
            url: "https://man7.org/linux/man-pages/man7/signal.7.html",
            supports:
              "SIGKILL and SIGSTOP cannot be caught, blocked or ignored, SIGTERM terminates by default, and process-directed signals go to an arbitrary unblocked thread.",
          },
          {
            label: "man7.org, signal-safety(7)",
            url: "https://man7.org/linux/man-pages/man7/signal-safety.7.html",
            supports:
              "Only async-signal-safe functions may be called in a handler, the printf reentrancy example, malloc not being on the list, and the errno save and restore advice.",
          },
          {
            label: "man7.org, pid_namespaces(7)",
            url: "https://man7.org/linux/man-pages/man7/pid_namespaces.7.html",
            supports:
              "Init receives in-namespace signals only if it has a handler, orphans are reparented to init or a subreaper, and the kernel kills the namespace if init dies.",
          },
          {
            label: "Docker, docker container stop",
            url: "https://docs.docker.com/reference/cli/docker/container/stop/",
            supports:
              "SIGTERM goes to the main process and SIGKILL follows after a grace period that defaults to 10 seconds for Linux containers.",
          },
          {
            label: "Kubernetes, Pod Lifecycle",
            url: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/",
            supports:
              "The kubelet sends TERM to the main process in each container, then KILL after the grace period, which defaults to 30 seconds.",
          },
          {
            label: "man7.org, wait(2)",
            url: "https://man7.org/linux/man-pages/man2/wait.2.html",
            supports:
              "An unwaited child becomes a zombie, consumes a process table slot, and orphans are reparented to init or a subreaper.",
          },
          {
            label: "man7.org, kill(2)",
            url: "https://man7.org/linux/man-pages/man2/kill.2.html",
            supports:
              "A negative pid sends the signal to every process in the process group.",
          },
        ],
      },
    ],
  },
  {
    id: "linux-production",
    title: "Linux when production goes wrong",
    summary:
      "The operational view of Linux: who killed the process, what a container limit really does, which per-process limits cause phantom bugs, and how to look at a sick host without making it sicker.",
    track: "foundations",
    topics: [
      {
        id: "linux-oom-killer",
        title: "Exit code 137 means the kernel sent SIGKILL, and it may have picked the wrong victim",
        level: "advanced",
        body: [
          "Exit code 137 is arithmetic. A shell reports 128 plus n when a command is terminated by signal n, and signal 9 is SIGKILL, so 137 says the process was killed and could not catch it, clean up or log anything on the way out. In a container the sender is almost always the kernel's out of memory killer, which runs in one of two situations. The cgroup hit its memory.max and reclaim could not free enough pages, or the whole host ran out of memory. The first is local to one container and the second is a machine-wide emergency, and the evidence for each is different.",
          "The killer does not kill whoever asked for the memory that broke the limit. It scores tasks by roughly the proportion of allowed memory each is using, then adds oom_score_adj, a value from -1000 to 1000 where -1000 exempts the task entirely. Inside a cgroup the candidates are that cgroup's tasks. On the host, with the default setting of vm.oom_kill_allocating_task at zero, the kernel scans the entire task list and picks by score rather than killing the allocator. The way this breaks in production is that a small, well behaved process asks for one more page at the wrong moment and the large, innocent process next to it dies.",
          "Which process dies also decides what the orchestrator sees. Kubernetes documents that the kernel typically stops one of the processes in the container that tried to allocate, and that the container is restarted if that process is PID 1 and the container is restartable. A worker child killed under a supervisor can vanish with no restart at all, leaving a container that is up and quietly short of capacity. Setting memory.oom.group makes the kernel kill every task in the cgroup together or none, which trades a confusing partial failure for a clean one.",
          "A memory limit also changes the shape of a leak. Without one, a slow leak shows as a climbing graph over days and a host that gets sluggish. With one, the kernel waits until pressure is real, as the Kubernetes documentation puts it, memory limits are enforced reactively, and then kills abruptly at a fixed ceiling. Every restart resets the leak, so the symptom becomes a sawtooth and a restart loop whose period is the time the leak needs to refill the limit. The limit has not fixed the leak. It has converted a slow, visible problem into a fast, noisy one with no warning.",
          "The evidence outlives the process, if it is read before the node or pod is replaced. The kernel log carries the OOM report, and with vm.oom_dump_tasks enabled, which is the default, it includes a table of tasks with pid, uid, RSS, swap entries and oom_score_adj, which is exactly what is needed to see why this victim was chosen. The container's last state shows Reason OOMKilled and Exit Code 137. In the cgroup, memory.events keeps counters for high, max, oom and oom_kill, and the high and max counters usually climb well before the first kill.",
        ],
        why: "Raising the limit until the restarts stop hides a leak or a bad peak behind a larger number, and the next incident arrives with less warning. Reading the victim list and the memory.events history first turns a vague restart loop into a specific process, a specific allocation pattern and a specific time.",
        inPractice:
          "In a Kubernetes pod, kubectl describe pod shows Last State Terminated with Reason OOMKilled and Exit Code 137 and a Restart Count. On the node, the cgroup's memory.events file shows whether max and oom_kill have been counting, and memory.events.local separates the cgroup's own events from those of its children.",
        diagram: {
          caption:
            "Two paths to the same SIGKILL, and where the evidence lands afterwards.",
          columns: [
            [
              {
                id: "alloc",
                label: "Allocating process",
                sub: "Page fault needs a page",
                kind: "service",
              },
            ],
            [
              {
                id: "cglimit",
                label: "memory.max reached",
                sub: "Reclaim ran and failed",
                kind: "data",
                why: "The local case, one container over its own limit.",
              },
              {
                id: "hostoom",
                label: "Host memory gone",
                sub: "No cgroup limit was hit",
                kind: "edge",
                why: "The machine-wide case, victims can belong to any container.",
              },
            ],
            [
              {
                id: "killer",
                label: "OOM killer",
                sub: "Scores tasks by memory use",
                kind: "service",
              },
            ],
            [
              {
                id: "victim",
                label: "Victim gets SIGKILL",
                sub: "Exit status 128 + 9 = 137",
                kind: "external",
              },
              {
                id: "events",
                label: "memory.events",
                sub: "oom_kill counter rises",
                kind: "data",
              },
              {
                id: "klog",
                label: "Kernel log",
                sub: "Task table and scores",
                kind: "queue",
              },
            ],
          ],
          edges: [
            { from: "alloc", to: "cglimit", label: "grows" },
            { from: "alloc", to: "hostoom", label: "grows" },
            { from: "cglimit", to: "killer" },
            { from: "hostoom", to: "killer" },
            { from: "killer", to: "victim", label: "kills" },
            { from: "killer", to: "events" },
            { from: "killer", to: "klog" },
          ],
        },
        check: {
          prompt: "What does exit status 137 on a killed container tell you?",
          options: [
            "The process was ended by SIGKILL, signal nine, and 128 plus 9 is 137",
            "The process asked for more memory than the cgroup allowed and exited",
            "The process caught SIGTERM and returned the status 137 on purpose",
            "The orchestrator stopped the container after a failed health check",
          ],
          correctIndex: 0,
          explain:
            "Shells report 128 plus the signal number. Signal 9 cannot be caught, so the process had no chance to clean up. The OOM killer is the usual sender, but a manual kill -9 gives the same status.",
        },
        checks: [
          {
            prompt: "Why can the process the OOM killer kills be innocent?",
            options: [
              "Victims are chosen by memory score, not by who made the last request",
              "The killer always picks the newest process in the cgroup it scanned",
              "The killer prefers processes that hold the most open file handles",
              "Only the process that triggered the allocation can ever be selected",
            ],
            correctIndex: 0,
            explain:
              "With the default vm.oom_kill_allocating_task of zero the kernel scans the task list and picks by badness score, so a large bystander can die for a small allocator.",
          },
        ],
        sources: [
          {
            label: "bash(1), shell grammar and exit status",
            url: "https://man7.org/linux/man-pages/man1/bash.1.html",
            supports:
              "A simple command terminated by signal n returns 128+n, so SIGKILL gives 137.",
          },
          {
            label: "Kubernetes, managing resources for containers",
            url: "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/",
            supports:
              "Memory limits are enforced reactively by OOM kills, the PID 1 restart behaviour, and the OOMKilled reason with Exit Code 137 in kubectl describe.",
          },
          {
            label: "Linux kernel, cgroup v2",
            url: "https://docs.kernel.org/admin-guide/cgroup-v2.html",
            supports:
              "memory.max, memory.events counters including oom_kill, and memory.oom.group killing tasks together or not at all.",
          },
          {
            label: "Linux kernel, sysctl vm",
            url: "https://docs.kernel.org/admin-guide/sysctl/vm.html",
            supports:
              "oom_kill_allocating_task defaulting to zero with a heuristic scan, and the task table that oom_dump_tasks produces.",
          },
          {
            label: "proc_pid_oom_score_adj(5)",
            url: "https://man7.org/linux/man-pages/man5/proc_pid_oom_score_adj.5.html",
            supports:
              "The range of oom_score_adj and the fact that -1000 disables OOM killing for the task.",
          },
        ],
      },
      {
        id: "linux-cgroups",
        title: "A CPU limit does not cap utilisation, it pauses the process, and that is latency",
        level: "advanced",
        body: [
          "Every container runtime does the same thing underneath: it creates a cgroup, writes numbers into its control files and puts the process in it. A container is a process with a namespace view and a cgroup budget, and the budget is the part that decides what happens under load. Cgroup v2 is the current design and the default on mainstream distributions, Debian 11, Fedora 31, Ubuntu 21.10 and RHEL 9 among them. A node's version is one command away, since stat -fc %T /sys/fs/cgroup/ prints cgroup2fs on v2 and tmpfs on v1.",
          "CPU has two separate controls that are constantly confused. Weight is relative: cpu.weight runs from 1 to 10000 with a default of 100, and it only matters when groups compete, dividing contended time in proportion. In cgroup v1 the equivalent was cpu.shares, which Docker documents with a default of 1024 and describes as enforced only when CPU cycles are constrained. Quota is absolute: cpu.max takes a quota and a period, defaulting to max 100000 microseconds, and once the group has used its quota inside a period every thread in it is stopped until the next period begins.",
          "That stop is why throttling arrives as latency instead of as a utilisation number. The Go team describes throttling as completely pausing application execution for the remainder of the period, and with a typical period of 100 ms a request that lands in the paused stretch waits up to nearly that long. Average CPU over a minute can sit comfortably below the limit while the tail of the latency distribution is wrecked, so dashboards that plot utilisation show a healthy service. The honest signal is in cpu.stat: nr_throttled against nr_periods, and throttled_usec on v2, or throttled_time in nanoseconds on v1.",
          "The classic failure combines a whole-core limit with a thread pool sized from the host. Take a container limited to 2 cores, so 200 ms of CPU per 100 ms period, running a runtime that read 32 host cores and started 32 busy threads. Thirty-two threads spend 200 ms of CPU in about 6 ms of wall clock, and then the whole group sits paused for roughly 94 ms. Nothing errors and the average looks modest. Go before 1.25 sized GOMAXPROCS from the machine, and Go 1.25 now sets it from the cgroup CPU limit, rounding fractional limits up and re-checking periodically in case the limit changes.",
          "Memory has the same two-tier shape, and the first tier is the one people skip. memory.high is a throttle: when usage passes it, the cgroup's processes are put under heavy reclaim and slowed, and the OOM killer is never invoked. memory.max is the wall, and reaching it with failed reclaim is what summons the killer. A service living near memory.high does not die, it goes slow, with page cache evicted and allocations stalling in direct reclaim, and the high counter in memory.events is the record. Pressure files such as memory.pressure make that stall measurable per cgroup.",
          "For disk, io.weight takes 1 to 10000 with a default of 100 and divides IO time among sibling groups, so it is proportional sharing, not a bandwidth cap. What changed from v1 is structural. There is one hierarchy where v1 allowed several, a non-root cgroup that has processes of its own cannot also hand resources to child cgroups, controllers are enabled through cgroup.subtree_control, and swap is accounted separately from memory. The way this breaks in production is tooling written for v1 paths and files, which reads nothing, or the wrong thing, after a node image moves to v2.",
        ],
        why: "CPU limits fail in a way that no error message announces, so teams add replicas to fix latency that is really a quota being exhausted in the first few milliseconds of every period. Checking nr_throttled takes seconds and tells you whether more cores or a smaller thread pool is the answer.",
        inPractice:
          "On a cgroup v2 host, cat cpu.stat in the container's cgroup directory shows nr_periods, nr_throttled and throttled_usec, and cat cpu.max shows the quota. If nr_throttled is a large fraction of nr_periods while utilisation looks low, the limit is the latency source, and Go services should be on 1.25 or later or set GOMAXPROCS explicitly.",
        diagram: {
          caption:
            "One cgroup, four control files, and the symptom each one produces when exceeded.",
          columns: [
            [
              {
                id: "proc",
                label: "Container process",
                sub: "Threads sized from host cores",
                kind: "service",
              },
            ],
            [
              {
                id: "cgroup",
                label: "Its cgroup",
                sub: "One directory in the v2 tree",
                kind: "data",
              },
            ],
            [
              {
                id: "cpumax",
                label: "cpu.max",
                sub: "Quota per 100 ms period",
                kind: "edge",
              },
              {
                id: "memhigh",
                label: "memory.high",
                sub: "Throttle with heavy reclaim",
                kind: "edge",
              },
              {
                id: "memmax",
                label: "memory.max",
                sub: "Hard wall, OOM killer",
                kind: "edge",
              },
              {
                id: "ioweight",
                label: "io.weight",
                sub: "Share of IO time, 1 to 10000",
                kind: "edge",
              },
            ],
            [
              {
                id: "lat",
                label: "Tail latency",
                sub: "Threads paused to period end",
                kind: "external",
              },
              {
                id: "slow",
                label: "Stalled allocations",
                sub: "Direct reclaim, no kill",
                kind: "external",
              },
              {
                id: "kill",
                label: "Exit status 137",
                sub: "Restart, sawtooth graph",
                kind: "external",
              },
            ],
          ],
          edges: [
            { from: "proc", to: "cgroup", label: "member of" },
            { from: "cgroup", to: "cpumax" },
            { from: "cgroup", to: "memhigh" },
            { from: "cgroup", to: "memmax" },
            { from: "cgroup", to: "ioweight" },
            { from: "cpumax", to: "lat", label: "throttled" },
            { from: "memhigh", to: "slow" },
            { from: "memmax", to: "kill" },
          ],
        },
        check: {
          prompt: "Why does CPU throttling show up as latency, not high utilisation?",
          options: [
            "The group is paused until the period ends, so requests wait in line",
            "The kernel lowers the process priority until its average usage falls",
            "The scheduler moves threads onto a single core to enforce the quota",
            "Utilisation counters stop updating while the quota is exhausted",
          ],
          correctIndex: 0,
          explain:
            "Once the quota is spent every thread in the group stops until the next period starts. Averaged over a minute the usage still sits under the limit, so only the tail latency and nr_throttled reveal it.",
        },
        checks: [
          {
            prompt: "What does the memory.high limit do when usage passes it?",
            options: [
              "Slows the cgroup with heavy reclaim, and never invokes the OOM killer",
              "Kills the largest process in the cgroup straight away to free pages",
              "Refuses every new allocation with an error until usage drops again",
              "Raises memory.max by the excess so the group is not killed later",
            ],
            correctIndex: 0,
            explain:
              "memory.high is a throttle, not a wall. The cgroup goes into direct reclaim and slows down. Only memory.max, with failed reclaim, invokes the OOM killer.",
          },
          {
            prompt: "How is a v2 node told apart from a v1 node?",
            options: [
              "stat -fc %T on /sys/fs/cgroup prints cgroup2fs on version two",
              "The presence of a cpu.shares file in every container's directory",
              "A cgroup.version file under /proc that holds a one or a two",
              "Checking whether the docker daemon was started with --cgroupns",
            ],
            correctIndex: 0,
            explain:
              "The filesystem type at /sys/fs/cgroup is the reliable test: cgroup2fs for v2 and tmpfs for v1, as the Kubernetes documentation describes.",
          },
        ],
        sources: [
          {
            label: "Linux kernel, cgroup v2",
            url: "https://docs.kernel.org/admin-guide/cgroup-v2.html",
            supports:
              "cpu.max, cpu.weight, cpu.stat counters, memory.high versus memory.max, io.weight, the single hierarchy, the no-internal-process rule and separate swap accounting.",
          },
          {
            label: "Linux kernel, CFS bandwidth control",
            url: "https://docs.kernel.org/scheduler/sched-bwc.html",
            supports:
              "The default 100 ms period, threads throttled until the period is replenished, and the nr_throttled and throttled_time counters.",
          },
          {
            label: "Go blog, container-aware GOMAXPROCS",
            url: "https://go.dev/blog/container-aware-gomaxprocs",
            supports:
              "Go 1.25 sets GOMAXPROCS from the CPU limit, rounds up, rechecks periodically, and describes throttling as pausing execution for the rest of the period.",
          },
          {
            label: "Kubernetes, about cgroup v2",
            url: "https://kubernetes.io/docs/concepts/architecture/cgroups/",
            supports:
              "Which distributions default to v2 and the stat command that distinguishes cgroup2fs from tmpfs.",
          },
          {
            label: "Docker, resource constraints",
            url: "https://docs.docker.com/engine/containers/resource_constraints/",
            supports:
              "cpu-shares has a default of 1024 and is enforced only when CPU cycles are constrained.",
          },
        ],
      },
      {
        id: "linux-rlimits",
        title: "The limit a service runs with is rarely the one in the config file",
        level: "intermediate",
        body: [
          "Resource limits are per process attributes with two values. The soft limit is the one the kernel enforces. The hard limit is a ceiling on what the soft limit may be raised to, and only a privileged process, one with CAP_SYS_RESOURCE, can raise the hard limit itself. A process may lower its own soft limit or raise it up to the hard value, and limits are inherited across fork and survive execve, which is the fact that explains most confusion: whatever launched the process decided its limits.",
          "They surface as application bugs because the errors are generic. Hitting RLIMIT_NOFILE makes open, accept and socket fail with EMFILE, and a server reports it as failed connections or a cryptic error while the host looks idle. RLIMIT_NPROC is counted per real user ID and, on Linux, counts threads as well as processes, so a thread leak ends in fork or thread creation failing with EAGAIN, and it is not enforced for root. A low RLIMIT_STACK ends in SIGSEGV when the stack overflows. A RLIMIT_CORE of zero is why a crashed process leaves nothing to debug.",
          "Under a modern init system the setting is LimitNOFILE and its relatives in the unit file, with defaults from systemd's own configuration. The systemd documentation notes that the hard limit for open files now defaults to 524288, and warns that select cannot handle descriptors above 1023, so it recommends keeping the soft limit low for software that uses select and letting other programs raise it to the hard limit themselves. For process counts it steers away from LimitNPROC, which is per user and skipped for root, towards TasksMax.",
          "Inside a container the starting point is whatever the runtime and its parent passed down, which is rarely what the application's documentation assumes. The way this breaks in production is a config file or a unit that says one million descriptors while the running process holds a limit set by the daemon that started it. Diagnose from the process, not from the configuration: read /proc/PID/limits, which lists the soft limit, hard limit and units for every resource, and compare Threads in /proc/PID/status against the thread limit while the failure is happening.",
        ],
        why: "A restart after editing the config can make the symptom vanish for a day while the real limit is untouched, because the new process inherited the same value from the same parent. Reading the live limits file ends the argument in one command.",
        inPractice:
          "prlimit --pid PID shows the same numbers as /proc/PID/limits and can change them on a running process, which is a stopgap for a descriptor leak while the fix is prepared. Counting entries in /proc/PID/fd against the Max open files row shows how close the process is to the edge.",
        check: {
          prompt: "Which value does the kernel enforce for a resource limit?",
          options: [
            "The soft limit, which may be raised only as far as the hard limit",
            "The hard limit, with the soft value acting only as a warning level",
            "The lower of the unit file value and the value from the parent",
            "Whichever limit was most recently written by any process on the host",
          ],
          correctIndex: 0,
          explain:
            "The soft limit is enforced and the hard limit is its ceiling. An unprivileged process can move its soft limit anywhere up to the hard limit, but cannot raise the hard limit.",
        },
        checks: [
          {
            prompt: "Where should you look to learn what limits a running service has?",
            options: [
              "The limits file under /proc for that process id, not the config",
              "The unit file or compose file that was used to start the service",
              "The kernel log from the time the host most recently booted up",
              "The limits.conf file that is read when an interactive shell opens",
            ],
            correctIndex: 0,
            explain:
              "Limits are inherited from whatever started the process, so the configuration describes intent. /proc/PID/limits describes what is enforced right now.",
          },
        ],
        sources: [
          {
            label: "getrlimit(2)",
            url: "https://man7.org/linux/man-pages/man2/getrlimit.2.html",
            supports:
              "Soft and hard limit semantics, RLIMIT_NPROC counting threads per real user, inheritance across fork and execve, and the privilege needed to raise the hard limit.",
          },
          {
            label: "proc_pid_limits(5)",
            url: "https://man7.org/linux/man-pages/man5/proc_pid_limits.5.html",
            supports:
              "/proc/PID/limits shows the soft limit, hard limit and units for each resource limit.",
          },
          {
            label: "systemd.exec(5)",
            url: "https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html",
            supports:
              "The LimitNOFILE hard limit default of 524288, the select caveat above 1023, and the preference for TasksMax over LimitNPROC.",
          },
        ],
      },
      {
        id: "linux-load-average",
        title: "Load average counts waiting as well as running, so it names no resource",
        level: "intermediate",
        body: [
          "Linux load average is the damped count of tasks that are running or runnable plus tasks in uninterruptible sleep, usually shown as D in top. Brendan Gregg traced the history in a 2017 post: a patch from Matthias Urlichs, dated October 1993, added uninterruptible tasks to the count, on the argument that processes waiting on fast, non-interruptible IO also consume resources. Gregg says that changed Linux from reporting CPU load averages to what he calls system load averages. A thread blocked on a slow disk or a hung network filesystem therefore raises the number exactly as a thread burning CPU does.",
          "That is why the number mixes two unrelated conditions and cannot say which one is present. A load of 30 on an 8 core machine may mean 30 threads fighting for CPU, or 30 threads stuck waiting on storage while every core is idle, and the right responses are opposite. The 1, 5 and 15 minute figures are also not true averages over those windows. Gregg describes them as exponentially damped moving sums of a five second average, so each reflects load well beyond its label, and the comment at the top of the kernel's loadavg.c calls it a silly number that people think is important.",
          "Pressure stall information measures what load average only implies. The kernel exposes /proc/pressure/cpu, memory and io, and each has a some line, the share of time at least some tasks were stalled on that resource, and a full line, the share of time all non-idle tasks were stalled at once. Each carries avg10, avg60 and avg300 percentages and a cumulative total in microseconds. Because there is one file per resource, stalled on IO and stalled on CPU stop being the same number, and every cgroup gets its own pressure files. Gregg's own conclusion on load average is modest: use it only to compare against itself, then look at run queue latency and per resource utilisation.",
        ],
        why: "Paging on load average sends people to add CPU to a host that is waiting on a disk, or to blame storage for a CPU shortage. A rule such as alert when load exceeds the core count is a rule about an ambiguous number.",
        inPractice:
          "Reading /proc/pressure/io next to /proc/loadavg answers the first question in seconds: if io some is high and cpu some is near zero, the load is blocked tasks and the CPUs are not the bottleneck. Per cgroup, memory.pressure and io.pressure show which container is stalled.",
        diagram: {
          caption:
            "Load average sums unrelated states into one number. Pressure files keep them apart.",
          columns: [
            [
              {
                id: "running",
                label: "Running or ready",
                sub: "Wants a CPU right now",
                kind: "service",
              },
              {
                id: "dstate",
                label: "Uninterruptible",
                sub: "Blocked on IO or a lock",
                kind: "data",
              },
            ],
            [
              {
                id: "loadavg",
                label: "Load average",
                sub: "Damped sum of both states",
                kind: "edge",
              },
              {
                id: "psi",
                label: "Pressure files",
                sub: "One file per resource",
                kind: "edge",
              },
            ],
            [
              {
                id: "ambig",
                label: "One mixed number",
                sub: "CPU or storage, unknown",
                kind: "external",
              },
              {
                id: "stall",
                label: "Time stalled",
                sub: "cpu, memory and io apart",
                kind: "external",
              },
            ],
          ],
          edges: [
            { from: "running", to: "loadavg" },
            { from: "dstate", to: "loadavg" },
            { from: "running", to: "psi", label: "cpu" },
            { from: "dstate", to: "psi", label: "io, memory" },
            { from: "loadavg", to: "ambig" },
            { from: "psi", to: "stall" },
          ],
        },
        check: {
          prompt: "Why can a high load average appear on a host with idle CPUs?",
          options: [
            "Tasks blocked in uninterruptible IO sleep are counted in the load",
            "The one minute value lags and still reports the previous busy hour",
            "Idle cores are summed in as though each were a runnable thread",
            "Kernel threads waiting for interrupts raise the figure on their own",
          ],
          correctIndex: 0,
          explain:
            "Since a 1993 change Linux counts uninterruptible tasks as well as runnable ones, so threads stuck on slow storage inflate load while the CPUs sit idle.",
        },
        checks: [
          {
            prompt: "What does the full line in a pressure file report?",
            options: [
              "The share of time all non-idle tasks were stalled at once",
              "The share of time at least some tasks were stalled on it",
              "The total number of tasks currently queued for that resource",
              "The peak stall length observed since the host last booted",
            ],
            correctIndex: 0,
            explain:
              "The some line covers time when at least some tasks stalled. The full line covers time when every non-idle task stalled together, which is when cycles are truly wasted.",
          },
        ],
        sources: [
          {
            label: "Brendan Gregg, Linux Load Averages: Solving the Mystery",
            url: "https://www.brendangregg.com/blog/2017-08-08/linux-load-averages.html",
            supports:
              "The 1993 patch adding uninterruptible tasks, the damped moving sums behind the 1, 5 and 15 minute values, the loadavg.c comment, and the advice to use other metrics.",
          },
          {
            label: "Linux kernel, pressure stall information",
            url: "https://docs.kernel.org/accounting/psi.html",
            supports:
              "The files under /proc/pressure, the some and full definitions, the avg and total fields, per-cgroup pressure files and poll triggers.",
          },
        ],
      },
      {
        id: "linux-observe-a-box",
        title: "The first ten minutes on a sick host, and the tools that make it sicker",
        level: "advanced",
        body: [
          "The first ten minutes belong to reading, not tracing. The kernel already publishes most of what is needed through /proc, and reading a file costs next to nothing. Start with the questions that narrow the search: /proc/loadavg and the files under /proc/pressure for whether the box is short of CPU, memory or IO, /proc/meminfo for the memory picture, and for any suspect process /proc/PID/status, which carries VmRSS, the thread count and voluntary and non-voluntary context switches, plus /proc/PID/limits. Only when those point at a process does it make sense to attach anything to it.",
          "The next distinction is between sampling and tracing. A sampler interrupts at a fixed rate and records where the CPU was, so its cost is set by the rate and is independent of how busy the target is. A tracer records every occurrence of an event, so its cost grows with the event rate. perf record -F 99 -g -p PID samples at 99 Hz with call stacks, and perf report or a flame graph then shows where the CPU went. Gregg calls CPU profiling with perf sampling rather than true tracing, and is clear that perf is the one tracer he would tell people to learn, partly because it is relatively safe.",
          "strace is a tracer, and a costly one. By default it stops the traced process at every system call, so a program that makes millions of calls pays for each. Gregg measured a dd run going from 0.10 seconds to 46 seconds under strace, 442 times slower, and notes it is a worst case that can exceed 100 times for syscall-heavy workloads. The man page itself says a traced process runs more slowly. strace -c gives a per-call count and time summary, -T times each call and -f follows threads and children, but on a latency sensitive production service the first thing it changes is the latency being investigated.",
          "That is the observer effect, and it is the failure mode of the whole exercise. Attach strace to a struggling database and the added stalls create new timeouts and a new retry storm, then the trace is full of failures that the tool caused. Sampling at a very high frequency does the same on a smaller scale. The discipline is to ask the cheapest tool first, choose the lowest rate that can answer the question, bound the session in time, and compare against a baseline so that the tool's own footprint is not mistaken for the bug.",
          "Some questions cannot be asked any other way. Why is this disk read slow only for one file, which function is calling this syscall with this argument, how long does the scheduler keep a runnable thread waiting. eBPF runs small programs inside the kernel when an event fires, and bpftrace is a high level language for writing them, inspired by awk, C and DTrace and SystemTap, with probes on kprobes, tracepoints, uprobes and perf events. Its README describes eBPF as giving efficient tracing with minimal overhead, which is the reason to prefer a bpftrace histogram over streaming every event out of the kernel, though the cost still depends on how hot the probe is.",
          "Name the tool by the question it answers. /proc and the pressure files answer which resource is short. perf answers where the CPU went. strace answers which system calls a process makes and which fail, at a price. bpftrace answers the bespoke question, such as the latency distribution of one kernel function, with an overhead that depends on how hot the probe is. None of them is free, and the cost of each should be stated before it is run, in the same sentence as the reason for running it.",
          "The way this breaks in production is the incident that gets worse during the investigation. Someone attaches strace -f to the one process holding the failing load, the process slows by orders of magnitude, health checks fail, the load balancer ejects the host, and the evidence disappears with the machine. A cheaper first pass, a short perf sample or a read of /proc/PID/status, usually points at the same culprit while leaving the process in service. Escalate in order of cost, and treat a tool that changes the system as an intervention rather than as an observation.",
        ],
        why: "Under pressure the instinct is to reach for the most detailed tool at once. The cost ladder runs from reading a file to sampling to tracing, and the people who climb it in order find the cause without becoming part of it.",
        inPractice:
          "On a hot process, perf record -F 99 -g -p PID -- sleep 30 followed by perf report is a bounded, low-rate sample. strace -c -p PID for a few seconds gives call counts, and strace --seccomp-bpf with -f stops the process only for the calls being traced, which the man page offers as a way to mitigate the cost, though it cannot be used with -p.",
        diagram: {
          caption:
            "Escalate by cost. Each rung answers a narrower question and disturbs the host more.",
          columns: [
            [
              {
                id: "procfs",
                label: "/proc and pressure",
                sub: "Which resource is short",
                kind: "data",
              },
            ],
            [
              {
                id: "perf",
                label: "perf sampling",
                sub: "Where the CPU went",
                kind: "service",
              },
            ],
            [
              {
                id: "bpf",
                label: "bpftrace",
                sub: "Bespoke in-kernel questions",
                kind: "service",
              },
              {
                id: "strace",
                label: "strace",
                sub: "Every syscall, every stop",
                kind: "external",
              },
            ],
            [
              {
                id: "cheap",
                label: "Near zero cost",
                sub: "Safe to leave running",
                kind: "client",
              },
              {
                id: "costly",
                label: "Can be 100x slower",
                sub: "Short and bounded only",
                kind: "queue",
              },
            ],
          ],
          edges: [
            { from: "procfs", to: "perf", label: "if CPU" },
            { from: "perf", to: "bpf", label: "still unclear" },
            { from: "perf", to: "strace", label: "syscalls" },
            { from: "procfs", to: "cheap" },
            { from: "strace", to: "costly" },
          ],
        },
        check: {
          prompt: "Why is strace riskier than perf record on a loaded service?",
          options: [
            "It stops the process at every syscall, so cost tracks the call rate",
            "It samples at a fixed rate but writes every sample to a slow disk",
            "It needs the service restarted so that tracing hooks can be loaded",
            "It disables the scheduler on the cores that the service runs on",
          ],
          correctIndex: 0,
          explain:
            "perf samples at a chosen frequency, so its cost is bounded. strace stops the tracee at each system call by default, and Gregg measured a worst case of 442 times slower.",
        },
        checks: [
          {
            prompt: "What does sampling at a fixed rate give you that tracing does not?",
            options: [
              "A cost set by the rate and not by how busy the target is",
              "A complete record of every event that the process produced",
              "An exact count of each function call made in the sample",
              "Guaranteed zero impact on the latency of the traced process",
            ],
            correctIndex: 0,
            explain:
              "A sampler's overhead follows its frequency. A tracer's follows the event rate. Sampling is not free, but it is bounded in a way that tracing every syscall is not.",
          },
          {
            prompt: "What is the right order of tools on a host that is misbehaving?",
            options: [
              "Read /proc first, then sample with perf, then trace only if needed",
              "Attach strace to the busiest process first, then read the /proc files",
              "Write a bpftrace program first, then fall back to reading /proc files",
              "Restart the process first, then sample it with perf when it recovers",
            ],
            correctIndex: 0,
            explain:
              "Order the tools by cost. Reading files is near free, sampling is bounded, and tracing can change the behaviour under investigation.",
          },
        ],
        sources: [
          {
            label: "Brendan Gregg, Choosing a Linux Tracer",
            url: "https://www.brendangregg.com/blog/2015-07-08/choosing-a-linux-tracer.html",
            supports:
              "perf CPU profiling is sampling rather than tracing, and perf is the tracer Gregg would recommend learning, relatively safe.",
          },
          {
            label: "Brendan Gregg, strace Wow Much Syscall",
            url: "https://www.brendangregg.com/blog/2014-05-11/strace-wow-much-syscall.html",
            supports:
              "The dd benchmark going from 0.1 seconds to 46 seconds, 442 times slower, and the over 100x worst case.",
          },
          {
            label: "strace(1)",
            url: "https://man7.org/linux/man-pages/man1/strace.1.html",
            supports:
              "A traced process runs more slowly, and what -c, -T, -f and --seccomp-bpf do, including that seccomp-bpf is not applicable with -p.",
          },
          {
            label: "perf-record(1)",
            url: "https://man7.org/linux/man-pages/man1/perf-record.1.html",
            supports:
              "The -F frequency, -g call graph and -p pid options.",
          },
          {
            label: "bpftrace README",
            url: "https://github.com/bpftrace/bpftrace/blob/master/README.md",
            supports:
              "bpftrace as a tracing language inspired by awk, C, DTrace and SystemTap that supports kprobes, tracepoints and uprobes.",
          },
          {
            label: "proc_pid_status(5)",
            url: "https://man7.org/linux/man-pages/man5/proc_pid_status.5.html",
            supports:
              "VmRSS, Threads and the voluntary and non-voluntary context switch fields in /proc/PID/status.",
          },
        ],
      },
    ],
  },
];
