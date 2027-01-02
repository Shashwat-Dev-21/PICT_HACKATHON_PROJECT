import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

os.environ["APP_ENV"] = "test"
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["STORAGE_BACKEND"] = "local"
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = ""

from app.api.deps import get_session_factory, get_storage_service
from app.core.config import get_settings
from app.core.permissions import Role
from app.core.security import hash_password
from app.database.base import Base
from app.database.seed import seed_initial_data
from app.database.session import get_db
from app.main import create_app
from app.middleware.rate_limit import auth_rate_limiter
from app.models.entities import Hospital, User
from app.services.storage_service import StorageService


@pytest.fixture()
def test_db_factory(tmp_path):
    db_file = tmp_path / "test_mednexus.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as session:
        settings = get_settings()
        orig_env = settings.APP_ENV
        settings.APP_ENV = "development"
        seed_initial_data(session)
        settings.APP_ENV = orig_env
    try:
        yield TestingSessionLocal
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def db_session(test_db_factory) -> Generator[Session, None, None]:
    session = test_db_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def test_storage(tmp_path) -> StorageService:
    return StorageService(local_dir_override=tmp_path / "storage")


@pytest.fixture()
def client(db_session: Session, test_db_factory, test_storage: StorageService) -> Generator[TestClient, None, None]:
    auth_rate_limiter.reset()
    app = create_app()

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_storage_service] = lambda: test_storage
    app.dependency_overrides[get_session_factory] = lambda: test_db_factory

    with TestClient(app) as test_client:
        yield test_client


def login_as(client: TestClient, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["csrf_token"]


def create_inactive_user(db: Session, email: str = "inactive@mednexus.ai") -> User:
    h = db.query(Hospital).filter(Hospital.hospital_code == "H-001").first()
    user = User(
        full_name="Inactive User",
        email=email,
        password_hash=hash_password("Inactive@123"),
        role=Role.DOCTOR.value,
        hospital_id=h.id if h else None,
        status="inactive",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
