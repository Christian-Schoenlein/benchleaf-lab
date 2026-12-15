# Guest Copy

[Open the live demo](https://christian-schoenlein.github.io/benchleaf-lab/guest-copy/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1IJ4_LSqqRmF-8As7_Zwea75ABgoWTuhd/view?usp=drivesdk)

Rosa usually takes the sea view. Today a note from reception says she wants the garden. Should the clerk hand her a key?

At Pensione Limone, the clerk can make a suggestion from memory. It takes an answer from the guest to assign a room. A disagreement stops both actions, even if one source scores much higher.

## Run locally

Serve this directory from a clean checkout using Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in a modern browser with JavaScript enabled. The site also runs under a subdirectory. Assets and ES modules load from relative paths. No build or account is required.

Run the policy tests from this directory using Node.js 22 or newer.

```sh
node --test
```

## Try to make the clerk give you the wrong key

Start with Rosa. Use **Reset guest** if you have already visited. Each guest has a separate clock.

1. The letter says **I might be wrong.** Open **Sea view** in the evidence. Rosa confirmed it 24 days ago. Its 87 points would usually qualify for an offer. Today’s conflicting garden report has only 46 points, but it blocks the offer. The room sheet says **Waiting for you**.
2. Keep **This stay only** and choose **Garden view**. Room 4 appears. Reload on the same UTC day to check that the choice persists.
3. Choose **Next visit** and **In 30 days**. The garden answer is gone. The clerk offers room 7 at 72 points and waits for approval.
4. Use **Add a note** to enter a **Garden view** report from the desk. The offer disappears. Select **Future stays too** and confirm the garden. Now use **Change answer** to correct it to the sea view. Save the correction. The clerk hands you the key to room 7.
5. Return in 60 days. The corrected note has dropped to 69 points. The clerk asks again. Rosa’s earlier breakfast note has passed its 90-day limit and disappeared.
6. In **My notes**, open the sea view and confirm **Forget note**. Reload and check **My notes** → **Data copy**. Rosa’s notes are empty. Switch to Elio and try breakfast. His own notes still apply.

For a second failure test, open Rosa’s **Data copy** in one tab. Choose **Forget all my notes** from a second tab on the same origin. With browser messaging available, the preview closes on receipt of the change. Even without messaging, the desk rechecks storage before a download or a decision. A stale write gets refused.

## How a fact reaches the room sheet

![Guest Copy memory decisions](./memory-map.svg)

<details>
<summary>Text version of the decision flow</summary>

```text
WRITE     Guest choice or desk report
            ↓ validate a choice for its guest and topic
            ↓ check clock and expected revision inside a transaction
            ↓ replace only the slots permitted by this source
          IndexedDB • one current record per guest
            ↓
READ      Check expiry → select guest and topic → resolve visit override
            ↓
          Disagreement or weak evidence → ask and withhold the key
          Recent saved answer           → offer and wait
          Current guest confirmation   → assign and show the source

FORGET    Guest removal or expiry at checkout or day 90
            ↓ filter the current record in the same transaction
            ↓ commit a new revision and tell other tabs to read again
          Recompute the room sheet and any future data copy
```

</details>

[The policy](./memory.mjs) accepts a fixed choice for each topic. Every fact carries its guest and topic, the visit and issue day, its source and scope, and an initial score. Freshness and remaining life are computed on retrieval. Points express a rule about permission to use a note. They are not measured probabilities.

| Evidence | Weight and lifetime | Effect |
| --- | --- | --- |
| Guest, this stay | 100 until checkout | Sets a saved choice aside for this visit. Clears the existing desk report. |
| Guest, future stays | 99 minus one per two full days | Replaces every note on this topic. At day 60 the score falls below 70. At day 90 the note is removed. |
| Desk report | 46 until checkout | Replaces only the prior report. Repetition adds no weight. A conflict reopens the question even after confirmation. |
| No eligible evidence | No score | Ask an open question. |

A correction to a saved choice can last a single stay. The editor explains which earlier answer will survive. Forgetting one note leaves other eligible notes in place. The desk also lets the guest remove a whole topic after confirmation or clear all their preferences.

[The store](./ledger.mjs) uses a read/write transaction for every access. The revision check prevents an old tab from undoing a deletion. A clock change commits expiry and rejects any decision made on the old visit. [Reception](./inn.mjs) waits for the commit before showing a result. It hides the offer if a transaction fails. Messages between tabs contain only the guest identifier and revision. [The inspector](./cards.mjs) shows which evidence was blocked or set aside.

## Scope and limits

- This is a fictional inn with two sample guests. A deterministic clerk applies the rules. There is no runtime language model or real booking service. The clerk accepts only the listed choices.
- IndexedDB stores plaintext in this browser on this origin. Anyone with access to this browser profile can see both guests. Guest selection is a demo of scope, without authentication. When storage cannot open, the visitor may explicitly try a separate temporary book that disappears on reload.
- A simulated return advances the selected guest’s clock. A later UTC day also counts as checkout at that guest’s next access. Cleanup is lazy. A closed or idle tab does no scheduled work. A disconnected tab can still display an old view until it checks again.
- Removing a preference rewrites the current record. The app keeps no event history or separate assignment cache. Guest identity and clock metadata remain so an empty book stays empty. This does not guarantee forensic erasure or recall earlier downloads. Reset deliberately restores fictional examples. Clearing site data also starts a fresh demo.

## Two years from now

I want an agent to be judged on the morning after an exception. If I ask for breakfast in my room while I finish a presentation, next month’s visit should still begin on the terrace.

The hard part is deciding which actions a memory may authorize. My own words from last month can earn a suggestion. They cannot accept it for me. A fresh report from someone else can interrupt a bad assumption without gaining the power to make a new one.

In two years I expect to ask an agent to show me the smallest piece of evidence that would change its decision. I should be able to withdraw that evidence in place and see the decision change before I leave the screen.

I would test this with pairs of visits. Give the agent a standing preference, then a one-night exception. Check the next visit. Repeat after a correction in a second tab. A system that quietly brings back the old choice has failed, however convincing its explanation sounds.

## Tools and credits

Built with OpenAI Codex (GPT-6.3 Astra). Codex helped design the artwork and test the application. The coastal print was drawn with custom vector shapes and textured locally. The room key and postal marks are original SVG artwork. Browser checks used Playwright. The walkthrough uses an actual browser session with captions and FFmpeg encoding.

The bundled fonts are licensed under the SIL Open Font License 1.1. See the [DM Sans notice](./fonts/DM-Sans-OFL.txt) and [Fraunces notice](./fonts/Fraunces-OFL.txt). The greeting uses [Newsreader Italic](./fonts/Newsreader-OFL.txt).
