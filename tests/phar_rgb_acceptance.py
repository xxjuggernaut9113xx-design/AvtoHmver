"""Opt-in real-video RGB acceptance probe; no readiness marker is fabricated.

Run with the private managed Python after arranging environment/upstream,
environment/checkpoints/timeSformer.pth and its pinned dependencies. Videos and
checkpoint remain outside the repository. For labeled evaluation, supply a
private --labeled-manifest JSON array of {"video": "relative/or/absolute/path",
"label": "model-label-or-neutral"} entries. Label each clip consistently over
the first 14 seconds. Run --check-manifest first to verify all required labels,
readable files, and distinct bytes without loading the model. Labeled reports
use clip hashes in place of file paths. Labeled evaluation exits unsuccessfully
if any class lacks a correct top-1 prediction or no neutral windows were decoded.
"""
import argparse
import contextlib
import hashlib
import importlib.metadata
import importlib.util
import json
from pathlib import Path
import sys
import time
import traceback


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(8 * 1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def labeled_clips(manifest, labels):
    entries = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(entries, list) or not entries:
        raise ValueError("The labeled manifest must be a nonempty JSON array.")
    clips = {}
    for entry in entries:
        if not isinstance(entry, dict) or entry.get("label") not in (*labels, "neutral"):
            raise ValueError("Every clip must have a model label or the neutral label.")
        video = entry.get("video")
        if not isinstance(video, str) or not video.strip():
            raise ValueError("Every labeled clip must have a video path.")
        path = (manifest.parent / video).resolve()
        if path in clips:
            raise ValueError("A labeled clip path occurs more than once.")
        clips[path] = entry["label"]
    return clips


def check_manifest(clips, labels):
    counts = dict.fromkeys((*labels, "neutral"), 0)
    for label in clips.values():
        counts[label] += 1
    missing = [label for label, count in counts.items() if count == 0]
    if missing:
        raise ValueError("Missing manifest labels: " + ", ".join(missing))
    checked = set()
    for index, (path, label) in enumerate(clips.items(), start=1):
        try:
            if not path.is_file() or path.stat().st_size == 0:
                raise ValueError(f"Clip {index} ({label}) must be a nonempty file.")
            digest = sha256(path)
        except OSError:
            raise ValueError(f"Clip {index} ({label}) could not be read.") from None
        if digest in checked:
            raise ValueError(f"Clip {index} ({label}) duplicates another clip's bytes.")
        checked.add(digest)
    return counts


def summarize_labeled(videos, labels):
    by_label = {label: {"clips": 0, "windows": 0, "correct_top1": 0} for label in labels}
    neutral = {"clips": 0, "windows": 0, "windows_at_or_above_0_70": 0}
    for clip in videos:
        expected = clip["expected_label"]
        windows = clip["result"]["windows"]
        if expected == "neutral":
            neutral["clips"] += 1
            neutral["windows"] += len(windows)
            neutral["windows_at_or_above_0_70"] += sum(w["score"] >= 0.70 for w in windows)
            continue
        row = by_label[expected]
        row["clips"] += 1
        row["windows"] += len(windows)
        row["correct_top1"] += sum(w["label"] == expected for w in windows)
    missing = [label for label, row in by_label.items() if not row["correct_top1"]]
    return {
        "by_label": by_label,
        "labels_without_correct_top1": missing,
        "neutral": neutral,
        "label_coverage_passed": not missing and neutral["windows"] > 0,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--environment", type=Path)
    clips = parser.add_mutually_exclusive_group(required=True)
    clips.add_argument("--video", type=Path, action="append")
    clips.add_argument("--labeled-manifest", type=Path)
    parser.add_argument("--check-manifest", action="store_true")
    parser.add_argument("--device", choices=("cpu", "cuda:0"), default="cpu")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.check_manifest and not args.labeled_manifest:
        parser.error("--check-manifest requires --labeled-manifest.")
    if not args.check_manifest and (args.environment is None or args.output is None):
        parser.error("Inference requires --environment and --output.")
    worker = Path(__file__).resolve().parents[1] / "workers/action_worker.py"
    spec = importlib.util.spec_from_file_location("phar_rgb_worker", worker)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    try:
        labeled = args.labeled_manifest is not None
        labeled_inputs = labeled_clips(args.labeled_manifest, module.LABELS) if labeled else None
        if labeled:
            counts = check_manifest(labeled_inputs, module.LABELS)
    except OSError as error:
        parser.error("The labeled manifest could not be read." if labeled else str(error))
    except ValueError as error:
        parser.error(str(error))
    if args.check_manifest:
        print(json.dumps({"manifest_valid": True, "accuracy_evaluated": False, "clips_by_label": counts}))
        return 0
    clips = labeled_inputs.items() if labeled else ((video, None) for video in args.video)
    checkpoint = args.environment / "checkpoints/timeSformer.pth"
    report = dict(device=args.device, python=sys.version, executable=sys.executable,
                  worker_sha256=sha256(worker), videos=[], accuracy_evaluated=False,
                  checkpoint_bytes=checkpoint.stat().st_size,
                  checkpoint_sha256=sha256(checkpoint))
    assert report["checkpoint_bytes"] == 970440477
    assert report["checkpoint_sha256"] == "184163c9c527113432dc6bfb639e1e604614186d243a6006016772455024378f"
    report["packages"] = {name: importlib.metadata.version(name) for name in (
        "torch", "torchvision", "numpy", "mmcv", "opencv-python", "einops")}
    try:
        start = time.perf_counter()
        with contextlib.redirect_stdout(sys.stderr):
            model = module.RGBModel(args.environment.resolve(), args.device)
        report["load_secs"] = time.perf_counter() - start
        report["cuda_available"] = model.torch.cuda.is_available()
        if args.device != "cpu":
            report["gpu"] = model.torch.cuda.get_device_name(0)
            model.torch.cuda.reset_peak_memory_stats()
        evaluated_hashes = set()
        for video, label in clips:
            fingerprint = sha256(video)
            if labeled and fingerprint in evaluated_hashes:
                raise ValueError("Two labeled clips have identical bytes.")
            evaluated_hashes.add(fingerprint)
            start = time.perf_counter()
            with contextlib.redirect_stdout(sys.stderr):
                result = model.predict(video.resolve(), [(0, 14)])
            clip_report = dict(sha256=fingerprint, elapsed_secs=time.perf_counter() - start,
                               result=result)
            if labeled:
                clip_report["expected_label"] = label
            else:
                clip_report["path"] = str(video.resolve())
            report["videos"].append(clip_report)
        if labeled:
            report["labeled_results"] = summarize_labeled(report["videos"], module.LABELS)
            report["accuracy_evaluated"] = True
        if args.device != "cpu":
            report["peak_allocated_bytes"] = model.torch.cuda.max_memory_allocated()
            report["peak_reserved_bytes"] = model.torch.cuda.max_memory_reserved()
        report["passed"] = not labeled or report["labeled_results"]["label_coverage_passed"]
    except Exception as error:
        report["passed"] = False
        report["error"] = type(error).__name__ if labeled else str(error)
        if labeled:
            print(f"Labeled evaluation failed ({type(error).__name__}).", file=sys.stderr)
        else:
            traceback.print_exc()
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    print(json.dumps(report, separators=(",", ":"), allow_nan=False))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
