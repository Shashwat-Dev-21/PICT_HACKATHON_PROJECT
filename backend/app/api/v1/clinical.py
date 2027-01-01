from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_storage_service, require_permissions
from app.core.permissions import Permission, Role
from app.database.session import get_db
from app.models.entities import User
from app.repositories.module2_repo import ClinicalPredictionRepository, MLModelRepository
from app.schemas.common import PaginatedResponse
from app.schemas.module2 import ClinicalPredictionResponse, ClinicalPredictRequest
from app.services.clinical_service import ClinicalPredictionService
from app.services.storage_service import StorageService

router = APIRouter(prefix="/clinical", tags=["clinical"])


def _to_response(pred, model) -> ClinicalPredictionResponse:
    return ClinicalPredictionResponse(
        prediction_id=pred.id,
        model_id=pred.model_id,
        model_name=model.model_name if model else "Unknown",
        model_version=model.model_version if model else "Unknown",
        dataset_version_id=pred.dataset_version_id,
        probability=pred.probability,
        calibrated_probability=pred.calibrated_probability,
        predicted_class=pred.predicted_class,
        risk_category=pred.risk_category,
        threshold=pred.threshold,
        uncertainty=pred.uncertainty_summary,
        explanation=pred.explanation_summary,
        created_at=pred.created_at,
    )


@router.post("/predict", response_model=ClinicalPredictionResponse)
def generate_clinical_prediction(
    payload: ClinicalPredictRequest,
    request: Request,
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    current_user: User = Depends(require_permissions(Permission.CLINICAL_PREDICT.value)),
) -> ClinicalPredictionResponse:
    clinical_dict = payload.model_dump(
        exclude={"model_id", "threshold", "extra_features"}
    )
    clinical_dict.update(payload.extra_features or {})

    service = ClinicalPredictionService(db=db, storage=storage)
    try:
        record, model = service.predict(
            clinical_inputs=clinical_dict,
            model_id=payload.model_id,
            threshold=payload.threshold,
            created_by=current_user.id,
            hospital_id=current_user.hospital_id,
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    return _to_response(record, model)


@router.get("/predictions", response_model=PaginatedResponse[ClinicalPredictionResponse])
def list_clinical_predictions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(Permission.CLINICAL_PREDICTIONS_READ.value)
    ),
) -> PaginatedResponse[ClinicalPredictionResponse]:
    hosp_filter = (
        current_user.hospital_id
        if current_user.role in (Role.HOSPITAL.value, Role.DOCTOR.value)
        else None
    )
    user_filter = current_user.id if current_user.role == Role.DOCTOR.value else None

    items, total = ClinicalPredictionRepository(db).list_predictions(
        hospital_id=hosp_filter,
        created_by=user_filter,
        page=page,
        page_size=page_size,
    )
    model_repo = MLModelRepository(db)
    results = []
    for p in items:
        m = model_repo.get_by_id(p.model_id)
        results.append(_to_response(p, m))
    return PaginatedResponse(items=results, total=total, page=page, page_size=page_size)


@router.get("/predictions/{prediction_id}", response_model=ClinicalPredictionResponse)
def get_clinical_prediction(
    prediction_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(Permission.CLINICAL_PREDICTIONS_READ.value)
    ),
) -> ClinicalPredictionResponse:
    pred = ClinicalPredictionRepository(db).get_by_id(prediction_id)
    if pred is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prediction not found")
    if (
        current_user.role in (Role.HOSPITAL.value, Role.DOCTOR.value)
        and pred.hospital_id != current_user.hospital_id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access restricted")
    model = MLModelRepository(db).get_by_id(pred.model_id)
    return _to_response(pred, model)


@router.post("/predictions/{prediction_id}/explanation")
def get_prediction_explanation(
    prediction_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(Permission.CLINICAL_EXPLANATIONS_READ.value)
    ),
) -> dict:
    pred = ClinicalPredictionRepository(db).get_by_id(prediction_id)
    if pred is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prediction not found")
    if (
        current_user.role in (Role.HOSPITAL.value, Role.DOCTOR.value)
        and pred.hospital_id != current_user.hospital_id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access restricted")
    return {
        "prediction_id": str(pred.id),
        "model_id": str(pred.model_id),
        "explanation": pred.explanation_summary,
        "uncertainty": pred.uncertainty_summary,
    }
