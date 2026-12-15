# First Take

[Open the radio desk](https://christian-schoenlein.github.io/benchleaf-lab/first-take/) · [Watch the 90-second walkthrough](https://drive.google.com/file/d/1vAl3PAH7xB0EOrwi8qMIpt15UYyU7yNa/view?usp=drivesdk)

A radio editor has 15 seconds. The recording runs 16.35. The longest pause is the wait for a reaction as a robot touches a strange object two miles underwater.

**Should that pause go?** First Take finds the splice and plays it both ways. You decide whether the wait belongs in the story.

## What this replaces

| Manual assembly | First Take |
| --- | --- |
| [![Manual waveform editor with a selected interval](proof/manual.png)](proof/manual.png) | [![A single proposed cut between two phrases](proof/review.png)](proof/review.png) |
| Find the gap, then mark the edges by hand. | Hear what the edit costs and decide. |

These are browser screenshots of the same recording. The left image comes from a separate manual timeline prototype built for this comparison. Both views show the interval from 2.09 to 3.44 seconds. You can also open **What this replaces** in the desk.

## Try it locally

From a clean checkout, open this folder and run a static HTTP server. Python 3 is enough.

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local desk](http://127.0.0.1:8080/). The app uses relative paths and ES modules. No install or account is needed. It works without internet access from this server. Opening the HTML directly from disk can block module and audio loading.

For the dependency-free tests, use Node 20 or newer from this folder.

```bash
node --test
```

## The edit

Press **Before**, then **With cut**. The first suggestion would shorten a 2.08 s gap to 0.73 s. Drag either orange edge or use **Adjust** for a finer change. **Make cut** commits that decision to an in-memory edit list. The original stays intact. Listen to the result and select **Save WAV**.

**Air slot** changes the time budget. Try 16 seconds and the first proposal drops to 0.35 s. **Open WAV** starts a fresh edit with your own recording. Its initial slot comes from the estimated room available and you can override it.

## Failure test

The opening wait builds suspense. The acoustic model can hear that it is quiet. It cannot know whether it is funny.

1. Choose **Make cut** on the sample. The clip fits immediately.
2. Choose **Undo**. The 16.35 s original and the exact prior proposal return.
3. Choose **Keep pause**. The opening gap is now protected. The desk proposes 0.68 s elsewhere.
4. Review the remaining suggestions and accept them. The file still lands at 15.00 s. Its opening four seconds match the source sample for sample.

For a second failure, set the slot to 4 s. The desk reports the shortfall even if you accept every candidate. It will stop and offer the longer edit. You can revise the slot or undo a choice at any stage.

## Architecture

![Tape and slot feed an acoustic model and a duration planner. One human decision at a time changes the plan. Approved splices rebuild a WAV.](proof/architecture.svg)

### Input

[audio.js](audio.js) reads an uncompressed WAV into separate float channel buffers. The supplied dialogue fragments are display cues for this sample only. The detector never sees words or filenames.

### Intent inference

[infer.js](infer.js) fits a two-component Gaussian mixture to each take’s 10 ms frame levels. Independent frequency bands and peak gates protect brief foreground sounds. A change in the sound across a gap calls for extra room. Each gap gets a maximum trim. Within that limit, a search matches local energy and spectrum across a possible join.

The editor supplies a time budget. A bounded knapsack planner weighs extra splices against the risk of taking too much from any one pause. It considers several trim depths per gap and can use a sample-exact final cut. A similarity-weighted model learns from the editor’s changes within this take. Preserving a pause rules it out and raises the cost of similar choices. Undo removes that feedback.

### Decision

[desk.js](desk.js) brings forward one high-value candidate with enough neighboring tape to hear the exchange. [drawing.js](drawing.js) plots actual sample extrema on a compressed amplitude scale. **Why here?** shows the acoustic evidence and the clock constraint.

### Action

Every render starts from the original buffers. The audition and the export use the same 12 ms raised-cosine splice. The final PCM16 WAV preserves the sample rate and channel count. The sample export carries the source credit in a WAV comment.

## Limits

This desk is for short spoken excerpts. Use mono or stereo WAV at 8–96 kHz, up to 48 MB and between 0.5 and 120 seconds. It reads PCM at 8, 16, 24 or 32 bits and normalized 32-bit float. It does not transcribe imports or identify speakers. Music and very soft words can fool the detector. A uniform noise floor or overlapping voices can leave no usable gap. Listen before publishing any quote.

Edits change timing and can change emphasis. A slot is a ceiling. The desk adds no padding and never stretches speech. It does not mix a show or set transmission loudness. A reload clears the session. No audio leaves the browser through the app.

## Two years from now

My bet is that the most useful AI interfaces will take the shape of the smallest decision a professional can responsibly make.

A producer already gave the machine a brief when they put a 16-second recording in a 15-second slot. Asking them to describe the problem again wastes that information. The machine should spend its first move on a reversible edit. The producer should spend theirs listening.

There’s a deeper lesson in the pause. The machine can measure it to a sample. Only the producer knows whether it carries the joke. That disagreement is valuable training data for the next suggestion, and its useful lifetime might be just this one story.

I’d judge a future editing tool by how quickly someone can hear the cost of a decision and change their mind. The most revealing test is what happens after a confident answer gets a no.

## Credits and rights

Built with OpenAI Codex GPT-6.3 Astra. Local Whisper assisted with checking the sample dialogue. The app’s acoustic model and edit planner run locally in JavaScript. No hosted model is used.

Audio courtesy of **NOAA Ocean Exploration, Seascape Alaska**. [Source and credits](https://oceanexplorer.noaa.gov/news/golden-orb/) · [Collection roll](https://oceanexplorer.noaa.gov/wp-content/uploads/2023/09/orb-sampling-prores.mov) · [NOAA reuse guidance](https://oceanexplorer.noaa.gov/faqs/) · [Media kit](https://oceanexplorer.noaa.gov/about/media-kit/)

The bundled sample is one contiguous excerpt from the collection roll for Dive 07, 30 August 2023. It uses 00:35.900 through 00:52.250, relative to the start of the first mono channel in a local AAC proxy. Processing was an 85 Hz high-pass filter and short fades at the outer edges, then a 48 kHz PCM16 export. The sample contains archival voices. There was no voice cloning. The quoted fragments omit some speech, marked with ellipses.

NOAA lists the footage with the above courtesy credit and no individual copyright exception. Its published US public-domain guidance applies. This independent demonstration has no affiliation with or endorsement from NOAA or the speakers.

The source recording and bundled fonts are outside the code license. The fonts use the SIL Open Font License 1.1. The interface pairs [DM Sans](fonts/DM-Sans-OFL.txt) with [Newsreader](fonts/Newsreader-OFL.txt). The ruler uses [IBM Plex Mono](fonts/Plex-Mono-OFL.txt).
