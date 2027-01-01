from uuid import UUID

from app.models.entities import Hospital
from app.services.dataset_job_service import DatasetModuleService
from app.services.storage_service import compute_sha256
from scripts.generate_synthetic_uci_fixture import generate_synthetic_uci_dataframe
from tests.conftest import login_as


def test_dataset_upload_validation_preview_and_archival(client):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")

    # Reject non-CSV extension
    bad_ext = client.post(
        "/api/v1/datasets/upload",
        data={"dataset_name": "Bad Ext"},
        files={"file": ("malware.exe", b"abc", "application/octet-stream")},
        headers={"X-CSRF-Token": csrf},
    )
    assert bad_ext.status_code == 400

    # Reject empty CSV
    empty_csv = client.post(
        "/api/v1/datasets/upload",
        data={"dataset_name": "Empty CSV"},
        files={"file": ("empty.csv", b"", "text/csv")},
        headers={"X-CSRF-Token": csrf},
    )
    assert empty_csv.status_code == 400

    # Valid synthetic UCI fixture CSV upload
    df = generate_synthetic_uci_dataframe(n_patients=120, seed=11)
    csv_bytes = df.to_csv(index=False).encode("utf-8")
    expected_checksum = compute_sha256(csv_bytes)

    upload = client.post(
        "/api/v1/datasets/upload",
        data={
            "dataset_name": "Synthetic Diabetes Dev Fixture",
            "source": "Synthetic Dev Fixture (Not Original UCI)",
            "dataset_version": "v1.0-dev",
            "is_simulated": "true",
        },
        files={"file": ("synthetic_diabetes.csv", csv_bytes, "text/csv")},
        headers={"X-CSRF-Token": csrf},
    )
    assert upload.status_code == 201, upload.text
    ds = upload.json()
    assert ds["checksum"] == expected_checksum
    assert ds["upload_status"] == "validated"
    assert ds["row_count"] == len(df)

    # Preview must NEVER expose patient_nbr or encounter_id
    preview = client.get(f"/api/v1/datasets/{ds['id']}/preview?limit=5")
    assert preview.status_code == 200
    prev_body = preview.json()
    assert "patient_nbr" not in prev_body["columns"]
    assert "encounter_id" not in prev_body["columns"]
    assert len(prev_body["rows"]) == 5

    # Doctor cannot upload or delete datasets
    doc_csrf = login_as(client, "doctor@mednexus.ai", "Doctor@123")
    assert (
        client.delete(
            f"/api/v1/datasets/{ds['id']}",
            headers={"X-CSRF-Token": doc_csrf},
        ).status_code
        == 403
    )

    # Admin archives dataset cleanly
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    arch = client.delete(
        f"/api/v1/datasets/{ds['id']}",
        headers={"X-CSRF-Token": csrf},
    )
    assert arch.status_code == 200
    assert client.get(f"/api/v1/datasets/{ds['id']}").status_code == 404


