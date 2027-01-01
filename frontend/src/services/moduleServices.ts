import { PRIVACY_UTILITY_POINTS } from "../mocks/fixtures";
import {
  appendDemoAudit,
  mockStore,
  pushDemoNotification,
} from "../mocks/mockStore";
import type {
  AggregationGroup,
  ClinicalPredictionInput,
  ClinicalPredictionResult,
  DemoAuditEvent,
  DemoReportItem,
  DomainDataset,
  DomainHospital,
  DomainModel,
  FederatedRun,
  PlatformNotification,
  PreprocessingJob,
  PreprocessingOptions,
  PrivacyAccount,
  PrivacyConfig,
  PrivacyUtilityPoint,
  SecurityEvent,
  SecurityEventStatus,
  SecurityPostureItem,
  TrustRecord,
} from "../types/domain";
import type { UserRole } from "../types/api";

const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export const hospitalModuleService = {
  async list(filters?: {
    search?: string;
    status?: string;
    region?: string;
    groupId?: string;
    scopedHospitalCode?: string | null;
  }): Promise<DomainHospital[]> {
    await wait(80);
    return mockStore.hospitals.filter((h) => {
      if (filters?.scopedHospitalCode && h.code !== filters.scopedHospitalCode) {
        return false;
      }
      if (filters?.status && h.status !== filters.status) return false;
      if (filters?.region && h.region !== filters.region) return false;
      if (filters?.groupId && h.groupId !== filters.groupId) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        if (
          !`${h.code} ${h.name} ${h.region}`.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  },

  async getById(id: string): Promise<DomainHospital | undefined> {
    await wait(60);
    return mockStore.hospitals.find((h) => h.id === id || h.code === id);
  },

  async saveHospital(
    payload: {
      id?: string;
      code: string;
      name: string;
      region: string;
      status: DomainHospital["status"];
      adminName: string;
    },
    actorName = "System Administrator"
  ): Promise<DomainHospital> {
    await wait(120);
    const existing = payload.id
      ? mockStore.hospitals.find((h) => h.id === payload.id)
      : undefined;

    if (existing) {
      existing.name = payload.name;
      existing.region = payload.region;
      existing.status = payload.status;
      existing.adminName = payload.adminName;
      existing.lastActiveAt = new Date().toISOString();
      appendDemoAudit(
        actorName,
        "admin",
        "hospital.updated",
        existing.code,
        `Updated hospital ${existing.name} (${existing.status})`
      );
      return { ...existing };
    }

    if (
      mockStore.hospitals.some(
        (h) => h.code.toLowerCase() === payload.code.trim().toLowerCase()
      )
    ) {
      throw new Error(`Hospital code ${payload.code} already exists`);
    }

    const created: DomainHospital = {
      id: payload.code.toUpperCase(),
      code: payload.code.toUpperCase(),
      name: payload.name,
      region: payload.region,
      status: payload.status,
      groupId: `G-0${(mockStore.hospitals.length % 5) + 1}`,
      datasetStatus: "needs_preparation",
      recordCount: 3200,
      positiveShare: 10.2,
      elderlyShare: 45.0,
      trustScore: 0.9,
      trustStatus: "normal",
      adminName: payload.adminName,
      lastActiveAt: new Date().toISOString(),
      isSimulated: true,
      recentRounds: [],
    };
    mockStore.hospitals.push(created);
    mockStore.trustRecords.push({
      hospitalId: created.id,
      hospitalCode: created.code,
      hospitalName: created.name,
      score: 0.9,
      status: "normal",
      flaggedRoundsCount: 0,
      updatedAt: created.lastActiveAt,
      reason: "Newly registered simulated institution.",
      history: [{ round: 0, score: 0.9, flagged: false, note: "Registered" }],
    });
    appendDemoAudit(
      actorName,
      "admin",
      "hospital.registered",
      created.code,
      `Registered simulated hospital ${created.name}`
    );
    return { ...created };
  },
};

export const datasetService = {
  async list(search?: string, status?: string): Promise<DomainDataset[]> {
    await wait(80);
    return mockStore.datasets.filter((d) => {
      if (status && d.status !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!`${d.name} ${d.source} ${d.version}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  },

  async getById(id: string): Promise<DomainDataset | undefined> {
    await wait(60);
    return mockStore.datasets.find((d) => d.id === id);
  },

  async stageImportPreview(file: {
    name: string;
    sizeBytes: number;
  }): Promise<{
    valid: boolean;
    state: "selected" | "invalid_type" | "too_large" | "ready_for_review";
    message: string;
  }> {
    await wait(80);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".parquet")) {
      return {
        valid: false,
        state: "invalid_type",
        message: "Unsupported file type. Please select a .csv or .parquet file.",
      };
    }
    if (file.sizeBytes > 50 * 1024 * 1024) {
      return {
        valid: false,
        state: "too_large",
        message: "File exceeds the 50 MB frontend preview limit.",
      };
    }
    return {
      valid: true,
      state: "ready_for_review",
      message: `Validated ${file.name} (${(file.sizeBytes / 1024).toFixed(1)} KB) — ready for simulated import.`,
    };
  },

  async registerDemoImport(name: string, actorName: string): Promise<DomainDataset> {
    await wait(140);
    const id = `ds-import-${Date.now()}`;
    const created: DomainDataset = {
      ...mockStore.datasets[1],
      id,
      name: `${name} (Demo Import)`,
      version: "v2.1.0-staged",
      status: "needs_preparation",
      updatedAt: new Date().toISOString(),
    };
    mockStore.datasets.unshift(created);
    appendDemoAudit(
      actorName,
      "hospital",
      "dataset.imported_demo",
      id,
      `Staged simulated dataset ${created.name}`
    );
    return { ...created };
  },

  async startPreprocessing(
    datasetId: string,
    options: PreprocessingOptions,
    actorName: string
  ): Promise<PreprocessingJob> {
    await wait(100);
    const ds = mockStore.datasets.find((d) => d.id === datasetId);
    if (!ds) throw new Error("Dataset not found");

    ds.status = "preparing";
    const job: PreprocessingJob = {
      id: `prep-${Date.now()}`,
      datasetId,
      status: "running",
      progress: 35,
      options,
      startedAt: new Date().toISOString(),
      warnings:
        options.excludedColumns.length === 0
          ? ["Identifier columns should be excluded before model training."]
          : [],
    };
    mockStore.preprocessingJobs.unshift(job);
    appendDemoAudit(
      actorName,
      "hospital",
      "dataset.preprocessing_started",
      datasetId,
      `Started simulated preprocessing (${options.missingStrategy}, ${options.categoricalEncoding})`
    );
    return { ...job };
  },

  async advancePreprocessing(
    jobId: string,
    actorName: string
  ): Promise<PreprocessingJob> {
    await wait(150);
    const job = mockStore.preprocessingJobs.find((j) => j.id === jobId);
    if (!job) throw new Error("Job not found");
    const ds = mockStore.datasets.find((d) => d.id === job.datasetId);

    job.status = "completed";
    job.progress = 100;
    job.completedAt = new Date().toISOString();
    const excluded = 12354;
    const processed = (ds?.recordCount || 101766) - excluded;
    job.summary = {
      processedRecords: processed,
      excludedRecords: excluded,
      outputFeatures: Math.max(18, 48 - job.options.excludedColumns.length),
    };

    if (ds) {
      ds.status = "ready";
      ds.recordCount = processed;
      ds.featureCount = job.summary.outputFeatures;
      ds.updatedAt = new Date().toISOString();
      ds.nonIidSummary =
        "Prepared with patient_nbr grouping across 15 simulated non-IID partitions (Demo Data).";
    }

    mockStore.hospitals.forEach((h) => {
      if (h.status === "online") h.datasetStatus = "ready";
    });

    appendDemoAudit(
      actorName,
      "hospital",
      "dataset.prepared",
      job.datasetId,
      `Simulated preprocessing completed (${processed.toLocaleString()} records ready)`
    );
    pushDemoNotification({
      title: "Dataset Prepared (Demo)",
      message: `${ds?.name || job.datasetId} is now Ready for Federated Learning.`,
      severity: "success",
      destinationRoute: "/federation",
      allowedRoles: ["admin", "hospital"],
    });
    return { ...job };
  },

  async listJobs(datasetId: string): Promise<PreprocessingJob[]> {
    await wait(50);
    return mockStore.preprocessingJobs.filter((j) => j.datasetId === datasetId);
  },
};

export const modelService = {
  async list(filters?: {
    search?: string;
    family?: string;
    status?: string;
    method?: string;
  }): Promise<DomainModel[]> {
    await wait(80);
    return mockStore.models.filter((m) => {
      if (filters?.family && m.family !== filters.family) return false;
      if (filters?.status && m.status !== filters.status) return false;
      if (filters?.method && m.trainingMethod !== filters.method) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        if (!`${m.name} ${m.version} ${m.family}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  },

  async getById(id: string): Promise<DomainModel | undefined> {
    await wait(60);
    return mockStore.models.find((m) => m.id === id);
  },
};

export const federationService = {
  async listRuns(): Promise<FederatedRun[]> {
    await wait(80);
    return mockStore.runs.map((r) => ({ ...r }));
  },

  async getRunById(runId: string): Promise<FederatedRun | undefined> {
    await wait(60);
    const found = mockStore.runs.find((r) => r.id === runId);
    return found ? { ...found } : undefined;
  },

  async createRun(
    payload: {
      name: string;
      algorithm: FederatedRun["algorithm"];
      datasetId: string;
      modelId: string;
      totalRounds: number;
      localEpochs: number;
      learningRate: number;
      participationFraction: number;
      participantIds: string[];
    },
    actorName: string
  ): Promise<FederatedRun> {
    await wait(140);
    const ds = mockStore.datasets.find((d) => d.id === payload.datasetId);
    const mod = mockStore.models.find((m) => m.id === payload.modelId);
    if (!ds || ds.status !== "ready") {
      throw new Error("Selected dataset must be in Ready status before starting training.");
    }
    if (!mod) throw new Error("Selected base model was not found.");

    const runId = `run-${String(mockStore.runs.length + 1).padStart(3, "0")}`;
    const created: FederatedRun = {
      id: runId,
      name: payload.name,
      algorithm: payload.algorithm,
      datasetId: ds.id,
      datasetName: ds.name,
      modelId: mod.id,
      modelName: `${mod.name} ${mod.version}`,
      status: "running",
      currentRound: 1,
      totalRounds: payload.totalRounds,
      localEpochs: payload.localEpochs,
      learningRate: payload.learningRate,
      participationFraction: payload.participationFraction,
      participantIds: payload.participantIds,
      excludedIds: mockStore.hospitals
        .filter((h) => !payload.participantIds.includes(h.id))
        .map((h) => ({
          hospitalId: h.id,
          reason:
            h.trustStatus === "quarantined"
              ? "Quarantined (< 0.40 trust)"
              : "Not selected / offline",
        })),
      rounds: [
        {
          roundNumber: 1,
          status: "completed",
          participantCount: payload.participantIds.length,
          loss: 0.542,
          auroc: 0.638,
          auprc: 0.228,
          commCostMb: Number((payload.participantIds.length * 0.34).toFixed(2)),
          durationSec: 3.1,
          completedAt: new Date().toISOString(),
        },
      ],
      participants: mockStore.hospitals.map((h) => ({
        hospitalId: h.id,
        hospitalCode: h.code,
        hospitalName: h.name,
        groupId: h.groupId,
        roundStatus: payload.participantIds.includes(h.id)
          ? payload.algorithm.includes("Masking")
            ? "masked"
            : "submitted"
          : h.trustStatus === "quarantined"
          ? "quarantined"
          : "dropped",
        exclusionReason: payload.participantIds.includes(h.id)
          ? undefined
          : "Excluded from run",
      })),
      timeline: [
        {
          time: new Date().toLocaleTimeString(),
          message: `Simulated run ${payload.name} started (${payload.algorithm})`,
          level: "info",
        },
        {
          time: new Date().toLocaleTimeString(),
          message: "Round 1 completed (Simulated example metrics)",
          level: "success",
        },
      ],
      createdAt: new Date().toISOString(),
      isDemo: true,
    };
    mockStore.runs.unshift(created);
    appendDemoAudit(
      actorName,
      "admin",
      "federation.run_created",
      created.id,
      `Created simulated run ${created.name} (${created.algorithm})`
    );
    return { ...created };
  },

  async stepRound(runId: string): Promise<FederatedRun> {
    await wait(120);
    const run = mockStore.runs.find((r) => r.id === runId);
    if (!run) throw new Error("Run not found");
    if (run.status !== "running") {
      throw new Error("Run must be in Running state to advance rounds.");
    }
    if (run.currentRound >= run.totalRounds) {
      run.status = "completed";
      return { ...run };
    }

    const nextRound = run.currentRound + 1;
    const prev = run.rounds[run.rounds.length - 1];
    const ratio = nextRound / run.totalRounds;
    const nextLoss = Number(
      Math.max(0.36, (prev?.loss ?? 0.55) - 0.006 * (1.1 - ratio * 0.4)).toFixed(4)
    );
    const nextAuroc = Number(
      Math.min(0.756, (prev?.auroc ?? 0.63) + 0.005 * (1.1 - ratio * 0.35)).toFixed(4)
    );
    const nextAuprc = Number(
      Math.min(0.335, (prev?.auprc ?? 0.22) + 0.004).toFixed(4)
    );

    run.currentRound = nextRound;
    run.rounds.push({
      roundNumber: nextRound,
      status: "completed",
      participantCount: run.participantIds.length,
      loss: nextLoss,
      auroc: nextAuroc,
      auprc: nextAuprc,
      commCostMb: Number((run.participantIds.length * 0.34).toFixed(2)),
      durationSec: 3.2,
      completedAt: new Date().toISOString(),
    });
    run.timeline.unshift({
      time: new Date().toLocaleTimeString(),
      message: `Round ${nextRound}/${run.totalRounds} completed (Loss ${nextLoss}, AUROC ${nextAuroc})`,
      level: "success",
    });

    if (nextRound >= run.totalRounds) {
      run.status = "completed";
      run.timeline.unshift({
        time: new Date().toLocaleTimeString(),
        message: "Federated run reached configured total rounds.",
        level: "success",
      });
    }
    return { ...run };
  },

  async controlRun(
    runId: string,
    action: "pause" | "resume" | "stop",
    actorName: string
  ): Promise<FederatedRun> {
    await wait(100);
    const run = mockStore.runs.find((r) => r.id === runId);
    if (!run) throw new Error("Run not found");

    if (run.status === "completed" || run.status === "stopped") {
      throw new Error(`Cannot ${action} a run that is already ${run.status}.`);
    }
    if (action === "pause") {
      if (run.status !== "running") throw new Error("Only a running job can be paused.");
      run.status = "paused";
    } else if (action === "resume") {
      if (run.status !== "paused") throw new Error("Only a paused job can be resumed.");
      run.status = "running";
    } else if (action === "stop") {
      run.status = "stopped";
    }

    run.timeline.unshift({
      time: new Date().toLocaleTimeString(),
      message: `Run ${action}d by ${actorName}`,
      level: action === "stop" ? "warn" : "info",
    });
    appendDemoAudit(
      actorName,
      "admin",
      `federation.run_${action}`,
      run.id,
      `${action.toUpperCase()} simulated run ${run.name}`
    );
    return { ...run };
  },
};

export const privacyService = {
  async listConfigs(): Promise<PrivacyConfig[]> {
    await wait(70);
    return mockStore.privacyConfigs.map((c) => ({ ...c }));
  },

  async getAccount(runId: string): Promise<PrivacyAccount> {
    await wait(70);
    return (
      mockStore.privacyAccounts[runId] || {
        runId,
        accountant: "Unavailable for this run",
        budgetStatus: "unavailable",
        epsilonHistory: [],
      }
    );
  },

  async getUtilityComparison(): Promise<PrivacyUtilityPoint[]> {
    await wait(60);
    return PRIVACY_UTILITY_POINTS;
  },

  async applyConfig(
    payload: {
      runId: string;
      enabled: boolean;
      epsilon?: number;
      delta?: number;
      clippingNorm?: number;
      noiseMultiplier?: number;
    },
    actorName: string
  ): Promise<PrivacyConfig> {
    await wait(120);
    const existing = mockStore.privacyConfigs.find((c) => c.runId === payload.runId);
    const cfg: PrivacyConfig = existing || {
      id: `priv-cfg-${Date.now()}`,
      runId: payload.runId,
      enabled: payload.enabled,
      accountant: payload.enabled
        ? "Opacus RDP Accountant (Illustrative)"
        : "Disabled",
      createdAt: new Date().toISOString(),
      updatedBy: actorName,
      status: "applied",
    };

    cfg.enabled = payload.enabled;
    cfg.epsilon = payload.enabled ? payload.epsilon : undefined;
    cfg.delta = payload.enabled ? payload.delta : undefined;
    cfg.clippingNorm = payload.enabled ? payload.clippingNorm : undefined;
    cfg.noiseMultiplier = payload.enabled ? payload.noiseMultiplier : undefined;
    cfg.accountant = payload.enabled
      ? "Opacus RDP Accountant (Illustrative)"
      : "Disabled (Non-Private)";
    cfg.updatedBy = actorName;
    cfg.createdAt = new Date().toISOString();

    if (!existing) mockStore.privacyConfigs.unshift(cfg);

    const run = mockStore.runs.find((r) => r.id === payload.runId);
    if (run) run.privacyConfigId = cfg.id;

    if (payload.enabled && payload.epsilon) {
      mockStore.privacyAccounts[payload.runId] = {
        runId: payload.runId,
        accountant: "Opacus RDP Accountant (Illustrative Demo Data)",
        delta: payload.delta ?? 1e-5,
        budgetTarget: payload.epsilon,
        budgetConsumed: Number((payload.epsilon * 0.78).toFixed(2)),
        budgetStatus: "within_budget",
        epsilonHistory: Array.from({ length: 6 }, (_, i) => ({
          round: (i + 1) * 5,
          cumulativeEpsilon: Number(
            ((payload.epsilon || 3) * 0.14 * (i + 1)).toFixed(2)
          ),
        })),
      };
    } else {
      mockStore.privacyAccounts[payload.runId] = {
        runId: payload.runId,
        accountant: "Disabled (Non-Private)",
        budgetStatus: "not_configured",
        epsilonHistory: [],
      };
    }

    appendDemoAudit(
      actorName,
      "privacy",
      "privacy.config_updated",
      payload.runId,
      payload.enabled
        ? `Enabled DP-SGD preview (ε=${payload.epsilon}, δ=${payload.delta}, C=${payload.clippingNorm})`
        : "Disabled DP-SGD preview"
    );
    return { ...cfg };
  },
};

export const securityService = {
  async getAggregationGroups(
    runId: string,
    roundNumber: number
  ): Promise<AggregationGroup[]> {
    await wait(70);
    const matching = mockStore.aggregationGroups.filter(
      (g) => g.runId === runId && g.roundNumber === roundNumber
    );
    if (matching.length > 0) return matching;

    // Deterministically show reshuffled groups of 3 for any selected round
    const offset = roundNumber % mockStore.hospitals.length;
    const rotated = [
      ...mockStore.hospitals.slice(offset),
      ...mockStore.hospitals.slice(0, offset),
    ];
    return Array.from({ length: Math.ceil(rotated.length / 3) }, (_, i) => {
      const members = rotated.slice(i * 3, i * 3 + 3);
      const offline = members.filter(
        (m) => m.status === "offline" || m.trustStatus === "quarantined"
      );
      return {
        id: `grp-${runId}-${roundNumber}-${i + 1}`,
        runId,
        roundNumber,
        groupCode: `G-0${i + 1}`,
        hospitalIds: members.map((m) => m.id),
        hospitalCodes: members.map((m) => m.code),
        status: offline.length > 0 ? "incomplete" : "aggregated",
        receivedUpdateCount: members.length - offline.length,
        expectedCount: members.length,
        note:
          offline.length > 0
            ? `${offline.map((m) => m.code).join(", ")} offline/quarantined; group skipped for this round.`
            : "Masks cancelled; group sum verified.",
      };
    });
  },

  async listTrustRecords(): Promise<TrustRecord[]> {
    await wait(70);
    return mockStore.trustRecords.map((t) => ({ ...t }));
  },

  async setQuarantineState(
    hospitalId: string,
    quarantine: boolean,
    reason: string,
    actorName: string
  ): Promise<TrustRecord> {
    await wait(110);
    const record = mockStore.trustRecords.find((t) => t.hospitalId === hospitalId);
    const hospital = mockStore.hospitals.find((h) => h.id === hospitalId);
    if (!record || !hospital) throw new Error("Hospital trust record not found");

    record.status = quarantine ? "quarantined" : "normal";
    record.reason = reason;
    record.updatedAt = new Date().toISOString();
    if (!quarantine && record.score < 0.5) {
      record.score = 0.65;
    }
    hospital.trustStatus = record.status;
    hospital.trustScore = record.score;

    appendDemoAudit(
      actorName,
      "privacy",
      quarantine ? "security.hospital_quarantined" : "security.hospital_unquarantined",
      hospital.code,
      reason,
      quarantine ? "blocked" : "reviewed"
    );
    return { ...record };
  },

  async listEvents(filters?: {
    severity?: string;
    status?: string;
    type?: string;
  }): Promise<SecurityEvent[]> {
    await wait(70);
    return mockStore.securityEvents.filter((e) => {
      if (filters?.severity && e.severity !== filters.severity) return false;
      if (filters?.status && e.status !== filters.status) return false;
      if (filters?.type && e.type !== filters.type) return false;
      return true;
    });
  },

  async updateEventStatus(
    eventId: string,
    nextStatus: SecurityEventStatus,
    note: string,
    actorName: string
  ): Promise<SecurityEvent> {
    await wait(100);
    const evt = mockStore.securityEvents.find((e) => e.id === eventId);
    if (!evt) throw new Error("Security event not found");
    evt.status = nextStatus;
    evt.reviewNote = note;
    appendDemoAudit(
      actorName,
      "privacy",
      `security.event_${nextStatus}`,
      evt.id,
      note || `Marked ${evt.type} as ${nextStatus}`,
      "reviewed"
    );
    return { ...evt };
  },

  async getPosture(): Promise<SecurityPostureItem[]> {
    await wait(60);
    return mockStore.posture;
  },
};

export const clinicalService = {
  async listPredictions(): Promise<ClinicalPredictionResult[]> {
    await wait(60);
    return mockStore.predictions.map((p) => ({ ...p }));
  },

  async submitPrediction(
    modelId: string,
    inputs: ClinicalPredictionInput,
    actorName: string
  ): Promise<ClinicalPredictionResult> {
    await wait(150);
    const model = mockStore.models.find((m) => m.id === modelId);
    if (!model) throw new Error("Selected model not found");

    // Deterministic demo scoring strictly labelled as illustrative frontend simulation
    let score =
      0.16 +
      (inputs.age / 100) * 0.14 +
      inputs.numberInpatient * 0.075 +
      inputs.numberEmergency * 0.065 +
      inputs.numberDiagnoses * 0.015 +
      inputs.timeInHospital * 0.012 +
      (inputs.a1cResult === ">8" ? 0.1 : inputs.a1cResult === ">7" ? 0.05 : 0) +
      (inputs.dischargeDisposition !== "Home" ? 0.08 : 0) +
      (inputs.admissionType === "Emergency" ? 0.04 : 0);

    score = Math.min(0.91, Math.max(0.08, Number(score.toFixed(2))));
    const riskCategory: ClinicalPredictionResult["riskCategory"] =
      score >= 0.65 ? "High" : score >= 0.38 ? "Medium" : "Low";

    const result: ClinicalPredictionResult = {
      id: `pred-${Date.now()}`,
      modelId: model.id,
      modelVersion: `${model.name} ${model.version}`,
      inputs,
      riskCategory,
      probability: score,
      explanation: [
        {
          feature: `${inputs.numberInpatient} prior inpatient visits`,
          contribution: Number((inputs.numberInpatient * 0.075).toFixed(2)),
          direction: "positive",
        },
        {
          feature: `${inputs.numberEmergency} prior emergency visits`,
          contribution: Number((inputs.numberEmergency * 0.065).toFixed(2)),
          direction: "positive",
        },
        {
          feature: `HbA1c status (${inputs.a1cResult})`,
          contribution: inputs.a1cResult === ">8" ? 0.1 : 0.02,
          direction: "positive",
        },
        {
          feature: `Length of stay (${inputs.timeInHospital} days)`,
          contribution: Number((inputs.timeInHospital * 0.012).toFixed(2)),
          direction: "positive",
        },
      ],
      uncertaintyNote:
        "Demo prediction output only. Uncertainty estimation will be computed by the backend ML service once integrated.",
      createdAt: new Date().toISOString(),
      isDemo: true,
    };

    mockStore.predictions.unshift(result);
    appendDemoAudit(
      actorName,
      "doctor",
      "clinical.demo_prediction",
      inputs.patientRef,
      `Generated ${riskCategory} demo prediction using ${model.version}`
    );
    return result;
  },
};

export const platformIntegrationService = {
  async listReports(): Promise<DemoReportItem[]> {
    await wait(60);
    return mockStore.reports.map((r) => ({ ...r }));
  },

  async generateReport(
    type: DemoReportItem["type"],
    owner: string
  ): Promise<DemoReportItem> {
    await wait(160);
    const created: DemoReportItem = {
      id: `rep-${Date.now()}`,
      name: `${type} Summary Snapshot (Demo)`,
      type,
      status: "available",
      generatedAt: new Date().toISOString(),
      owner,
      summary: `Generated demo ${type.toLowerCase()} summary from current frontend state.`,
      rows:
        type === "Security"
          ? mockStore.trustRecords.map((t) => ({
              Hospital: t.hospitalCode,
              Trust_Score: t.score,
              Status: t.status,
            }))
          : mockStore.hospitals.map((h) => ({
              Hospital: h.code,
              Region: h.region,
              Status: h.status,
              Records: h.recordCount,
            })),
    };
    mockStore.reports.unshift(created);
    appendDemoAudit(
      owner,
      "admin",
      "report.generated_demo",
      created.id,
      `Generated ${created.name}`
    );
    return created;
  },

  async listNotifications(role: UserRole): Promise<PlatformNotification[]> {
    await wait(40);
    return mockStore.notifications.filter((n) => n.allowedRoles.includes(role));
  },

  async markNotificationRead(id: string): Promise<void> {
    const item = mockStore.notifications.find((n) => n.id === id);
    if (item && !item.readAt) {
      item.readAt = new Date().toISOString();
    }
  },

  async listDemoAuditEvents(filters?: {
    search?: string;
    result?: string;
  }): Promise<DemoAuditEvent[]> {
    await wait(60);
    return mockStore.auditEvents.filter((e) => {
      if (filters?.result && e.result !== filters.result) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        if (
          !`${e.action} ${e.actorName} ${e.resource} ${e.details}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  },
};
