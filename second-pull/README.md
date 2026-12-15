# Second Pull

[Open the live demo](https://christian-schoenlein.github.io/benchleaf-lab/second-pull/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1NMuRyXiaG-13eLXIsJMVBWDy-NOuen3f/view?usp=drivesdk)

Run a small letterpress shop for five days. A short deadline can look lucrative until it costs you a regular client.

Choose **Run week**. Four rule-based agents work from one job book. You get the final say on rush orders. The shop opens on Monday at 09:00 with its first batch already drying.

## Try it locally

From a clean clone, open a terminal in this directory and serve the files with Python 3.

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the shop](http://127.0.0.1:8000/) in a current browser. There is no build or dependency installation. Use HTTP so the browser can load the JavaScript modules. All asset paths are relative.

Run the simulation tests from the same directory with Node.js 22 or newer.

```bash
node --test
```

The tests cover the order book and accounting rules, including 72 varied weeks with repeated outages. Browser play needs neither Node nor an API key.

## A week you can check

Use the opening order set. Take Night Market on Monday and pass on Lucky Strike on Thursday. Leave the outage test alone for this run.

- At noon on Monday the $345 Night Market order competes with Fresh Cut. Accepting it pushes Fresh Cut past its deadline. Its $135 sale becomes $101 after rounding. The client leaves.
- A press reservation stalls on Tuesday. Dispatch recovers the batch without asking you to intervene.
- On Wednesday the lost client’s $240 repeat offer falls through.
- Friday closes with 18 of 19 orders on time. Sales of $3,986 less $1,498 in costs leave $2,488. Use **Compare decisions** to see how passing on Monday alone would have earned $43 more and kept the client.

Select a past day to replay it. Drag the timeline to inspect individual moments. **Exit replay** returns to the untouched live week. **New week** lets you repeat these orders or vary the workload.

## How the company runs

```text
 Order set + clock
         │
         ▼           rush requests
      Booking ◄─────────────────────────► Owner
         ↕          take or pass
 ┌──────────────────────────────────────────────────────────┐
 │ Shared shop record                                       │
 │ Orders and promises       Paper and incoming deliveries   │
 │ Batch reservation         Client losses and journal       │
 └──────────────────────────────────────────────────────────┘
         ↕                    ↕                     ↕
     Stockroom              Press                Dispatch
       paper              print count          sales and cover
         │                    │                     │
         └────────────────────┴─────────────────────┘
                              ▼
                Posted costs and sales → Ledger
```

Each agent in [agents.mjs](agents.mjs) has its own policy and writes to the shared shop record. [week.mjs](week.mjs) advances a copy of that record one shop hour at a time. Dispatch ships dry orders. Stockroom receives deliveries. Dispatch checks stale reservations before Booking evaluates new offers. Once any rush question is settled, Stockroom checks supply and Press can print.

| Role | Decision and authority |
| --- | --- |
| Booking | Forecast the queue with and without a new offer. Reject regular work that breaks a promise or leaves less than $25 after estimated direct costs. Send every eligible rush request to the owner, with the expected effect on existing jobs. |
| Stockroom | Check up to four upcoming pulls. Order 400 sheets with a two-hour lead for a $6 fee. If a batch would stall for paper, source 100 sheets immediately for a $24 fee. |
| Press | Choose the earliest deadline. Break ties with approved rush work, then favor the current ink. Reserve one batch and commit at most 100 prints per hour. |
| Dispatch | Ship each dry job once, posting its sale and packing cost. Discount late jobs by 25% and record the lost client. Take over an expired print reservation. |

[records.mjs](records.mjs) posts the paper count and costs with each successful pull. Printing consumes $28 per hundred, plus $12 for a new ink color including the initial setup. Quotes allow one setup. Dispatch spends $8 per order. Supply fees are separate. Profit is sales less posted operating costs, including work in progress. Backlog counts accepted jobs through drying.

The browser stores only an order-set number and a bounded list of actions. [orders.mjs](orders.mjs) reconstructs the same offers from the number. Reloading runs the actions again and opens paused. A day replay reads reconstructed snapshots. Friday’s comparison reruns the controllers with one answer flipped, preserving the other answer and any outage tests where work is available.

## Failure drill

On a fresh Monday press **Test outage** before starting the clock. It starts the run.

1. At 10:00 Press stops after reserving Sun Club. The reservation still exists. Its 100 sheets and ink have not been charged.
2. At 11:00 Dispatch sees a reservation one hour old with no count. It takes ownership and prints exactly one batch. The delivery of 400 sheets and the recovered pull leave 500 on the shelf.
3. Open **Outage log** or inspect the journal. Both agents reference the same reservation number. The write checks the reservation number and owner, then clears the reservation so an old retry cannot print it again.
4. The noon inbox is a separate sales decision. Answer it to finish the hour. Press checks the shared count before resuming.

Without a manual test, the first busy print slot from Tuesday at 10:00 triggers the same failure. This models a worker dropping out between reservation and commit. It does not simulate a database or network partition.

## Two years from now

I expect a small company’s most valuable automation to be the record of promises it can still keep. A sales agent can quote in seconds. The harder question is whether its quote quietly spends the same production hour twice.

Within two years I would let a shop delegate standard work inside explicit limits. An agent could order paper when the press is about to run dry. Another could take over a missing print count only if it can prove the first worker never committed it. Every decision would leave enough evidence to reconstruct that morning.

I would keep customer tradeoffs with the owner. A rush fee is visible today. The value of a regular client may be spread over years. A system can show the jobs it expects to delay and learn from what happens next. It cannot decide how much trust the owner wants to risk.

After an expensive mistake, could the owner replay that day under a new rule and see which customer promises would have held? That is the test I would use before delegating more of the business.

## Scope and credits

This is a fictional simulation. It models the final ink pass with a fixed drying time and eight production hours a day. The last batch can ship at Friday close. Client loss after one late shipment is an explicit assumption. All dollars are simulated. Rent and payroll are outside the calculation.

The agents use deterministic scheduling and inventory rules. No language model runs in the shop. Nothing is sent to customers or suppliers. The clock stops when the tab is hidden. Storage is local to the current browser and there is no shared backend.

Built with OpenAI Codex (GPT-6.3 Astra), including the simulation and original vector illustrations. The sign and poster designs are drawn in [art.mjs](art.mjs). Icons are original SVG paths in [marks.mjs](marks.mjs). DM Sans is by the DM Sans Project Authors, bundled under the [SIL Open Font License 1.1](fonts/OFL.txt).
