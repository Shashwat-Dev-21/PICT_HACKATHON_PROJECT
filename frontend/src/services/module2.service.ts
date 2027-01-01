import { apiClient } from "./apiClient";
import type { PaginatedResponse } from "../types/api";

export interface BackendMLModel {
  id: string;
  model_name: string;
  model_type: "logistic_regression" | "mlp";
  model_version: string;
  training_type: "centralized" | "local";
  hospital_id: string | null;
  hospital_code: string | null;
  dataset_version_id: string;
  algorithm: string;
  hyperparameters: Record<string, unknown>;
  feature_schema: {
    feature_names?: string[];
    raw_feature_cols?: string[];
    input_dim?: number;
  };
  metrics: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1_score?: number;
    roc_auc?: number | null;
    pr_auc?: number | null;
    brier_score?: number;
    calibrated_brier_score?: number;
    log_loss?: number | null;
    specificity?: number | null;
    sensitivity?: number;
    confusion_matrix?: { tn: number; fp: number; fn: number; tp: number };
    unavailable_reason?: string;
    unavailable_reasons?: Record<string, string>;
  };
  calibration_data: {
    available?: boolean;
    method?: string;
    brier_uncalibrated?: number;
    brier_calibrated?: number;
    ece_uncalibrated?: number;
    ece_calibrated?: number;
    reliability_curve_uncalibrated?: { mean_predicted: number; fraction_positive: number }[];
    reliability_curve_calibrated?: { mean_predicted: number; fraction_positive: number }[];
    reason?: string;
  };
  global_feature_importance: {
    method?: string;
    features?: {
      feature: string;
      importance: number;
      coefficient?: number;
      signed_attribution?: number;
      direction: string;
    }[];
  };
  artifact_storage_key: string | null;
  artifact_checksum: string | null;
  training_duration_sec: number | null;
  sample_count: number;
  positive_count: number;
  negative_count: number;
  training_status: "trained" | "insufficient_data" | "single_class" | "failed";
  status_reason: string | null;
  is_active: boolean;
  created_at: string;
}

export interface BackendModelTrainingJob {
  id: string;
  model_type: string;
  training_type: string;
  dataset_version_id: string;
  hospital_id: string | null;
  status: string;
  progress: number;
  current_step: string;
  result_model_id: string | null;
  error_summary: string | null;
  created_at: string;
}

export interface BackendModelHistoryRow {
  epoch: number;
  train_loss: number;
  val_loss: number;
  val_auroc: number | null;
  is_best_epoch: boolean;
}

export interface BackendModelComparisonRow {
  model_id: string;
  model_name: string;
  model_type: string;
  model_version: string;
  training_type: string;
  hospital_code: string | null;
  dataset_version_id: string;
  evaluation_cohort: string;
  training_status: string;
  status_reason: string | null;
  sample_count: number;
  training_duration_sec: number | null;
  roc_auc: number | null;
  pr_auc: number | null;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1_score: number | null;
  brier_score: number | null;
  is_active: boolean;
}

export interface BackendClinicalPrediction {
  prediction_id: string;
  model_id: string;
  model_name: string;
  model_version: string;
  dataset_version_id: string;
  probability: number;
  calibrated_probability: number | null;
  predicted_class: number;
  risk_category: "low" | "medium" | "high";
  threshold: number;
  uncertainty: {
    available: boolean;
    method: string;
    sample_count?: number;
    mean_probability?: number;
    std_dev?: number;
    ci_95_low?: number;
    ci_95_high?: number;
    reason?: string;
  };
  explanation: {
    method: string;
    note?: string;
    top_features: {
      feature: string;
      original_value: unknown;
      contribution: number;
      direction: string;
    }[];
  };
  disclaimer: string;
  created_at: string;
}

export const module2Service = {
  async listModels(params?: {
    model_type?: string;
    training_type?: string;
    dataset_version_id?: string;
  }): Promise<PaginatedResponse<BackendMLModel>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendMLModel>>(
      "/models",
      { params }
    );
    return data;
  },

  async getModel(id: string): Promise<BackendMLModel> {
    const { data } = await apiClient.get<BackendMLModel>(`/models/${id}`);
    return data;
  },

  async getModelHistory(id: string): Promise<BackendModelHistoryRow[]> {
    const { data } = await apiClient.get<BackendModelHistoryRow[]>(
      `/models/${id}/history`
    );
    return data;
  },

  async compareModels(datasetVersionId?: string): Promise<{
    count: number;
    models: BackendModelComparisonRow[];
  }> {
    const { data } = await apiClient.get("/models/compare", {
      params: datasetVersionId ? { dataset_version_id: datasetVersionId } : undefined,
    });
    return data;
  },

  async trainModel(payload: {
    model_type: "logistic_regression" | "mlp";
    training_type: "centralized" | "local";
    dataset_version_id: string;
    hospital_id?: string | null;
    hyperparameters?: Record<string, unknown>;
    random_seed?: number;
    force?: boolean;
  }): Promise<BackendModelTrainingJob> {
    const { data } = await apiClient.post<BackendModelTrainingJob>(
      "/models/train",
      payload
    );
    return data;
  },

  async trainLocalBaselinesBatch(payload: {
    model_type: "logistic_regression" | "mlp";
    dataset_version_id: string;
    hyperparameters?: Record<string, unknown>;
    random_seed?: number;
    force?: boolean;
  }): Promise<BackendModelTrainingJob[]> {
    const { data } = await apiClient.post<BackendModelTrainingJob[]>(
      "/models/train-local-baselines",
      payload
    );
    return data;
  },

  async listTrainingJobs(): Promise<PaginatedResponse<BackendModelTrainingJob>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendModelTrainingJob>>(
      "/models/training-jobs"
    );
    return data;
  },

  async getTrainingJob(jobId: string): Promise<BackendModelTrainingJob> {
    const { data } = await apiClient.get<BackendModelTrainingJob>(
      `/models/training-jobs/${jobId}`
    );
    return data;
  },

  async activateModel(modelId: string): Promise<BackendMLModel> {
    const { data } = await apiClient.patch<BackendMLModel>(
      `/models/${modelId}/activate`
    );
    return data;
  },

  async predict(payload: Record<string, unknown>): Promise<BackendClinicalPrediction> {
    const { data } = await apiClient.post<BackendClinicalPrediction>(
      "/clinical/predict",
      payload
    );
    return data;
  },

  async listPredictions(): Promise<PaginatedResponse<BackendClinicalPrediction>> {
    const { data } = await apiClient.get<PaginatedResponse<BackendClinicalPrediction>>(
      "/clinical/predictions"
    );
    return data;
  },
};
