import { apiClient } from "./apiClient";
import type { AuditLogItem, PaginatedResponse } from "../types/api";

export const auditService = {
  async list(params?: {
    search?: string;
    resource_type?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<AuditLogItem>> {
    const { data } = await apiClient.get<PaginatedResponse<AuditLogItem>>(
      "/audit",
      { params }
    );
    return data;
  },
};
