# MEDNEXUS AI — Phase 0 API Contracts (`/api/v1`)

All authenticated browser requests use HttpOnly cookies (`mednexus_access`, `mednexus_refresh`) plus `X-CSRF-Token` header matching `mednexus_csrf` cookie on `POST/PUT/PATCH/DELETE`.

## Health
- `GET /api/v1/health` → `{ status, service, environment, database, timestamp }`

## Authentication
- `POST /api/v1/auth/login` → `{ email, password, remember_me }` → `{ user, csrf_token, message }`
- `POST /api/v1/auth/refresh` → refreshes access token using `mednexus_refresh` cookie
- `POST /api/v1/auth/logout` → revokes session in DB and clears cookies
- `GET /api/v1/auth/me` → returns `AuthUserResponse` with resolved `permissions[]`
- `POST /api/v1/auth/request-access` → submits pending `access_requests` row
- `POST /api/v1/auth/forgot-password` → creates hashed reset token (returns `dev_reset_token` only when `APP_ENV=development`)
- `POST /api/v1/auth/reset-password` → `{ token, new_password, confirm_password }`

## Users & Access Requests
- `GET /api/v1/users` (`users.manage`) → paginated users list
- `GET /api/v1/users/me` (authenticated) → current user profile
- `PATCH /api/v1/users/me` (authenticated) → update `full_name`, `notification_preferences`, or password
- `POST /api/v1/users` (`users.manage`) → admin user provisioning
- `PATCH /api/v1/users/{id}/status` (`users.manage`) → update user status (`active|inactive|pending`)
- `GET /api/v1/access-requests` (`users.approve`) → paginated access requests
- `POST /api/v1/access-requests` (public alias) → submit access request
- `PATCH /api/v1/access-requests/{id}/review` (`users.approve`) → approve (creates active `User`) or reject

## Hospitals
- `GET /api/v1/hospitals` (`hospitals.read`, hospital role scoped to assigned `hospital_id`)
- `GET /api/v1/hospitals/{id}` (`hospitals.read` + `verify_hospital_scope`)
- `POST /api/v1/hospitals` (`users.manage`)
- `PATCH /api/v1/hospitals/{id}` (`hospitals.manage` + `verify_hospital_scope`)

## Dashboard, Audit & WebSocket
- `GET /api/v1/dashboard/overview` (authenticated, hospital-scoped when `role=hospital`)
- `GET /api/v1/dashboard/activity` (authenticated)
- `GET /api/v1/audit` (`audit.read`) → paginated audit trail
- `WS /api/v1/ws/training` → Phase 0 WebSocket placeholder for Module 3
