# Tide Turn

[Dispatch the mailboats](https://christian-schoenlein.github.io/benchleaf-lab/tide-turn/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1rhQ3W_iTxAO2Sub9zNRkze-p7lzJLOcn/view?usp=drivesdk)

Two boats leave Anchor Bay with the same bag of mail. Both skippers hear exactly the same harbour reports. Only the orange boat can change the order of its stops. Can it collect the rest of the mail and make the 08:52 train?

![A closure in Short Cut sends the orange boat around Hook buoy](art/dispatch.jpg)

## Try a crossing

- **Play demo** closes Short Cut. The fixed boat must wait until 08:45. The dispatcher takes the north channel and gets in at 08:47, thirty minutes ahead of the fixed route.
- **Delay one mailbag** shifts the Gull Point collection to 08:36. The orange boat goes south first and arrives at 08:49. The original order gets in at 08:58.
- **Custom** lets you change a channel or report a later collection at any point in the trip. Try an unconfirmed report, then confirm it. Expand a dispatch log entry to see the cost of keeping a plan.
- **Send a wrong report** tests a case where adaptation loses. The harbour desk corrects the name of the closed channel after the boat has committed to the detour. The fixed boat can catch the train. The dispatcher must account for the occupied channel and ask for a later connection.

Skip advances to the next event. At the end, replay repeats the reports and earlier approvals from the saved trip. Reset returns to the first pickup. Everything runs in a single tab. The browser stores a short local list of events. Save log exports those events, both boat states and the remaining timetables.

## Run locally

Requires a modern browser. No install or account. In this directory, serve the files with Python 3.

```bash
python3 -m http.server 8210 --bind 127.0.0.1
```

Open [the local chart](http://127.0.0.1:8210/). Use Node.js 22 or newer for the independent checks.

```bash
node --test test/*.test.mjs
```

The tests include an exhaustive time-expanded reference for 600 different timetables. Another 100 runs interrupt voyages with new information, then replay each event stream and compare the resulting state.

## Inside the dispatcher

```mermaid
flowchart LR
  A[Mail still owed + target train] --> B[Shortest remaining voyage]
  B --> C[Commit one crossing or pickup]
  C --> D[Berth + cargo + time]
  D --> C
  E[New harbour or post office report] --> F{Current and confirmed?}
  F -- No --> G[Log reason and keep course]
  F -- Yes --> H[Apply to both boats]
  H --> I[Compare old plan with a new search]
  D --> I
  I -- Better and on time --> B
  I -- Same or tied --> C
  I -- Missed connection --> J[Hold at next berth]
  J -- Dispatcher accepts later train --> B
  I --> K[Decision record]
```

The planner in [voyage.mjs](voyage.mjs) performs a time-dependent shortest path search. A node is a pair of location and cargo bitmask. Sailing and loading are separate actions. At a closed channel, leaving at the first possible moment dominates a later departure. The same holds for taking on a bag. This makes earliest arrival at a given node sufficient. There are at most 32 reachable states after the first pickup. Ties keep the current order.

The engine solves once at the start. Movement consumes the committed queue. Only a fresh, accepted observation triggers a new search. The new start state includes any crossing already in progress, all loaded bags and the time at which the boat can next turn. The blue counterfactual keeps its original queue and observes identical waits. Reports with an older timestamp or an equal revision are ignored. A correction can carry a higher revision in the same simulated minute.

[deck.mjs](deck.mjs) records events, drives the controls and handles the decision log. [chart.mjs](chart.mjs) interpolates movement over the illustrated chart. Playback speed has no influence on route choice.

## Failure boundary

In the correction scenario the wrong turn costs thirteen minutes against the fixed route. The engine cannot undo elapsed time. It preserves the bag, completes the crossing to Hook buoy and pauses the simulation at 08:18. A dispatcher can approve the 09:20 train. If both connections are out of reach, the approval is unavailable. A fresh report that makes the original train possible can lift the hold.

All events are simulated. Source labels are trusted inputs in this exercise. Weather, collision avoidance and actual radio communication are outside its scope. A closure affects new departures only. The chart and times are fictional. This is a planning experiment, unsuitable for navigation.

## Two years from now

The hardest part of a production agent will be changing a decision after part of it has already been carried out. A route planner can throw away a route. A dispatch service must remember the boat is halfway across the channel.

I expect each consequential action to come with a small receipt recording what became irreversible and the next place a change is possible. New observations will invalidate specific assumptions on those receipts. That gives the planner a much smaller problem than reconstructing an entire job from a transcript.

The test I would put on a release dashboard is minutes lost to unnecessary changes. Run the prior plan alongside the live one, on the same incoming evidence. If a team records only successful recoveries, it can end up rewarding an agent for making more mistakes and then fixing them. Keeping the losing case visible is how a dispatcher learns when to wait.

## Credits

An original Benchleaf experiment built and tested with OpenAI Codex (GPT-6.3 Astra), including the vector chart artwork. The live planner is deterministic and uses no model service. The walkthrough records this app, with an original synthesized score and a stock synthetic narrator from Gemini TTS. DM Sans and Fraunces are distributed under their [respective](art/dm-sans.txt) [font licences](art/fraunces.txt).
