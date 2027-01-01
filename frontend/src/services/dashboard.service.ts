import { apiClient } from "./apiClient";
import type { ActivityItem, DashboardOverview } from "../types/api";

export const dashboardService = {
  async getOverview(): Promise<DashboardOverview> {
    const { data } = await apiClient.get<DashboardOverview>("/dashboard/overview");
    return data;
  },

  async getActivity(limit = 10): Promise<ActivityItem[]> {
    const { data } = await apiClient.get<ActivityItem[]>("/dashboard/activity", {
      params: { limit },
    });
    return data;
  },
};
