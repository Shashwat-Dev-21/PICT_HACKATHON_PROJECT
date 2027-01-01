import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { ToastNotification } from "./components/common/ToastNotification";
import { AppShell } from "./components/layout/AppShell";
import { Button } from "./components/ui/Button";
import { AuthProvider } from "./hooks/useAuth";
import { AnalyticsPage } from "./pages/analytics/AnalyticsPage";
import { AuditLogsPage } from "./pages/audit/AuditLogsPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { LandingPage } from "./pages/auth/LandingPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RequestAccessPage } from "./pages/auth/RequestAccessPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { ClinicalPage } from "./pages/clinical/ClinicalPage";
import { OverviewPage } from "./pages/dashboard/OverviewPage";
import { DatasetDetailPage } from "./pages/datasets/DatasetDetailPage";
import { DatasetsPage } from "./pages/datasets/DatasetsPage";
import { FederationPage } from "./pages/federation/FederationPage";
import { FederationRunDetailPage } from "./pages/federation/FederationRunDetailPage";
import { HospitalDetailPage } from "./pages/hospitals/HospitalDetailPage";
import { HospitalsPage } from "./pages/hospitals/HospitalsPage";
import { ModelDetailPage } from "./pages/models/ModelDetailPage";
import { ModelsPage } from "./pages/models/ModelsPage";
import { PrivacyPage } from "./pages/privacy/PrivacyPage";
import { SecurityPage } from "./pages/security/SecurityPage";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { UsersAndRequestsPage } from "./pages/users/UsersAndRequestsPage";
import { ProtectedRoute } from "./routes/ProtectedRoute";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fb] p-6 text-center">
      <h1 className="text-2xl font-extrabold text-[#172b4d]">Access Denied</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Your current role does not have permission to view this page.
      </p>
      <Link to="/overview" className="mt-5">
        <Button variant="primary">Return to Overview</Button>
      </Link>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/request-access" element={<RequestAccessPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route path="/overview" element={<OverviewPage />} />
              <Route
                path="/hospitals"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital", "privacy"]}
                    requiredPermission="hospitals.read"
                  >
                    <HospitalsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hospitals/:hospitalId"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital", "privacy"]}
                    requiredPermission="hospitals.read"
                  >
                    <HospitalDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/datasets"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital"]}
                    requiredPermission="datasets.read"
                  >
                    <DatasetsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/datasets/:datasetId"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital"]}
                    requiredPermission="datasets.read"
                  >
                    <DatasetDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/models"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital", "doctor"]}
                    requiredPermission="models.read"
                  >
                    <ModelsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/models/:modelId"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "hospital", "doctor"]}
                    requiredPermission="models.read"
                  >
                    <ModelDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/federation"
                element={
                  <ProtectedRoute allowedRoles={["admin", "hospital"]}>
                    <FederationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/federation/:runId"
                element={
                  <ProtectedRoute allowedRoles={["admin", "hospital"]}>
                    <FederationRunDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/privacy"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "privacy"]}
                    requiredPermission="privacy.read"
                  >
                    <PrivacyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/security"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "privacy"]}
                    requiredPermission="security.read"
                  >
                    <SecurityPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/clinical"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "doctor"]}
                    requiredPermission="clinical.predict"
                  >
                    <ClinicalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute requiredPermission="analytics.read">
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/audit"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin", "privacy"]}
                    requiredPermission="audit.read"
                  >
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute
                    allowedRoles={["admin"]}
                    requiredPermission="users.manage"
                  >
                    <UsersAndRequestsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ToastNotification />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
