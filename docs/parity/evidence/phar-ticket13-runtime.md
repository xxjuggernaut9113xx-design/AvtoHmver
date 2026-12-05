# P-HAR ticket #13 runtime evidence

Measured on 2026-11-08 with the official RGB TimeSformer checkpoint
(`94adf9900cd36360795709d920b44404f29bad3e`, SHA-256
`184163c9c527113432dc6bfb639e1e604614186d243a6006016772455024378f`,
970,440,477 bytes). The CPU and CUDA acceptance records both passed on
Python 3.10.11. The worker hashes were CPU
`9c46384af2bbcaea5eb87609e0291a068203f23cae028c29f6b96b1a0a380d17`
and CUDA `1e1bb10af3c24aeb5fdd951b8b0ebd7c34d74ed799fd026aeef288f1c0722051`.

Both backends produced matching sample labels and nearly identical scores on
the two supplied videos. On the benchmark clip, the first two windows were
`handjob` (0.5843) and `fondling` (0.6157). On the neutral-motion clip, the
two windows were `anal` (0.7799 and 0.6101), a clear false positive in this
small smoke sample. CPU processing took 135.40 seconds for the benchmark and
82.69 seconds for the neutral clip; CUDA took 7.89 and 5.48 seconds,
respectively. CUDA was available on an NVIDIA GeForce GTX 1650 SUPER.

These runs establish that the pinned model loads and performs inference on CPU
and CUDA. They are runtime smoke evidence only: `accuracy_evaluated` was
`false`, and the supplied clips do not satisfy ticket #13's labeled-clip
acceptance requirement. No accuracy or release-completion claim follows from
these results. Source records: `cpu-acceptance.json` and `cuda-acceptance.json`
from the ticket #13 acceptance run; clip paths are intentionally omitted.

## Local Admin failure reporting

On 2026-11-22, the packaged Windows Server 0.3.4 from source
`8b41b05dd1262ea5e76b9c8f88be196d0e7cc300` ran with disposable settings
and data directories. A fixture marked the classifier as previously ready
without installing its managed interpreter. The Local Admin API reported
`phase=failed` and `ready=false` with an actionable error, alongside the
old success message. In headless Edge, the packaged page still displayed
the old message. Serving the updated `library.js` against the same Server
made Local Admin show the missing-runtime diagnostic through its normal
Settings entry point. A self-test request without the checkpoint returned
a failed state and directed the administrator to Repair. The browser and
Server exited, and the disposable settings and data were removed.

This verifies failure reporting. Labeled and neutral clip accuracy
still needs representative ground truth across all 17 classes.

On December 4, the unmodified Server binary and Web assets extracted
from the current-user installer in
[run 47192663339](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47192663339)
passed the failure check together. The test Server started with P-HAR
disabled, then used the local admin API to opt in and staged a stale
ready marker in its disposable library. The API returned `phase=failed`
and `ready=false`. In headless Edge, Settings → Local Admin displayed
the missing-managed-interpreter message instead of the stale success
text and left Repair available. Clicking Self-test through that panel
reported the missing RGB checkpoint and the instruction to run Repair.
The browser and fixture Server closed and the disposable profile was
removed. This check verifies the shipped failure UI. Successful
inference remains covered by the separate runtime runs below.

## Official checkpoint and offline admin controls

At `eab9446b`, all 11 `phar::tests` passed on Windows, including the
opt-in test against the retained 970,440,477-byte official RGB checkpoint.
The test verified the measured checkpoint pin and exercised cancellation,
offline install and repair through the admin handlers, self-test, and
disable while retaining the checkpoint. Strict Clippy passed for the
workspace and all targets. This extends the runtime and admin evidence.
The labeled-clip criterion still needs locally held ground truth.

The evaluator can check a private ground-truth manifest before opening
the model or checkpoint:

```powershell
python -m tests.phar_rgb_acceptance --check-manifest --labeled-manifest <private-manifest.json>
```

This check requires entries for all 17 worker labels and `neutral`.
It rejects missing, empty or unreadable files and duplicate clip bytes.
The output gives label counts without paths, and explicitly reports
`accuracy_evaluated: false`. Synthetic files exercised this path in the
test suite. The manifest check cannot establish clip content or label
correctness. Run the existing labeled-inference command on the actual
ground-truth clips for acceptance.

