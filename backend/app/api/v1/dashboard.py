from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.permissions import Role
from app.database.session import get_db
from app.models.entities import User
from app.repositories.access_request_repo import AccessRequestRepository
from app.repositories.audit_repo import AuditRepository
from app.repositories.config_repo import ConfigRepository
from app.repositories.hospital_repo import HospitalRepository
from app.schemas.dashboard import (
    ActivityItemResponse,
    DashboardOverviewResponse,
    FederatedLearningOverview,
    NetworkOverviewMetrics,
    PrivacyOverview,
    SecurityOverview,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
def get_dashboard_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardOverviewResponse:
    hospital_repo = HospitalRepository(db)
    config_repo = ConfigRepository(db)

    scoped_id = current_user.hospital_id if current_user.role == Role.HOSPITAL.value else None
    counts = hospital_repo.counts(hospital_id=scoped_id)

    fed_cfg = config_repo.get_by_key("federation.state")
    fed_val = fed_cfg.config_value if fed_cfg else {}

    priv_cfg = config_repo.get_by_key("privacy.defaults")
    priv_val = priv_cfg.config_value if priv_cfg else {}

    sec_cfg = config_repo.get_by_key("security.state")
    sec_val = sec_cfg.config_value if sec_cfg else {}

    pending_requests = (
        AccessRequestRepository(db).count_pending()
        if current_user.role == Role.ADMIN.value
        else 0
    )

    return DashboardOverviewResponse(
        network=NetworkOverviewMetrics(
            total_hospitals=counts["total"],
            active_hospitals=counts["online"],
            offline_hospitals=counts["offline"],
            participating_institutions=counts["online"],
            simulated_hospitals=counts["simulated"],
        ),
        federated_learning=FederatedLearningOverview(
            global_model_version=fed_val.get("global_model_version"),
            current_round=fed_val.get("current_round"),
            total_rounds=fed_val.get("total_rounds"),
            training_status=fed_val.get("training_status", "Pending Module 3 integration"),
            last_completed_round_at=fed_val.get("last_completed_round_at"),
            module_ready=bool(fed_val.get("module_ready", False)),
        ),
        privacy=PrivacyOverview(
            epsilon=priv_val.get("epsilon"),
            delta=priv_val.get("delta"),
            protection_status=priv_val.get("protection_status", "Pending Module 4 integration"),
            module_ready=bool(priv_val.get("module_ready", False)),
        ),
        security=SecurityOverview(
            network_security_status=sec_val.get(
                "network_security_status", "Baseline auth & RBAC active"
            ),
            flagged_hospitals=int(sec_val.get("flagged_hospitals", 0)),
            pending_reviews=int(sec_val.get("pending_reviews", 0)),
            pending_access_requests=pending_requests,
            module_ready=bool(sec_val.get("module_ready", False)),
        ),
        scope_hospital_code=current_user.hospital.hospital_code if current_user.hospital else None,
        scope_hospital_name=current_user.hospital.hospital_name if current_user.hospital else None,
    )


@router.get("/activity", response_model=list[ActivityItemResponse])
def get_recent_activity(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ActivityItemResponse]:
    actor_filter = (
        current_user.id
        if current_user.role in (Role.DOCTOR.value, Role.HOSPITAL.value)
        else None
    )
    rows, _ = AuditRepository(db).list_logs(
        actor_user_id=actor_filter,
        page=1,
        page_size=limit,
    )
    return [
        ActivityItemResponse(
            id=log.id,
            action=log.action,
            resource_type=log.resource_type,
            resource_id=log.resource_id,
            actor_name=actor.full_name if actor else "System",
            actor_role=actor.role if actor else "system",
            timestamp=log.timestamp,
            metadata=log.metadata_json or {},
        )
        for log, actor in rows
    ]
