"""Module 2 ML model registry, training jobs, evaluations, history, and clinical predictions

Revision ID: 0003_module2
Revises: 0002_module1
Create Date: 2027-01-02 02:10:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_module2"
down_revision: Union[str, None] = "0002_module1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "ml_models",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("model_name", sa.String(length=200), nullable=False),
        sa.Column("model_type", sa.String(length=64), nullable=False),
        sa.Column("model_version", sa.String(length=64), nullable=False),
        sa.Column("training_type", sa.String(length=32), nullable=False),
        sa.Column(
            "hospital_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("hospitals.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("algorithm", sa.String(length=120), nullable=False),
        sa.Column("hyperparameters", sa.JSON(), nullable=False),
        sa.Column("feature_schema", sa.JSON(), nullable=False),
        sa.Column("metrics", sa.JSON(), nullable=False),
        sa.Column("calibration_data", sa.JSON(), nullable=False),
        sa.Column("global_feature_importance", sa.JSON(), nullable=False),
        sa.Column("artifact_storage_key", sa.String(length=500), nullable=True),
        sa.Column("artifact_storage_backend", sa.String(length=32), nullable=False),
        sa.Column("artifact_checksum", sa.String(length=64), nullable=True),
        sa.Column("training_duration_sec", sa.Float(), nullable=True),
        sa.Column("sample_count", sa.Integer(), nullable=False),
        sa.Column("positive_count", sa.Integer(), nullable=False),
        sa.Column("negative_count", sa.Integer(), nullable=False),
        sa.Column("training_status", sa.String(length=32), nullable=False),
        sa.Column("status_reason", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("model_name", "model_version", name="uq_ml_model_name_version"),
    )
    op.create_index("ix_ml_models_model_type", "ml_models", ["model_type"], unique=False)
    op.create_index("ix_ml_models_training_type", "ml_models", ["training_type"], unique=False)
    op.create_index("ix_ml_models_hospital_id", "ml_models", ["hospital_id"], unique=False)
    op.create_index("ix_ml_models_dataset_version_id", "ml_models", ["dataset_version_id"], unique=False)
    op.create_index("ix_ml_models_training_status", "ml_models", ["training_status"], unique=False)
    op.create_index("ix_ml_models_is_active", "ml_models", ["is_active"], unique=False)

    op.create_table(
        "model_training_jobs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("model_type", sa.String(length=64), nullable=False),
        sa.Column("training_type", sa.String(length=32), nullable=False),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "hospital_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("hospitals.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("hyperparameters", sa.JSON(), nullable=False),
        sa.Column("random_seed", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False),
        sa.Column("current_step", sa.String(length=120), nullable=False),
        sa.Column("config_hash", sa.String(length=64), nullable=True),
        sa.Column(
            "result_model_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("ml_models.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("error_summary", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_model_training_jobs_dataset_version_id", "model_training_jobs", ["dataset_version_id"], unique=False)
    op.create_index("ix_model_training_jobs_hospital_id", "model_training_jobs", ["hospital_id"], unique=False)
    op.create_index("ix_model_training_jobs_status", "model_training_jobs", ["status"], unique=False)
    op.create_index("ix_model_training_jobs_config_hash", "model_training_jobs", ["config_hash"], unique=False)

    op.create_table(
        "model_evaluations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "model_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("ml_models.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("evaluation_cohort", sa.String(length=64), nullable=False),
        sa.Column("threshold", sa.Float(), nullable=False),
        sa.Column("sample_count", sa.Integer(), nullable=False),
        sa.Column("positive_count", sa.Integer(), nullable=False),
        sa.Column("negative_count", sa.Integer(), nullable=False),
        sa.Column("metrics", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_model_evaluations_model_id", "model_evaluations", ["model_id"], unique=False)
    op.create_index("ix_model_evaluations_dataset_version_id", "model_evaluations", ["dataset_version_id"], unique=False)
    op.create_index("ix_model_evaluations_evaluation_cohort", "model_evaluations", ["evaluation_cohort"], unique=False)

    op.create_table(
        "model_training_history",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "model_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("ml_models.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("epoch", sa.Integer(), nullable=False),
        sa.Column("train_loss", sa.Float(), nullable=False),
        sa.Column("val_loss", sa.Float(), nullable=False),
        sa.Column("val_auroc", sa.Float(), nullable=True),
        sa.Column("is_best_epoch", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_model_training_history_model_id", "model_training_history", ["model_id"], unique=False)

    op.create_table(
        "clinical_predictions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "model_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("ml_models.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "hospital_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("hospitals.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("probability", sa.Float(), nullable=False),
        sa.Column("calibrated_probability", sa.Float(), nullable=True),
        sa.Column("predicted_class", sa.Integer(), nullable=False),
        sa.Column("risk_category", sa.String(length=32), nullable=False),
        sa.Column("threshold", sa.Float(), nullable=False),
        sa.Column("uncertainty_summary", sa.JSON(), nullable=False),
        sa.Column("explanation_summary", sa.JSON(), nullable=False),
        sa.Column(
            "created_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_clinical_predictions_model_id", "clinical_predictions", ["model_id"], unique=False)
    op.create_index("ix_clinical_predictions_dataset_version_id", "clinical_predictions", ["dataset_version_id"], unique=False)
    op.create_index("ix_clinical_predictions_hospital_id", "clinical_predictions", ["hospital_id"], unique=False)
    op.create_index("ix_clinical_predictions_created_by", "clinical_predictions", ["created_by"], unique=False)
    op.create_index("ix_clinical_predictions_created_at", "clinical_predictions", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("clinical_predictions")
    op.drop_table("model_training_history")
    op.drop_table("model_evaluations")
    op.drop_table("model_training_jobs")
    op.drop_table("ml_models")
