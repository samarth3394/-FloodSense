"""
PyTorch GRU Neural Network for Multi-Horizon Flood Risk Prediction.

Architecture:
  Input (batch, seq_len=7, input_size=14)
    -> Multi-layer GRU (hidden_size=64, num_layers=2, dropout=0.2)
    -> Last time-step hidden state h_T (batch, hidden_size)
    -> LayerNorm + Dropout
    -> Fully Connected Head: Linear(hidden_size -> 32) -> ReLU -> Dropout -> Linear(32 -> 3)
  Output:
    Raw logits of shape (batch, 3) corresponding to [24h, 48h, 72h] horizons.
    Apply sigmoid via `predict_proba()` to obtain probabilities in [0, 1].
"""

from typing import Any, Dict

import torch
import torch.nn as nn


class FloodSenseGRU(nn.Module):
    """Multi-horizon GRU binary classifier for 24h, 48h, and 72h flood-proxy risk."""

    def __init__(
        self,
        input_size: int,
        hidden_size: int = 64,
        num_layers: int = 2,
        dropout: float = 0.2,
        num_horizons: int = 3,
    ) -> None:
        super().__init__()
        self.input_size = input_size
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        self.dropout_rate = dropout
        self.num_horizons = num_horizons

        gru_dropout = dropout if num_layers > 1 else 0.0
        self.gru = nn.GRU(
            input_size=input_size,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=gru_dropout,
        )
        self.norm = nn.LayerNorm(hidden_size)
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(hidden_size, 32),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(32, num_horizons),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """
        Forward pass returning raw logits of shape (batch_size, num_horizons).
        Use with BCEWithLogitsLoss during training.
        """
        gru_out, _ = self.gru(x)
        # Extract final chronological time-step representation
        last_hidden = gru_out[:, -1, :]
        normalized = self.norm(last_hidden)
        logits = self.head(normalized)
        return logits

    @torch.no_grad()
    def predict_proba(self, x: torch.Tensor) -> torch.Tensor:
        """Return sigmoid probabilities of shape (batch_size, num_horizons) in [0, 1]."""
        logits = self.forward(x)
        return torch.sigmoid(logits)

    def get_config(self) -> Dict[str, Any]:
        """Return serializable architecture hyperparameters."""
        return {
            "input_size": self.input_size,
            "hidden_size": self.hidden_size,
            "num_layers": self.num_layers,
            "dropout": self.dropout_rate,
            "num_horizons": self.num_horizons,
        }
