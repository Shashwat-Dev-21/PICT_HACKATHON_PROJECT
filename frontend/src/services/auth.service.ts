import { apiClient, setCsrfToken } from "./apiClient";
import type {
  AccessRequestItem,
  AccessRequestPayload,
  AuthUser,
  LoginPayload,
  LoginResponse,
} from "../types/api";

export const authService = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await apiClient.post<LoginResponse>("/auth/login", payload);
    setCsrfToken(data.csrf_token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      setCsrfToken(null);
    }
  },

  async getMe(): Promise<AuthUser> {
    const { data } = await apiClient.get<AuthUser>("/auth/me");
    return data;
  },

  async requestAccess(payload: AccessRequestPayload): Promise<AccessRequestItem> {
    const { data } = await apiClient.post<AccessRequestItem>(
      "/auth/request-access",
      payload
    );
    return data;
  },

  async forgotPassword(
    email: string
  ): Promise<{ message: string; dev_reset_token?: string | null }> {
    const { data } = await apiClient.post<{
      message: string;
      dev_reset_token?: string | null;
    }>("/auth/forgot-password", { email });
    return data;
  },

  async resetPassword(payload: {
    token: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{ message: string }> {
    const { data } = await apiClient.post<{ message: string }>(
      "/auth/reset-password",
      payload
    );
    return data;
  },
};
