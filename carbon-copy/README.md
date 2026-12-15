# Carbon Copy

[Open the live demo](https://christian-schoenlein.github.io/benchleaf-lab/carbon-copy/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1oTSZap4D0k0FgZLfu0evGdbu5-j8vcuL/view?usp=drivesdk)

A cleanup agent finds six old proofs in a photographer’s archive. Four are exact copies. Two are earlier edits. The obvious batch would leave a client gallery without its cover and put four prints on hold.

Carbon Copy shows those consequences while the archive is still intact. Change the plan or cancel. Only a separate approval deletes proofs.

**This is an isolated sample.** The JPEG records and deletes are real. The clients and their jobs are fictional. Nothing accesses a photo library or contacts a client.

## Run a clean checkout

From this directory, serve the static files on loopback.

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local app](http://127.0.0.1:8000/). Use a browser with IndexedDB and Web Crypto on localhost or HTTPS. No build or account is required. All resources are bundled. On first open, the app verifies the eight distinct JPEGs and seeds twelve records in its own browser database.

## Walk through a cleanup

1. Open **Swell-v1.jpg** and drag across the different edits. Select **After** to see what would remain. On a phone, use **Review plan** to open the impact panel.
2. Select a client to see its projected result. **Protect client jobs** redirects the gallery to an identical delivery and leaves the print lab’s original proof in place. You can also uncheck individual proofs.
3. Choose **Approve & delete 5**. The app removes five active records and compares the resulting archive with the forecast. **Cancel** during review discards the proposal without writing it.
4. Reload. Inspect the active files in **Archive**, then choose **Undo deletion**. Carbon Copy restores the original file contents and reverses the gallery change.

## Make the prediction fail

Start a fresh review and protect the jobs. Enable **Test a late order** before approving. The switch arms a one-time sample order. Approval commits order #219 in a separate transaction after preflight. The print desk now needs Lido-copy.jpg, which the preview considered safe to delete.

The cleanup transaction stages five deletes. Its final read finds an order with no proof. Aborting that transaction restores all five records and the previous cover link. The independently committed order survives.

Choose **Keep proof & review**. The new proposal protects Lido-copy.jpg and needs fresh approval for four deletions. After undo, **Archive → Withdraw test order #219** returns the sample to its initial contents.

## What the simulation counts

| State | Active files | Active JPEG bytes | Bytes held for undo | Net reduction in bytes |
|---|---:|---:|---:|---:|
| Original archive | 12 | 7,170,058 | 0 | 0 |
| First draft, blocked | 6 | 3,543,875 | 1,328,251 | 2,297,932 |
| Protected plan | 7 | 4,166,729 | 705,397 | 2,297,932 |
| Late order caught | 12 | 7,170,058 | 0 | 0 |
| Revised plan | 8 | 4,721,894 | 705,397 | 1,742,767 |

Keeping the lab’s edited proof changes the file count without changing net savings. Its bytes would otherwise move into recovery storage. Selecting **Net reduction** shows the exact calculation. These are logical image bytes. Physical disk usage depends on browser overhead and caching.

## Architecture snapshot

```text
Intent    Find redundant proofs for approved captures
     │
     ▼
Simulate  Project file removals and resolve client links
     │    Reserve unique image bytes for undo
     ▼
Present   Contact sheet + job previews + storage diff
     │
     ├── Change picks or protect jobs ──↺ simulate
     ├── Cancel ──────────────────────── stop
     ▼
Approve   Rehash and compare with the reviewed snapshot
     │
     │    Optional order commits independently here
     ▼
Execute   Stage one IndexedDB transaction
     │    Read the actual staged records and links
     ├── Unexpected impact ───────────── abort and replan
     ▼
Commit    Verify persisted bytes and report actual effects
     │
     ▼
Undo      Rebuild from retained sources and restore links
```

- **[model.mjs](./model.mjs)** is a deterministic planner. It only flags a proof with a single approved delivery from the same capture. It compares verified SHA-256 values and uses explicit version metadata for older edits. It never infers approval from filenames.
- **[sample.mjs](./sample.mjs)** defines the closed inventory and client rules. The sample manifest supplies an independent integrity check for active files and recovery data.
- **[archive.mjs](./archive.mjs)** stores real image blobs. Environments that reject blobs can store the same bytes as ArrayBuffers. Each approved batch checks the file revision and compares the complete staged result against the projection. Any dangling link aborts the transaction.
- **[app.mjs](./app.mjs)** manages review and approval. The [view](./view.mjs) renders both versions from verified records. Undo copies exact matches from surviving deliveries and retrieves earlier edits from the journal. It restores the prior metadata and links without downloading the originals again.

## Tests

With Node.js 22 or newer, run the dependency-free tests. They check all 64 possible file selections in both repair modes, with and without a late order. The suite also checks damaged bytes and rollback against the bundled JPEGs.

```bash
node --test
```

The optional integration suite needs Playwright. It serves the app under a nested path on loopback and uses disposable browser profiles. It observes successful delete requests before the late-order abort and hashes raw database records after undo. Desktop runs also race approvals from separate tabs.

```bash
npm install --no-save --no-package-lock playwright
npx playwright install
node tests/browser.mjs
```

To run a single engine, pass its Playwright name.

```bash
node tests/browser.mjs webkit
```

## Boundaries

This is a fixed collection with one undoable batch at a time. A lab ticket pins the proof ID. A gallery accepts a byte-identical substitute. The example models those rules explicitly. It cannot discover outside references or recall a job from a real printer.

Editing a proposed cleanup only changes memory. Seeding the sample is a one-time setup write. The late-order test and its withdrawal affect only sample references. Clearing site storage removes the local database and its recovery journal. Reloading after that creates a fresh sample.

## Two-year thesis

Within two years, I expect agents to request permission for specific outcomes. A photographer could authorize four deletions on condition that every client sees the same cover and every paid print can still run. That permission should expire the instant a new order changes the answer.

Tools should return a machine-checkable forecast alongside the human preview. An executor can compare staged effects with that forecast, then release the change or stop. For a print already heading to a lab, the useful checkpoint comes before the job leaves the queue. An undo button arrives too late.

I would measure these systems by the consequences their previews missed. Every mismatch should become a replayable test. A studio might discover that albums reference old proofs through a second catalog. From that day forward, the simulator should check both catalogs or say which one it could not inspect.

When forecasts prove reliable, people can delegate routine approvals within narrow limits. When a new dependency appears, a person gets a smaller, better question. Can this particular proof go now?

## Credits

Built with OpenAI Codex GPT-6.3 Astra. The running agent uses deterministic local rules and makes no model calls.

The coastal studies in `proofs/` are original procedural illustrations created for Carbon Copy with NumPy and Pillow. The mark and interface icons are original SVG drawings. DM Sans is bundled under the [SIL Open Font License](./type/OFL.txt).
