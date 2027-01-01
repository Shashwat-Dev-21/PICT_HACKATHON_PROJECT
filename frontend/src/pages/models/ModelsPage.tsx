import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Cpu, Play, Stethoscope } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "../../components/charts/ChartContainer";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import { module1Service } from "../../services/module1.service";
import {
  module2Service,
  type BackendMLModel,
  type BackendModelComparisonRow,
} from "../../services/module2.service";
import { modelService } from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";

export function ModelsPage() {
  const { isDemoSession, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("catalogue");
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [modelType, setModelType] = useState<"logistic_regression" | "mlp">("mlp");
  const [trainingType, setTrainingType] = useState<"centralized" | "local">("centralized");
  const [hospitalId, setHospitalId] = useState("");
  const [epochs, setEpochs] = useState(15);
  const [learningRate, setLearningRate] = useState(0.001);
  const [regC, setRegC] = useState(1.0);

  const canTrain = hasPermission("models.train");
  const canActivate = hasPermission("models.activate");

  const modelsQuery = useQuery({
    queryKey: ["backend-models"],
    queryFn: () => module2Service.listModels(),
    enabled: !isDemoSession,
  });

  const compareQuery = useQuery({
    queryKey: ["backend-models-compare"],
    queryFn: () => module2Service.compareModels(),
    enabled: !isDemoSession,
  });

  const jobsQuery = useQuery({
    queryKey: ["backend-model-jobs"],
    queryFn: () => module2Service.listTrainingJobs(),
    enabled: !isDemoSession,
    refetchInterval: (q) => {
      const hasActive = q.state.data?.items?.some((j) =>
        ["pending", "loading_data", "training", "evaluating", "saving_artifact"].includes(
          j.status
        )
      );
      return hasActive ? 1200 : false;
    },
  });

  const datasetsQuery = useQuery({
    queryKey: ["backend-datasets", "for-models"],
    queryFn: () => module1Service.listDatasets({ page_size: 25 }),
    enabled: !isDemoSession && canTrain,
  });

  const versionsQuery = useQuery({
    queryKey: ["backend-datasets", "versions", selectedDatasetId],
    queryFn: () => module1Service.getDatasetVersions(selectedDatasetId),
    enabled: !isDemoSession && Boolean(selectedDatasetId),
  });

  const hospitalsQuery = useQuery({
    queryKey: ["backend-hospitals", "for-models"],
    queryFn: () => module1Service.listHospitals({ page_size: 20 }),
    enabled: !isDemoSession && canTrain,
  });

  const demoQuery = useQuery({
    queryKey: ["models"],
    queryFn: () => modelService.list(),
    enabled: isDemoSession,
  });

  const trainMutation = useMutation({
    mutationFn: () =>
      module2Service.trainModel({
        model_type: modelType,
        training_type: trainingType,
        dataset_version_id: selectedVersionId,
        hospital_id: trainingType === "local" ? hospitalId : null,
        hyperparameters:
          modelType === "mlp"
            ? { epochs, learning_rate: learningRate, batch_size: 64, patience: 4 }
            : { C: regC, max_iter: 1000 },
        random_seed: 42,
      }),
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ["backend-model-jobs"] });
      queryClient.invalidateQueries({ queryKey: ["backend-models"] });
      queryClient.invalidateQueries({ queryKey: ["backend-models-compare"] });
      addToast({
        title: `Training job ${job.status}`,
        description: `Model: ${job.model_type} (${job.training_type})`,
        variant: "info",
      });
    },
    onError: (err) => {
      addToast({
        title: "Failed to start training",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const batchLocalMutation = useMutation({
    mutationFn: () =>
      module2Service.trainLocalBaselinesBatch({
        model_type: modelType,
        dataset_version_id: selectedVersionId,
        hyperparameters:
          modelType === "mlp"
            ? { epochs: Math.min(12, epochs), learning_rate: learningRate }
            : { C: regC, max_iter: 1000 },
        random_seed: 42,
      }),
    onSuccess: (jobs) => {
      queryClient.invalidateQueries({ queryKey: ["backend-model-jobs"] });
      queryClient.invalidateQueries({ queryKey: ["backend-models"] });
      queryClient.invalidateQueries({ queryKey: ["backend-models-compare"] });
      addToast({
        title: `Queued ${jobs.length} hospital local baseline jobs`,
        variant: "success",
      });
    },
    onError: (err) => {
      addToast({
        title: "Batch local training failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => module2Service.activateModel(id),
    onSuccess: (activated) => {
      queryClient.invalidateQueries({ queryKey: ["backend-models"] });
      queryClient.invalidateQueries({ queryKey: ["backend-models-compare"] });
      addToast({
        title: `${activated.model_name} v${activated.model_version} activated`,
        variant: "success",
      });
    },
    onError: (err) => {
      addToast({
        title: "Activation failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  if (isDemoSession) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            ML Models (Offline Demo Preview)
          </h1>
          <Badge variant="warning">Demo Preview Mode</Badge>
        </div>
        <Card title="Demo Models">
          <DataTable
            columns={[
              {
                key: "name",
                header: "Model",
                render: (m) => (
                  <button
                    type="button"
                    onClick={() => navigate(`/models/${m.id}`)}
                    className="font-bold text-[#0d9488] hover:underline"
                  >
                    {m.name}
                  </button>
                ),
              },
              { key: "family", header: "Algorithm", render: (m) => m.family },
              { key: "status", header: "Status", render: (m) => <StatusBadge status={m.status} /> },
            ]}
            rows={demoQuery.data || []}
            rowKey={(m) => m.id}
          />
        </Card>
      </div>
    );
  }

  const models = modelsQuery.data?.items || [];
  const activeModel = models.find((m) => m.is_active);
  const readyVersions = (versionsQuery.data || []).filter((v) => v.status === "ready");
  const compareRows: BackendModelComparisonRow[] = compareQuery.data?.models || [];
  const chartData = compareRows
    .filter((r) => r.training_status === "trained" && r.roc_auc !== null)
    .map((r) => ({
      name: r.hospital_code ? `${r.hospital_code}-${r.model_type === "mlp" ? "MLP" : "LR"}` : r.model_name,
      AUROC: r.roc_auc ?? 0,
      AUPRC: r.pr_auc ?? 0,
      Recall: r.recall ?? 0,
    }));

  const modelColumns: ColumnDef<BackendMLModel>[] = [
    {
      key: "name",
      header: "Model",
      render: (m) => (
        <div>
          <button
            type="button"
            onClick={() => navigate(`/models/${m.id}`)}
            className="font-bold text-[#0d9488] hover:underline"
          >
            {m.model_name}
          </button>
          <p className="text-xs text-slate-500">
            v{m.model_version} • {m.algorithm}
          </p>
        </div>
      ),
    },
    {
      key: "scope",
      header: "Training Scope",
      render: (m) => (
        <Badge variant="cyan">
          {m.training_type === "centralized"
            ? "Centralized Pooled"
            : `Local (${m.hospital_code || "Hospital"})`}
        </Badge>
      ),
    },
    {
      key: "samples",
      header: "Train Samples",
      render: (m) => m.sample_count.toLocaleString(),
    },
    {
      key: "auroc",
      header: "Test AUROC",
      render: (m) =>
        m.metrics?.roc_auc !== null && m.metrics?.roc_auc !== undefined ? (
          <strong>{m.metrics.roc_auc.toFixed(3)}</strong>
        ) : (
          <span className="text-xs text-amber-700">
            {m.status_reason || "Unavailable"}
          </span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (m) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={m.training_status === "trained" ? "ready" : m.training_status} label={m.training_status} />
          {m.is_active && <Badge variant="success">Active</Badge>}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (m) => (
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => navigate(`/models/${m.id}`)}>
            <Cpu className="h-3.5 w-3.5" />
            Details
          </Button>
          {canActivate && m.training_status === "trained" && !m.is_active && (
            <Button
              size="sm"
              variant="primary"
              loading={activateMutation.isPending}
              onClick={() => activateMutation.mutate(m.id)}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Activate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            ML Models & Registry
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Train real Logistic Regression & PyTorch MLP models on Module 1
            processed datasets, compare baselines, and activate models for clinical inference.
          </p>
        </div>
        {hasPermission("clinical.predict") && (
          <Link to="/clinical">
            <Button variant="primary" size="sm">
              <Stethoscope className="h-4 w-4" />
              Clinical Prediction
            </Button>
          </Link>
        )}
      </div>

      {activeModel && (
        <Card
          title={`Active Clinical Inference Model: ${activeModel.model_name} (v${activeModel.model_version})`}
          headerRight={<Badge variant="success">Active Model</Badge>}
        >
          <p className="text-xs text-slate-600">
            Test AUROC:{" "}
            <strong>{activeModel.metrics?.roc_auc?.toFixed(4) ?? "N/A"}</strong> •
            Brier:{" "}
            <strong>{activeModel.metrics?.brier_score?.toFixed(4) ?? "N/A"}</strong> •
            Checksum:{" "}
            <code>{activeModel.artifact_checksum?.slice(0, 14)}…</code>
          </p>
        </Card>
      )}

      <Tabs
        tabs={[
          { id: "catalogue", label: "Model Registry" },
          ...(canTrain ? [{ id: "train", label: "Train Models & Baselines" }] : []),
          { id: "compare", label: "Baseline Comparison" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "catalogue" && (
        <Card title="Registered ML Models (PostgreSQL + Verified Artifacts)">
          <DataTable
            columns={modelColumns}
            rows={models}
            rowKey={(m) => m.id}
            loading={modelsQuery.isLoading}
            emptyTitle="No trained models yet"
            emptyDescription="Upload & preprocess a dataset in Module 1, then train a Logistic Regression or PyTorch MLP model."
          />
        </Card>
      )}

      {tab === "train" && canTrain && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Start Real Model Training Job"
            subtitle="Uses Module 1 processed splits & fitted preprocessing pipeline."
          >
            <div className="space-y-4">
              <Select
                label="1. Select Dataset"
                value={selectedDatasetId}
                onChange={(e) => {
                  setSelectedDatasetId(e.target.value);
                  setSelectedVersionId("");
                }}
                options={[
                  { label: "Choose a dataset...", value: "" },
                  ...(datasetsQuery.data?.items || []).map((d) => ({
                    label: `${d.dataset_name} (${d.row_count} rows)`,
                    value: d.id,
                  })),
                ]}
              />

              <Select
                label="2. Select Ready Dataset Version"
                value={selectedVersionId}
                disabled={!selectedDatasetId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                options={[
                  { label: "Choose ready version...", value: "" },
                  ...readyVersions.map((v) => ({
                    label: `${v.version_label} (${v.train_row_count} train / ${v.test_row_count} test)`,
                    value: v.id,
                  })),
                ]}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Model Architecture"
                  value={modelType}
                  onChange={(e) =>
                    setModelType(e.target.value as "logistic_regression" | "mlp")
                  }
                  options={[
                    { label: "PyTorch MLP (LayerNorm)", value: "mlp" },
                    { label: "Logistic Regression", value: "logistic_regression" },
                  ]}
                />
                <Select
                  label="Training Scope"
                  value={trainingType}
                  onChange={(e) =>
                    setTrainingType(e.target.value as "centralized" | "local")
                  }
                  options={[
                    { label: "Centralized Pooled Baseline", value: "centralized" },
                    { label: "Hospital Local Baseline", value: "local" },
                  ]}
                />
              </div>

              {trainingType === "local" && (
                <Select
                  label="Target Hospital Partition"
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  options={[
                    { label: "Select hospital...", value: "" },
                    ...(hospitalsQuery.data?.items || []).map((h) => ({
                      label: `${h.hospital_code} — ${h.hospital_name}`,
                      value: h.id,
                    })),
                  ]}
                />
              )}

              {modelType === "mlp" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Epochs"
                    type="number"
                    min={1}
                    max={100}
                    value={epochs}
                    onChange={(e) => setEpochs(Number(e.target.value))}
                  />
                  <Input
                    label="Learning rate"
                    type="number"
                    step="0.0005"
                    value={learningRate}
                    onChange={(e) => setLearningRate(Number(e.target.value))}
                  />
                </div>
              ) : (
                <Input
                  label="Regularization C"
                  type="number"
                  step="0.1"
                  value={regC}
                  onChange={(e) => setRegC(Number(e.target.value))}
                />
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  loading={trainMutation.isPending}
                  disabled={
                    !selectedVersionId ||
                    (trainingType === "local" && !hospitalId)
                  }
                  onClick={() => trainMutation.mutate()}
                >
                  <Play className="h-4 w-4" />
                  Start Training Job
                </Button>
                <Button
                  variant="secondary"
                  loading={batchLocalMutation.isPending}
                  disabled={!selectedVersionId}
                  onClick={() => batchLocalMutation.mutate()}
                >
                  Train All 15 Local Baselines
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Training Job Queue">
            {(jobsQuery.data?.items || []).length > 0 ? (
              <div className="space-y-3">
                {(jobsQuery.data?.items || []).slice(0, 6).map((j) => (
                  <div
                    key={j.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <strong>
                        {j.model_type} ({j.training_type})
                      </strong>
                      <StatusBadge status={j.status} />
                    </div>
                    <div className="mt-2">
                      <ProgressBar
                        value={j.progress}
                        label={j.current_step.replace(/_/g, " ")}
                        showPercent
                      />
                    </div>
                    {j.error_summary && (
                      <p className="mt-1.5 text-red-600">{j.error_summary}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No training jobs queued yet" />
            )}
          </Card>
        </div>
      )}

      {tab === "compare" && (
        <div className="space-y-5">
          <ChartContainer
            title="Actual Model Evaluation Comparison (Global Held-Out Test Set)"
            height={280}
            isEmpty={chartData.length === 0}
            emptyTitle="No trained models to compare yet"
          >
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Legend />
              <Bar dataKey="AUROC" fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="AUPRC" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Recall" fill="#10233f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>

          <Card title="Comparison Table (Local vs Centralized)">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2">Scope</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">AUROC</th>
                    <th className="px-3 py-2">PR-AUC</th>
                    <th className="px-3 py-2">Recall</th>
                    <th className="px-3 py-2">F1</th>
                    <th className="px-3 py-2">Brier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {compareRows.map((r) => (
                    <tr key={r.model_id}>
                      <td className="px-3 py-2 font-bold">{r.model_name}</td>
                      <td className="px-3 py-2">
                        {r.hospital_code ? `Local (${r.hospital_code})` : "Centralized"}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.training_status === "trained" ? "ready" : r.training_status} label={r.training_status} />
                      </td>
                      <td className="px-3 py-2">{r.roc_auc?.toFixed(4) ?? "N/A"}</td>
                      <td className="px-3 py-2">{r.pr_auc?.toFixed(4) ?? "N/A"}</td>
                      <td className="px-3 py-2">{r.recall?.toFixed(4) ?? "N/A"}</td>
                      <td className="px-3 py-2">{r.f1_score?.toFixed(4) ?? "N/A"}</td>
                      <td className="px-3 py-2">{r.brier_score?.toFixed(4) ?? "N/A"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
