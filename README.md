# MEDNEXUS AI — Privacy-Preserving Federated Healthcare Intelligence Network (HC-07)

Phase 0 Application Foundation & Core Setup for Team **DMHC913_X-ception**.

## Stack
- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, React Router, Axios, TanStack Query, Zustand, Recharts, React Hook Form + Zod, Lucide React, Vitest.
- **Backend:** Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, JWT + Argon2id (`argon2-cffi`), HttpOnly cookies + CSRF protection, Pytest.
- **Database:** PostgreSQL 16 (with Alembic migrations + 15 seeded simulated institutions `H-001`..`H-015`).

## Quick Start (Docker Compose)
```zsh
cp .env.example .env
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API Docs: `http://localhost:8000/docs`

## Local Development & Verification
See [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md), [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md), and [docs/RBAC_MATRIX.md](docs/RBAC_MATRIX.md).

### Development Demo Accounts (`APP_ENV=development` only)
- **System Administrator:** `admin@mednexus.ai` / `Admin@123`
- **Hospital Administrator (`H-001`):** `hospital@mednexus.ai` / `Hospital@123`
- **Doctor / Clinical User (`H-001`):** `doctor@mednexus.ai` / `Doctor@123`
- **Privacy / Security Officer:** `privacy@mednexus.ai` / `Privacy@123`
