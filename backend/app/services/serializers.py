from app.core.permissions import get_role_permissions
from app.models.entities import User
from app.schemas.auth import AuthUserResponse


def serialize_auth_user(user: User) -> AuthUserResponse:
    return AuthUserResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        hospital_id=user.hospital_id,
        hospital_code=user.hospital.hospital_code if user.hospital else None,
        hospital_name=user.hospital.hospital_name if user.hospital else None,
        status=user.status,
        permissions=get_role_permissions(user.role),
        notification_preferences=user.notification_preferences or {},
    )
