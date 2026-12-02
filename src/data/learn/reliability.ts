import type { Card } from "./types";

export const reliability: Card[] = [
  {
    id: "slo-practice",
    title: "Service levels that mean something",
    summary:
      "How to choose an SLI, set a target, write a budget policy that bites, alert on burn rate with the Workbook's actual numbers, and compose service levels across dependencies without pretending failures are independent.",
    track: "practice",
    topics: [
      {
        id: "sli-choice",
        title: "Why a perfect success rate can sit on top of a dead product",
        level: "intermediate",
        body: [
          "An SLI is a ratio, and nearly every argument about an SLO is an argument about the two numbers in it. The Workbook writes it as good events divided by total events, and the decisions that matter are which events count as good and which belong in the denominator at all. A load test, a health check or a request from a penetration tester is traffic the service never promised to serve. Left in the denominator it flatters the ratio with cheap successes or burns budget on something no user felt. The Workbook's own example policy treats budget consumed by out-of-scope users such as load tests as a reason to keep shipping.",
          "The measurement point decides which failures the ratio can see. The Workbook lists four sources: application server logs, load balancer monitoring, black-box monitoring and client-side instrumentation. It advises starting with whatever needs the least engineering and then moving the measurement closer to the user, because that improves the quality of the metric at a higher cost. The SRE book makes the same point from the other side: not measuring behaviour at the client can miss a range of problems that affect users. Each hop nearer the user sees failures the hop behind it cannot.",
          "The way this breaks in production is a success rate of 100% during an outage. A request dropped by DNS, an expired certificate, a CDN fault or a client script that throws before it sends never reaches the application log, so it appears in neither the numerator nor the denominator. The same arithmetic hides a traffic collapse: if users stop arriving, the few requests that do arrive still succeed, and a ratio of successes to attempts stays pristine. A server-side ratio cannot distinguish a healthy quiet period from a product nobody can reach.",
          "Good has to carry a threshold as well as a status. A request that returns 200 after forty seconds is a failure by any user's reckoning, so an availability SLI that counts it as good and a latency SLI that is measured separately will disagree during exactly the incidents that matter. The SRE book also warns that complicated aggregations in SLIs can obscure changes in performance, which is an argument for a definition simple enough that the person on call can say in one sentence what a bad event is.",
          "Closer to the user is not free, and the cost is noise. Client-side data includes the user's network and device, and the SRE book puts typical background error rates for ISPs between 0.01% and 1%. An SLI measured on the client can burn budget on faults the team cannot fix. A workable compromise is to measure at the load balancer, where almost every failure the team owns is visible, and to add a black-box probe from outside the network, which is the only thing that notices when the traffic simply stops.",
        ],
        why: "An SLO is only as honest as its denominator and its vantage point. A ratio that cannot see the failures users actually hit produces a dashboard that is green during the incident, and the first time that happens the whole scheme loses its credibility with the people who were told to trust it.",
        inPractice:
          "The SRE Workbook chapter on implementing SLOs lists application logs, load balancer metrics, black-box monitoring and client-side instrumentation as the four places to collect an SLI, with a note that moving toward the client costs more and improves quality. A black-box probe is the cheapest of the four that still catches a total loss of reachability.",
        diagram: {
          caption: "Each measurement point sees only the failures behind it",
          columns: [
            [{ id: "user", label: "User", sub: "sees a blank page", kind: "client" }],
            [
              { id: "probe", label: "Black-box probe", sub: "notices silence", kind: "external" },
              { id: "cdn", label: "CDN and DNS", sub: "fails before our logs", kind: "edge" },
            ],
            [{ id: "lb", label: "Load balancer", sub: "a sound place to measure", kind: "service" }],
            [{ id: "app", label: "App server", sub: "logs say all is well", kind: "service", alternative: true }],
          ],
          edges: [
            { from: "user", to: "cdn", label: "request" },
            { from: "user", to: "probe", label: "stands in for" },
            { from: "cdn", to: "lb", label: "if it arrives" },
            { from: "probe", to: "lb", label: "sampled" },
            { from: "lb", to: "app", label: "forwarded" },
          ],
        },
        check: {
          prompt: "Application server logs show 100% success during a CDN outage. Why?",
          options: [
            "Requests that fail before the server appear in neither count",
            "Application servers cannot log errors that a CDN has hidden",
            "Success rate measures latency and ignores requests that fail",
            "The ratio is computed only over requests that clients retry",
          ],

          correctIndex: 0,
          explain:
            "A request that never reaches the server is in neither the numerator nor the denominator, so the ratio stays perfect while users see failure.",
        },
        checks: [
          {
            prompt: "Which event is the best candidate to exclude from an availability SLI?",
            options: [
              "A scheduled load test the team runs against its own production",
              "A login that returned a 200 only after forty seconds of waiting",
              "A real user request that the service refused because of overload",
              "A checkout that returned a 500 after a database timeout expired",
          ],

            correctIndex: 0,
            explain:
              "Synthetic load the service never promised to serve is out of scope. The other three are real users experiencing failure, and excluding them would hide the problem.",
          },
          {
            prompt: "What is the main cost of measuring the SLI nearer to the client?",
            options: [
              "Lower resolution, because client metrics report only daily totals",
              "Losing the ability to count a failed request as a bad event",
              "Having to express every objective as a latency percentile only",
              "More noise from user networks and devices that the team cannot fix",
          ],

            correctIndex: 3,
            explain:
              "Client-side data improves quality but includes faults outside the team's control, so budget can burn on problems no change to the service could fix.",
          },
        ],
        sources: [
          {
            label: "Google SRE Workbook, Implementing SLOs",
            url: "https://sre.google/workbook/implementing-slos/",
            supports:
              "The SLI as a ratio of good events to total events, the four collection points, and the advice to move measurement closer to the user at higher cost.",
          },
          {
            label: "Google SRE Book, Service level objectives",
            url: "https://sre.google/sre-book/service-level-objectives/",
            supports:
              "That not measuring behaviour at the client can miss a range of problems, and that complicated SLI aggregations can obscure changes.",
          },
          {
            label: "Google SRE Book, Embracing risk",
            url: "https://sre.google/sre-book/embracing-risk/",
            supports:
              "Typical ISP background error rates of 0.01% to 1% and the request success rate definition of availability.",
          },
        ],
      },
      {
        id: "slo-target-setting",
        title: "Where a target comes from, and why an aspirational one gets muted",
        level: "intermediate",
        body: [
          "A target has three honest inputs. The first is measured performance, which the Workbook calls a good place to start if there is no other information, while the SRE book warns that adopting current numbers without reflection can lock a team into a system that needs heroic efforts to meet its targets. The second is what the dependencies can support. The third is what the user notices: the SRE book argues that a user on a 99% reliable phone cannot tell 99.99% from 99.999%, and that errors below the 0.01% to 1% background rate of an ISP fall within the noise.",
          "The nines are easiest to reason about as minutes. A 30-day window holds 43,200 minutes, so 99% allows 432 minutes, about 7.2 hours, 99.9% allows 43.2 minutes, 99.95% allows 21.6 minutes and 99.99% allows 4.3 minutes. The SRE book notes that an incremental improvement in reliability may cost 100 times more than the previous increment. A target is therefore a purchase order, and a team should be able to say what the extra nine buys users before it pays for it.",
          "The way an aspirational target fails is quiet. A team that measures 99.9% and publishes 99.99% is spending its budget ten times faster than the objective allows, from the first day. Burn-rate alerts fire continuously, the budget policy is triggered permanently, and within a quarter people mute the channel because the signal has stopped distinguishing a bad day from a normal one. The objective then does more damage than having none, because the first genuine incident arrives in a pager nobody reads.",
          "The conversation that has to happen is about the dependency chain. If a service has a hard dependency with a 99.9% objective, a 99.95% target for the service is not achievable by operational effort alone. It becomes achievable only by softening the dependency, caching around it, or replacing it. AWS guidance says to choose dependencies whose availability goals are equal to or greater than the workload's own, and it observes that dependencies often exceed their stated SLO, which is luck to be noted and not a figure to plan on.",
        ],
        why: "A target is a promise that the budget, the alerts and the policy all inherit. Set it too high and every downstream mechanism fires constantly and is ignored; set it by copying today's number and it ratchets the team into support work the users never asked for.",
        inPractice:
          "The SRE book describes Chubby, the internal lock service, being held to meet but not significantly exceed its objective: if a quarter passes without a real failure, a controlled outage is synthesised so that unreasonable dependencies on it surface early. Over-delivery sets an expectation that the stated target never promised.",
        check: {
          prompt: "A team publishes 99.99% for a service that measures 99.9%. What follows?",
          options: [
            "The service gains headroom that can be spent on faster releases",
            "Normal operation burns budget ten times faster than allowed",
            "The error budget grows because the target is higher than needed",
            "Burn-rate alerts stay quiet since the ratio is measured over days",
          ],

          correctIndex: 1,
          explain:
            "The allowed error rate is 0.01% and the actual rate is 0.1%, a permanent burn rate of 10. Alerts fire continuously and are eventually muted.",
        },
        checks: [
          {
            prompt: "Roughly how long does a 99.95% target allow over a 30-day window?",
            options: [
              "About 22 minutes of total unavailability across the window",
              "About 43 minutes of total unavailability across the window",
              "About 4 minutes of total unavailability across the window",
              "About 2 hours of total unavailability across the window",
          ],

            correctIndex: 0,
            explain:
              "A 30-day window is 43,200 minutes and 0.05% of that is 21.6 minutes. 99.9% would allow 43.2 minutes and 99.99% about 4.3.",
          },
          {
            prompt: "A hard dependency has a 99.9% objective. What does that mean for your target?",
            options: [
              "A target of 99.99% is fine because the failures will be independent",
              "The dependency's objective does not bound a service built on it",
              "Any target is achievable if the on-call rotation responds quickly",
              "A target above 99.9% needs the dependency softened or replaced",
          ],

            correctIndex: 3,
            explain:
              "Each hard dependency is a factor below one in the product, so the service cannot sensibly promise more than its dependency unless it caches, degrades or replaces it.",
          },
        ],
        sources: [
          {
            label: "Google SRE Workbook, Implementing SLOs",
            url: "https://sre.google/workbook/implementing-slos/",
            supports:
              "That current performance is a good place to start without other information but can commit a team to unnecessarily strict SLOs.",
          },
          {
            label: "Google SRE Book, Service level objectives",
            url: "https://sre.google/sre-book/service-level-objectives/",
            supports:
              "The warning against picking targets from current performance and the Chubby example of meeting but not significantly exceeding an objective.",
          },
          {
            label: "Google SRE Book, Embracing risk",
            url: "https://sre.google/sre-book/embracing-risk/",
            supports:
              "That an increment of reliability may cost 100 times more, and the ISP background error rate of 0.01% to 1%.",
          },
          {
            label: "AWS, Availability with dependencies",
            url: "https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-dependencies.html",
            supports:
              "Choosing dependencies whose availability goals equal or exceed the workload's, and that dependencies frequently exceed their stated SLO.",
          },
        ],
      },
      {
        id: "error-budget-policy",
        title: "A budget nobody is bound by is only a dashboard",
        level: "advanced",
        body: [
          "The budget turns a recurring argument into a number, but only if something happens when the number runs out. The SRE book states the mechanism plainly: while the service is within its SLO, releases continue, and when violations use up the budget, releases are temporarily halted while effort goes into testing and resilience. It adds the dependency that decides everything else, which is that the SRE team must have the authority to stop launches. A budget with no one empowered to act on it records the problem without ever resolving it.",
          "The Workbook says what a written policy contains: authors, reviewers and approvers, an approval date and a next review date, a short service description, the actions to take when the budget is exhausted, and a clear escalation path for disputes over the calculation or the actions. The last item is the one teams omit and later regret. A policy that says nothing about who decides when two parties read the same number differently has pushed the entire conflict to the worst possible moment.",
          "The Workbook's example policy shows how specific the actions can be. Over a four-week window, if the service has exceeded its budget, all changes and releases halt other than P0 issues or security fixes, until the service is back within its SLO. A single incident that consumes more than 20% of the budget requires a postmortem containing at least one P0 action item, and a class of outage consuming more than 20% over a quarter requires a P0 item in the following quarter's plan. Disagreements go to the CTO, who decides.",
          "Signing matters as much as writing. The Workbook says product managers, development teams and SREs must all agree to enforce the policy, and that if they will not, the SLIs and SLOs need iterating until every stakeholder is happy. The timing follows from that. During an outage the people negotiating are the ones holding a launch date and a pager, and every concession feels reasonable at the time. A policy agreed beforehand is the only version written by people who had nothing yet to protect.",
          "The example also contains its own pressure points. Feature work may continue when a company-wide networking problem caused the outage, when another team's frozen service caused it, when out-of-scope users such as load tests consumed the budget, or when miscategorised errors consumed it with no users affected. Each exemption is sensible alone, and together they describe a route by which almost any overrun can be reclassified. The Workbook is explicit about the hard case of a dependency owned by another team: halting releases anyway is the choice it says will make users happier.",
          "The failure mode is the budget that is exhausted, everybody agrees it is serious, and shipping continues unchanged. It happens when the policy says to prioritise reliability without naming a trigger, an action or a person who can enforce it, so that the commitment dissolves into the next planning meeting with a launch already promised. A usable test is whether someone who was not in the room could read the policy during an overrun and know, without asking anyone, what stops shipping and who decides if it should not.",
        ],
        why: "The first overrun is the only occasion on which the policy is tested, and it is tested against a launch somebody has already committed to. A budget that does not change behaviour that first time teaches the whole organisation that the number is advisory, and it never recovers that authority.",
        inPractice:
          "Appendix B of the SRE Workbook is a complete example policy, with a four-week freeze trigger, a 20% single-incident postmortem threshold, named exemptions for P0 bugs and security fixes, and escalation to the CTO. It is a template for the shape rather than the numbers, which each service should set for itself.",
        check: {
          prompt: "In the Workbook's example policy, what may still ship during a freeze?",
          options: [
            "Changes that carry a rollback plan reviewed by the SRE team",
            "Features that the product owner has already marked as committed",
            "Any change that the release manager signs off on in writing",
            "P0 issues and security fixes until the service is back in SLO",
          ],

          correctIndex: 3,
          explain:
            "The example halts all changes and releases other than P0 issues or security fixes until the service is back within its SLO.",
        },
        checks: [
          {
            prompt: "Why should the policy be agreed before the first overrun?",
            options: [
              "Agreeing in advance removes the need for any later review date",
              "Regulators require the policy to predate the first recorded breach",
              "Terms agreed mid-outage are set by people defending a launch date",
              "Budgets cannot be measured until the policy has been approved",
          ],

            correctIndex: 2,
            explain:
              "During an outage the negotiators hold a pager and a launch date, and every concession seems reasonable. A policy written earlier is written by people with nothing yet to protect.",
          },
          {
            prompt: "The budget is exhausted, all agree it is serious, and releases continue. What is missing?",
            options: [
              "More frequent reporting of the burn rate to senior management",
              "A trigger, a named action and someone with authority to enforce it",
              "A tighter SLO so that the budget is exhausted earlier in the window",
              "A longer measurement window so that the overrun looks less severe",
          ],

            correctIndex: 1,
            explain:
              "Without a defined trigger, a specified action and an owner who can stop launches, the commitment to prioritise reliability has nothing to bind it.",
          },
        ],
        sources: [
          {
            label: "Google SRE Workbook, Appendix B: Example error budget policy",
            url: "https://sre.google/workbook/error-budget-policy/",
            supports:
              "The four-week freeze with P0 and security exceptions, the 20% single-incident postmortem rule, the quarterly class threshold, the listed exemptions and escalation to the CTO.",
          },
          {
            label: "Google SRE Workbook, Implementing SLOs",
            url: "https://sre.google/workbook/implementing-slos/",
            supports:
              "What a policy should contain, that product, development and SRE must all agree to enforce it, and the stance on dependencies owned by other teams.",
          },
          {
            label: "Google SRE Book, Embracing risk",
            url: "https://sre.google/sre-book/embracing-risk/",
            supports:
              "Releases halting when the budget is exhausted, and the need for the SRE team to have the authority to stop launches.",
          },
        ],
      },
      {
        id: "burn-rate-alerting",
        title: "How the Workbook gets from a threshold alert to three window pairs",
        level: "advanced",
        body: [
          "A threshold on the error rate has good recall and poor precision. The Workbook's first approach alerts when the error rate over a short window reaches the SLO's allowed rate, and it fires on events that do not threaten the objective: a 0.1% error rate sustained for 10 minutes consumes only 0.02% of a monthly budget at a 99.9% target. The way this breaks in production is a pager that fires many times a week for harmless blips and teaches the team to treat each page as probably nothing.",
          "The obvious repair is a wider window, and the Workbook shows why it fails in the other direction. Alerting on the error rate over 36 hours detects a total outage in 2 minutes 10 seconds, but the alert then keeps firing for 36 hours after the outage has ended, so its reset time is very poor. Adding a duration clause, so that the condition must hold for an hour, makes recall poor instead, because a 0.2% outage and a total outage both take an hour to page. Each fix moves the problem rather than removing it.",
          "Burn rate is the quantity that makes the arithmetic honest. It is how fast, relative to the SLO, the service is consuming its error budget, which is the observed error rate divided by the allowed error rate. A burn rate of 1 spends the budget exactly over the SLO period, and the budget consumed by an alert is the burn rate times the alerting window divided by the period. At 99.9% over 30 days, a 100% outage is a burn rate of 1,000, and it exhausts the whole budget in 43 minutes.",
          "That formula turns a desired consequence into a threshold. To page when 2% of a 30-day budget has been spent in one hour, solve 0.02 equals B times 1 over 720, because there are 720 hours in the period, and B is 14.4. The Workbook's recommended alerts are defined this way, as the budget consumed and not as a rate chosen by feel: a page at 2% consumed over one hour, a page at 5% over six hours, and a ticket at 10% over three days.",
          "Used alone, a burn-rate alert still resets slowly, because a long window stays above the threshold for a while after the fire is out. The multiwindow form therefore requires two conditions at once: a long window for significance and a short window to confirm the budget is still burning now. The Workbook suggests making the short window one twelfth of the long one. The short window is what lets the 1 hour page rule reset in 5 minutes where the single window took 58.",
          "The Workbook's recommended set for a 99.9% SLO has three tiers. Page at a burn rate of 14.4 over a 1 hour long window with a 5 minute short window, which corresponds to 2% of the budget. Page at a burn rate of 6 over 6 hours with a 30 minute short window, 5% of the budget. Open a ticket at a burn rate of 1 over 3 days with a 6 hour short window, 10% of the budget. Both windows must exceed the burn rate for the alert to fire, and each pair follows the one twelfth ratio.",
          "Low traffic breaks the arithmetic in a different way. The Workbook's example is a service with 10 requests an hour: one failure is a 10% hourly error rate, a burn rate of 1,000, and a single request would page while using 13.9% of the monthly budget. At that volume a 99.9% objective allows only about seven failed requests in 30 days, and single failures are often ephemeral. The remedies are a longer window, aggregating traffic across services, or generating synthetic traffic so that the ratio has enough events to mean something.",
        ],
        why: "Each simpler alert is wrong in a way that costs trust: pages for noise, pages after the budget is gone, or an alert that stays red long after the incident. The three window pairs are what remains once precision, recall, detection time and reset time are all required to be acceptable together.",
        inPractice:
          "The recommended pairs are in the SRE Workbook chapter Alerting on SLOs, Table 5-8: 1 hour and 5 minutes at 14.4, 6 hours and 30 minutes at 6, and 3 days and 6 hours at 1. The first two page and the third opens a ticket.",
        diagram: {
          caption: "A page needs both windows above the burn rate",
          columns: [
            [{ id: "ratio", label: "Error ratio", sub: "bad events over valid", kind: "data" }],
            [
              { id: "long", label: "Long window", sub: "1h, 6h or 3d: significant", kind: "service" },
              { id: "short", label: "Short window", sub: "one twelfth: still burning", kind: "service" },
            ],
            [{ id: "both", label: "Both above rate", sub: "14.4x or 6x pages", kind: "edge" }],
            [{ id: "ticket", label: "Ticket", sub: "1x over three days", kind: "external", alternative: true }],
          ],
          edges: [
            { from: "ratio", to: "long", label: "averaged" },
            { from: "ratio", to: "short", label: "averaged" },
            { from: "long", to: "both", label: "significance" },
            { from: "short", to: "both", label: "freshness" },
            { from: "both", to: "ticket", label: "slow burn only", async: true },
          ],
        },
        check: {
          prompt: "At 99.9% over 30 days, what does a burn rate of 6 held for six hours spend?",
          options: [
            "36% of the 30-day error budget, which the Workbook tickets on",
            "5% of the 30-day error budget, which the Workbook pages on",
            "2% of the 30-day error budget, which the Workbook pages on",
            "10% of the 30-day error budget, which the Workbook tickets on",
          ],

          correctIndex: 1,
          explain:
            "Budget consumed is burn rate times window over period: 6 times 6 hours over 720 hours is 5%. The Workbook pages on this pair with a 30 minute short window.",
        },
        checks: [
          {
            prompt: "What does the short window add to a multiwindow burn-rate alert?",
            options: [
              "A way to measure the error rate of low-traffic services accurately",
              "A second budget that is spent separately from the long window",
              "Confirmation that the budget is still burning, so the alert resets fast",
              "Extra significance, so that a brief spike cannot trip the alert",
          ],

            correctIndex: 2,
            explain:
              "The long window supplies significance. The short window, one twelfth as long, lets the alert fire only while the budget is actively burning and clear quickly afterwards.",
          },
          {
            prompt: "Which pair does the Workbook recommend as a ticket and not a page?",
            options: [
              "A burn rate of 6 over 6 hours with a 30 minute short window",
              "A burn rate of 14.4 over 1 hour with a 5 minute short window",
              "A burn rate of 2 over 1 day with a 2 hour short window",
              "A burn rate of 1 over 3 days with a 6 hour short window",
          ],

            correctIndex: 3,
            explain:
              "Only the slowest tier, a burn rate of 1 consuming 10% of the budget over three days, is a ticket. Both of the faster pairs page.",
          },
          {
            prompt: "Why does a wide-window error-rate alert have poor reset time?",
            options: [
              "The window stays above threshold long after the outage has ended",
              "The window is too short to notice that the outage has recovered",
              "The alert needs a manual acknowledgement before it can clear",
              "The threshold is recalculated only once per day by the monitor",
          ],

            correctIndex: 0,
            explain:
              "A 36 hour window keeps containing the outage's errors for 36 hours, so the alert keeps firing after service is restored.",
          },
        ],
        sources: [
          {
            label: "Google SRE Workbook, Alerting on SLOs",
            url: "https://sre.google/workbook/alerting-on-slos/",
            supports:
              "The three window and burn rate pairs, their budget percentages, the one twelfth short window, the 14.4 derivation, the reset times, and the low-traffic example.",
          },
        ],
      },
      {
        id: "slo-composition",
        title: "Nine services at three nines do not make three nines",
        level: "advanced",
        body: [
          "When a request needs every service in a chain to succeed, the availabilities multiply, and the result is below the weakest member. Nine hard dependencies at 99.9% each give 0.999 to the power nine, about 99.1%, which over 30 days is roughly 6.5 hours of unavailability against the 43 minutes that three nines promised. AWS states the consequence directly: purely mathematically, a workload can be no more available than any of its dependencies, so a hard dependency's availability is a ceiling the service cannot argue past.",
          "The multiplication assumes independent failures, and real chains rarely have them. The Workbook warns that availability calculations will be deceptive when dependencies share failure domains, which is common: one region, one cluster, one identity provider or one deployment pipeline sitting behind many services. Shared fate cuts both ways. In a serial chain correlated outages overlap, so true availability can exceed the product, but redundancy suffers the other way, because two replicas that fail together provide far less than the parallel formula credits. AWS adds that such figures give only an order of magnitude, since dependencies often beat their stated objectives and some, such as internet routing, may offer no objective at all.",
          "What buys availability back is converting hard dependencies into soft ones. AWS defines a hard dependency as one a workload cannot function without and a soft one as one whose unavailability can go unnoticed or be tolerated for a period, and the Workbook says that where a component has inherent limits, a team can engineer around them with a different component or with defences such as caching or graceful degradation. Serving a stale recommendation list when the ranking service is down removes a factor from the product. The way this breaks in production is a fallback that was never exercised and fails the first time it is needed.",
        ],
        why: "A service level that ignores its dependency chain is a promise built on arithmetic that fails the moment anyone checks it. Computing the ceiling early shows which dependencies need softening and which target needs lowering, and that is cheaper to learn from a spreadsheet than from a quarter of missed objectives.",
        inPractice:
          "AWS's guidance on availability with dependencies gives the theoretical maximum as the product of every dependency's availability, then qualifies it as a rough order of magnitude calculation. Its fourth rule is to select dependencies whose availability goals are equal to or greater than those of the workload.",
        diagram: {
          caption: "A shared platform makes the independent product wrong",
          columns: [
            [{ id: "user", label: "User", sub: "needs every hop", kind: "client" }],
            [{ id: "front", label: "Front end", sub: "99.9% on its own", kind: "service" }],
            [
              { id: "auth", label: "Auth", sub: "hard dependency", kind: "service" },
              { id: "search", label: "Search", sub: "falls back to cache", kind: "service" },
            ],
            [{ id: "plat", label: "Shared platform", sub: "one failure domain", kind: "data" }],
          ],
          edges: [
            { from: "user", to: "front", label: "request" },
            { from: "front", to: "auth", label: "hard" },
            { from: "front", to: "search", label: "soft", async: true },
            { from: "auth", to: "plat", label: "runs on" },
            { from: "search", to: "plat", label: "runs on" },
          ],
        },
        check: {
          prompt: "Nine hard serial dependencies each offer 99.9%. What is the best case?",
          options: [
            "About 99.99%, because independent paths add redundancy overall",
            "About 91.0%, because each dependency removes a full per cent",
            "About 99.1%, because the nine availabilities multiply together",
            "About 99.9%, because the weakest link alone sets the ceiling",
          ],

          correctIndex: 2,
          explain:
            "0.999 to the ninth power is about 0.991. Serial hard dependencies multiply, so the chain is worse than its weakest member.",
        },
        checks: [
          {
            prompt: "What does shared fate do to the independence assumption?",
            options: [
              "It removes the need to multiply dependency availabilities at all",
              "It guarantees that every dependency fails at a different time",
              "It makes a hard dependency behave like a soft dependency instead",
              "Failures coincide, so the product misstates real availability",
          ],

            correctIndex: 3,
            explain:
              "Dependencies sharing a failure domain fail together, so the independent product is deceptive, and redundancy in particular is worth less than its formula suggests.",
          },
          {
            prompt: "How does graceful degradation raise a service's availability ceiling?",
            options: [
              "It spreads the dependency across more of the shared platform",
              "It turns a hard dependency into one whose loss is tolerated",
              "It raises the dependency's own availability to the next nine",
              "It lowers the SLO so that the dependency no longer matters",
          ],

            correctIndex: 1,
            explain:
              "A soft dependency is not a factor in the product, so serving a degraded answer when it is down removes its availability from the ceiling.",
          },
        ],
        sources: [
          {
            label: "AWS, Availability with dependencies",
            url: "https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-dependencies.html",
            supports:
              "The product of dependency availabilities as a theoretical maximum, hard versus soft dependencies, that the result is an order of magnitude, and the rule on choosing dependencies.",
          },
          {
            label: "Google SRE Workbook, Implementing SLOs",
            url: "https://sre.google/workbook/implementing-slos/",
            supports:
              "That availability calculations are deceptive when dependencies share failure domains, and that caching or graceful degradation can engineer around component limits.",
          },
        ],
      },
    ],
  },
  {
    id: "incident-response",
    title: "Running an incident",
    summary:
      "How an incident is actually run: who commands, why mitigation beats diagnosis, what a status update must say, how a postmortem avoids hindsight, and why the usual response metrics mislead.",
    track: "practice",
    topics: [
      {
        id: "incident-roles",
        title: "Why an incident with ten expert debuggers still has no one in charge",
        level: "intermediate",
        body: [
          "The Google SRE book names the failure of an unmanaged incident with three headings: sharp focus on the technical problem, poor communication, and freelancing. They are one failure seen from three sides. Every responder is competent and does the obviously useful thing, which is to debug, and nobody holds the picture of the whole. Two people restart the same service, a third changes a config that invalidates both of their theories, and the people asking what is happening get no answer because everyone who knows is busy. The way this breaks in production is that the incident outlasts the fault, because the time goes on collisions rather than on the problem.",
          "The remedy is borrowed from firefighting. The Incident Command System came out of FIRESCOPE, the California interagency programme formed after the deadly Southern California wildfires of 1970, and the Cal OES history describes ICS as a FIRESCOPE product. The premise was that agencies with different equipment and different vocabularies needed one shared structure with one person holding the state of the whole. The SRE book carries that over as four roles: incident command, operational work, communication, and planning, with the same person never expected to do all four at once.",
          "The split is a lock on a shared resource more than a hierarchy. The SRE book says the operations team should be the only group modifying the system during an incident, and that rule is what stops freelancing: a change made by someone the commander does not know about is a change that nobody can reason about when the graphs move. The commander holds the high-level state and assigns responsibilities, and holds by default any role not yet delegated. The communications lead is the public face of the response, and the planning role files bugs and arranges handoffs.",
          "The commander deliberately does not debug, and the reason is attention rather than status. Debugging absorbs a person completely, and someone holding a hypothesis stops asking whether it is the right hypothesis, which is the one question the commander exists to keep asking. PagerDuty's published guide is blunt about it: delegate all repair actions, the commander is not a resolver, and nobody can take another role while commanding; if the commander must become the expert, the commander role is handed over first. The commander is therefore often not the most senior or most knowledgeable person in the room, and should not be.",
          "Handover is a formal act because an incident outlives a shift. The SRE book gives the words, 'You're now the incident commander, okay?', and says the outgoing commander does not leave the call until the incoming one has firmly acknowledged. Until that acknowledgement the old commander still holds the role, so there is never a moment with two commanders or with none. A message in a channel saying that someone else has it fails because nobody confirms it was read, and the incident runs for an hour with a commander who is asleep.",
        ],
        why: "Roles are cheap to assign in the first five minutes and very expensive to retrofit in the third hour. The failure that follows from skipping them is not slowness in any one task but a response that cannot tell which of its actions helped.",
        inPractice:
          "The SRE workbook describes a Google Home incident where declining to declare an incident early left responders without coordination, so client and server developers miscommunicated and a weekend rollout made the impact worse. The same chapter describes PagerDuty rotating the commander every four hours through a long incident, and a GKE incident where command passed to a more experienced engineer before the normal shift change because the incident had grown complex.",
        diagram: {
          caption: "One commander delegates, and command changes hands only on an acknowledgement",
          columns: [
            [{ id: "alert", label: "Alert fires", sub: "first responder declares", kind: "edge" }],
            [{ id: "ic", label: "Commander", sub: "decides, never debugs", kind: "service" }],
            [
              { id: "ops", label: "Operations lead", sub: "only group changing prod", kind: "service" },
              { id: "comms", label: "Communications", sub: "answers the askers", kind: "service" },
              { id: "plan", label: "Planning", sub: "bugs, handoffs, drift", kind: "service" },
            ],
            [{ id: "hand", label: "Handover", sub: "explicit, acknowledged", kind: "queue" }],
          ],
          edges: [
            { from: "alert", to: "ic", label: "someone takes command" },
            { from: "ic", to: "ops", label: "delegates every repair" },
            { from: "ic", to: "comms", label: "delegates every update" },
            { from: "ic", to: "plan", label: "delegates the tracking" },
            { from: "ic", to: "hand", label: "say it, wait for yes", async: true },
          ],
        },
        check: {
          prompt: "Why should the incident commander avoid debugging the system directly?",
          options: [
            "Commanders lack the access needed to run commands on production",
            "Debugging is a task reserved for the most senior engineer present",
            "Debugging absorbs the attention needed to keep questioning the plan",
            "A commander who debugs would need to be paged out of the rotation",
          ],
          correctIndex: 2,
          explain:
            "The commander's job is holding the whole picture and asking whether the current hypothesis is right. A person deep in a hypothesis stops asking, so repairs are delegated.",
        },
        checks: [
          {
            prompt: "What makes the end of a commander's shift a formal handover?",
            options: [
              "A written note posted in the incident channel before logging off",
              "The outgoing commander stays until the successor acknowledges",
              "The incoming commander reading the full timeline at their own pace",
              "A page to the whole rota announcing that the commander has changed",
            ],
            correctIndex: 1,
            explain:
              "Until the successor says yes, the old commander still holds the role. That avoids a gap with no commander and avoids two people both thinking they are in charge.",
          },
        ],
        sources: [
          {
            label: "Google SRE book, Managing Incidents",
            url: "https://sre.google/sre-book/managing-incidents/",
            supports:
              "The three hazards of unmanaged incidents, the four roles, ops being the only group modifying the system, and the handover wording with acknowledgement.",
          },
          {
            label: "PagerDuty Incident Response, Different Roles for Incidents",
            url: "https://docs.pagerduty.com/ops-guides/incident-response-guide/different-roles",
            supports:
              "The incident commander is not a resolver and delegates all repair actions.",
          },
          {
            label: "Cal OES, The History of FIRESCOPE in California",
            url: "https://www.news.caloes.ca.gov/the-history-of-firescope-in-california",
            supports:
              "FIRESCOPE was formed after the deadly 1970 Southern California wildfires and the Incident Command System is a FIRESCOPE product.",
          },
          {
            label: "Google SRE workbook, Incident Response",
            url: "https://sre.google/workbook/incident-response/",
            supports:
              "The Google Home and GKE case studies and the four-hourly commander rotation at PagerDuty.",
          },
        ],
      },
      {
        id: "incident-mitigate-first",
        title: "Why finding the root cause first is the most expensive instinct in the room",
        level: "advanced",
        body: [
          "The SRE workbook states the priority without hedging: Google always aims to first stop the impact of an incident and then find the root cause, and responders must prioritise mitigation above all else because otherwise time to resolution suffers. The instinct runs the other way for a reason. Understanding feels like progress and mitigation feels like giving up on understanding. But diagnosis is open-ended while mitigation is bounded, and users experience the outage, not the investigation. A system that is back up is also easier to investigate, since the pressure, the load and the number of people watching have all dropped.",
          "Mitigations are generic on purpose. Roll back the release, fail over to another replica or region, shed load, disable the feature behind its flag. None of them requires knowing what is wrong, only that a lever was built in advance. The workbook's GKE CreateCluster case shows the alternative: an outage of more than six hours, caused by a corrupted external Docker image, in a situation where the team had no generic mitigation such as a rollback. The way this breaks in production is a lever that exists on paper and has never been pulled, so the first time anyone learns it does not work is during the outage.",
          "A recent change is the first hypothesis because it is the only event in a system's life that carries a timestamp, an author and a diff. PagerDuty's guide tells the commander to check for an obvious cause such as a recent deployment or a traffic spike before delegating deeper investigation. Reverting the change is a diagnostic as well as a mitigation. If service recovers, the hypothesis is confirmed and the damage has stopped in one action. If it does not, the change is eliminated at the cost of a rollback, which is far cheaper than reading code to prove a negative.",
          "Mitigation can destroy the evidence, and the honest answer is to decide that before acting rather than after. Oracle's troubleshooting guide for the JVM puts the logic plainly: collect data first, because restarting an application or system will move or delete files, and take several stack traces with jcmd Thread.print before restarting. The same applies to a rollback that removes the bad binary from the running fleet, or a failover that moves traffic off the one host still showing the fault.",
          "What to capture is a short, fixed list decided in advance: several thread dumps a few seconds apart, a flight recording or core file where the runtime offers one, a snapshot of the relevant logs and metrics, a copy of the bad configuration or input, and, where possible, pulling the affected host out of rotation rather than rebooting it. The capture belongs in a script that was written and tested before the incident, so it costs a minute or two rather than a debate.",
          "Both extremes fail. The team that restarts everything immediately recovers fast and learns nothing, so the same fault returns on the next quiet weekend. The team that holds an outage open to take a complete heap dump has put its own curiosity ahead of its users. The working rule is to capture only what is cheap and scripted, time-box it, and then act, accepting that some questions will have to be answered from what the capture missed.",
        ],
        why: "The expensive version of this mistake is invisible while it happens, because a team that is investigating looks busy. The cost shows up afterwards as an outage whose duration was set by curiosity rather than by the fault.",
        inPractice:
          "Cloudflare's published account of the 18 November 2025 outage lists the sequence in UTC. A database permissions change went out at 11:05, an automated test caught the problem at 11:31 and the incident call opened at 11:35, but the team first suspected a hyper-scale DDoS attack, and work on rolling the Bot Management file back to a last-known-good version only began at 13:37. Propagation of the bad file stopped at 14:24 and core traffic was largely normal by 14:30.",
        diagram: {
          caption: "The recent change is tested first, state is captured cheaply, and diagnosis waits",
          columns: [
            [{ id: "sym", label: "Symptom", sub: "users are failing", kind: "client" }],
            [
              { id: "chg", label: "Recent change?", sub: "first hypothesis", kind: "service" },
              { id: "cap", label: "Capture state", sub: "a minute, scripted", kind: "data" },
            ],
            [
              { id: "rev", label: "Revert or fail over", sub: "mitigation and test", kind: "service" },
              { id: "shed", label: "Shed or disable", sub: "cut load, kill feature", kind: "service" },
            ],
            [
              { id: "why", label: "Find the cause", sub: "afterwards, with evidence", kind: "queue" },
              { id: "live", label: "Debug live first", sub: "rejected, outage runs on", kind: "queue", alternative: true },
            ],
          ],
          edges: [
            { from: "sym", to: "chg", label: "what shipped?" },
            { from: "sym", to: "cap", label: "state is at risk" },
            { from: "chg", to: "rev", label: "undo it" },
            { from: "cap", to: "rev", label: "then act" },
            { from: "chg", to: "shed", label: "nothing to revert" },
            { from: "rev", to: "why", label: "service is up", async: true },
            { from: "sym", to: "live", label: "the tempting path" },
          ],
        },
        check: {
          prompt: "Why is reverting a recent change useful even if it does not fix the incident?",
          options: [
            "It forces every on-call engineer to review the revert diff",
            "It resets the monitoring baseline used by the alerting rules",
            "It proves the release process works under production load",
            "It rules the change out cheaply and narrows what remains",
          ],
          correctIndex: 3,
          explain:
            "A revert is a fast experiment. Recovery confirms the change as the cause and stops the damage, and no recovery eliminates it at far lower cost than reading code to prove a negative.",
        },
        checks: [
          {
            prompt: "What should a responder do before restarting a hung JVM?",
            options: [
              "Wait until the postmortem meeting to decide what to collect",
              "Take several stack traces so the hang can be examined later",
              "Delete the old log files so the restart begins from a clean state",
              "Open a separate incident for the evidence collection to begin",
          ],
            correctIndex: 1,
            explain:
              "Restarting moves or deletes files and clears memory state. A few thread dumps cost seconds and are often the only record of what the process was doing.",
          },
        ],
        sources: [
          {
            label: "Google SRE workbook, Incident Response",
            url: "https://sre.google/workbook/incident-response/",
            supports:
              "Stop the impact first then find the root cause, and the GKE CreateCluster outage of more than six hours without a generic mitigation such as rollback.",
          },
          {
            label: "PagerDuty Incident Response, During an Incident",
            url: "https://docs.pagerduty.com/ops-guides/incident-response-guide/during-an-incident",
            supports:
              "The commander checks for an obvious cause such as a recent deployment, and repair actions include rolling back a bad deployment.",
          },
          {
            label: "Oracle, Prepare Java for Troubleshooting",
            url: "https://docs.oracle.com/en/java/javase/21/troubleshoot/prepare-java-troubleshooting.html",
            supports:
              "Restarting moves or deletes files, so take several stack traces with jcmd Thread.print before restarting.",
          },
          {
            label: "Cloudflare, Cloudflare outage on November 18, 2025",
            url: "https://blog.cloudflare.com/18-november-2025-outage/",
            supports:
              "The UTC timeline from the 11:05 change to the 14:24 propagation stop, including the initial DDoS suspicion.",
          },
        ],
      },
      {
        id: "incident-comms",
        title: "What a status update has to say, and why it goes out when nothing has changed",
        level: "intermediate",
        body: [
          "A useful update has four parts: the impact in the user's terms, what is known, what is being done, and when the next update will arrive. Impact in the user's terms means that card payments are failing for some customers in Europe, not that the edge tier is returning elevated 5xx. What is known must include what is not yet known, labelled as such, because a guess stated as fact becomes a retraction an hour later. The way this breaks in production is the update written in the responders' own vocabulary, which is accurate and tells nobody whether to wait or to switch to a backup.",
          "The fourth part is the one that does the work. The SRE book gives the communications lead the job of issuing periodic updates, and the workbook notes that when an incident is not announced people assume nothing is being done. PagerDuty's guide puts executive updates at roughly every thirty minutes and leaves customer-facing timing to the commander, with the rule that if in doubt, post it out. A cadence held when there is nothing new, one line saying no change and next update in thirty minutes, is what stops the side channels. Without it a director messages the engineer who is fixing the problem, and that engineer stops fixing it to answer.",
          "Internal and external updates are different documents for different readers. Internal updates carry hypotheses, system names, requests for help and the current plan, and PagerDuty assigns them to a separate internal liaison. External updates state the impact, the workaround if there is one, and nothing speculative about cause. The credibility cost sits at the end: declaring all clear before it is true means a reopened incident, and customers who learn that fixed means hopefully stop reading the next update. The status stays open until the person who can verify recovery has done so, and the update says what was checked.",
        ],
        why: "Silence is read as inaction, and inaction produces escalations, and escalations are paid for in the attention of the people doing the repair. A one-line update is the cheapest incident work there is.",
        inPractice:
          "Cloudflare's account of the 18 November 2025 outage separates two moments: core traffic was largely flowing as normal by 14:30 UTC, and all systems were functioning as normal at 17:06. It also records that its status page, hosted off its own infrastructure, went down at the same time, which the post calls a coincidence and says reinforced the belief that an attack was under way.",
        check: {
          prompt: "Why send a status update that says there is no change since the last one?",
          options: [
            "It satisfies the audit rules written into most service contracts",
            "It buys responders time before they have to commit to a cause",
            "It keeps people from assuming that nothing is being done",
            "It lets the commander record a fresh timestamp for the timeline",
          ],
          correctIndex: 2,
          explain:
            "A held cadence removes the reason to ask. Without it, people open side channels to responders, which pulls those responders away from the repair.",
        },
        checks: [
          {
            prompt: "Which line belongs in an external update rather than an internal one?",
            options: [
              "Our leading theory is a bad deploy to the payments service",
              "Card payments are failing for some customers in Europe now",
              "We need two more engineers from the database team on the call",
              "The fleet in zone b is draining while the canary host recovers",
            ],
            correctIndex: 1,
            explain:
              "External readers need impact in their own terms. Hypotheses, system names and requests for help are internal material and invite retraction if they are wrong.",
          },
        ],
        sources: [
          {
            label: "Google SRE workbook, Incident Response",
            url: "https://sre.google/workbook/incident-response/",
            supports:
              "The communications lead gives periodic updates, and an unannounced incident leads people to assume nothing is being done.",
          },
          {
            label: "PagerDuty Incident Response, During an Incident",
            url: "https://docs.pagerduty.com/ops-guides/incident-response-guide/during-an-incident",
            supports:
              "Executive updates roughly every thirty minutes, customer updates at the commander's discretion, and the rule if in doubt, post it out.",
          },
          {
            label: "Cloudflare, Cloudflare outage on November 18, 2025",
            url: "https://blog.cloudflare.com/18-november-2025-outage/",
            supports:
              "Core traffic largely normal by 14:30, all systems normal at 17:06, and the status page going down coincidentally.",
          },
        ],
      },
      {
        id: "incident-postmortem",
        title: "Blameless as a mechanism: asking what made the action reasonable at the time",
        level: "advanced",
        body: [
          "Blameless is usually described as a kindness and works better described as a data-quality requirement. The SRE book says a postmortem must identify contributing causes without indicting any individual or team, and that it assumes everyone involved had good intentions. The mechanism follows from that. The people closest to an incident are the only source of what they knew, saw and believed when they acted, and they report that accurately only if reporting is safe. The question that replaces who did this is what made the action reasonable at the time, and the answer is almost always about information the person did not have.",
          "The SRE book frames the useful finding as the systematic reasons why an individual or team had incomplete or incorrect information. In practice the test is what happens to a sentence like the engineer ran the wrong command. A blameless reading asks why the wrong command was available, why it was accepted without confirmation, and why it could be pointed at production from an ordinary terminal. PagerDuty's guidance says to avoid human error as the explanation and to look for the factors around the person, such as missing safeguards or outdated documentation. The way this breaks in production is a document titled blameless that names a person in its third paragraph, after which the next person stays quiet.",
          "Counterfactual reasoning is the standard trap. Sentences such as the alert should have fired earlier or the engineer should have checked the dashboard describe a world that did not happen and a view the responder did not have. With hindsight the relevant signal looks obvious, because the author knows which of forty graphs mattered. PagerDuty's guidance says to avoid alternate-reality discussion in the timeline and to keep the actual problem separate from hypothetical fixes, so that each improvement can be judged on its own merits instead of arriving disguised as history.",
          "Timelines should be assembled from evidence, not memory. Memory compresses, reorders and tidies, and it adjusts the order of events so that decisions look more sensible than they were. The sources are deploy logs, alert history, chat transcripts, call recordings and status page posts, each with its own timestamp, and a disagreement between two of them is a finding rather than an inconvenience. PagerDuty says not to alter events or details to improve appearances, even internally. A timeline that includes the wrong hypothesis, with the time it was dropped, is more useful than one that begins at the right answer.",
          "There is usually no single root cause, and saying so is usually the correct finding. Cloudflare's account of the 18 November 2025 outage needs several things at once: a database permissions change, a query that began returning duplicate rows after it, a feature file that roughly doubled in size, a proxy limit of 200 features against about 60 in use, and software that panicked on an oversized file. Remove any one and the outage does not occur in that form. A single root cause is often an artefact of where the chain of whys was stopped, and the Verica Open Incident Database found only about 25 percent of reports explicitly identify one.",
          "Action items are where the document earns its cost. Each needs a named owner, a date and a place in the tracker where work is actually prioritised, not a paragraph in the document. The SRE book asks reviewers whether the action plan is appropriate and whether bug fixes are at the right priority, and PagerDuty asks whether items are well-scoped enough to finish. Improve monitoring is not an action item because nobody can ever finish it. Alert when checkout error rate exceeds a stated threshold for five minutes is one that can be closed.",
          "The follow-up that quietly never happens is the real failure of most postmortem programmes. The SRE book says an unreviewed postmortem might as well never have existed, and recommends regular review sessions, criteria defined before incidents occur, and an archive of past incidents. Its criteria include user-visible downtime beyond a threshold, any data loss, on-call intervention such as a rollback or traffic reroute, and a monitoring failure. At each review, the open items from earlier postmortems are read out. An item older than the review cycle is either done, rescheduled with a reason, or rejected explicitly.",
        ],
        why: "A postmortem that assigns blame produces silence at the next incident, and a postmortem without owned actions produces a second document about the same incident. Both cost far more than the hour spent writing the first one properly.",
        inPractice:
          "Cloudflare's 18 November 2025 postmortem is a usable model. It gives a timeline in UTC, including the wrong early hypothesis of a DDoS attack, names the interacting conditions rather than one cause, and describes the permissions change and the 200-feature limit without naming an individual.",
        diagram: {
          caption: "From records to a timeline to owned actions, with the question changed",
          columns: [
            [{ id: "evid", label: "Records", sub: "deploys, alerts, chat", kind: "data" }],
            [
              { id: "tl", label: "Timeline", sub: "times from records", kind: "service" },
              { id: "fac", label: "Several factors", sub: "no single root cause", kind: "service" },
            ],
            [
              { id: "q", label: "Why it made sense", sub: "what the person knew", kind: "service" },
              { id: "who", label: "Who did it?", sub: "rejected, hides reports", kind: "service", alternative: true },
            ],
            [{ id: "act", label: "Action items", sub: "owner, date, review", kind: "queue" }],
          ],
          edges: [
            { from: "evid", to: "tl", label: "never memory" },
            { from: "tl", to: "fac", label: "read the whole chain" },
            { from: "tl", to: "who", label: "the tempting path" },
            { from: "fac", to: "q", label: "ask of each" },
            { from: "q", to: "act", label: "fix the system", async: true },
          ],
        },
        check: {
          prompt: "What is the main hazard of writing 'the alert should have fired earlier'?",
          options: [
            "It commits the team to building a faster alerting pipeline",
            "It names an individual rather than the system around them",
            "It repeats information that already sits in the timeline",
            "It describes a world that did not happen and a view nobody had",
          ],
          correctIndex: 3,
          explain:
            "Counterfactuals use hindsight to make the signal look obvious. The useful question is what the responders could see and believe at the time.",
        },
        checks: [
          {
            prompt: "Why is 'improve monitoring' a weak postmortem action item?",
            options: [
              "Monitoring changes are never reviewed by anyone senior",
              "Nobody can finish it, so it never reaches a done state",
              "It assigns the work to the wrong team in most companies",
              "It cannot be tracked in a ticket system at all",
          ],
            correctIndex: 1,
            explain:
              "An action needs an owner, a date and a finishing condition. A specific alert on a stated threshold can be closed and verified, while a direction cannot.",
          },
          {
            prompt: "Why is a timeline built from records better than one from memory?",
            options: [
              "Records are always complete and never contradict each other",
              "Responders refuse to discuss events while the incident is open",
              "Memory tends to reorder events so choices look more sensible",
              "Memory is excluded from evidence under most company policies",
          ],
            correctIndex: 2,
            explain:
              "Recall compresses and tidies. Timestamps from deploys, alerts and chat are independent, and a disagreement between them is itself something to investigate.",
          },
        ],
        sources: [
          {
            label: "Google SRE book, Postmortem Culture",
            url: "https://sre.google/sre-book/postmortem-culture/",
            supports:
              "Blameless focus on contributing causes, systematic reasons for incomplete information, postmortem triggers, review sessions, and that an unreviewed postmortem might as well never have existed.",
          },
          {
            label: "PagerDuty Incident Response, Effective Postmortems",
            url: "https://docs.pagerduty.com/ops-guides/incident-response-guide/effective-postmortems",
            supports:
              "Avoid human error as the explanation, keep the timeline accurate, avoid alternate-reality discussion, and expect several contributing factors.",
          },
          {
            label: "Cloudflare, Cloudflare outage on November 18, 2025",
            url: "https://blog.cloudflare.com/18-november-2025-outage/",
            supports:
              "The permissions change, duplicate rows, doubled feature file, 200-feature limit with about 60 in use, and the UTC timeline.",
          },
          {
            label: "InfoQ, Analysing incident data from the VOID",
            url: "https://www.infoq.com/articles/analyzing-incident-data",
            supports:
              "Only about 25 percent of reports in the Verica Open Incident Database use a root cause analysis or explicitly identify a root cause.",
          },
        ],
      },
      {
        id: "incident-measures",
        title: "Measuring the response without teaching people to hide incidents",
        level: "intermediate",
        body: [
          "Two intervals describe a response far better than total outage length: time to detect and time to mitigate. Detection is the gap between users being affected and a human knowing, and it measures monitoring. Mitigation is the gap between knowing and impact stopping, and it measures response and the levers available. Cloudflare's account of 18 November 2025 shows why they differ: impact began at 11:28 UTC and an automated test caught it at 11:31, so detection was fast, while mitigation took until propagation stopped at 14:24. Measuring to mitigation rather than to full resolution matters, because users stop suffering at the first and the second can run on for hours.",
          "Mean time to recovery over a mixed population of incidents is a number with no useful meaning. The Verica Open Incident Database analysis found incident durations are positively skewed, with most values clustered on the left and a long right tail, and that the mean is not a good representation of such data. A month containing forty five-minute rollbacks and one nine-hour data repair has a mean that describes none of them, and a single long incident moves it more than every improvement the team made. Google's Incident Metrics in SRE report uses a Monte Carlo simulation to argue that these statistics are poorly suited to decision making or trend analysis.",
          "Severity definitions must be written before they are needed, because the middle of an incident is the worst moment to argue over them. PagerDuty's published scale runs from SEV-1, a critical issue that warrants public notification and liaison with executive teams, down to SEV-5 for cosmetic issues, and defines each by customer impact rather than by cause. It adds that when unsure, treat the incident as the higher level and review it in the postmortem. Defining by impact matters because cause is unknown early, and a scale that depends on it turns every declaration into a debate.",
          "The perverse incentive is counting incidents. A target for fewer incidents is met by declaring fewer: a degradation gets called a blip, an outage is fixed quietly without a record, and a severity is chosen to stay under a threshold. The way this breaks in production is that the dashboard improves while reliability does not, and the missing data is exactly the near misses a postmortem would have used. The workbook's advice is the opposite, to declare incidents early and often, since managed incidents are resolved faster. Count reports of near misses and the share of action items completed instead, and treat a rise in declared incidents after clearer criteria as a result, not a regression.",
        ],
        why: "Every metric that people are rewarded for lowering teaches them to lower it by the cheapest route, which is rarely the one intended. The measures worth keeping are those whose cheapest improvement is a real one.",
        check: {
          prompt: "Why does a mean time to recovery across all incidents mislead?",
          options: [
            "Recovery time cannot be measured for incidents that are minor",
            "Durations are skewed, so the mean describes few real incidents",
            "The mean ignores incidents that were detected by customers",
            "Every incident has the same cause, so averages add no detail",
          ],
          correctIndex: 1,
          explain:
            "Most incidents are short and a few are very long. A mean over that mix is dominated by the tail, so a single bad incident hides real improvement elsewhere.",
        },
        checks: [
          {
            prompt: "What goes wrong when a team is rewarded for a lower incident count?",
            options: [
              "Responders spend longer mitigating so the count stays level",
              "Severity levels are rewritten each time an incident closes",
              "Postmortems become longer and are published less often",
              "People declare fewer incidents, so the near misses are lost",
          ],
            correctIndex: 3,
            explain:
              "The count falls through under-declaration, not through better reliability, and the unrecorded events are the ones that would have taught the team something.",
          },
        ],
        sources: [
          {
            label: "InfoQ, Analysing incident data from the VOID",
            url: "https://www.infoq.com/articles/analyzing-incident-data",
            supports:
              "Incident durations are positively skewed and the mean is not a good representation of such data.",
          },
          {
            label: "Google SRE, Incident Metrics in SRE",
            url: "https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/",
            supports:
              "MTTR and similar statistics are poorly suited to decision making or trend analysis, shown with a Monte Carlo simulation.",
          },
          {
            label: "PagerDuty Incident Response, Severity Levels",
            url: "https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels",
            supports:
              "The SEV-1 to SEV-5 definitions by customer impact and the rule to treat an uncertain incident as the higher level.",
          },
          {
            label: "Cloudflare, Cloudflare outage on November 18, 2025",
            url: "https://blog.cloudflare.com/18-november-2025-outage/",
            supports:
              "Impact beginning at 11:28 UTC, detection by an automated test at 11:31, and propagation stopping at 14:24.",
          },
          {
            label: "Google SRE workbook, Incident Response",
            url: "https://sre.google/workbook/incident-response/",
            supports:
              "Declare incidents early and often, because managed incidents are resolved faster.",
          },
        ],
      },
    ],
  },
  {
    id: "oncall",
    title: "On-call that people can sustain",
    summary:
      "How a rotation is sized, what a page must justify, what a runbook has to contain and how toil is capped, treating on-call as a capacity problem with people in it and not as a rota to fill.",
    track: "practice",
    topics: [
      {
        id: "oncall-load",
        title: "Why on-call is a capacity problem, not a rota",
        level: "intermediate",
        body: [
          "A rotation is a queue with a human as the server, and the arithmetic of the queue is what decides whether it can be sustained. The interval between your shifts is the rotation size multiplied by the shift length. On a one-week shift, eight people means one week in eight, and three people means one week in three, which is a month in which a third of the evenings belong to a pager. Google's SRE book sets minimums for this: eight engineers for a single-site team, and six at each site when the team is split across two.",
          "The same chapter gives a number for how much one shift can absorb. It treats the maximum as two incidents per twelve-hour on-call shift, working from the observation that handling an incident, including the follow-up work, takes on average about six hours. It also caps the share of an engineer's time spent on call at 25 per cent, inside an overall limit of 50 per cent on operational work. These are one organisation's published figures, not laws, but they are the only ones in the open literature that come with their reasoning attached.",
          "The reasoning about quality is the part worth taking seriously. The book argues that a stressful page releases hormones that can impair cognitive function and cause suboptimal decision making, and that quick reactions are rooted in habit, so a habitual response is an unconsidered one and can be disastrous. A rotation that pages twice a night does not simply produce a tired person. It produces someone running commands from memory at four in the morning on a system that is already misbehaving.",
          "The damage then carries into the following week, which is the cost nobody puts on the dashboard. The person who was woken twice spends the next days recovering, so the planned work slips, the follow-up actions from the incidents go undone, and the next incident arrives with the same cause still in place. The way this breaks in production is a spiral: load degrades the engineering that would have reduced the load, and the people with the most context, who are paged most, are the first to leave.",
          "Compensation and time back are the explicit acknowledgement that the work is a cost. The book says out-of-hours support needs adequate compensation, and describes time off in lieu or cash, capped at some proportion of salary. It does not prescribe a rate, and neither does this card. What matters is that the policy exists, is applied without the engineer having to ask, and that time off is actually taken, because an accrued balance nobody can spend is a liability that looks like a benefit.",
        ],
        why: "Rotation size, pages per shift and recovery time are three inputs to one system, and a team that tunes only the first will staff a rota that works on paper. Treating the load as a measured quantity is what turns a vague sense of being tired into a number that can be argued with in a planning meeting.",
        inPractice:
          "A 2026 vendor survey of 1,039 SRE, DevOps and IT operations professionals, published by NeuBird AI, reported that nearly 40 per cent of organisations say more than a quarter of their on-call engineers show burnout symptoms tied to incident management. It is a vendor report with a leadership-weighted sample, so read it as a signal about direction and not as a measurement.",
        diagram: {
          caption: "Rotation size and pages per shift both decide the quality of the response",
          columns: [
            [
              { id: "single", label: "Eight, one site", sub: "single-site minimum", kind: "client" },
              { id: "dual", label: "Six per site", sub: "two-site minimum", kind: "client" },
            ],
            [{ id: "gap", label: "Gap between shifts", sub: "one week in n", kind: "service" }],
            [{ id: "load", label: "Pages per shift", sub: "two incidents per 12 hours", kind: "data" }],
            [
              { id: "calm", label: "Considered response", sub: "slow, checked, recoverable", kind: "edge" },
              { id: "habit", label: "Habitual response", sub: "fast, unconsidered, risky", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "single", to: "gap", label: "sets interval" },
            { from: "dual", to: "gap" },
            { from: "gap", to: "load", label: "recovery time" },
            { from: "load", to: "calm", label: "within limit" },
            { from: "load", to: "habit", label: "over limit" },
          ],
        },
        check: {
          prompt: "What does the SRE book give as the incident limit for one twelve-hour shift?",
          options: [
            "Two incidents, because one takes about six hours to handle",
            "Four incidents, because most resolve inside an hour of paging",
            "One incident, because anything more needs a second engineer",
            "Six incidents, because the rota is sized for eight engineers",
          ],
          correctIndex: 0,
          explain:
            "The book states a maximum of two incidents per twelve-hour shift, working from an average of roughly six hours per incident including the follow-up work.",
        },
        checks: [
          {
            prompt: "On a one-week shift, how does rotation size set the interval between shifts?",
            options: [
              "Each engineer is on call one week in every n engineers",
              "Each engineer is on call for n days in every single week",
              "The interval is fixed by the number of incidents per week",
              "The interval depends only on the length of the longest shift",
            ],
            correctIndex: 0,
            explain:
              "With n people taking one-week shifts in turn, each person carries the pager one week in n, so a rotation of three means a third of all weeks.",
          },
        ],
        sources: [
          {
            label: "Google SRE Book, Being On-Call",
            url: "https://sre.google/sre-book/being-on-call/",
            supports:
              "Eight engineers minimum for a single site, six per site for two sites, two incidents per twelve-hour shift, the 25 per cent on-call cap, the cognitive effects of stress, and time off or capped cash compensation.",
          },
          {
            label: "Carrier Management, report on the 2026 State of Production Reliability and AI Adoption survey",
            url: "https://www.carriermanagement.com/news/2026/04/08/286535.htm",
            supports:
              "The NeuBird AI survey of 1,039 professionals and the figure that nearly 40 per cent of organisations report burnout symptoms in over a quarter of on-call engineers.",
          },
        ],
      },
      {
        id: "alert-quality",
        title: "What makes an alert worth the interruption",
        level: "advanced",
        body: [
          "An alert is a request for a human to do something now, and the test of a good one is whether a particular person can name that action. If the honest answer is to look at it and see, the condition belongs somewhere that does not wake anyone. The way this breaks in production is not noise as such but conditioning: each page that needed no action teaches the recipient that the next page probably needs none either, and the first real one is processed at the speed of the false ones.",
          "The SRE Workbook gives two numbers for judging an alerting system. Precision is the proportion of events detected that were significant, so it is 100 per cent when every alert corresponds to a significant event. Recall is the proportion of significant events that were detected, so it is 100 per cent when every significant event produces an alert. They fail in opposite directions. Low precision fires on events that do not threaten anything, and low recall stays silent during an outage.",
          "The two pull against each other, which is why neither can be maximised alone. Make a rule more sensitive and recall rises while precision falls. Make it stricter and the reverse happens. The useful observation is that the costs are not symmetric in practice: a missed event is visible once, in a postmortem, while a stream of false positives is paid daily and invisibly. Teams therefore drift towards high recall and low precision, and the reviewer's job is to push back on purpose.",
          "Symptom-based rules and cause-based rules sit at different points on that curve. A symptom is what a user would notice, such as failed requests or slow responses, so a symptom alert has high precision by construction: if it fires, someone is already affected. A cause rule watches a disk, a queue or a restart count, and it fires whether or not any user is affected. The SRE book is blunt about the extreme case: being alerted for single-machine failures is unacceptable because such data is too noisy to be actionable.",
          "Causes still matter, but as diagnostics rather than as pages. The failing disk is the thing you look at after the symptom alert has fired, and it belongs on a dashboard next to it. A cause is worth a page only when it predicts a symptom with enough lead time to be the only chance of preventing it, and that is rarer than the number of such rules in most configurations would suggest.",
          "Deleting an alert is the discipline that holds all of this together, and it is the one most teams skip because deleting feels like removing safety. The condition that matters but can wait is a ticket. The Workbook draws the line on time: if an issue will exhaust the budget within hours or a few days, an active notification is appropriate, and otherwise a ticket addressed the next working day is more appropriate. Review each page after the shift, record whether it needed action, and delete or demote what did not.",
        ],
        why: "The scarce resource is the attention of whoever is carrying the pager, and an alert spends it whether or not it was useful. Precision is the figure that measures how much of that attention was wasted, which makes it the number a rotation's health depends on.",
        inPractice:
          "The 2026 NeuBird AI survey of 1,039 practitioners reported that 57 per cent of on-call teams said fewer than 30 per cent of their alerts were actionable, and that 83 per cent ignore or dismiss alerts at least occasionally. It is a vendor survey, but the behaviour it describes is the one the precision definition predicts.",
        diagram: {
          caption: "Each condition is routed by what a human must do about it",
          columns: [
            [{ id: "cond", label: "Condition seen", sub: "something is off", kind: "data" }],
            [{ id: "test", label: "Can someone act now", sub: "and name the action", kind: "service" }],
            [
              { id: "page", label: "Page", sub: "user harm, act now", kind: "edge" },
              { id: "ticket", label: "Ticket", sub: "matters, next working day", kind: "queue" },
              { id: "drop", label: "Delete it", sub: "no action, no owner", kind: "external", alternative: true },
            ],
          ],
          edges: [
            { from: "cond", to: "test" },
            { from: "test", to: "page", label: "yes, now" },
            { from: "test", to: "ticket", label: "yes, later" },
            { from: "test", to: "drop", label: "no" },
          ],
        },
        check: {
          prompt: "Which failure does a page that fires on events that are not significant show?",
          options: [
            "Low precision, because many alerts do not match real events",
            "Low recall, because many significant events produce no alert",
            "Long reset time, because the alert keeps firing after a fix",
            "Slow detection, because the notification arrives too late",
          ],
          correctIndex: 0,
          explain:
            "Precision is the proportion of events detected that were significant, so alerts firing on insignificant events are by definition low precision.",
        },
        checks: [
          {
            prompt: "Where does a condition that matters but can safely wait belong?",
            options: [
              "In a ticket queue, addressed on the next working day",
              "In a page with a lower urgency flag that rings quietly",
              "In a weekly email read out at the next planning meeting",
              "In a page routed to the secondary on-call after midnight",
            ],
            correctIndex: 0,
            explain:
              "The Workbook says a ticket addressed the next working day is more appropriate when the issue will not exhaust the budget within hours or a few days.",
          },
        ],
        sources: [
          {
            label: "Google SRE Workbook, Alerting on SLOs",
            url: "https://sre.google/workbook/alerting-on-slos/",
            supports:
              "The definitions of precision and recall, the examples of each failure, and the guidance that slower issues get a ticket addressed the next working day.",
          },
          {
            label: "Google SRE Book, Practical Alerting",
            url: "https://sre.google/sre-book/practical-alerting/",
            supports:
              "That being alerted for single-machine failures is unacceptable because the data is too noisy to be actionable, and that important but subcritical alerts go to ticket queues.",
          },
          {
            label: "Carrier Management, report on the 2026 State of Production Reliability and AI Adoption survey",
            url: "https://www.carriermanagement.com/news/2026/04/08/286535.htm",
            supports:
              "The figures that 57 per cent of on-call teams report fewer than 30 per cent of alerts as actionable and that 83 per cent ignore or dismiss alerts at least occasionally.",
          },
        ],
      },
      {
        id: "runbooks",
        title: "Writing for the reader who has no context at 3am",
        level: "intermediate",
        body: [
          "The reader of a runbook is the least qualified person who will ever hold the pager: woken from sleep, new to this service or years away from it, reading on a phone, with a customer-facing system in front of them and no one to ask. Most documentation is written by an expert for another expert, which is exactly the wrong audience. That rules out background essays, architecture history, and any sentence that begins with the assumption that the reader knows how the thing works.",
          "What belongs in it is short and ordered. First, how to confirm the symptom, meaning the one dashboard or query that says whether the problem is real and how bad, so the responder does not act on a false alarm. Second, the safe mitigations in the order to try them, each with the exact command and the expected result, starting with the one that is cheapest and easiest to reverse. Third, what not to do, which is the section people leave out and the one that prevents the second outage. Fourth, who to escalate to, by role and with a way to reach them.",
          "A runbook that is never exercised is fiction. Commands drift out of date as flags are renamed, dashboards are moved and permissions change, and nothing tells the author, because the page is only read during the incident it was meant to help. The way this breaks in production is a mitigation step that fails on the one night it is needed, with the responder discovering the problem while the error rate is climbing. The remedy is to run it: walk a new on-call engineer through it in daytime, or perform the steps in a game day.",
          "Linking it from the alert is the whole point, because a runbook that must be found is a runbook that will not be found. The page itself should carry the link, so the path from the notification to the first step is one tap. This also keeps the alerting honest. An alert whose author cannot write the confirming step and the first mitigation has not yet been shown to be actionable, and writing the runbook is the cheapest way to find that out before it reaches a rotation.",
        ],
        why: "Time to mitigate is dominated by the time the responder spends working out what to do, not by the time spent doing it. A runbook that removes that decision turns a bad night into a short one, and it is also what lets a rotation include people who did not build the service.",
        check: {
          prompt: "What is the main risk of a runbook that has never been exercised?",
          options: [
            "Steps that no longer work are found out during a live incident",
            "Responders start trusting the monitoring dashboards too much",
            "The runbook grows too long for a responder to read in full",
            "Authors stop updating the alert rules that point towards it",
          ],
          correctIndex: 0,
          explain:
            "Commands, flags and dashboards drift with nothing to reveal it, so the failure is discovered at the worst time, by the person least able to improvise.",
        },
        checks: [
          {
            prompt: "Which section of a runbook is most often missing and prevents a second outage?",
            options: [
              "What not to do, listing actions that make things worse",
              "The architecture overview that explains each component",
              "The history of past incidents with the same symptom",
              "The list of dashboards owned by the whole organisation",
            ],
            correctIndex: 0,
            explain:
              "A responder under pressure reaches for plausible actions, and a short list of ones that are known to make the problem worse is what stops them.",
          },
        ],
      },
      {
        id: "toil-budget",
        title: "Toil has a definition, and a budget with teeth",
        level: "advanced",
        body: [
          "The word toil gets used for any work someone dislikes, which makes it useless as a measure. The SRE book defines it as work tied to running a production service that tends to be manual, repetitive, automatable and tactical, devoid of enduring value, and scaling linearly as the service grows. Each term excludes something. Manual excludes work a machine already does. Repetitive excludes the first time you meet a problem. Automatable excludes work that needs judgement.",
          "Tactical means interrupt-driven and reactive rather than planned. No enduring value means the service is in the same state after the task as before it, so a deploy that leaves nothing better is toil while a design review that removes a failure mode is not. Scaling linearly is the term that explains why it matters: if the work grows in proportion to traffic, users or instances, the team's load grows with the product, and headcount has to follow.",
          "Not every unpleasant task qualifies, and the definition is useful for that reason. Overhead such as meetings and travel is not toil. Neither is a postmortem or a one-off migration, because each is novel, leaves something behind or both. A poorly designed service that pages several times a day does produce toil, since the judgement applied to each alert is repeated work until the service is redesigned. Sorting work against all six terms is how a team stops arguing about adjectives.",
          "The book sets the cap at 50 per cent: operational work, toil included, should stay below half of each engineer's time. The stated reason is that toil tends to expand if left unchecked and can quickly fill 100 per cent of everyone's time. It also reports quarterly surveys that put the average at about a third, so the cap is a ceiling and not a target. The remainder is where engineering that reduces the load actually gets done.",
          "Making the cap structural means it changes what happens, rather than being a number on a slide. An aspiration loses to every urgent request, because each individual request is reasonable and the sum is the problem. A budget works only if exceeding it has a consequence agreed in advance, such as new feature work pausing, headcount being added or a service being handed back. The cap is a decision about who bears the cost, made before the pressure arrives.",
          "There is a trap in the remedy. Automating toil replaces a person with a system, and the system has to be built, deployed, monitored, upgraded and woken for when it breaks. The way this breaks in production is a script that did one task weekly by hand becoming a platform with its own on-call, its own failure modes and a single owner who has since moved teams. The toil has not gone, it has changed from visible repetition to opaque maintenance.",
          "The test before automating is therefore whether the result will cost less to operate than the work it removes, and whether the work can instead be designed away. Removing the cause, by fixing the service or deleting the manual step, beats automating the symptom. Where automation is right, treat it as a production service from the start, with an owner, a dashboard and a runbook, and count the time spent running it in the same budget.",
        ],
        why: "Toil is the cost that compounds quietly. Each task is small, the total is invisible until engineering time has been consumed, and the people best placed to fix the cause are the ones too busy repeating the symptom.",
        inPractice:
          "The SRE book notes that too much toil leads to burnout, boredom and discontent, and that quarterly surveys of its own SREs put average toil at about 33 per cent against the 50 per cent ceiling. Tracking it needs no special tooling: tag each ticket or interrupt as toil or not for a few weeks, and the proportion falls out.",
        diagram: {
          caption: "Automation moves toil rather than removing it unless the cause is designed away",
          columns: [
            [{ id: "toil", label: "Manual task", sub: "repeats, grows with load", kind: "client" }],
            [
              { id: "script", label: "Automate it", sub: "script or controller", kind: "service" },
              { id: "design", label: "Design it away", sub: "fix the cause itself", kind: "service" },
            ],
            [
              { id: "ops", label: "New system to run", sub: "needs owner and pager", kind: "external", alternative: true },
              { id: "gone", label: "Work disappears", sub: "nothing left to operate", kind: "data" },
            ],
          ],
          edges: [
            { from: "toil", to: "script", label: "common choice" },
            { from: "toil", to: "design", label: "better choice" },
            { from: "script", to: "ops", label: "maintenance" },
            { from: "design", to: "gone" },
          ],
        },
        check: {
          prompt: "Which of these is toil under the SRE book's definition of the word?",
          options: [
            "Restarting a stuck worker by hand every time it hangs",
            "Writing a postmortem after a one-off regional outage",
            "Attending the weekly planning meeting for the service",
            "Migrating a database to a new version, once and carefully",
          ],
          correctIndex: 0,
          explain:
            "Hand-restarting is manual, repetitive, automatable and leaves the service unchanged, whereas the others are overhead or one-off work that leaves something behind.",
        },
        checks: [
          {
            prompt: "Why is a toil cap a structural decision rather than an aspiration?",
            options: [
              "Crossing it triggers an agreed consequence set in advance",
              "It is enforced by tooling that blocks every new ticket",
              "It is set separately by each engineer for their own week",
              "It is reviewed once a year when headcount is planned",
            ],
            correctIndex: 0,
            explain:
              "Without a pre-agreed consequence the cap loses to each individually reasonable urgent request, so the structure is what makes it bind.",
          },
        ],
        sources: [
          {
            label: "Google SRE Book, Eliminating Toil",
            url: "https://sre.google/sre-book/eliminating-toil/",
            supports:
              "The six-part definition of toil, the 50 per cent ceiling, the reason that toil expands to fill all time, and the roughly 33 per cent survey average.",
          },
        ],
      },
    ],
  },
];
