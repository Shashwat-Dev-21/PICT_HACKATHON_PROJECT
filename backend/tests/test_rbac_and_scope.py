from app.models.entities import Hospital
from tests.conftest import login_as


def test_unauthenticated_access_rejected(client):
    assert client.get("/api/v1/hospitals").status_code == 401
    assert client.get("/api/v1/users").status_code == 401
    assert client.get("/api/v1/dashboard/overview").status_code == 401
    assert client.get("/api/v1/audit").status_code == 401


def test_doctor_role_restrictions(client):
    login_as(client, "doctor@mednexus.ai", "Doctor@123")
    assert client.get("/api/v1/dashboard/overview").status_code == 200
    assert client.get("/api/v1/hospitals").status_code == 403
    assert client.get("/api/v1/users").status_code == 403
    assert client.get("/api/v1/audit").status_code == 403
    assert client.get("/api/v1/access-requests").status_code == 403


def test_privacy_officer_permissions(client):
    login_as(client, "privacy@mednexus.ai", "Privacy@123")
    assert client.get("/api/v1/hospitals").status_code == 200
    assert client.get("/api/v1/audit").status_code == 200
    assert client.get("/api/v1/users").status_code == 403


def test_hospital_admin_scoped_to_assigned_hospital(client, db_session):
    csrf = login_as(client, "hospital@mednexus.ai", "Hospital@123")

    list_res = client.get("/api/v1/hospitals")
    assert list_res.status_code == 200
    items = list_res.json()["items"]
    assert len(items) == 1
    assert items[0]["hospital_code"] == "H-001"

    h1 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()
    h2 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-002").first()

    # Own hospital update allowed
    own_patch = client.patch(
        f"/api/v1/hospitals/{h1.id}",
        json={"status": "offline"},
        headers={"X-CSRF-Token": csrf},
    )
    assert own_patch.status_code == 200
    assert own_patch.json()["status"] == "offline"

    # Other hospital read & update strictly forbidden
    assert client.get(f"/api/v1/hospitals/{h2.id}").status_code == 403
    other_patch = client.patch(
        f"/api/v1/hospitals/{h2.id}",
        json={"status": "offline"},
        headers={"X-CSRF-Token": csrf},
    )
    assert other_patch.status_code == 403


def test_admin_sees_all_15_simulated_hospitals(client):
    login_as(client, "admin@mednexus.ai", "Admin@123")
    res = client.get("/api/v1/hospitals")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 15
    assert all(item["is_simulated"] is True for item in body["items"])

    overview = client.get("/api/v1/dashboard/overview")
    assert overview.status_code == 200
    ov = overview.json()
    assert ov["network"]["total_hospitals"] == 15
    assert ov["federated_learning"]["module_ready"] is False
