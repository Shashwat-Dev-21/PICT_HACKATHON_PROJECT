from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import Role
from app.core.security import hash_password
from app.models.entities import AuditLog, Hospital, User
from app.repositories.config_repo import ConfigRepository
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.user_repo import UserRepository

SIMULATED_HOSPITALS: list[tuple[str, str, str, str, str, str]] = [
    ("H-001", "Apollo City Medical Centre (Simulated)", "Mumbai", "Tertiary Care (Simulated)", "G-01", "online"),
    ("H-002", "Sunrise Multispeciality Hospital (Simulated)", "Bengaluru", "Multispeciality (Simulated)", "G-01", "online"),
    ("H-003", "Greenfield Healthcare (Simulated)", "Pune", "Community Hospital (Simulated)", "G-01", "online"),
    ("H-004", "Metro Diabetes Institute (Simulated)", "Delhi", "Endocrinology Center (Simulated)", "G-02", "online"),
    ("H-005", "Harmony Medical Centre (Simulated)", "Chennai", "General Hospital (Simulated)", "G-02", "online"),
    ("H-006", "Lifeline General Hospital (Simulated)", "Hyderabad", "General Hospital (Simulated)", "G-02", "online"),
    ("H-007", "Silver Oak Hospital (Simulated)", "Kolkata", "Regional Hospital (Simulated)", "G-03", "online"),
    ("H-008", "Nova Healthcare Institute (Simulated)", "Ahmedabad", "Tertiary Care (Simulated)", "G-03", "online"),
    ("H-009", "CarePoint Medical Centre (Simulated)", "Jaipur", "Community Hospital (Simulated)", "G-03", "online"),
    ("H-010", "Zenith Hospital (Simulated)", "Lucknow", "District Hospital (Simulated)", "G-04", "offline"),
    ("H-011", "BlueCross Medical Centre (Simulated)", "Chandigarh", "Multispeciality (Simulated)", "G-04", "online"),
    ("H-012", "Unity Healthcare (Simulated)", "Indore", "General Hospital (Simulated)", "G-04", "online"),
    ("H-013", "Prime Diabetes Centre (Simulated)", "Surat", "Specialty Clinic (Simulated)", "G-05", "online"),
    ("H-014", "Medisphere Hospital (Simulated)", "Nagpur", "Regional Hospital (Simulated)", "G-05", "offline"),
    ("H-015", "Hopewell Medical Institute (Simulated)", "Coimbatore", "Community Hospital (Simulated)", "G-05", "online"),
]

DEMO_USERS: list[tuple[str, str, str, str, str | None]] = [
    ("Aarav Mehta", "admin@mednexus.ai", "Admin@123", Role.ADMIN.value, None),
    ("Priya Nair", "hospital@mednexus.ai", "Hospital@123", Role.HOSPITAL.value, "H-001"),
    ("Dr. Rohan Shah", "doctor@mednexus.ai", "Doctor@123", Role.DOCTOR.value, "H-001"),
    ("Leena Kapoor", "privacy@mednexus.ai", "Privacy@123", Role.PRIVACY.value, None),
]


def seed_simulated_hospitals(db: Session) -> dict[str, Hospital]:
    hospital_repo = HospitalRepository(db)
    hospitals_by_code: dict[str, Hospital] = {}
    created_hospitals = 0

    for code, name, location, h_type, group_code, status in SIMULATED_HOSPITALS:
        existing = hospital_repo.get_by_code(code)
        contact_email = f"it.{code.lower()}@simulated-mednexus.local"
        if existing is None:
            existing = hospital_repo.create(
                Hospital(
                    hospital_code=code,
                    hospital_name=name,
                    location=location,
                    hospital_type=h_type,
                    contact_email=contact_email,
                    group_code=group_code,
                    status=status,
                    is_simulated=True,
                )
            )
            created_hospitals += 1
        else:
            if not existing.group_code:
                existing.group_code = group_code
            if not existing.hospital_type:
                existing.hospital_type = h_type
            if not existing.contact_email:
                existing.contact_email = contact_email
        hospitals_by_code[code] = existing

    if created_hospitals > 0:
        db.add(
            AuditLog(
                actor_user_id=None,
                action="system.seeded_hospitals",
                resource_type="hospital",
                resource_id="H-001..H-015",
                ip_address="127.0.0.1",
                metadata_json={"count": created_hospitals, "simulated": True},
            )
        )
    db.commit()
    return hospitals_by_code


def seed_initial_data(db: Session) -> None:
    settings = get_settings()
    user_repo = UserRepository(db)
    config_repo = ConfigRepository(db)

    hospitals_by_code = seed_simulated_hospitals(db)

    if config_repo.get_by_key("privacy.defaults") is None:
        config_repo.upsert(
            "privacy.defaults",
            {
                "epsilon": 3.0,
                "delta": 1e-5,
                "protection_status": "Configured (DP-SGD module pending)",
                "module_ready": False,
            },
        )

    if config_repo.get_by_key("federation.state") is None:
        config_repo.upsert(
            "federation.state",
            {
                "global_model_version": None,
                "current_round": None,
                "total_rounds": 30,
                "training_status": "Not started (Module 3 pending)",
                "last_completed_round_at": None,
                "module_ready": False,
            },
        )

    if config_repo.get_by_key("security.state") is None:
        config_repo.upsert(
            "security.state",
            {
                "network_security_status": "Baseline auth & RBAC active (Trust module pending)",
                "flagged_hospitals": 0,
                "pending_reviews": 0,
                "module_ready": False,
            },
        )

    if settings.SEED_DEMO_DATA and settings.APP_ENV == "development":
        for full_name, email, password, role, hospital_code in DEMO_USERS:
            if user_repo.get_by_email(email) is None:
                hospital_id = hospitals_by_code[hospital_code].id if hospital_code else None
                user_repo.create(
                    User(
                        full_name=full_name,
                        email=email,
                        password_hash=hash_password(password),
                        role=role,
                        hospital_id=hospital_id,
                        status="active",
                        notification_preferences={"email_alerts": True, "security_alerts": True},
                    )
                )

    db.commit()
