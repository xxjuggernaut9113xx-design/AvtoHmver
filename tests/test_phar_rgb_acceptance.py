import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from tests.phar_rgb_acceptance import check_manifest, labeled_clips, summarize_labeled
from workers.action_worker import LABELS


class LabeledAcceptanceTests(unittest.TestCase):
    def test_inference_checks_label_coverage_before_accessing_environment(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / "partial.json"
            manifest.write_text(json.dumps([
                {"video": "neutral.mp4", "label": "neutral"}
            ]), encoding="utf-8")
            output = root / "result.json"
            result = subprocess.run([
                sys.executable, "-m", "tests.phar_rgb_acceptance",
                "--environment", str(root / "unavailable"),
                "--labeled-manifest", str(manifest), "--output", str(output),
            ], text=True, capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("Missing manifest labels:", result.stderr)
            self.assertNotIn(str(root), result.stderr)
            self.assertFalse(output.exists())

    def test_cli_preflights_all_worker_labels_without_a_managed_environment(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            labels = (*LABELS, "neutral")
            for index in range(len(labels)):
                (root / f"{index}.mp4").write_bytes(f"synthetic file {index}".encode())
            manifest = root / "clips.json"
            manifest.write_text(json.dumps([
                {"video": f"{index}.mp4", "label": label} for index, label in enumerate(labels)
            ]), encoding="utf-8")
            result = subprocess.run([
                sys.executable, "-m", "tests.phar_rgb_acceptance", "--check-manifest",
                "--labeled-manifest", str(manifest),
            ], check=True, text=True, capture_output=True)
            self.assertEqual(json.loads(result.stdout), {
                "manifest_valid": True, "accuracy_evaluated": False,
                "clips_by_label": {label: 1 for label in labels},
            })
            self.assertNotIn(str(root), result.stdout)

    def test_manifest_check_reports_missing_labels_and_neutral_before_reading(self):
        with self.assertRaisesRegex(ValueError, "position-b, neutral"):
            check_manifest({Path("missing.mp4"): "position-a"}, ("position-a", "position-b"))

    def test_manifest_check_accepts_distinct_bytes_and_rejects_duplicates_and_missing_files(self):
        with tempfile.TemporaryDirectory() as directory:
            first, second = (Path(directory) / name for name in ("first.mp4", "second.mp4"))
            first.write_bytes(b"first fixture")
            second.write_bytes(b"second fixture")
            entries = {first: "position-a", second: "neutral"}
            self.assertEqual(check_manifest(entries, ("position-a",)), {"position-a": 1, "neutral": 1})
            second.write_bytes(first.read_bytes())
            with self.assertRaisesRegex(ValueError, "Clip 2 \\(neutral\\) duplicates"):
                check_manifest(entries, ("position-a",))
            second.unlink()
            with self.assertRaisesRegex(ValueError, "Clip 2 \\(neutral\\) must be a nonempty file"):
                check_manifest(entries, ("position-a",))

    def test_manifest_rejects_duplicate_clip_with_conflicting_labels(self):
        with tempfile.TemporaryDirectory() as directory:
            manifest = Path(directory) / "clips.json"
            manifest.write_text(json.dumps([
                {"video": "one.mp4", "label": "position-a"},
                {"video": "./one.mp4", "label": "neutral"},
            ]), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "more than once"):
                labeled_clips(manifest, ("position-a",))

    def test_summary_retains_missing_labels_and_counts_neutral_confidence(self):
        results = summarize_labeled([
            {"expected_label": "position-a", "result": {"windows": [
                {"label": "position-a", "score": 0.8},
                {"label": "position-b", "score": 0.79},
            ]}},
            {"expected_label": "neutral", "result": {"windows": [
                {"label": "position-b", "score": 0.70},
                {"label": "position-b", "score": 0.69},
            ]}},
        ], ("position-a", "position-b"))
        self.assertEqual(results["by_label"]["position-a"]["correct_top1"], 1)
        self.assertEqual(results["labels_without_correct_top1"], ["position-b"])
        self.assertFalse(results["label_coverage_passed"])
        self.assertEqual(results["neutral"], {
            "clips": 1, "windows": 2, "windows_at_or_above_0_70": 1,
        })

    def test_summary_requires_decoded_neutral_windows_even_when_all_labels_were_correct(self):
        clips = [
            {"expected_label": "position-a", "result": {"windows": [
                {"label": "position-a", "score": 0.8},
            ]}},
            {"expected_label": "neutral", "result": {"windows": []}},
        ]
        self.assertFalse(summarize_labeled(clips, ("position-a",))["label_coverage_passed"])
        clips[1]["result"]["windows"] = [{"label": "position-a", "score": 0.2}]
        self.assertTrue(summarize_labeled(clips, ("position-a",))["label_coverage_passed"])
