export type HospitalStatus =
  | "online"
  | "offline"
  | "pending"
  | "restricted"
  | "unknown";

export type DatasetStatus =
  | "available"
  | "needs_preparation"
  | "preparing"
  | "ready"
  | "failed"
  | "archived";

export type JobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type ModelStatus =
  | "draft"
  | "available"
  | "training"
  | "archived"
  | "failed";

export type FederatedRunStatus =
  | "configured"
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "stopped";

export type AggregationStatus =
  | "not_started"
  | "preparing"
  | "collecting"
  | "aggregated"
  | "incomplete"
  | "failed";

export type SecurityEventStatus =
  | "open"
  | "under_review"
  | "reviewed"
  | "escalated"
  | "resolved";

export type TrustStatus = "normal" | "under_review" | "quarantined" | "unknown";

export interface DomainHospital {
  id: string;
  code: string;
  name: string;
  region: string;
  status: HospitalStatus;
  groupId: string;
  datasetStatus: DatasetStatus;
  recordCount: number;
  positiveShare: number;
  elderlyShare: number;
  trustScore: number;
  trustStatus: TrustStatus;
  adminName: string;
  lastActiveAt: string;
  isSimulated: boolean;
  recentRounds: { roundNumber: number; status: string; deltaNorm: string }[];
}

export interface DatasetColumnSummary {
  name: string;
  type: "numeric" | "categorical" | "identifier" | "target";
  missingPct: number;
  description: string;
}

export interface DatasetPartitionStat {
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  region: string;
  recordCount: number;
  positiveRatePct: number;
  elderlyRatePct: number;
}

export interface DomainDataset {
  id: string;
  name: string;
  source: string;
  version: string;
  recordCount: number;
  featureCount: number;
  target: string;
  status: DatasetStatus;
  updatedAt: string;
  isDemo: boolean;
  description: string;
  nonIidSummary: string;
  columns: DatasetColumnSummary[];
  partitions: DatasetPartitionStat[];
}

export interface PreprocessingOptions {
  missingStrategy: "median_mode" | "drop_high_missing" | "indicator_impute";
  categoricalEncoding: "one_hot" | "ordinal";
  featureScaling: "standard" | "minmax" | "none";
  excludedColumns: string[];
}

export interface PreprocessingJob {
  id: string;
  datasetId: string;
  status: JobStatus;
  progress: number;
  options: PreprocessingOptions;
  startedAt: string;
  completedAt?: string;
  summary?: {
    processedRecords: number;
    excludedRecords: number;
    outputFeatures: number;
  };
  warnings: string[];
}

export interface ModelMetrics {
  auroc?: number;
  auprc?: number;
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  confusionMatrix?: { tn: number; fp: number; fn: number; tp: number };
}

export interface FeatureImportanceItem {
  feature: string;
  contribution: number;
  direction: "positive" | "negative";
}

export interface DomainModel {
  id: string;
  name: string;
  family: "Logistic Regression" | "PyTorch MLP";
  version: string;
  task: string;
  trainingMethod: "Local-only" | "Centralised" | "FedAvg" | "FedProx" | "Proposed (DP + Median)";
  status: ModelStatus;
  datasetId: string;
  datasetVersion: string;
  runId?: string;
  metrics?: ModelMetrics;
  explainability?: {
    methodLabel: string;
    isIllustrative: boolean;
    features: FeatureImportanceItem[];
  };
  limitations: string;
  createdAt: string;
  isDemo: boolean;
}

export interface TrainingRoundRecord {
  roundNumber: number;
  status: "completed" | "incomplete" | "failed";
  participantCount: number;
  loss: number;
  auroc: number;
  auprc: number;
  commCostMb: number;
  durationSec: number;
  completedAt: string;
}

export interface RunParticipantState {
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  groupId: string;
  roundStatus: "submitted" | "masked" | "dropped" | "quarantined";
  exclusionReason?: string;
}

export interface FederatedRun {
  id: string;
  name: string;
  algorithm: "FedAvg" | "FedProx" | "Proposed (DP + Masking + Median)";
  datasetId: string;
  datasetName: string;
  modelId: string;
  modelName: string;
  status: FederatedRunStatus;
  currentRound: number;
  totalRounds: number;
  localEpochs: number;
  learningRate: number;
  participationFraction: number;
  participantIds: string[];
  excludedIds: { hospitalId: string; reason: string }[];
  rounds: TrainingRoundRecord[];
  participants: RunParticipantState[];
  timeline: { time: string; message: string; level: "info" | "warn" | "success" }[];
  privacyConfigId?: string;
  createdAt: string;
  failureReason?: string;
  isDemo: boolean;
}

