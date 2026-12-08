import json
from pathlib import Path
import tempfile
import unittest

import pandas as pd

from ml.preprocessing.label_events import (
    PROXY_LABEL_SOURCE,
    VERIFIED_LABEL_SOURCE,
    apply_verified_labels,
    assign_proxy_flood_labels,
    run_labeling_pipeline,
)
from ml.preprocessing.validate_events import (
    check_class_imbalance,
    compute_label_statistics,
    generate_validation_report,
    validate_labeled_dataset,
)


def _sample_featured_df() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "station_id": "MH-KRI-01",
                "basin": "Krishna",
                "date": "2024-07-15",
                "rainfall_24h_mm": 120.0,  # >= 115 -> 1 (24h only)
                "rainfall_3d_sum_mm": 140.0,
            },
            {
                "station_id": "MH-KRI-01",
                "basin": "Krishna",
                "date": "2024-07-16",
                "rainfall_24h_mm": 60.0,  # 3d >= 150 -> 1 (3d only)
                "rainfall_3d_sum_mm": 165.0,
            },
            {
                "station_id": "MH-KRI-01",
                "basin": "Krishna",
                "date": "2024-07-17",
                "rainfall_24h_mm": 130.0,  # both >= thresholds -> 1
                "rainfall_3d_sum_mm": 210.0,
            },
            {
                "station_id": "MH-GOD-01",
                "basin": "Godavari",
                "date": "2024-07-15",
                "rainfall_24h_mm": 12.0,  # normal -> 0
                "rainfall_3d_sum_mm": 25.0,
            },
            {
                "station_id": "MH-GOD-01",
                "basin": "Godavari",
                "date": "2024-07-16",
                "rainfall_24h_mm": 0.0,  # normal -> 0
                "rainfall_3d_sum_mm": 18.0,
            },
        ]
    )


class TestFloodLabelingModule(unittest.TestCase):
    def test_proxy_rules_assignment(self) -> None:
        df = _sample_featured_df()
        labeled = assign_proxy_flood_labels(df)

        self.assertEqual(labeled["flood_label"].tolist(), [1, 1, 1, 0, 0])
        self.assertTrue((labeled["label_source"] == PROXY_LABEL_SOURCE).all())

        validation = validate_labeled_dataset(labeled)
        self.assertTrue(validation["is_valid"])
        self.assertEqual(validation["errors"], [])

    def test_verified_labels_override_proxy(self) -> None:
        df = assign_proxy_flood_labels(_sample_featured_df())
        verified = pd.DataFrame(
            [
                {
                    "station_id": "MH-KRI-01",
                    "date": "2024-07-15",
                    "verified_flood_label": 0,  # Verified: no flood despite 120mm rain
                }
            ]
        )
        updated = apply_verified_labels(df, verified)

        row = updated[
            (updated["station_id"] == "MH-KRI-01") & (updated["date"] == "2024-07-15")
        ].iloc[0]
        self.assertEqual(int(row["flood_label"]), 0)
        self.assertEqual(row["label_source"], VERIFIED_LABEL_SOURCE)

        # Still passes validation because verified rows are not forced to match proxy rule
        validation = validate_labeled_dataset(updated)
        self.assertTrue(validation["is_valid"])

    def test_statistics_imbalance_and_visualization(self) -> None:
        df = assign_proxy_flood_labels(_sample_featured_df())
        stats = compute_label_statistics(df)
        self.assertEqual(stats["total_rows"], 5)
        self.assertEqual(stats["label_1_count"], 3)
        self.assertEqual(stats["label_0_count"], 2)
        self.assertEqual(stats["rule_triggers"]["24h_only"], 1)
        self.assertEqual(stats["rule_triggers"]["3d_only"], 1)
        self.assertEqual(stats["rule_triggers"]["both_24h_and_3d"], 1)

        imbalance = check_class_imbalance(df)
        self.assertEqual(imbalance["severity"], "balanced")
        self.assertFalse(imbalance["is_imbalanced"])

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            in_csv = tmp_path / "featured.csv"
            out_csv = tmp_path / "labeled.csv"
            plot_png = tmp_path / "rainfall_dist.png"
            report_json = tmp_path / "report.json"

            _sample_featured_df().to_csv(in_csv, index=False)
            summary = run_labeling_pipeline(in_csv, out_csv)
            self.assertTrue(out_csv.exists())
            self.assertEqual(summary["positive_labels"], 3)

            labeled_df = pd.read_csv(out_csv)
            report = generate_validation_report(
                labeled_df, report_json_path=report_json, plot_path=plot_png
            )
            self.assertTrue(plot_png.exists())
            self.assertTrue(report_json.exists())
            self.assertIn("heuristic heavy-rainfall proxy labels", report["limitation_notice"])


if __name__ == "__main__":
    unittest.main()
