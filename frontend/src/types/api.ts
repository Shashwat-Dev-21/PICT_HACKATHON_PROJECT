export type UserRole = "admin" | "hospital" | "doctor" | "privacy";

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  hospital_id: string | null;
  hospital_code: string | null;
  hospital_name: string | null;
  status: string;
  permissions: string[];
  notification_preferences: Record<string, boolean>;
}

export interface LoginPayload {
  email: string;
  password: string;
  remember_me: boolean;
}

export interface LoginResponse {
  user: AuthUser;
  csrf_token: string;
  message: string;
}

export interface AccessRequestPayload {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  organization: string;
  requested_role: UserRole;
  reason: string;
}

export interface AccessRequestItem {
  id: string;
  full_name: string;
  email: string;
  organization: string;
  requested_role: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface HospitalItem {
  id: string;
  hospital_code: string;
  hospital_name: string;
  location: string;
  status: "online" | "offline";
  is_simulated: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserItem {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  hospital_id: string | null;
  hospital_code: string | null;
  hospital_name: string | null;
  status: "active" | "inactive" | "pending";
  notification_preferences: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  timestamp: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface DashboardOverview {
  network: {
    total_hospitals: number;
    active_hospitals: number;
    offline_hospitals: number;
    participating_institutions: number;
    simulated_hospitals: number;
  };
  federated_learning: {
    global_model_version: string | null;
    current_round: number | null;
    total_rounds: number | null;
    training_status: string;
    last_completed_round_at: string | null;
    module_ready: boolean;
  };
  privacy: {
    epsilon: number | null;
    delta: number | null;
    protection_status: string;
    module_ready: boolean;
  };
  security: {
    network_security_status: string;
    flagged_hospitals: number;
    pending_reviews: number;
    pending_access_requests: number;
    module_ready: boolean;
  };
  scope_hospital_code: string | null;
  scope_hospital_name: string | null;
}

export interface ActivityItem {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  timestamp: string;
  metadata: Record<string, unknown>;
}
