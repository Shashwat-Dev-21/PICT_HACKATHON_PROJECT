import type {
  AggregationGroup,
  ClinicalPredictionResult,
  DemoAuditEvent,
  DemoReportItem,
  DomainDataset,
  DomainHospital,
  DomainModel,
  FederatedRun,
  PlatformNotification,
  PreprocessingJob,
  PrivacyAccount,
  PrivacyConfig,
  SecurityEvent,
  SecurityPostureItem,
  TrustRecord,
} from "../types/domain";
import {
  INITIAL_AGGREGATION_GROUPS,
  INITIAL_AUDIT_EVENTS,
  INITIAL_DATASETS,
  INITIAL_HOSPITALS,
  INITIAL_MODELS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTURE,
  INITIAL_PREDICTIONS,
  INITIAL_PRIVACY_ACCOUNTS,
  INITIAL_PRIVACY_CONFIGS,
  INITIAL_RUNS,
  INITIAL_SECURITY_EVENTS,
  INITIAL_TRUST_RECORDS,
  INITIAL_REPORTS,
} from "./fixtures";

export interface MockStoreState {
  hospitals: DomainHospital[];
  datasets: DomainDataset[];
  preprocessingJobs: PreprocessingJob[];
  models: DomainModel[];
  runs: FederatedRun[];
  privacyConfigs: PrivacyConfig[];
  privacyAccounts: Record<string, PrivacyAccount>;
  aggregationGroups: AggregationGroup[];
  trustRecords: TrustRecord[];
  securityEvents: SecurityEvent[];
  posture: SecurityPostureItem[];
  predictions: ClinicalPredictionResult[];
  reports: DemoReportItem[];
  notifications: PlatformNotification[];
  auditEvents: DemoAuditEvent[];
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createInitialStore(): MockStoreState {
  return {
    hospitals: clone(INITIAL_HOSPITALS),
    datasets: clone(INITIAL_DATASETS),
    preprocessingJobs: [],
    models: clone(INITIAL_MODELS),
    runs: clone(INITIAL_RUNS),
    privacyConfigs: clone(INITIAL_PRIVACY_CONFIGS),
    privacyAccounts: clone(INITIAL_PRIVACY_ACCOUNTS),
    aggregationGroups: clone(INITIAL_AGGREGATION_GROUPS),
    trustRecords: clone(INITIAL_TRUST_RECORDS),
    securityEvents: clone(INITIAL_SECURITY_EVENTS),
    posture: clone(INITIAL_POSTURE),
    predictions: clone(INITIAL_PREDICTIONS),
    reports: clone(INITIAL_REPORTS),
    notifications: clone(INITIAL_NOTIFICATIONS),
    auditEvents: clone(INITIAL_AUDIT_EVENTS),
  };
}

export const mockStore: MockStoreState = createInitialStore();

export function resetMockStore(): void {
  const fresh = createInitialStore();
  Object.assign(mockStore, fresh);
}

export function appendDemoAudit(
  actorName: string,
  actorRole: string,
  action: string,
  resource: string,
  details: string,
  result: "success" | "blocked" | "reviewed" = "success"
): void {
  mockStore.auditEvents.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorName,
    actorRole,
    action,
    resource,
    result,
    isDemo: true,
    details,
  });
}

export function pushDemoNotification(
  notif: Omit<PlatformNotification, "id" | "createdAt">
): void {
  mockStore.notifications.unshift({
    ...notif,
    id: `notif-${Date.now()}`,
    createdAt: new Date().toISOString(),
  });
}
