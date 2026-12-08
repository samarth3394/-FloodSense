"""
End-to-end ML training CLI for FloodSense:
  Raw Open-Meteo CSV -> Cleaning & Feature Engineering -> Proxy Labeling -> PyTorch GRU Training.
"""

import argparse
from pathlib import Path
import sys

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from ml.preprocessing import (  # noqa: E402
    assign_proxy_flood_labels,
    engineer_weather_features,
    handle_missing_values,
    load_weather_csv,
    remove_duplicates,
    validate_and_clean_weather,
)
from ml.training.train_gru import train_and_evaluate_gru  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Train FloodSense PyTorch GRU model.")
    parser.add_argument(
        "--input-csv",
        default=str(_REPO_ROOT / "datasets" / "raw" / "weather_historical.csv"),
        help="Path to raw Open-Meteo historical CSV.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(_REPO_ROOT / "ml" / "models"),
        help="Directory to save best_gru_model.pt, scaler.pkl, config, and metrics.",
    )
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--seq-len", type=int, default=7)
    args = parser.parse_args()

    raw_df = load_weather_csv(args.input_csv)
    deduped_df, _ = remove_duplicates(raw_df)
    cleaned_df = handle_missing_values(validate_and_clean_weather(deduped_df))
    featured_df = engineer_weather_features(cleaned_df)
    labeled_df = assign_proxy_flood_labels(featured_df)

    result = train_and_evaluate_gru(
        labeled_data=labeled_df,
        artifacts_dir=args.output_dir,
        sequence_length=args.seq_len,
        max_epochs=args.epochs,
    )
    print("Training complete:", result["artifacts"])


if __name__ == "__main__":
    main()