The labeled inference command now runs the same manifest checks before
loading the checkpoint. Its report preserves the per-class counts and
neutral confidence observations, and its exit status fails if any of
the 17 classes lacks a correct top-1 window or if no neutral window
was decoded. Neutral confidence remains separately reported for review.
Seven evaluator tests passed, including an incomplete manifest and
an inference result with a missing class or no neutral windows.

The evaluator now reports raw top-1 coverage and position eligibility
separately. Its labeled run fails unless each of the seven application
positions qualifies on at least one correctly labeled clip using the
same confidence and adjacency conditions as the Rust rule. The neutral
set must include an adjacent pair and yield zero qualifying positions.
This checks eligibility from worker output. The Rust persistence tests
exercise the application tag path separately. The evaluator regression
covers isolated or low-confidence hits, timestamp gaps, and a neutral
false positive. A labeled real-video acceptance run remains pending.

## Same-worker CPU and CUDA neutral replay

On December 2, the retained official checkpoint and 14-second neutral
clip ran through the same repository worker on both backends. Worker
SHA-256 was
`ee83b9c4e0251aea4274d212a5d457588970c156a38804d9c784bd2124720ad4`.
The clip SHA-256 was
`46ee902130469b47a84b42775cfc7042b6737275e50728c2d4c4d430a19838c9`.
CPU inference took 59.50 seconds after a 76.78-second model load.
CUDA inference took 45.58 seconds after a 5.55-second model load
on the GTX 1650 SUPER, with 680,818,688 bytes peak allocated.
Both used PyTorch 1.13.1+cu117.

Each backend emitted two seven-second windows and the same top-class
false positive on the neutral clip, with scores of 0.7799 and 0.6101.
Only the first window crossed 0.70. This pair falls short of the
application's two-window rule for a Fast suggestion or position tag.
The two focused Rust tests for Fast qualification passed. The
CPU and CUDA records under `E:/avtohmver-build/phar-ticket13-neutral-dec02`
report execution success and `accuracy_evaluated: false`. The
manually labeled clips are still needed to establish class coverage.

The application now applies the same adjacent-window validation to
Fast suggestions and position tags. Both windows must contain the
same qualifying class, have scores in 0.70–1.0, and have forward
timestamps within the allowed gap. The Rust regression replays the
measured neutral scores and verifies that neither result is emitted.
It also checks that two different high-confidence classes cannot
combine into a Fast suggestion. The locked library run passed 355
tests with 10 opt-in tests skipped.

A rescan now calculates the effective rating from the new P-HAR
decision. When the new windows no longer qualify, the saved Fast
suggestion and its classification label are cleared. The rating
returns to the existing NudeNet result or to unrated, while a
human review retains precedence. The database regression verifies
all three outcomes using the normal persistence path. The locked
library suite passed 355 tests with 10 opt-in tests skipped. Strict
Clippy passed for the library and tests.

The classifier queue now leaves videos pending during the managed
P-HAR worker's first startup attempt. NudeNet can keep classifying
images while the model loads. After P-HAR starts or reports startup
failure, the normal video queue resumes. The existing manual-review
path still handles an unavailable worker. The Windows database
regression exercises a one-item batch with an earlier pending video
and a later pending still. It claims the still while startup is
pending and sees the video with zero attempts after a failed launch.
All nine classification tests passed. The first full library run
failed two maintenance timing assertions outside the classifier.
The four-thread rerun passed 357 tests, with 10 opt-in tests skipped.
Strict Clippy for the library and tests passed.

## Held-out dataset availability

The Muse handoff for issue #13 includes an empty held-out manifest. Muse
reported checking the 1.3 GB kit on disk and finding model checkpoints and
a repository checkout, with zero evaluation clips across the 17 labels.
Muse also reported that the maintainer declined access to the official
validation data on December 1, 2026. The neutral replay above remains
runtime evidence. Labeled accuracy remains unmeasured. Acceptance still
requires a separate, rights-cleared, human-annotated held-out set covering
all 17 labels and a neutral example.
