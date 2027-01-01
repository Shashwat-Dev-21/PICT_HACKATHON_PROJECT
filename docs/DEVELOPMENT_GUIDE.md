# MEDNEXUS AI — Development Guide

## Option 1: Docker Compose (Recommended Full Stack)
```zsh
cp .env.example .env
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend Swagger: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

## Option 2: Local Dev Without Docker
### Backend
```zsh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Set DATABASE_URL in ../.env (PostgreSQL or sqlite:///./dev.db for local smoke tests)
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
Run tests:
```zsh
cd backend && .venv/bin/pytest -v
```

### Frontend
```zsh
cd frontend
npm install
npm run dev
```
Run build & tests:
```zsh
cd frontend && npm run build && npm test
```

## Git Branch Convention
- `main`: stable demonstrable releases only
- `develop`: integration target for PRs
- `feature/foundation`, `feature/dataset-hospital`, `feature/ml-clinical`, `feature/federated-learning`, `feature/differential-privacy`, `feature/security-trust`, `feature/integration-dashboard`
