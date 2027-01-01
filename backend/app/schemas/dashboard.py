from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class NetworkOverviewMetrics(BaseModel):
    total_hospitals: int
    active_hospitals: int
    offline_hospitals: int
    participating_institutions: int
    simulated_hospitals: int


class FederatedLearningOverview(BaseModel):
    global_model_version: str | None = None
    current_round: int | None = None
    total_rounds: int | None = None
    training_status: str
    last_completed_round_at: datetime | None = None
    module_ready: bool = False


class PrivacyOverview(BaseModel):
    epsilon: float | None = None
    delta: float | None = None
    protection_status: str
    module_ready: bool = False


class SecurityOverview(BaseModel):
    network_security_status: str
    flagged_hospitals: int
    pending_reviews: int
    pending_access_requests: int
    module_ready: bool = False


class DashboardOverviewResponse(BaseModel):
    network: NetworkOverviewMetrics
    federated_learning: FederatedLearningOverview
    privacy: PrivacyOverview
    security: SecurityOverview
    scope_hospital_code: str | None = None
    scope_hospital_name: str | None = None


class ActivityItemResponse(BaseModel):
    id: UUID
    action: str
    resource_type: str
    resource_id: str | None = None
    actor_name: str | None = None
    actor_role: str | None = None
    timestamp: datetime
    metadata: dict
