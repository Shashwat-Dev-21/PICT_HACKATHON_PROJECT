import type { UserRole } from "../types/api";

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  iconName:
    | "overview"
    | "hospitals"
    | "datasets"
    | "models"
    | "federation"
    | "privacy"
    | "security"
    | "clinical"
    | "analytics"
    | "audit"
    | "users"
    | "settings";
  roles: UserRole[];
  requiredPermission?: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "System Administrator",
  hospital: "Hospital Administrator",
  doctor: "Doctor / Clinical User",
  privacy: "Privacy / Security Officer",
};

export const ROLE_HOME_ROUTE: Record<UserRole, string> = {
  admin: "/overview",
  hospital: "/overview",
  doctor: "/overview",
  privacy: "/overview",
};

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: "overview",
    label: "Overview",
    path: "/overview",
    iconName: "overview",
    roles: ["admin", "hospital", "doctor", "privacy"],
  },
  {
    id: "hospitals",
    label: "Hospitals & Network",
    path: "/hospitals",
    iconName: "hospitals",
    roles: ["admin", "hospital", "privacy"],
    requiredPermission: "hospitals.read",
  },
  {
    id: "datasets",
    label: "Dataset Management",
    path: "/datasets",
    iconName: "datasets",
    roles: ["admin", "hospital"],
    requiredPermission: "datasets.read",
  },
  {
    id: "models",
    label: "ML Models",
    path: "/models",
    iconName: "models",
    roles: ["admin", "hospital", "doctor"],
    requiredPermission: "models.read",
  },
  {
    id: "federation",
    label: "Federated Learning",
    path: "/federation",
    iconName: "federation",
    roles: ["admin", "hospital"],
  },
  {
    id: "privacy",
    label: "Privacy & Differential Privacy",
    path: "/privacy",
    iconName: "privacy",
    roles: ["admin", "privacy"],
    requiredPermission: "privacy.read",
  },
  {
    id: "security",
    label: "Security & Trust",
    path: "/security",
    iconName: "security",
    roles: ["admin", "privacy"],
    requiredPermission: "security.read",
  },
  {
    id: "clinical",
    label: "Clinical Prediction",
    path: "/clinical",
    iconName: "clinical",
    roles: ["admin", "doctor"],
    requiredPermission: "clinical.predict",
  },
  {
    id: "analytics",
    label: "Analytics & Reports",
    path: "/analytics",
    iconName: "analytics",
    roles: ["admin", "hospital", "doctor", "privacy"],
    requiredPermission: "analytics.read",
  },
  {
    id: "audit",
    label: "Audit Logs",
    path: "/audit",
    iconName: "audit",
    roles: ["admin", "privacy"],
    requiredPermission: "audit.read",
  },
  {
    id: "users",
    label: "Users & Access Requests",
    path: "/users",
    iconName: "users",
    roles: ["admin"],
    requiredPermission: "users.manage",
  },
  {
    id: "settings",
    label: "Settings",
    path: "/settings",
    iconName: "settings",
    roles: ["admin", "hospital", "doctor", "privacy"],
  },
];

export function canAccessNavItem(
  item: NavItemConfig,
  role: UserRole,
  permissions: string[]
): boolean {
  if (!item.roles.includes(role)) return false;
  if (item.requiredPermission && !permissions.includes(item.requiredPermission)) {
    return false;
  }
  return true;
}
