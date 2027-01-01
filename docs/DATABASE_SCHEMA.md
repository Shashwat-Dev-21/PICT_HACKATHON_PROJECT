# MEDNEXUS AI — Database Schema (PostgreSQL + Alembic)

Initial migration: `backend/migrations/versions/0001_initial_phase0_schema.py`

## Tables
1. **`hospitals`**: `id` (UUID PK), `hospital_code` (unique, `H-001`..`H-015`), `hospital_name`, `location`, `status` (`online|offline`), `is_simulated` (boolean), `created_at`, `updated_at`.
2. **`users`**: `id` (UUID PK), `full_name`, `email` (unique), `password_hash` (Argon2id), `role` (`admin|hospital|doctor|privacy`), `hospital_id` (FK -> `hospitals.id`, nullable), `status` (`active|inactive|pending`), `notification_preferences` (JSON), `created_at`, `updated_at`.
3. **`access_requests`**: `id` (UUID PK), `full_name`, `email`, `password_hash`, `organization`, `requested_role`, `reason`, `status` (`pending|approved|rejected`), `reviewed_by` (FK -> `users.id`), `reviewed_at`, `created_at`.
4. **`audit_logs`**: `id` (UUID PK), `actor_user_id` (FK -> `users.id`), `action`, `resource_type`, `resource_id`, `timestamp`, `ip_address`, `metadata` (JSON).
5. **`system_configurations`**: `id` (UUID PK), `config_key` (unique), `config_value` (JSON), `updated_by` (FK -> `users.id`), `updated_at`.
6. **`authentication_sessions`**: `id` (UUID PK), `user_id` (FK -> `users.id`), `token_identifier` (unique JTI), `created_at`, `expires_at`, `revoked_at`.
7. **`password_reset_tokens`**: `id` (UUID PK), `user_id` (FK -> `users.id`), `token_hash` (SHA-256, unique), `created_at`, `expires_at`, `used_at`.
