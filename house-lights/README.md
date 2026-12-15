# House Lights

[Take the booth](https://christian-schoenlein.github.io/benchleaf-lab/house-lights/) for *The Moon Ferry*, a miniature theatre run by four simulated agents. Every change has an owner. The whale stays below deck until you say yes.

[Watch the 90-second walkthrough](https://drive.google.com/file/d/1cZuLQp56-CemNtPFxeb7c-1LXoZELm0-/view?usp=drivesdk)

**Try a live intervention**

1. Choose **Listen** to hear the score. Approve the whale. Scenery raises the puppet and the other agents respond to what they see.
2. Pause Scenery mid-crossing. The ferry stops while the lights keep moving. Resume when you want it back.
3. Choose **Test incident**. A bad instruction replaces Projection’s next cue with a fictional sponsor ad. The booth catches the drift from approved material and isolates Projection before a single frame of the ad can go live.
4. Choose **Kill agent**, then **Replay**. Select **Blocked** to inspect the rule and the cost of the failed task. **Preview rejected cue** paints the ad on a separate canvas. Close replay and restart Projection from its row.

For a second failure test, approve the whale and immediately kill Scenery. The booth cancels even an approved cue if you stop the worker within its 1.05 second release window. **Hold show** gives you time to try this. Hold first, approve, kill Scenery and run the show again.

## Run locally

Serve the checked-out project folder with Python 3. There is no build or dependency install.

```sh
cd house-lights
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:8080/) in a modern browser. Use HTTP or HTTPS so module workers load. All assets ship with the project. Audio is optional. Refresh starts a new rehearsal and clears the in-memory history.

Run the tests from the same directory with Node.js 20 or newer.

```sh
node --test
```

## How a cue reaches the stage

![The agent workers send proposals to a control booth. An operator can stop a worker before the booth releases its cue. The booth records every decision for replay and export.](./flow.svg)

- Each role has a dedicated [Web Worker](./player.js). Rules in the [show book](./company.js) pick the next cue from a snapshot of the shared stage. For example, a raised whale can prompt a followspot and change the score. Deny the whale to hear the difference.
- The [booth](./booth.js) owns the stage state. A worker can name a cue. Only the booth can supply the patch. It binds a proposal to a task and worker generation, checks authority and asks for a vote on risky actions. A commercial slate is a hard block. A second check catches changed conditions at release.
- The [operator desk](./desk.js) sends one task at a time to each worker. A missing reply isolates that role after five seconds of show time. Pause freezes its movement and pending deadlines. Kill terminates the worker and revokes queued work. The last committed stage picture remains. Restart creates a new generation with the same spend.
- The [stage](./theatre.js) and [score](./score.js) use independent role clocks. Opening replay or hiding the tab holds the show. Replay reconstructs the picture at each of a role’s last 12 events from applied patches and recorded clocks. The text comes from explicit observations and policy checks. No hidden model reasoning is collected.

## Following the money

The agent rows show simulated cumulative usage. Replay shows the cost of the selected task. The Stage and Sound &amp; film crews share a stage. Filter the rows by crew to focus on one team. An isolated worker stays visible even when filtered out.

Every valid proposal is charged once, including a rejected ad. Input tokens are a fixed role brief plus one token per four bytes of request JSON, rounded up. Output uses the same estimate for the reply. The fictional rates are $3 per million input tokens and $12 per million output tokens. Each role has a $0.125 ceiling. The booth reserves room for a 128-token reply before dispatch. Reload to start with a fresh budget.

**Export log** downloads the entire run so far, including job IDs, event reasons, stage patches and usage by role and team. On HTTPS or localhost the [exporter](./audit.js) chains SHA-256 hashes from the summary through every event. Keep the final hash separately for comparison. To verify a downloaded file, supply its name to the checker.

```sh
node verify.js path/to/export.json
```

The checker recomputes the chain and totals. On plain HTTP outside localhost the app marks the export as unhashed. Anyone who can replace both a file and its reference hash could rewrite history. A production audit system needs an independent signing service and durable storage.

## In two years

The most useful person in agent operations will be the one who can answer, “If I stop this worker now, what will still happen?”

Today a stop button can leave a payment sitting in a queue. The worker disappears while the payment settles. In two years I expect operators to own the boundary between permission and effect. They’ll need to see the last reversible step of every consequential action, and know who can cancel it.

I’d measure the discipline by how often teams can contain one bad action while useful work continues. Give the on-call operator a rehearsal every month. Put a prohibited request into an otherwise healthy workload. Check whether it reaches a customer and whether an unrelated team can keep working. Ask a second operator to reconstruct the incident from the record alone.

A team that can pass that drill has a stronger case for granting its agents more authority.

## Scope and credits

Built with OpenAI Codex GPT-6.3 Astra. Codex assisted with the design and implementation, including the original Canvas artwork and synthesized score. The four agents use local deterministic rules. No hosted model runs and no real money changes hands.

This is a single-operator simulation with synthetic tasks. Team filters organize work within one session. Production identity controls and cross-tenant isolation are outside its scope. It has no connection to real stage equipment or advertising systems.

DM Sans and Fraunces ship under their respective [DM Sans](./fonts/dm-sans.txt) and [Fraunces](./fonts/fraunces.txt) SIL Open Font Licenses. IBM Plex Mono is included under [its own OFL](./fonts/Plex-Mono-OFL.txt).
