import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authService } from "../services/auth.service";
import type { AuthUser, LoginPayload, UserRole } from "../types/api";

const DEMO_USERS: Record<UserRole, AuthUser> = {
  admin: {
    id: "demo-admin",
    full_name: "Aarav Mehta (Demo)",
    email: "admin@mednexus.ai",
    role: "admin",
    hospital_id: null,
    hospital_code: null,
    hospital_name: null,
    status: "active",
    permissions: [
      "users.manage",
      "users.approve",
      "hospitals.read",
      "hospitals.manage",
      "datasets.read",
      "datasets.prepare",
      "models.read",
      "training.start",
      "training.stop",
      "privacy.read",
      "privacy.configure",
      "security.read",
      "security.review",
      "clinical.predict",
      "analytics.read",
      "audit.read",
    ],
    notification_preferences: { email_alerts: true, security_alerts: true },
  },
  hospital: {
    id: "demo-hospital",
    full_name: "Priya Nair (Demo)",
    email: "hospital@mednexus.ai",
    role: "hospital",
    hospital_id: "H-001",
    hospital_code: "H-001",
    hospital_name: "Apollo City Medical Centre (Simulated)",
    status: "active",
    permissions: [
      "hospitals.read",
      "hospitals.manage",
      "datasets.read",
      "datasets.prepare",
      "models.read",
      "analytics.read",
    ],
    notification_preferences: { email_alerts: true, security_alerts: true },
  },
  doctor: {
    id: "demo-doctor",
    full_name: "Dr. Rohan Shah (Demo)",
    email: "doctor@mednexus.ai",
    role: "doctor",
    hospital_id: "H-001",
    hospital_code: "H-001",
    hospital_name: "Apollo City Medical Centre (Simulated)",
    status: "active",
    permissions: ["models.read", "clinical.predict", "analytics.read"],
    notification_preferences: { email_alerts: true, security_alerts: false },
  },
  privacy: {
    id: "demo-privacy",
    full_name: "Leena Kapoor (Demo)",
    email: "privacy@mednexus.ai",
    role: "privacy",
    hospital_id: null,
    hospital_code: null,
    hospital_name: null,
    status: "active",
    permissions: [
      "hospitals.read",
      "privacy.read",
      "privacy.configure",
      "security.read",
      "security.review",
      "analytics.read",
      "audit.read",
    ],
    notification_preferences: { email_alerts: true, security_alerts: true },
  },
};

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isDemoSession: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  enterDemoRole: (role: UserRole) => AuthUser;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshUser = useCallback(async () => {
    try {
      const me = await authService.getMe();
      setUser(me);
      setIsDemoSession(false);
    } catch {
      setUser((prev) => (isDemoSession ? prev : null));
    } finally {
      setLoading(false);
    }
  }, [isDemoSession]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const res = await authService.login(payload);
      setUser(res.user);
      setIsDemoSession(false);
      queryClient.clear();
      return res.user;
    },
    [queryClient]
  );

  const enterDemoRole = useCallback(
    (role: UserRole): AuthUser => {
      const demoUser = DEMO_USERS[role];
      setUser(demoUser);
      setIsDemoSession(true);
      setLoading(false);
      queryClient.clear();
      return demoUser;
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    if (!isDemoSession) {
      await authService.logout();
    }
    setUser(null);
    setIsDemoSession(false);
    queryClient.clear();
  }, [isDemoSession, queryClient]);

  const hasPermission = useCallback(
    (permission: string) => {
      return Boolean(user?.permissions.includes(permission));
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoSession,
        login,
        enterDemoRole,
        logout,
        refreshUser,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
