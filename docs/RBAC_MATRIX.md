# MEDNEXUS AI — RBAC Permission Matrix

Centralized in `backend/app/core/permissions.py` and mirrored in `frontend/src/config/navigation.ts`.

| Permission | `admin` | `hospital` (own hospital scoped) | `doctor` | `privacy` |
|---|:---:|:---:|:---:|:---:|
| `users.manage` | ✅ | ❌ | ❌ | ❌ |
| `users.approve` | ✅ | ❌ | ❌ | ❌ |
| `hospitals.read` | ✅ | ✅ (scoped) | ❌ | ✅ |
| `hospitals.manage` | ✅ | ✅ (scoped) | ❌ | ❌ |
| `datasets.read` | ✅ | ✅ | ❌ | ❌ |
| `datasets.prepare` | ✅ | ✅ | ❌ | ❌ |
| `models.read` | ✅ | ✅ | ✅ | ❌ |
| `training.start` | ✅ | ❌ | ❌ | ❌ |
| `training.stop` | ✅ | ❌ | ❌ | ❌ |
| `privacy.read` | ✅ | ❌ | ❌ | ✅ |
| `privacy.configure` | ✅ | ❌ | ❌ | ✅ |
| `security.read` | ✅ | ❌ | ❌ | ✅ |
| `security.review` | ✅ | ❌ | ❌ | ✅ |
| `clinical.predict` | ✅ | ❌ | ✅ | ❌ |
| `analytics.read` | ✅ | ✅ | ✅ | ✅ |
| `audit.read` | ✅ | ❌ | ❌ | ✅ |
