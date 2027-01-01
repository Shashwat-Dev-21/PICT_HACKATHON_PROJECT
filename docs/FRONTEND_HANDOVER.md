# MEDNEXUS AI — Frontend Handover & Module Service Inventory

## 1. Completed Route Inventory
| Route | Page | Allowed Roles | Backing Service |
|---|---|---|---|
| `/` | LandingPage | Public | Static |
| `/login` | LoginPage | Public | `authService.login` + Dev Demo Switcher |
| `/request-access` | RequestAccessPage | Public | `authService.requestAccess` |
| `/forgot-password`, `/reset-password` | Forgot/Reset Password | Public | `authService.forgotPassword` / `resetPassword` |
| `/overview` | OverviewPage | All authenticated | Aggregated cross-module services + `/dashboard/overview` |
| `/hospitals`, `/hospitals/:hospitalId` | HospitalsPage, HospitalDetailPage | `admin`, `hospital`, `privacy` | `hospitalModuleService` (and `/api/v1/hospitals` in Phase 0 backend) |
| `/datasets`, `/datasets/:datasetId` | DatasetsPage, DatasetDetailPage | `admin`, `hospital` | `datasetService` |
| `/models`, `/models/:modelId` | ModelsPage, ModelDetailPage | `admin`, `hospital`, `doctor` | `modelService` |
| `/federation`, `/federation/:runId` | FederationPage, FederationRunDetailPage | `admin`, `hospital` | `federationService` |
| `/privacy` | PrivacyPage | `admin`, `privacy` | `privacyService` |
| `/security` | SecurityPage | `admin`, `privacy` | `securityService` |
| `/clinical` | ClinicalPage | `admin`, `doctor` | `clinicalService` |
| `/analytics` | AnalyticsPage | All authenticated | `modelService`, `federationService`, `privacyService`, `securityService`, `platformIntegrationService` |
| `/audit` | AuditLogsPage | `admin`, `privacy` | `auditService` (PostgreSQL) + `platformIntegrationService.listDemoAuditEvents` |
| `/users` | UsersAndRequestsPage | `admin` | `usersService` |
| `/settings` | SettingsPage | All authenticated | `usersService.updateMe` |

## 2. Service-to-Backend Replacement Rule
All 6 modules read and mutate data exclusively through typed methods in `frontend/src/services/moduleServices.ts` backed by `frontend/src/mocks/mockStore.ts`. When backend ML/FL endpoints are implemented, replace only the body of each service function with `apiClient` calls while preserving the TypeScript interfaces in `frontend/src/types/domain.ts`.

## 3. Known Limitations & Backend Dependencies
- PyTorch MLP / Logistic Regression training, Opacus DP-SGD (`ε = 8, 3, 1`), Flower aggregation, pairwise group masking, coordinate-wise median, trust EMA updates, and real SHAP/gradient explanations are simulated in `mockStore.ts` until backend Modules 1–5 are connected.
- All mock metrics, convergence curves, confusion matrices, and clinical risk estimates are explicitly labelled as **Demo / Simulated** in the UI.
- Real authentication (`authService`, `usersService`, `auditService`) requires running the FastAPI backend (`uvicorn app.main:app`); `import.meta.env.DEV` provides an explicit non-authenticated Demo Preview switcher for offline UI inspection.
