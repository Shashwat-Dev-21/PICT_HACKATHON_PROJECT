import { apiClient } from "./apiClient";
import type { PaginatedResponse } from "../types/api";

export interface BackendHospital {
  id: string;
  hospital_code: string;
  hospital_name: string;
  location: string;
  hospital_type: string;
  contact_email: string | null;
  group_code: string | null;
  status: "online" | "offline" | "inactive";
  is_simulated: boolean;
  created_at: string;
  updated_at: string;
}

export interface ValidationReport {
  is_valid: boolean;
  row_count: number;
  column_count: number;
  columns: string[];
  errors: string[];
  warnings: string[];
  missing_summary: Record<string, number>;
  duplicate_rows: number;
  duplicate_encounter_ids: number;
  unexpected_columns: string[];
  invalid_target_rows: number;
}

export interface BackendDataset {
  id: string;
  dataset_name: string;
  filename: string;
  storage_key: string;
  storage_backend: string;
  checksum: string;
  file_size: number;
  row_count: number;
  column_count: number;
  source: string;
  dataset_version: string;
  upload_status: string;
  validation_report: ValidationReport;
  uploaded_by: string | null;
  uploaded_at: string;
  is_simulated: boolean;
  is_archived: boolean;
}

export interface BackendDatasetPreview {
  dataset_id: string;
  columns: string[];
  scrubbed_identifiers: string[];
  rows: Record<string, unknown>[];
  total_rows: number;
}

export interface BackendDatasetVersion {
  id: string;
  dataset_id: string;
  version_number: number;
  version_label: string;
  status: string;
  preprocessing_config: Record<string, unknown>;
  split_config: Record<string, unknown>;
  partition_config: Record<string, unknown>;
  feature_names: string[];
  train_row_count: number | null;
  test_row_count: number | null;
  unique_train_patients: number | null;
  unique_test_patients: number | null;
  patient_overlap_count: number | null;
  removed_row_count: number | null;
  removal_reasons: Record<string, number>;
  created_at: string;
}

export interface BackendPreprocessingJob {
  id: string;
  dataset_id: string;
  dataset_version_id: string;
  status:
    | "pending"
    | "validating"
    | "preprocessing"
    | "partitioning"
    | "completed"
    | "failed"
    | "cancelled";
  progress: number;
  current_step: string;
  validation_result: Record<string, unknown>;
  result_summary: Record<string, unknown>;
  started_at: string | null;
  completed_at: string | null;
  error_summary: string | null;
  created_at: string;
}

export interface BackendPartition {
  id: string;
  hospital_id: string;
  hospital_code: string | null;
  hospital_name: string | null;
  dataset_version_id: string;
  total_samples: number;
  positive_samples: number;
  negative_samples: number;
  positive_ratio: number;
  negative_ratio: number;
  feature_summary: Record<string, unknown>;
  storage_key: string;
  checksum: string;
  partition_seed: number;
  distribution_strategy: string;
  dirichlet_alpha: number;
  created_at: string;
}

export interface BackendDatasetStatsResponse {
  dataset_id: string;
  dataset_version_id?: string;
  version_label?: string;
  has_statistics: boolean;
  statistics: {
    total_raw_records: number;
    total_processed_records: number;
    training_records: number;
    test_records: number;
    unique_patients: number;
    unique_train_patients: number;
    unique_test_patients: number;
    patient_overlap_count: number;
    num_output_features: number;
    num_categorical_features: number;
    num_numerical_features: number;
    positive_target_count: number;
    negative_target_count: number;
    positive_target_percentage: number;
    negative_target_percentage: number;
    missing_values_before: Record<string, number>;
    missing_values_after_preprocessing: number;
    records_removed_during_cleaning: number;
    removal_reasons: Record<string, number>;
    preprocessing_status: string;
    non_iid_summary: Record<string, unknown>;
  } | null;
  message?: string;
}

export interface BackendDistributionResponse {
  dataset_version_id: string;
  version_label: string;
  global_train_positive_percentage: number;
  non_iid_metrics: {
    global_train_positive_rate?: number;
    positive_ratio_min?: number;
    positive_ratio_max?: number;
    positive_ratio_std?: number;
    max_abs_rate_diff_from_global?: number;
    sample_count_min?: number;
    sample_count_max?: number;
    dirichlet_alpha?: number;
    partition_seed?: number;
    is_measurably_non_iid?: boolean;
  };
  hospitals: {
    partition_id: string;
    hospital_id: string;
    hospital_code: string;
    hospital_name: string;
    location: string;
    total_samples: number;
    positive_samples: number;
    negative_samples: number;
    positive_percentage: number;
    negative_percentage: number;
    diff_from_global_pct: number;
    dirichlet_alpha: number;
  }[];
}

export interface BackendHospitalStatsResponse {
  hospital_id: string;
  hospital_code: string;
  hospital_name: string;
  has_statistics: boolean;
  statistics: {
    total_assigned_samples: number;
    positive_samples: number;
    negative_samples: number;
    positive_percentage: number;
    negative_percentage: number;
    global_positive_percentage: number;
    positive_rate_diff_from_global_pct: number;
    num_features: number;
    partition_status: string;
    distribution_strategy: string;
    dirichlet_alpha: number;
  } | null;
  message?: string;
}

