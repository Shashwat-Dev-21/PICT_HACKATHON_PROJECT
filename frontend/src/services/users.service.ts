import { apiClient } from "./apiClient";
import type {
  AccessRequestItem,
  PaginatedResponse,
  UserItem,
  UserRole,
} from "../types/api";

export const usersService = {
  async listUsers(params?: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<UserItem>> {
    const { data } = await apiClient.get<PaginatedResponse<UserItem>>("/users", {
      params,
    });
    return data;
  },

  async updateMe(payload: {
    full_name?: string;
    notification_preferences?: Record<string, boolean>;
    current_password?: string;
    new_password?: string;
  }): Promise<UserItem> {
    const { data } = await apiClient.patch<UserItem>("/users/me", payload);
    return data;
  },

  async createUser(payload: {
    full_name: string;
    email: string;
    password: string;
    role: UserRole;
    hospital_id?: string | null;
    status?: "active" | "inactive" | "pending";
  }): Promise<UserItem> {
    const { data } = await apiClient.post<UserItem>("/users", payload);
    return data;
  },

  async updateUserStatus(
    userId: string,
    status: "active" | "inactive" | "pending"
  ): Promise<UserItem> {
    const { data } = await apiClient.patch<UserItem>(`/users/${userId}/status`, {
      status,
    });
    return data;
  },

  async listAccessRequests(params?: {
    status?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<AccessRequestItem>> {
    const { data } = await apiClient.get<PaginatedResponse<AccessRequestItem>>(
      "/access-requests",
      { params }
    );
    return data;
  },

  async reviewAccessRequest(
    requestId: string,
    payload: {
      decision: "approved" | "rejected";
      hospital_id?: string | null;
      assigned_role?: UserRole;
    }
  ): Promise<AccessRequestItem> {
    const { data } = await apiClient.patch<AccessRequestItem>(
      `/access-requests/${requestId}/review`,
      payload
    );
    return data;
  },
};
