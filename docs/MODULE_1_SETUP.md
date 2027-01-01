# Module 1 — Setup & Execution Guide

## 1. Environment Variables (`.env`)
Copy `.env.example` to `.env`:
- For **Supabase PostgreSQL + Storage**:
  - `DATABASE_URL=postgresql+psycopg://<user>:<password>@<db-host>:5432/postgres?sslmode=require`
  - `STORAGE_BACKEND=supabase`
  - `SUPABASE_URL=https://<project-ref>.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY=<backend-only-service-role-key>`
  - `SUPABASE_STORAGE_BUCKET=mednexus-datasets`
- For **Local Development Fallback** (no Supabase credentials configured):
  - `STORAGE_BACKEND=local` (stores artifacts safely under `data/`)
  - `DATABASE_URL=sqlite:///./dev.db` (or local Docker PostgreSQL)

## 2. Database Migrations & Hospital Seeding
```zsh
cd backend
.venv/bin/alembic upgrade head
.venv/bin/python -c "from app.database.session import SessionLocal; from app.database.seed import seed_initial_data; db=SessionLocal(); seed_initial_data(db); db.close()"
```

## 3. Generate Synthetic Development CSV Fixture (If Original UCI CSV Not Supplied)
```zsh
cd backend
.venv/bin/python scripts/generate_synthetic_uci_fixture.py
```

## 4. Run Backend, Frontend, and Tests
```zsh
# Backend tests
cd backend && .venv/bin/pytest -v

# Start Backend API
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

# Frontend build & tests
cd frontend && npm run build && npm test

# Start Frontend
cd frontend && npm run dev
```
