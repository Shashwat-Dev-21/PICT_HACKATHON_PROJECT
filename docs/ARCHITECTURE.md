# MEDNEXUS AI — Phase 0 Architecture

## Monorepo Overview
- **`frontend/`**: React 18 + Vite + TypeScript + Tailwind CSS + TanStack Query + Zustand + React Hook Form + Zod + Recharts.
- **`backend/`**: Python 3.11+ + FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic + Argon2id + JWT (HttpOnly cookies + CSRF double-submit) + WebSocket placeholder.
- **`data/`**: Structured file storage (`raw/`, `processed/`, `artifacts/`) for UCI Diabetes datasets, hospital partitions, and PyTorch model weights (excluded from PostgreSQL & Git).
- **`docs/`**: Frozen Phase 0 contracts (`API_CONTRACTS.md`, `DATABASE_SCHEMA.md`, `RBAC_MATRIX.md`, `DEVELOPMENT_GUIDE.md`).
- **`legacy_prototype/`**: Original static HTML/CSS/JS prototype preserved for visual reference.

## Request & Security Flow
1. Browser sends requests via centralized `apiClient` (`withCredentials: true`, `X-CSRF-Token` on unsafe methods).
2. FastAPI validates JWT access cookie, checks active session record in `authentication_sessions` (supporting revocation), verifies `user.status == "active"`, and enforces `ROLE_PERMISSIONS` + hospital ownership scope (`verify_hospital_scope`).
3. Administrative and security-relevant events are written to `audit_logs` in PostgreSQL.

## Handoff to the 6 Core Modules
Modules plug into `frontend/src/modules/` + `backend/app/api/v1/` without modifying global auth, RBAC, DB session management, or shared UI primitives.
