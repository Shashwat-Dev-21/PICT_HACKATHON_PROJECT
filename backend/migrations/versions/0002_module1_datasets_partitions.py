"""Module 1 dataset, versions, jobs, partitions, and statistics tables

Revision ID: 0002_module1
Revises: 0001_phase0
Create Date: 2027-01-02 01:45:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_module1"
down_revision: Union[str, None] = "0001_phase0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "hospitals",
        sa.Column(
            "hospital_type",
            sa.String(length=80),
            nullable=False,
            server_default="Simulated General Hospital",
        ),
    )
    op.add_column(
        "hospitals",
        sa.Column("contact_email", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "hospitals",
        sa.Column("group_code", sa.String(length=16), nullable=True),
    )
    op.create_index("ix_hospitals_group_code", "hospitals", ["group_code"], unique=False)

    op.create_table(
        "datasets",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("dataset_name", sa.String(length=200), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("storage_key", sa.String(length=500), nullable=False),
        sa.Column("storage_backend", sa.String(length=32), nullable=False),
        sa.Column("checksum", sa.String(length=64), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("row_count", sa.Integer(), nullable=False),
        sa.Column("column_count", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=255), nullable=False),
        sa.Column("dataset_version", sa.String(length=64), nullable=False),
        sa.Column("upload_status", sa.String(length=32), nullable=False),
        sa.Column("validation_report", sa.JSON(), nullable=False),
        sa.Column(
            "uploaded_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_datasets_storage_key", "datasets", ["storage_key"], unique=True)
    op.create_index("ix_datasets_checksum", "datasets", ["checksum"], unique=False)
    op.create_index("ix_datasets_upload_status", "datasets", ["upload_status"], unique=False)
    op.create_index("ix_datasets_is_archived", "datasets", ["is_archived"], unique=False)

    op.create_table(
        "dataset_versions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "dataset_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("datasets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("version_label", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("preprocessing_config", sa.JSON(), nullable=False),
        sa.Column("split_config", sa.JSON(), nullable=False),
        sa.Column("partition_config", sa.JSON(), nullable=False),
        sa.Column("feature_names", sa.JSON(), nullable=False),
        sa.Column("preprocessor_storage_key", sa.String(length=500), nullable=True),
        sa.Column("train_storage_key", sa.String(length=500), nullable=True),
        sa.Column("test_storage_key", sa.String(length=500), nullable=True),
        sa.Column("train_row_count", sa.Integer(), nullable=True),
        sa.Column("test_row_count", sa.Integer(), nullable=True),
        sa.Column("unique_train_patients", sa.Integer(), nullable=True),
        sa.Column("unique_test_patients", sa.Integer(), nullable=True),
        sa.Column("patient_overlap_count", sa.Integer(), nullable=True),
        sa.Column("removed_row_count", sa.Integer(), nullable=True),
        sa.Column("removal_reasons", sa.JSON(), nullable=False),
        sa.Column(
            "created_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("dataset_id", "version_number", name="uq_dataset_version_number"),
    )
    op.create_index("ix_dataset_versions_dataset_id", "dataset_versions", ["dataset_id"], unique=False)
    op.create_index("ix_dataset_versions_status", "dataset_versions", ["status"], unique=False)

    op.create_table(
        "preprocessing_jobs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "dataset_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("datasets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False),
        sa.Column("current_step", sa.String(length=120), nullable=False),
        sa.Column("config_hash", sa.String(length=64), nullable=True),
        sa.Column("validation_result", sa.JSON(), nullable=False),
        sa.Column("result_summary", sa.JSON(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_summary", sa.Text(), nullable=True),
        sa.Column(
            "created_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_preprocessing_jobs_dataset_id", "preprocessing_jobs", ["dataset_id"], unique=False)
    op.create_index(
        "ix_preprocessing_jobs_dataset_version_id",
        "preprocessing_jobs",
        ["dataset_version_id"],
        unique=False,
    )
    op.create_index("ix_preprocessing_jobs_status", "preprocessing_jobs", ["status"], unique=False)
    op.create_index("ix_preprocessing_jobs_config_hash", "preprocessing_jobs", ["config_hash"], unique=False)

    op.create_table(
        "hospital_dataset_partitions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "hospital_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("hospitals.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("total_samples", sa.Integer(), nullable=False),
        sa.Column("positive_samples", sa.Integer(), nullable=False),
        sa.Column("negative_samples", sa.Integer(), nullable=False),
        sa.Column("positive_ratio", sa.Float(), nullable=False),
        sa.Column("negative_ratio", sa.Float(), nullable=False),
        sa.Column("feature_summary", sa.JSON(), nullable=False),
        sa.Column("storage_key", sa.String(length=500), nullable=False),
        sa.Column("checksum", sa.String(length=64), nullable=False),
        sa.Column("partition_seed", sa.Integer(), nullable=False),
        sa.Column("distribution_strategy", sa.String(length=64), nullable=False),
        sa.Column("dirichlet_alpha", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "hospital_id",
            "dataset_version_id",
            name="uq_hospital_dataset_version_partition",
        ),
    )
    op.create_index(
        "ix_hospital_dataset_partitions_hospital_id",
        "hospital_dataset_partitions",
        ["hospital_id"],
        unique=False,
    )
    op.create_index(
        "ix_hospital_dataset_partitions_dataset_version_id",
        "hospital_dataset_partitions",
        ["dataset_version_id"],
        unique=False,
    )

    op.create_table(
        "dataset_statistics",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "dataset_version_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("dataset_versions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "hospital_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("hospitals.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("scope", sa.String(length=32), nullable=False),
        sa.Column("stats_payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_dataset_statistics_dataset_version_id",
        "dataset_statistics",
        ["dataset_version_id"],
        unique=False,
    )
    op.create_index(
        "ix_dataset_statistics_hospital_id",
        "dataset_statistics",
        ["hospital_id"],
        unique=False,
    )
    op.create_index(
        "ix_dataset_statistics_scope",
        "dataset_statistics",
        ["scope"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("dataset_statistics")
    op.drop_table("hospital_dataset_partitions")
    op.drop_table("preprocessing_jobs")
    op.drop_table("dataset_versions")
    op.drop_table("datasets")
    op.drop_index("ix_hospitals_group_code", table_name="hospitals")
    op.drop_column("hospitals", "group_code")
    op.drop_column("hospitals", "contact_email")
    op.drop_column("hospitals", "hospital_type")