export const module1Service = {
  async listHospitals(params?: {
    search?: string;
    status?: string;
    region?: string;
    group_code?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<BackendHospital>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendHospital>>(
      "/hospitals",
      { params }
    );
    return data;
  },

  async getHospital(id: string): Promise<BackendHospital> {
    const { data } = await apiClient.get<BackendHospital>(`/hospitals/${id}`);
    return data;
  },

  async createHospital(payload: {
    hospital_code: string;
    hospital_name: string;
    location: string;
    hospital_type: string;
    contact_email?: string | null;
    group_code?: string | null;
    status: "online" | "offline" | "inactive";
  }): Promise<BackendHospital> {
    const { data } = await apiClient.post<BackendHospital>("/hospitals", {
      ...payload,
      is_simulated: true,
    });
    return data;
  },

  async updateHospital(
    id: string,
    payload: {
      hospital_name?: string;
      location?: string;
      hospital_type?: string;
      status?: "online" | "offline" | "inactive";
    }
  ): Promise<BackendHospital> {
    const { data } = await apiClient.patch<BackendHospital>(
      `/hospitals/${id}`,
      payload
    );
    return data;
  },

  async updateHospitalStatus(
    id: string,
    status: "online" | "offline" | "inactive"
  ): Promise<BackendHospital> {
    const { data } = await apiClient.patch<BackendHospital>(
      `/hospitals/${id}/status`,
      { status }
    );
    return data;
  },

  async getHospitalDatasets(id: string): Promise<{
    hospital_id: string;
    hospital_code: string;
    hospital_name: string;
    partitions: {
      partition_id: string;
      dataset_id: string | null;
      dataset_name: string;
      version_label: string | null;
      total_samples: number;
      positive_samples: number;
      negative_samples: number;
      positive_ratio: number;
      dirichlet_alpha: number;
    }[];
  }> {
    const { data } = await apiClient.get(`/hospitals/${id}/datasets`);
    return data;
  },

  async getHospitalStatistics(id: string): Promise<BackendHospitalStatsResponse> {
    const { data } = await apiClient.get<BackendHospitalStatsResponse>(
      `/hospitals/${id}/statistics`
    );
    return data;
  },

  async uploadDataset(payload: {
    file: File;
    dataset_name: string;
    source: string;
    dataset_version: string;
    is_simulated: boolean;
  }): Promise<BackendDataset> {
    const formData = new FormData();
    formData.append("file", payload.file);
    formData.append("dataset_name", payload.dataset_name);
    formData.append("source", payload.source);
    formData.append("dataset_version", payload.dataset_version);
    formData.append("is_simulated", String(payload.is_simulated));
    const { data } = await apiClient.post<BackendDataset>(
      "/datasets/upload",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      }
    );
    return data;
  },

  async listDatasets(params?: {
    search?: string;
    upload_status?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<BackendDataset>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendDataset>>(
      "/datasets",
      { params }
    );
    return data;
  },

  async getDataset(id: string): Promise<BackendDataset> {
    const { data } = await apiClient.get<BackendDataset>(`/datasets/${id}`);
    return data;
  },

  async previewDataset(id: string, limit = 10): Promise<BackendDatasetPreview> {
    const { data } = await apiClient.get<BackendDatasetPreview>(
      `/datasets/${id}/preview`,
      { params: { limit } }
    );
    return data;
  },

  async getDatasetVersions(id: string): Promise<BackendDatasetVersion[]> {
    const { data } = await apiClient.get<BackendDatasetVersion[]>(
      `/datasets/${id}/versions`
    );
    return data;
  },

  async getDatasetStatistics(id: string): Promise<BackendDatasetStatsResponse> {
    const { data } = await apiClient.get<BackendDatasetStatsResponse>(
      `/datasets/${id}/statistics`
    );
    return data;
  },

  async getDatasetDistribution(id: string): Promise<BackendDistributionResponse> {
    const { data } = await apiClient.get<BackendDistributionResponse>(
      `/datasets/${id}/distribution`
    );
    return data;
  },

  async listDatasetPartitions(id: string): Promise<BackendPartition[]> {
    const { data } = await apiClient.get<BackendPartition[]>(
      `/datasets/${id}/partitions`
    );
    return data;
  },

  async archiveDataset(id: string): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/datasets/${id}`
    );
    return data;
  },

  async startPreprocessing(
    datasetId: string,
    payload: {
      test_size: number;
      random_seed: number;
      numeric_impute_strategy: "median" | "mean";
      categorical_impute_strategy: "constant" | "most_frequent";
      scale_numeric: boolean;
      exclude_discharge_disposition: boolean;
      dirichlet_alpha: number;
      partition_seed: number;
      min_samples_per_hospital: number;
      force?: boolean;
    }
  ): Promise<BackendPreprocessingJob> {
    const { data } = await apiClient.post<BackendPreprocessingJob>(
      `/datasets/${datasetId}/preprocess`,
      payload
    );
    return data;
  },

  async getJob(jobId: string): Promise<BackendPreprocessingJob> {
    const { data } = await apiClient.get<BackendPreprocessingJob>(
      `/preprocessing-jobs/${jobId}`
    );
    return data;
  },

  async listJobs(datasetId?: string): Promise<PaginatedResponse<BackendPreprocessingJob>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendPreprocessingJob>>(
      "/preprocessing-jobs",
      { params: datasetId ? { dataset_id: datasetId } : undefined }
    );
    return data;
  },
};
