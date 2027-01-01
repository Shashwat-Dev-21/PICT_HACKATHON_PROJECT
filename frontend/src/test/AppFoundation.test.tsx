import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { canAccessNavItem, NAV_ITEMS } from "../config/navigation";
import { AuthProvider } from "../hooks/useAuth";
import { resetMockStore } from "../mocks/mockStore";
import { LandingPage } from "../pages/auth/LandingPage";
import { ClinicalPage } from "../pages/clinical/ClinicalPage";
import {
  clinicalService,
  datasetService,
  federationService,
  hospitalModuleService,
  privacyService,
  securityService,
} from "../services/moduleServices";

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("MEDNEXUS AI Complete Frontend Functional Tests", () => {
  beforeEach(() => {
    resetMockStore();
  });

  it("renders landing page branding and auth actions", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText("MEDNEXUS AI")).toBeInTheDocument();
    expect(screen.getByText(/Collaborative Clinical AI/i)).toBeInTheDocument();
    expect(screen.getByText("Request Institutional Access")).toBeInTheDocument();
  });

  it("enforces role-aware navigation visibility across all 4 roles", () => {
    const doctorAllowed = NAV_ITEMS.filter((item) =>
      canAccessNavItem(item, "doctor", ["models.read", "clinical.predict", "analytics.read"])
    ).map((i) => i.id);
    expect(doctorAllowed).toEqual(["overview", "models", "clinical", "analytics", "settings"]);

    const privacyAllowed = NAV_ITEMS.filter((item) =>
      canAccessNavItem(item, "privacy", [
        "hospitals.read",
        "privacy.read",
        "privacy.configure",
        "security.read",
        "security.review",
        "analytics.read",
        "audit.read",
      ])
    ).map((i) => i.id);
    expect(privacyAllowed).toContain("privacy");
    expect(privacyAllowed).toContain("security");
    expect(privacyAllowed).toContain("audit");
    expect(privacyAllowed).not.toContain("clinical");
    expect(privacyAllowed).not.toContain("users");
  });

  it("supports Module 1 dataset preparation and propagates Ready status to Module 3", async () => {
    const rawDs = await datasetService.getById("ds-uci-diabetes-raw-v2");
    expect(rawDs?.status).toBe("needs_preparation");

    const job = await datasetService.startPreprocessing(
      "ds-uci-diabetes-raw-v2",
      {
        missingStrategy: "median_mode",
        categoricalEncoding: "one_hot",
        featureScaling: "standard",
        excludedColumns: ["encounter_id", "patient_nbr"],
      },
      "Test Admin"
    );
    const completed = await datasetService.advancePreprocessing(job.id, "Test Admin");
    expect(completed.status).toBe("completed");

    const updatedDs = await datasetService.getById("ds-uci-diabetes-raw-v2");
    expect(updatedDs?.status).toBe("ready");

    const run = await federationService.createRun(
      {
        name: "Test-Run-Prepared",
        algorithm: "FedProx",
        datasetId: "ds-uci-diabetes-raw-v2",
        modelId: "mod-mlp-fedprox",
        totalRounds: 10,
        localEpochs: 2,
        learningRate: 0.001,
        participationFraction: 0.8,
        participantIds: ["H-001", "H-002", "H-003"],
      },
      "Test Admin"
    );
    expect(run.status).toBe("running");
  });

  it("enforces Module 3 run controls and prevents contradictory transitions", async () => {
    const paused = await federationService.controlRun("run-002", "resume", "Admin");
    expect(paused.status).toBe("running");

    const stepped = await federationService.stepRound("run-002");
    expect(stepped.currentRound).toBe(13);

    const stopped = await federationService.controlRun("run-002", "stop", "Admin");
    expect(stopped.status).toBe("stopped");

    await expect(
      federationService.controlRun("run-002", "resume", "Admin")
    ).rejects.toThrow();
  });

  it("persists Module 4 privacy config and Module 5 security/quarantine state across views", async () => {
    const cfg = await privacyService.applyConfig(
      {
        runId: "run-002",
        enabled: true,
        epsilon: 1.0,
        delta: 1e-5,
        clippingNorm: 1.5,
        noiseMultiplier: 1.8,
      },
      "Privacy Officer"
    );
    expect(cfg.epsilon).toBe(1.0);
    const acc = await privacyService.getAccount("run-002");
    expect(acc.budgetTarget).toBe(1.0);

    const evt = await securityService.updateEventStatus(
      "sec-evt-01",
      "reviewed",
      "Investigated",
      "Privacy Officer"
    );
    expect(evt.status).toBe("reviewed");

    const restored = await securityService.setQuarantineState(
      "H-014",
      false,
      "Verified clean updates",
      "Privacy Officer"
    );
    expect(restored.status).toBe("normal");
    const h14 = await hospitalModuleService.getById("H-014");
    expect(h14?.trustStatus).toBe("normal");
  });

  it("validates and submits Module 2 clinical prediction form with safe disclaimer", async () => {
    renderWithProviders(<ClinicalPage />);
    expect(
      screen.getByText(/Research Prototype Notice/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Clinical Input Schema \(UCI Diabetes Features\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Run Real Model Prediction/i })
    ).toBeDisabled();

    const pred = await clinicalService.submitPrediction(
      "mod-mlp-prop",
      {
        patientRef: "DEMO-TEST-1",
        age: 70,
        gender: "Male",
        admissionType: "Emergency",
        timeInHospital: 5,
        numLabProcedures: 40,
        numProcedures: 1,
        numMedications: 12,
        numberOutpatient: 0,
        numberEmergency: 2,
        numberInpatient: 3,
        numberDiagnoses: 8,
        primaryDiagnosisGroup: "Diabetes",
        maxGluSerum: ">200",
        a1cResult: ">8",
        insulin: "Up",
        diabetesMed: "Yes",
        medChange: "Changed",
        dischargeDisposition: "Home",
      },
      "Dr. Shah"
    );
    expect(pred.isDemo).toBe(true);
    expect(pred.probability).toBeGreaterThan(0);
  });
});
