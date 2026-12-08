"""Data preprocessing and feature engineering package for FloodSense."""

from ml.preprocessing.cleaner import (
    handle_missing_values,
    load_weather_csv,
    remove_duplicates,
    validate_and_clean_weather,
)
from ml.preprocessing.features import FEATURE_COLUMNS, engineer_weather_features
from ml.preprocessing.label_events import (
    PROXY_LABEL_SOURCE,
    RAINFALL_24H_THRESHOLD_MM,
    RAINFALL_3D_THRESHOLD_MM,
    VERIFIED_LABEL_SOURCE,
    apply_verified_labels,
    assign_proxy_flood_labels,
    run_labeling_pipeline,
    save_labeled_dataset,
)
from ml.preprocessing.sequence import (
    chronological_split,
    create_gru_sequences,
    fit_and_apply_scaler,
    run_preprocessing_pipeline,
    save_preprocessing_artifacts,
)
from ml.preprocessing.validate_events import (
    check_class_imbalance,
    compute_label_statistics,
    generate_validation_report,
    validate_labeled_dataset,
    visualize_rainfall_distribution,
)

__all__ = [
    "FEATURE_COLUMNS",
    "RAINFALL_24H_THRESHOLD_MM",
    "RAINFALL_3D_THRESHOLD_MM",
    "PROXY_LABEL_SOURCE",
    "VERIFIED_LABEL_SOURCE",
    "load_weather_csv",
    "remove_duplicates",
    "validate_and_clean_weather",
    "handle_missing_values",
    "engineer_weather_features",
    "assign_proxy_flood_labels",
    "apply_verified_labels",
    "save_labeled_dataset",
    "run_labeling_pipeline",
    "validate_labeled_dataset",
    "compute_label_statistics",
    "check_class_imbalance",
    "visualize_rainfall_distribution",
    "generate_validation_report",
    "chronological_split",
    "fit_and_apply_scaler",
    "create_gru_sequences",
    "save_preprocessing_artifacts",
    "run_preprocessing_pipeline",
]
