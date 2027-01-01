import { apiClient } from "./apiClient";
import type { HospitalItem, PaginatedResponse } from "../types/api";

export const hospitalsService = {
  async list(params?: {
    search?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<HospitalItem>> {
    const { data } = await apiClient.get<PaginatedResponse<HospitalItem>>(
      "/hospitals",
      { params }
    );
    return data;
  },

  async create(payload: {
    hospital_code: string;
    hospital_name: string;
    location: string;
    status: "online" | "offline";
    is_simulated: boolean;
  }): Promise<HospitalItem> {
    const { data } = await apiClient.post<HospitalItem>("/hospitals", payload);
    return data;
  },

  async update(
    id: string,
    payload: {
      hospital_name?: string;
      location?: string;
      status?: "online" | "offline";
    }
  ): Promise<HospitalItem> {
    const { data } = await apiClient.patch<HospitalItem>(
      `/hospitals/${id}`,
      payload
    );
    return data;
  },
};
