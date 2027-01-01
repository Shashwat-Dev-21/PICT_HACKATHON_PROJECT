from app.models.entities import Hospital
from tests.conftest import login_as


def test_access_request_approval_and_audit_logging(client, db_session):
    submit = client.post(
        "/api/v1/auth/request-access",
        json={
            "full_name": "Dr. Meera Joshi",
            "email": "meera.joshi@hospital.org",
            "password": "StrongPassword@123",
            "confirm_password": "StrongPassword@123",
            "organization": "Apollo City Medical Centre",
            "requested_role": "doctor",
            "reason": "Need clinical readmission prediction workspace access.",
        },
    )
    assert submit.status_code == 201
    req_id = submit.json()["id"]
    assert submit.json()["status"] == "pending"

    # Admin reviews and approves request
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    h1 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()

    review = client.patch(
        f"/api/v1/access-requests/{req_id}/review",
        json={"decision": "approved", "hospital_id": str(h1.id), "assigned_role": "doctor"},
        headers={"X-CSRF-Token": csrf},
    )
    assert review.status_code == 200
    assert review.json()["status"] == "approved"

    # Audit log contains approval event
    audit_res = client.get("/api/v1/audit?resource_type=access_request")
    assert audit_res.status_code == 200
    actions = [item["action"] for item in audit_res.json()["items"]]
    assert "access_request.approved" in actions
    assert "access_request.submitted" in actions

    # Logout admin and sign in as newly approved user
    client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": "meera.joshi@hospital.org", "password": "StrongPassword@123"},
    )
    assert new_login.status_code == 200
    assert new_login.json()["user"]["role"] == "doctor"
