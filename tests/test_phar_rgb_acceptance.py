import json
from pathlib import Path
import tempfile
import unittest

from tests.phar_rgb_acceptance import labeled_clips, summarize_labeled


class LabeledAcceptanceTests(unittest.TestCase):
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
        self.assertEqual(results["neutral"], {
            "clips": 1, "windows": 2, "windows_at_or_above_0_70": 1,
        })
