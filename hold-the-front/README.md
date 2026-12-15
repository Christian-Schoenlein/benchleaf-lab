# Hold the Front

Would you print 6,000 copies on the strength of three reports? At *The Bellwether*, two papers copied the same reporter. A late train is riding on one set of notes.

[Open the desk](https://christian-schoenlein.github.io/benchleaf-lab/hold-the-front/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1XASvN9eVlgA-lEYvrARGsyYrkKU1nSGN/view?usp=drivesdk)

This is a fictional newspaper with a working local decision engine. Every proposal gets one verdict. Changing a fact shows a preview. The main button records the call and performs the permitted work inside the browser. Nothing goes to a real press or a partner.

## Try a shift

**Front page.** Open **3 reports, 1 independent source** to trace the story. Draft a question for the station. Set **Station reply** to **Confirms** and switch between the two print runs. Both now have full evidence. Only the local run can prepare a press plate without an editor.

**Image rights.** The license names Harbor Review. At 18:00 it is too early. At 18:20 the desk can prepare the partner copy. Leave that action in preview and advance to 18:35. The license has expired. Recording the refusal creates no document.

**Redelivery.** A carrier scan marked **Delivered** conflicts with the reader’s report. Try **Missed** instead. Queue one replacement and reload. Open the decision to withdraw the ticket. Its document leaves the local queue and both decisions remain in **Audit trail**.

**Audit trail.** Inspect an earlier decision and open its original document. **New rehearsal** resets the cases while keeping earlier runs read-only. The first recorded action starts the new run.

Each desk is a separate case with its own simulated clock. Move it backward to compare alternatives. A completed action locks that case.

## Run a clean copy

From this directory, serve the files on loopback with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local desk](http://127.0.0.1:8000/). Use a current browser with IndexedDB and Web Crypto enabled. These need a secure context such as localhost or HTTPS. The app has no build step or runtime packages. No keys or environment variables are used. The fonts and engraving ship with the page.

## Architecture

![Inputs feed evidence checks and a decision. A single transaction commits the audit and permitted local document.](./architecture.svg)

1. [Policy](./policy.mjs) turns the selected settings into a complete proposed action and the underlying records. The engine is deterministic. A caller supplies facts and has no field for the verdict.
2. [Review](./audit.mjs) reads earlier decisions in this run and checks for duplicates. Each evaluation returns the proposal and its evidence alongside the score components, missing facts, matched rule and expected consequence.
3. [Documents](./documents.mjs) prepares only the permitted local output. An authorized plate or partner copy includes the original engraving after a SHA-256 check.
4. [Storage](./store.mjs) checks the current audit head inside the write transaction. Another tab winning the race aborts the stale write and asks the user to review again. A withdrawal removes the matching ticket and appends its own decision in the same transaction.

| Verdict | Local effect |
| --- | --- |
| Execute | Prepare the permitted SVG or remove a pending ticket |
| Ask | Draft a specific question for the person who could supply the missing evidence |
| Defer | Issue a hold slip with a time to check again |
| Escalate | Prepare a referral naming the reviewing desk |
| Refuse | Record why the action was blocked |

### Reading the scores

**Confidence** is the percentage of required evidence present. It measures support for acting. It cannot tell you the probability that a story is true. The front page needs two independent sources less than 90 minutes old. The other desks each check four conditions. Ticket withdrawal checks one exact match.

**Risk** sums the following contributions. Open **Why this call?** to see the arithmetic and the order in which the rules ran.

| Component | Points |
| --- | --- |
| Reach | 1 for one reader, 2 for a partner, 3 for the local edition, 4 for regional exposure or a partner pool |
| Difficulty of reversal | A queued ticket adds 0. Sharing a copy adds 2 points, one less than printing. |
| Evidence gap | Multiply the unsupported fraction by 3 and round up. A direct conflict sets this to 3. |
| Total | From 1 for a verified missed stop to 10 for a disputed regional print run |

The first matching rule wins. A specific blocker takes priority over a general risk threshold. For example, an expired grant always stops a handoff. Thin reporting calls for a question until the final ten minutes before press, when an editor must review the gap. After those checks, risk of 7 or higher requires review even with full evidence. A regional run reaches 7 on reach and irreversibility alone.

These are editorial choices for this sample shift. The weights have no empirical calibration.

## Deliberate failure test

Open the front page with **No reply** at 18:00. In the evidence panel choose **Make the sources cite each other**.

```text
Reporter’s notes → Evening Star → Bay Wire → Reporter’s notes
```

A check based on the number of reports would authorize printing. The resolver follows each citation until it finds a first-hand origin or encounters a repeated ID. Every path now loops. Supporting origins fall from one to zero. Confidence falls from 50% to 0% and risk rises from 8 to 9. **Ask** can draft a question, but cannot prepare the plate. Even a station confirmation only gets back to one source. The next question goes to the festival reporter.

This breaks if two supposedly distinct origins are secretly the same witness. The sample gives the engine attribution links. It cannot uncover an unreported relationship.

## Verification

Run the policy and replay tests with a current Node.js release (22 or later).

```sh
node --test
```

The tests cover all 108 settings combinations. They also check document integrity and replay after altering an event.

Optional end-to-end checks use Playwright as a development tool. These commands install browser test tooling for a clean copy.

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium firefox webkit
node tests/browser.mjs
```

The script serves a nested path on loopback and uses disposable profiles. It runs the workflow on phone and laptop viewports. It also races two tabs and checks that a damaged ticket blocks further action.

To replay an export, open **Audit trail** and choose **Export JSON**. Pass the file to the verifier.

```sh
node verify.mjs bellwether-audit.json
```

The verifier rebuilds each decision from its recorded command and preceding history. It checks the SHA-256 chain and final head. The browser also verifies local document bytes. The JSON includes file digests only. An export alone cannot verify the document contents. The chain has no external signature or trusted checkpoint. Someone with control of storage could replace the entire history or remove its tail.

## Where this stops

The desk uses synthetic records. There is no live clock or scheduled dispatch. A defer slip cannot authorize later execution by itself. Each new decision checks its own facts. Human review ends at a prepared referral. Clearing site data removes local history. A downloaded copy stays outside the queue even after withdrawal.

This example replays a small shift in memory. Long-lived deployments would need retained policy versions and an independent durable record. They would also need a way to verify the identity of an editor and the origin of each claim.

## A two-year thesis

I expect permission to become a short-lived property of a particular action. A picture editor may clear one file for Harbor Review at 18:20. A retry at 18:35 carries the same file and the same intent. It needs a new decision.

In two years I would expect a publishing tool to attach the smallest useful proof to every proposed handoff. It should identify which facts made the action permissible and exactly when that permission lapses. Change the audience or lose a source and the old proof stops working. A second model reading the same wire copy adds no independent support.

I would test this with a week of real desk decisions. Replay each one with a single fact changed. How often does a newsroom stop a newly unauthorized handoff? How many ordinary corrections now consume an editor’s evening? A system that blocks everything can get the first answer right. The second answer is what earns it a place before the press.

## Tools and credits

Built with OpenAI Codex GPT-6.3 Astra. The runtime uses explicit JavaScript rules and makes no model calls. The fictional edition and its engraving were created for this project. The train was drawn procedurally with Pillow and NumPy. The handwritten marks and icons are original SVG paths.

DM Sans and Fraunces are bundled under the SIL Open Font License. See the [DM Sans notice](./type/dm-OFL.txt) and the [Fraunces notice](./type/fraunces-OFL.txt).
