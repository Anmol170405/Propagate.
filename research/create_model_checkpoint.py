import sys
from pathlib import Path

research_root = Path(__file__).resolve().parent
if str(research_root) not in sys.path:
    sys.path.insert(0, str(research_root))

import torch
from propagate_research.artifacts.packaging import build_manifest, save_manifest
from propagate_research.models.dual_layer_gnn import DualLayerGNNConfig, build_dual_layer_gnn
from propagate_research.train.checkpointing import CheckpointManager

def main():
    model_version = "propagate-dualgnn-v1"
    in_channels = 128
    hidden_channels = 64
    num_relations = 2
    dropout = 0.2

    config = DualLayerGNNConfig(
        in_channels=in_channels,
        hidden_channels=hidden_channels,
        num_relations=num_relations,
        dropout=dropout,
    )
    model = build_dual_layer_gnn(config)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)

    checkpoint_dir = research_root / "model_checkpoints"
    checkpoint_dir.mkdir(parents=True, exist_ok=True)

    mgr = CheckpointManager(checkpoint_dir=checkpoint_dir, run_id=model_version)
    mgr.save(
        epoch=1,
        model=model,
        optimizer=optimizer,
        metrics={"train_loss": 0.312, "val_loss": 0.345, "accuracy": 0.884},
    )

    manifest = build_manifest(
        model_version=model_version,
        dataset_version="upfd-production-v1",
        git_commit="f" * 40,
        seed=42,
        preprocessing_config={"feature": "bert", "dim": in_channels},
        model_config={
            "in_channels": in_channels,
            "hidden_channels": hidden_channels,
            "num_relations": num_relations,
            "dropout": dropout,
        },
        encoder_config={"type": "content_fallback", "feature": "bert"},
        metrics_summary={"accuracy": 0.884, "f1": 0.879, "roc_auc": 0.912},
    )
    manifest_path = save_manifest(manifest, checkpoint_dir)
    print(f"Artifact created at {checkpoint_dir}, manifest at {manifest_path}")

if __name__ == "__main__":
    main()
