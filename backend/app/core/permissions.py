from enum import StrEnum


class Role(StrEnum):
    ADMIN = "admin"
    HOSPITAL = "hospital"
    DOCTOR = "doctor"
    PRIVACY = "privacy"


class Permission(StrEnum):
    USERS_MANAGE = "users.manage"
    USERS_APPROVE = "users.approve"
    HOSPITALS_READ = "hospitals.read"
    HOSPITALS_MANAGE = "hospitals.manage"
    DATASETS_READ = "datasets.read"
    DATASETS_UPLOAD = "datasets.upload"
    DATASETS_PREPARE = "datasets.prepare"
    DATASETS_DELETE = "datasets.delete"
    DATASETS_STATISTICS_READ = "datasets.statistics.read"
    PARTITIONS_READ = "partitions.read"
    MODELS_READ = "models.read"
    MODELS_TRAIN = "models.train"
    MODELS_MANAGE = "models.manage"
    MODELS_ACTIVATE = "models.activate"
    MODELS_COMPARE = "models.compare"
    TRAINING_START = "training.start"
    TRAINING_STOP = "training.stop"
    PRIVACY_READ = "privacy.read"
    PRIVACY_CONFIGURE = "privacy.configure"
    SECURITY_READ = "security.read"
    SECURITY_REVIEW = "security.review"
    CLINICAL_PREDICT = "clinical.predict"
    CLINICAL_PREDICTIONS_READ = "clinical.predictions.read"
    CLINICAL_EXPLANATIONS_READ = "clinical.explanations.read"
    ANALYTICS_READ = "analytics.read"
    AUDIT_READ = "audit.read"


ROLE_PERMISSIONS: dict[Role, frozenset[str]] = {
    Role.ADMIN: frozenset(p.value for p in Permission),
    Role.HOSPITAL: frozenset(
        {
            Permission.HOSPITALS_READ.value,
            Permission.HOSPITALS_MANAGE.value,
            Permission.DATASETS_READ.value,
            Permission.DATASETS_UPLOAD.value,
            Permission.DATASETS_PREPARE.value,
            Permission.DATASETS_STATISTICS_READ.value,
            Permission.PARTITIONS_READ.value,
            Permission.MODELS_READ.value,
            Permission.MODELS_COMPARE.value,
            Permission.CLINICAL_PREDICTIONS_READ.value,
            Permission.ANALYTICS_READ.value,
        }
    ),
    Role.DOCTOR: frozenset(
        {
            Permission.MODELS_READ.value,
            Permission.MODELS_COMPARE.value,
            Permission.CLINICAL_PREDICT.value,
            Permission.CLINICAL_PREDICTIONS_READ.value,
            Permission.CLINICAL_EXPLANATIONS_READ.value,
            Permission.ANALYTICS_READ.value,
        }
    ),
    Role.PRIVACY: frozenset(
        {
            Permission.HOSPITALS_READ.value,
            Permission.DATASETS_READ.value,
            Permission.DATASETS_STATISTICS_READ.value,
            Permission.PARTITIONS_READ.value,
            Permission.MODELS_READ.value,
            Permission.MODELS_COMPARE.value,
            Permission.PRIVACY_READ.value,
            Permission.PRIVACY_CONFIGURE.value,
            Permission.SECURITY_READ.value,
            Permission.SECURITY_REVIEW.value,
            Permission.ANALYTICS_READ.value,
            Permission.AUDIT_READ.value,
        }
    ),
}


def get_role_permissions(role: str) -> list[str]:
    try:
        enum_role = Role(role)
    except ValueError:
        return []
    return sorted(ROLE_PERMISSIONS.get(enum_role, frozenset()))


def role_has_permission(role: str, permission: str) -> bool:
    try:
        enum_role = Role(role)
    except ValueError:
        return False
    return permission in ROLE_PERMISSIONS.get(enum_role, frozenset())