export interface PrivacyConfig {
  id: string;
  runId: string;
  enabled: boolean;
  epsilon?: number;
  delta?: number;
  clippingNorm?: number;
  noiseMultiplier?: number;
  accountant: string;
  createdAt: string;
  updatedBy: string;
  status: "applied" | "draft";
}

export interface PrivacyAccount {
  runId: string;
  accountant: string;
  delta?: number;
  budgetTarget?: number;
  budgetConsumed?: number;
  budgetStatus: "within_budget" | "near_limit" | "not_configured" | "unavailable";
  epsilonHistory: { round: number; cumulativeEpsilon: number }[];
}

export interface PrivacyUtilityPoint {
  label: string;
  epsilonLabel: string;
  auroc: number;
  auprc: number;
  recall: number;
  miaAuc?: number;
  context: string;
}

export interface AggregationGroup {
  id: string;
  runId: string;
  roundNumber: number;
  groupCode: string;
  hospitalIds: string[];
  hospitalCodes: string[];
  status: AggregationStatus;
  receivedUpdateCount: number;
  expectedCount: number;
  note?: string;
}

export interface TrustRecord {
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  score: number;
  status: TrustStatus;
  flaggedRoundsCount: number;
  updatedAt: string;
  reason: string;
  history: { round: number; score: number; flagged: boolean; note: string }[];
}

export interface SecurityEvent {
  id: string;
  type:
    | "Extreme Gradient Outlier"
    | "Model Poisoning Signal"
    | "Replay Nonce Rejected"
    | "Hospital Dropout"
    | "Unauthorized Participant";
  severity: "low" | "medium" | "high" | "critical";
  affectedResource: string;
  hospitalId?: string;
  runId: string;
  roundNumber: number;
  timestamp: string;
  status: SecurityEventStatus;
  description: string;
  observedSignal: string;
  reviewNote?: string;
  isDemo: boolean;
}

export interface SecurityPostureItem {
  id: string;
  control: string;
  status: "configured" | "demo_status" | "not_configured" | "unknown";
  summary: string;
  backendRequirement: string;
}

export interface ClinicalPredictionInput {
  patientRef: string;
  age: number;
  gender: "Female" | "Male" | "Other / Unknown";
  admissionType: "Emergency" | "Urgent" | "Elective";
  timeInHospital: number;
  numLabProcedures: number;
  numProcedures: number;
  numMedications: number;
  numberOutpatient: number;
  numberEmergency: number;
  numberInpatient: number;
  numberDiagnoses: number;
  primaryDiagnosisGroup: string;
  maxGluSerum: "None" | "Norm" | ">200" | ">300";
  a1cResult: "None" | "Norm" | ">7" | ">8";
  insulin: "No" | "Steady" | "Up" | "Down";
  diabetesMed: "Yes" | "No";
  medChange: "Changed" | "Unchanged";
  dischargeDisposition: "Home" | "Rehabilitation" | "Skilled Nursing";
}

export interface ClinicalPredictionResult {
  id: string;
  modelId: string;
  modelVersion: string;
  inputs: ClinicalPredictionInput;
  riskCategory: "Low" | "Medium" | "High";
  probability: number;
  explanation?: FeatureImportanceItem[];
  uncertaintyNote?: string;
  createdAt: string;
  isDemo: boolean;
}

export interface DemoReportItem {
  id: string;
  name: string;
  type: "Network" | "Training" | "Privacy" | "Security" | "Clinical";
  status: "available" | "generating";
  generatedAt: string;
  owner: string;
  summary: string;
  rows: Record<string, string | number>[];
}

export interface PlatformNotification {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "error" | "success";
  createdAt: string;
  readAt?: string;
  destinationRoute: string;
  allowedRoles: ("admin" | "hospital" | "doctor" | "privacy")[];
}

export interface DemoAuditEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  resource: string;
  result: "success" | "blocked" | "reviewed";
  isDemo: boolean;
  details: string;
}
