import hashlib
import re
from dataclasses import dataclass
from pathlib import Path

import httpx

from app.core.config import get_settings


SAFE_KEY_SEGMENT_RE = re.compile(r"[^A-Za-z0-9._-]")


def sanitize_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = SAFE_KEY_SEGMENT_RE.sub("_", base).strip("._")
    if not cleaned:
        return "dataset.csv"
    return cleaned[:160]


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


@dataclass
class StoredObject:
    storage_key: str
    storage_backend: str
    checksum: str
    size_bytes: int


class StorageService:
    """
    Stores raw datasets, preprocessing artifacts, and hospital partitions.
    Uses Supabase Storage when STORAGE_BACKEND=supabase and credentials are configured;
    falls back explicitly to structured local storage under LOCAL_STORAGE_DIR for local dev/tests.
    """

    def __init__(self, local_dir_override: str | Path | None = None):
        self.settings = get_settings()
        self.local_root = Path(
            local_dir_override or self.settings.LOCAL_STORAGE_DIR
        ).resolve()
        self.local_root.mkdir(parents=True, exist_ok=True)

    @property
    def active_backend(self) -> str:
        if (
            self.settings.STORAGE_BACKEND.lower() == "supabase"
            and self.settings.SUPABASE_URL
            and self.settings.SUPABASE_SERVICE_ROLE_KEY
        ):
            return "supabase"
        return "local"

    def _safe_local_path(self, storage_key: str) -> Path:
        clean_key = storage_key.lstrip("/")
        if ".." in Path(clean_key).parts:
            raise ValueError("Unsafe storage key path traversal detected")
        target = (self.local_root / clean_key).resolve()
        target.relative_to(self.local_root)
        return target

    def save_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> StoredObject:
        checksum = compute_sha256(data)
        backend = self.active_backend

        if backend == "supabase":
            url = (
                f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/"
                f"{self.settings.SUPABASE_STORAGE_BUCKET}/{storage_key.lstrip('/')}"
            )
            headers = {
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": content_type,
                "x-upsert": "true",
            }
            try:
                with httpx.Client(timeout=120.0) as client:
                    resp = client.post(url, content=data, headers=headers)
            except httpx.HTTPError as exc:
                raise RuntimeError(f"Supabase Storage connection error: {exc}") from exc
            if resp.status_code not in (200, 201):
                raise RuntimeError(
                    f"Supabase Storage upload failed ({resp.status_code}): {resp.text}"
                )
        else:
            path = self._safe_local_path(storage_key)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

        return StoredObject(
            storage_key=storage_key,
            storage_backend=backend,
            checksum=checksum,
            size_bytes=len(data),
        )

    def read_bytes(
        self,
        storage_key: str,
        expected_checksum: str | None = None,
        backend_hint: str | None = None,
    ) -> bytes:
        backend = backend_hint or self.active_backend
        if backend == "supabase":
            url = (
                f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/"
                f"{self.settings.SUPABASE_STORAGE_BUCKET}/{storage_key.lstrip('/')}"
            )
            headers = {
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
            }
            with httpx.Client(timeout=60.0) as client:
                resp = client.get(url, headers=headers)
                if resp.status_code != 200:
                    raise FileNotFoundError(
                        f"Supabase Storage download failed ({resp.status_code}) for {storage_key}"
                    )
                data = resp.content
        else:
            path = self._safe_local_path(storage_key)
            if not path.exists():
                raise FileNotFoundError(f"Stored object not found: {storage_key}")
            data = path.read_bytes()

        if expected_checksum:
            actual = compute_sha256(data)
            if actual != expected_checksum:
                raise ValueError(
                    f"Checksum mismatch for {storage_key}: expected {expected_checksum}, got {actual}"
                )
        return data

    def delete_key(self, storage_key: str, backend_hint: str | None = None) -> None:
        backend = backend_hint or self.active_backend
        if backend == "supabase":
            url = (
                f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/"
                f"{self.settings.SUPABASE_STORAGE_BUCKET}"
            )
            headers = {
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": "application/json",
            }
            with httpx.Client(timeout=30.0) as client:
                client.request("DELETE", url, json={"prefixes": [storage_key.lstrip("/")]}, headers=headers)
        else:
            path = self._safe_local_path(storage_key)
            if path.exists():
                path.unlink()
