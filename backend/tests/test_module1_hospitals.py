from app.database.seed import seed_simulated_hospitals
from app.models.entities import Hospital
from tests.conftest import login_as


def test_seed_creates_exactly_15_idempotent_hospitals(db_session):
    assert db_session.query(Hospital).count() == 15
    # Re-run seeding: must not duplicate
    seed_simulated_hospitals(db_session)
    assert db_session.query(Hospital).count() == 15

    h10 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-010").first()
    h14 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-014").first()
    h01 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()

    assert h10.status == "offline"
    assert h14.status == "offline"
    assert h01.status == "online"
    assert h01.group_code == "G-01"
    assert h01.is_simulated is True


def test_hospital_permissions_and_status_endpoint(client, db_session):
    # Doctor cannot read or modify hospitals
    doc_csrf = login_as(client, "doctor@mednexus.ai", "Doctor@123")
    assert client.get("/api/v1/hospitals").status_code == 403
    h1 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()
    assert (
        client.patch(
            f"/api/v1/hospitals/{h1.id}/status",
            json={"status": "offline"},
            headers={"X-CSRF-Token": doc_csrf},
        ).status_code
        == 403
    )

    # Privacy officer can read hospitals, cannot modify status
    priv_csrf = login_as(client, "privacy@mednexus.ai", "Privacy@123")
    assert client.get("/api/v1/hospitals?sort_by=hospital_code&sort_dir=asc").status_code == 200
    assert (
        client.patch(
            f"/api/v1/hospitals/{h1.id}/status",
            json={"status": "offline"},
            headers={"X-CSRF-Token": priv_csrf},
        ).status_code
        == 403
    )

    # Hospital admin can update own status via /status, forbidden on H-002
    hosp_csrf = login_as(client, "hospital@mednexus.ai", "Hospital@123")
    h2 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-002").first()

    own_res = client.patch(
        f"/api/v1/hospitals/{h1.id}/status",
        json={"status": "offline"},
        headers={"X-CSRF-Token": hosp_csrf},
    )
    assert own_res.status_code == 200
    assert own_res.json()["status"] == "offline"

    assert client.get(f"/api/v1/hospitals/{h2.id}/statistics").status_code == 403
    assert client.get(f"/api/v1/hospitals/{h2.id}/datasets").status_code == 403