def test_full_end_to_end_preprocess_jobs_statistics_partitions_and_isolation(
    client, db_session, test_storage
):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")

    df = generate_synthetic_uci_dataframe(n_patients=220, seed=55)
    csv_bytes = df.to_csv(index=False).encode("utf-8")

    upload = client.post(
        "/api/v1/datasets/upload",
        data={
            "dataset_name": "E2E Synthetic Diabetes",
            "source": "Synthetic Test Fixture",
            "is_simulated": "true",
        },
        files={"file": ("e2e.csv", csv_bytes, "text/csv")},
        headers={"X-CSRF-Token": csrf},
    )
    assert upload.status_code == 201
    dataset_id = upload.json()["id"]

    # Trigger preprocessing job (TestClient runs FastAPI BackgroundTasks before returning)
    prep_res = client.post(
        f"/api/v1/datasets/{dataset_id}/preprocess",
        json={"dirichlet_alpha": 0.4, "partition_seed": 42, "min_samples_per_hospital": 3},
        headers={"X-CSRF-Token": csrf},
    )
    assert prep_res.status_code == 202
    job_id = prep_res.json()["id"]

    job_check = client.get(f"/api/v1/preprocessing-jobs/{job_id}")
    assert job_check.status_code == 200
    job_body = job_check.json()
    assert job_body["status"] == "completed"
    assert job_body["progress"] == 100
    assert job_body["result_summary"]["num_partitions"] == 15
    assert job_body["result_summary"]["patient_overlap_count"] == 0

    # Duplicate identical config reuses completed job safely without duplicate versions
    dup_res = client.post(
        f"/api/v1/datasets/{dataset_id}/preprocess",
        json={"dirichlet_alpha": 0.4, "partition_seed": 42, "min_samples_per_hospital": 3},
        headers={"X-CSRF-Token": csrf},
    )
    assert dup_res.status_code == 202
    assert dup_res.json()["id"] == job_id

    # Verify global statistics & distribution
    stats_res = client.get(f"/api/v1/datasets/{dataset_id}/statistics")
    assert stats_res.status_code == 200
    stats = stats_res.json()["statistics"]
    assert stats["patient_overlap_count"] == 0
    assert stats["missing_values_after_preprocessing"] == 0
    assert stats["training_records"] + stats["test_records"] == stats["total_processed_records"]

    dist_res = client.get(f"/api/v1/datasets/{dataset_id}/distribution")
    assert dist_res.status_code == 200
    assert len(dist_res.json()["hospitals"]) == 15

    # Verify 15 partitions & hospital isolation
    parts_res = client.get(f"/api/v1/datasets/{dataset_id}/partitions")
    assert parts_res.status_code == 200
    parts = parts_res.json()
    assert len(parts) == 15

    h1_part = next(p for p in parts if p["hospital_code"] == "H-001")
    h2_part = next(p for p in parts if p["hospital_code"] == "H-002")

    # Reusable Module 2/3 loader contract works
    version_id = UUID(job_body["dataset_version_id"])
    bundle = DatasetModuleService(db_session, test_storage).load_version_training_bundle(version_id)
    assert len(bundle["X_train"]) == stats["training_records"]
    assert len(bundle["X_test"]) == stats["test_records"]
    part_df = DatasetModuleService(db_session, test_storage).load_partition_dataframe(UUID(h1_part["id"]))
    assert len(part_df) == h1_part["total_samples"]

    # Hospital Admin can only see H-001 partition and gets 403 on H-002 partition
    login_as(client, "hospital@mednexus.ai", "Hospital@123")
    scoped_parts = client.get(f"/api/v1/datasets/{dataset_id}/partitions")
    assert scoped_parts.status_code == 200
    assert len(scoped_parts.json()) == 1
    assert scoped_parts.json()[0]["hospital_code"] == "H-001"
    assert client.get(f"/api/v1/partitions/{h1_part['id']}").status_code == 200
    assert client.get(f"/api/v1/partitions/{h2_part['id']}").status_code == 403

    h1 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()
    h1_stats = client.get(f"/api/v1/hospitals/{h1.id}/statistics")
    assert h1_stats.status_code == 200
    assert h1_stats.json()["has_statistics"] is True
    assert h1_stats.json()["statistics"]["total_assigned_samples"] == h1_part["total_samples"]


def test_failed_job_persists_error_state(client):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    # Upload valid header CSV with only 2 rows -> fails minimum patient split requirement during job
    tiny_csv = (
        "encounter_id,patient_nbr,discharge_disposition_id,age,readmitted\n"
        "1,100,1,[50-60),<30\n"
        "2,101,1,[60-70),NO\n"
    ).encode("utf-8")
    up = client.post(
        "/api/v1/datasets/upload",
        data={"dataset_name": "Tiny Dataset"},
        files={"file": ("tiny.csv", tiny_csv, "text/csv")},
        headers={"X-CSRF-Token": csrf},
    )
    assert up.status_code == 201
    ds_id = up.json()["id"]

    prep = client.post(
        f"/api/v1/datasets/{ds_id}/preprocess",
        json={},
        headers={"X-CSRF-Token": csrf},
    )
    assert prep.status_code == 202
    job_id = prep.json()["id"]

    status_res = client.get(f"/api/v1/preprocessing-jobs/{job_id}").json()
    assert status_res["status"] == "failed"
    assert status_res["error_summary"]
