import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "../../components/charts/ChartContainer";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import {
  datasetService,
  federationService,
  hospitalModuleService,
  modelService,
} from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";
import type { FederatedRun } from "../../types/domain";

export function FederationPage() {
  const { user, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const canControl = hasPermission("training.start");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  const [runName, setRunName] = useState("HC07-Proposed-Sim");
  const [datasetId, setDatasetId] = useState("ds-uci-diabetes-v1");
  const [modelId, setModelId] = useState("mod-mlp-prop");
  const [algorithm, setAlgorithm] = useState<FederatedRun["algorithm"]>(
    "Proposed (DP + Masking + Median)"
  );
  const [totalRounds, setTotalRounds] = useState(30);
  const [localEpochs, setLocalEpochs] = useState(3);
  const [learningRate, setLearningRate] = useState(0.001);
  const [participationFraction, setParticipationFraction] = useState(0.9);
  const [selectedHospitals, setSelectedHospitals] = useState<string[]>([]);

  const runsQuery = useQuery({
    queryKey: ["federation", "runs"],
    queryFn: federationService.listRuns,
  });

  const datasetsQuery = useQuery({
    queryKey: ["datasets"],
    queryFn: () => datasetService.list(),
  });

  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: () => modelService.list(),
  });

  const hospitalsQuery = useQuery({
    queryKey: ["module-hospitals"],
    queryFn: () => hospitalModuleService.list(),
  });

  const runs = runsQuery.data || [];
  const latestRun = runs[0];
  const readyDatasets = (datasetsQuery.data || []).filter(
    (d) => d.status === "ready"
  );
  const selectedDataset = (datasetsQuery.data || []).find(
    (d) => d.id === datasetId
  );
  const eligibleHospitals = (hospitalsQuery.data || []).filter(
    (h) => h.status === "online" && h.trustStatus !== "quarantined"
  );

  const createMutation = useMutation({
    mutationFn: () =>
      federationService.createRun(
        {
          name: runName.trim(),
          algorithm,
          datasetId,
          modelId,
          totalRounds,
          localEpochs,
          learningRate,
          participationFraction,
          participantIds:
            selectedHospitals.length > 0
              ? selectedHospitals
              : eligibleHospitals.map((h) => h.id),
        },
        user?.full_name || "Admin"
      ),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["federation"] });
      setWizardOpen(false);
      setWizardStep(1);
      addToast({
        title: `Simulated run ${created.name} started`,
        variant: "success",
      });
      navigate(`/federation/${created.id}`);
    },
    onError: (err: Error) => {
      addToast({
        title: "Unable to create run",
        description: err.message,
        variant: "error",
      });
    },
  });

  const columns: ColumnDef<FederatedRun>[] = [
    {
      key: "name",
      header: "Run",
      render: (r) => (
        <button
          type="button"
          onClick={() => navigate(`/federation/${r.id}`)}
          className="font-bold text-[#0d9488] hover:underline"
        >
          {r.name}
        </button>
      ),
    },
    { key: "algo", header: "Algorithm", render: (r) => r.algorithm },
    { key: "model", header: "Model", render: (r) => r.modelName },
    {
      key: "rounds",
      header: "Progress",
      render: (r) => `${r.currentRound} / ${r.totalRounds}`,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <Button size="sm" onClick={() => navigate(`/federation/${r.id}`)}>
          <Eye className="h-3.5 w-3.5" />
          Monitor
        </Button>
      ),
    },
  ];

  const openWizard = () => {
    setSelectedHospitals(eligibleHospitals.map((h) => h.id));
    setWizardStep(1);
    setWizardOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Federated Learning Engine
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure, monitor, and compare simulated multi-hospital training
            runs without centralizing patient records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="warning">Simulated FL Metrics</Badge>
          {canControl && (
            <Button variant="primary" size="sm" onClick={openWizard}>
              <Plus className="h-4 w-4" />
              New Training Run
            </Button>
          )}
        </div>
      </div>

      {latestRun && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Latest Run Status"
            value={latestRun.name}
            context={latestRun.algorithm}
            badge={<StatusBadge status={latestRun.status} />}
          />
          <StatCard
            label="Rounds Completed"
            value={`${latestRun.currentRound} / ${latestRun.totalRounds}`}
            context="Target 30–50 federated rounds"
          />
          <StatCard
            label="Participating Hospitals"
            value={latestRun.participantIds.length}
            context={`${latestRun.excludedIds.length} excluded/offline`}
          />
          <StatCard
            label="Latest Sample AUROC"
            value={
              latestRun.rounds.length
                ? latestRun.rounds[latestRun.rounds.length - 1].auroc.toFixed(3)
                : "—"
            }
            context="Simulated example convergence"
          />
        </div>
      )}

      <ChartContainer
        title="Latest Run Convergence Curve (Simulated Example Data)"
        subtitle={latestRun ? `${latestRun.name} (${latestRun.algorithm})` : undefined}
        height={260}
        isEmpty={!latestRun || latestRun.rounds.length === 0}
      >
        <LineChart data={latestRun?.rounds || []}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="roundNumber" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <RechartsTooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="loss"
            name="Training Loss (Sim)"
            stroke="#10233f"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="auroc"
            name="AUROC (Sim)"
            stroke="#0d9488"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ChartContainer>

      <Card title="Federated Run History">
        <DataTable
          columns={columns}
          rows={runs}
          rowKey={(r) => r.id}
          loading={runsQuery.isLoading}
        />
      </Card>

      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title={`New Federated Training Run (Step ${wizardStep} of 3)`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setWizardOpen(false)}>
              Cancel
            </Button>
            {wizardStep > 1 && (
              <Button
                variant="secondary"
                onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
              >
                Back
              </Button>
            )}
            {wizardStep < 3 ? (
              <Button
                variant="primary"
                disabled={
                  wizardStep === 1 &&
                  (!selectedDataset || selectedDataset.status !== "ready")
                }
                onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
              >
                Next
              </Button>
            ) : (
              <Button
                variant="primary"
                loading={createMutation.isPending}
                disabled={!runName.trim() || selectedHospitals.length < 3}
                onClick={() => createMutation.mutate()}
              >
                Start Simulated Run
              </Button>
            )}
          </>
        }
      >
        {wizardStep === 1 && (
          <div className="space-y-4">
            <Input
              label="Run name"
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
            />
            <Select
              label="Prepared dataset (must be Ready)"
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              options={(datasetsQuery.data || []).map((d) => ({
                label: `${d.name} (${d.status.replace(/_/g, " ")})`,
                value: d.id,
              }))}
            />
            {selectedDataset && selectedDataset.status !== "ready" && (
              <p className="text-xs font-semibold text-red-600">
                This dataset needs preparation in Module 1 before starting a
                federated run. Ready datasets: {readyDatasets.length}.
              </p>
            )}
            <Select
              label="Base model architecture"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              options={(modelsQuery.data || []).map((m) => ({
                label: `${m.name} (${m.family} • ${m.version})`,
                value: m.id,
              }))}
            />
          </div>
        )}

        {wizardStep === 2 && (
          <div className="space-y-4">
            <Select
              label="Federated aggregation algorithm"
              value={algorithm}
              onChange={(e) =>
                setAlgorithm(e.target.value as FederatedRun["algorithm"])
              }
              options={[
                {
                  label: "Proposed (DP-SGD + Group Masking + Median)",
                  value: "Proposed (DP + Masking + Median)",
                },
                { label: "FedAvg (Weighted Average)", value: "FedAvg" },
                { label: "FedProx (Proximal Non-IID)", value: "FedProx" },
              ]}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Total rounds (5–50)"
                type="number"
                min={5}
                max={50}
                value={totalRounds}
                onChange={(e) => setTotalRounds(Number(e.target.value))}
              />
              <Input
                label="Local epochs per round (1–10)"
                type="number"
                min={1}
                max={10}
                value={localEpochs}
                onChange={(e) => setLocalEpochs(Number(e.target.value))}
              />
              <Input
                label="Learning rate"
                type="number"
                step="0.0005"
                min={0.0001}
                max={0.1}
                value={learningRate}
                onChange={(e) => setLearningRate(Number(e.target.value))}
              />
              <Input
                label="Participation fraction (0.2–1.0)"
                type="number"
                step="0.1"
                min={0.2}
                max={1}
                value={participationFraction}
                onChange={(e) =>
                  setParticipationFraction(Number(e.target.value))
                }
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#172b4d]">
                Eligible Online Hospitals ({selectedHospitals.length} selected,
                min 3)
              </p>
              <div className="grid max-h-36 grid-cols-3 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 text-xs">
                {eligibleHospitals.map((h) => {
                  const checked = selectedHospitals.includes(h.id);
                  return (
                    <label key={h.id} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedHospitals((prev) =>
                            e.target.checked
                              ? [...prev, h.id]
                              : prev.filter((id) => id !== h.id)
                          )
                        }
                      />
                      <span>{h.code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {wizardStep === 3 && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <h4 className="text-sm font-bold text-[#172b4d]">
              Review Federated Run Configuration
            </h4>
            <p>
              <strong>Run Name:</strong> {runName}
            </p>
            <p>
              <strong>Dataset:</strong> {selectedDataset?.name}
            </p>
            <p>
              <strong>Algorithm:</strong> {algorithm}
            </p>
            <p>
              <strong>Hyperparameters:</strong> {totalRounds} rounds •{" "}
              {localEpochs} local epochs • LR {learningRate} •{" "}
              {selectedHospitals.length} participating hospitals
            </p>
            <p className="text-amber-800">
              Starting this run creates a simulated federated progress session
              using deterministic mock metrics.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
