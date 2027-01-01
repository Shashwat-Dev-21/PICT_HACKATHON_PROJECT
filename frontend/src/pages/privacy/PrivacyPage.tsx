import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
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
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import {
  federationService,
  privacyService,
} from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";
import type { PrivacyConfig, PrivacyUtilityPoint } from "../../types/domain";

export function PrivacyPage() {
  const { user, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();

  const canConfigure = hasPermission("privacy.configure");
  const [tab, setTab] = useState("config");
  const [selectedRunId, setSelectedRunId] = useState("run-001");
  const [enabled, setEnabled] = useState(true);
  const [epsilon, setEpsilon] = useState(3.0);
  const [delta, setDelta] = useState(0.00001);
  const [clippingNorm, setClippingNorm] = useState(1.5);
  const [noiseMultiplier, setNoiseMultiplier] = useState(1.1);
  const [reviewing, setReviewing] = useState(false);

  const runsQuery = useQuery({
    queryKey: ["federation", "runs"],
    queryFn: federationService.listRuns,
  });

  const configsQuery = useQuery({
    queryKey: ["privacy", "configs"],
    queryFn: privacyService.listConfigs,
  });

  const accountQuery = useQuery({
    queryKey: ["privacy", "account", selectedRunId],
    queryFn: () => privacyService.getAccount(selectedRunId),
  });

  const utilityQuery = useQuery({
    queryKey: ["privacy", "utility"],
    queryFn: privacyService.getUtilityComparison,
  });

  const currentCfg = (configsQuery.data || []).find(
    (c) => c.runId === selectedRunId
  );

  useEffect(() => {
    if (currentCfg) {
      setEnabled(currentCfg.enabled);
      setEpsilon(currentCfg.epsilon ?? 3.0);
      setDelta(currentCfg.delta ?? 0.00001);
      setClippingNorm(currentCfg.clippingNorm ?? 1.5);
      setNoiseMultiplier(currentCfg.noiseMultiplier ?? 1.1);
    }
  }, [currentCfg]);

  const applyMutation = useMutation({
    mutationFn: () =>
      privacyService.applyConfig(
        {
          runId: selectedRunId,
          enabled,
          epsilon,
          delta,
          clippingNorm,
          noiseMultiplier,
        },
        user?.full_name || "Privacy Officer"
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["privacy"] });
      queryClient.invalidateQueries({ queryKey: ["federation"] });
      setReviewing(false);
      addToast({
        title: "Illustrative privacy configuration updated",
        variant: "success",
      });
    },
  });

  const utilityCols: ColumnDef<PrivacyUtilityPoint>[] = [
    { key: "label", header: "Setting", render: (p) => <strong>{p.label}</strong> },
    { key: "eps", header: "Epsilon", render: (p) => p.epsilonLabel },
    { key: "auroc", header: "AUROC (Sim)", render: (p) => p.auroc.toFixed(3) },
    { key: "auprc", header: "AUPRC (Sim)", render: (p) => p.auprc.toFixed(3) },
    { key: "recall", header: "Recall (Sim)", render: (p) => p.recall.toFixed(3) },
    { key: "mia", header: "Sample MIA AUC", render: (p) => p.miaAuc?.toFixed(2) ?? "—" },
  ];

  const historyCols: ColumnDef<PrivacyConfig>[] = [
    { key: "run", header: "Run ID", render: (c) => <strong>{c.runId}</strong> },
    {
      key: "mode",
      header: "Mode",
      render: (c) => (
        <StatusBadge status={c.enabled ? "configured" : "inactive"} label={c.enabled ? "DP Enabled" : "Disabled"} />
      ),
    },
    { key: "eps", header: "Target ε", render: (c) => c.epsilon ?? "—" },
    { key: "actor", header: "Updated By", render: (c) => c.updatedBy },
    {
      key: "date",
      header: "Timestamp",
      render: (c) => new Date(c.createdAt).toLocaleString(),
    },
  ];

  const account = accountQuery.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Differential Privacy & Accounting
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure illustrative DP-SGD parameters, review cumulative epsilon
            accounting, and inspect privacy–utility trade-offs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="warning">Illustrative Frontend Data</Badge>
          <div className="w-60">
            <Select
              aria-label="Associated federated run"
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              options={(runsQuery.data || []).map((r) => ({
                label: `${r.name} (${r.status})`,
                value: r.id,
              }))}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="DP-SGD Status"
          value={currentCfg?.enabled ? "Enabled" : "Disabled"}
          context={`Run: ${selectedRunId}`}
          icon={<Lock className="h-4 w-4" />}
        />
        <StatCard
          label="Target Epsilon (ε)"
          value={currentCfg?.enabled ? `ε = ${currentCfg.epsilon}` : "—"}
          tooltip="Lower epsilon implies stronger privacy noise and potential accuracy trade-off."
          context="Illustrative preset"
        />
        <StatCard
          label="Delta (δ)"
          value={currentCfg?.enabled ? String(currentCfg.delta) : "—"}
          context="Failure probability bound"
        />
        <StatCard
          label="Clipping Norm (C)"
          value={currentCfg?.enabled ? `C = ${currentCfg.clippingNorm}` : "—"}
          context="Per-patient gradient bound"
        />
      </div>

      <Tabs
        tabs={[
          { id: "config", label: "Configuration" },
          { id: "accounting", label: "Privacy Accounting" },
          { id: "utility", label: "Privacy–Utility Comparison" },
          { id: "history", label: "Configuration History" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "config" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="DP-SGD Parameter Preview"
            subtitle="Frontend configuration preview only — real noise injection requires Opacus backend."
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
                <span className="text-xs font-bold text-[#172b4d]">
                  Differential Privacy Mode
                </span>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={!canConfigure}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  {enabled ? "Enabled" : "Disabled"}
                </label>
              </div>

              {enabled && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "Demo Preset ε=8 (Higher Utility)", val: 8, noise: 0.7 },
                      { label: "Demo Preset ε=3 (Balanced)", val: 3, noise: 1.1 },
                      { label: "Demo Preset ε=1 (Stronger Privacy)", val: 1, noise: 1.8 },
                    ].map((preset) => (
                      <Button
                        key={preset.val}
                        size="sm"
                        variant={epsilon === preset.val ? "primary" : "secondary"}
                        disabled={!canConfigure}
                        onClick={() => {
                          setEpsilon(preset.val);
                          setNoiseMultiplier(preset.noise);
                        }}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Target epsilon (ε, 0.1–20)"
                      type="number"
                      step="0.5"
                      min={0.1}
                      max={20}
                      value={epsilon}
                      disabled={!canConfigure}
                      onChange={(e) => setEpsilon(Number(e.target.value))}
                    />
                    <Input
                      label="Delta (δ)"
                      type="number"
                      step="0.00001"
                      value={delta}
                      disabled={!canConfigure}
                      onChange={(e) => setDelta(Number(e.target.value))}
                    />
                    <Input
                      label="Clipping norm C (0.1–10)"
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={10}
                      value={clippingNorm}
                      disabled={!canConfigure}
                      onChange={(e) => setClippingNorm(Number(e.target.value))}
                    />
                    <Input
                      label="Noise multiplier σ (0.1–5)"
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={5}
                      value={noiseMultiplier}
                      disabled={!canConfigure}
                      onChange={(e) => setNoiseMultiplier(Number(e.target.value))}
                    />
                  </div>
                </>
              )}

              {canConfigure && (
                !reviewing ? (
                  <Button variant="primary" onClick={() => setReviewing(true)}>
                    Review Privacy Settings
                  </Button>
                ) : (
                  <div className="rounded-lg border border-teal-200 bg-[#f0fdfa] p-4 text-xs">
                    <p className="font-bold text-[#0f766e]">
                      Confirm Privacy Configuration for {selectedRunId}
                    </p>
                    <p className="mt-1 text-slate-600">
                      {enabled
                        ? `DP Enabled • ε=${epsilon}, δ=${delta}, clipping C=${clippingNorm}, noise σ=${noiseMultiplier}`
                        : "DP Disabled (Non-Private Baseline)"}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={() => setReviewing(false)}>
                        Back
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={applyMutation.isPending}
                        onClick={() => applyMutation.mutate()}
                      >
                        Apply Settings
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          </Card>

          <Card title="Parameter Guide & Limitations">
            <ul className="space-y-3 text-xs text-slate-600">
              <li>
                <strong className="text-[#172b4d]">Epsilon (ε):</strong> Measures
                cumulative privacy loss across rounds; smaller ε provides stronger
                privacy protection at the cost of higher gradient noise.
              </li>
              <li>
                <strong className="text-[#172b4d]">Gradient Clipping (C):</strong>{" "}
                Caps any individual patient's influence before noise addition.
              </li>
              <li>
                <strong className="text-[#172b4d]">Accounting Caveat:</strong>{" "}
                Actual formal (ε, δ) guarantees require Opacus RDP accounting
                during real PyTorch training, not frontend previews.
              </li>
            </ul>
          </Card>
        </div>
      )}

      {tab === "accounting" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Accountant"
              value={account?.accountant.split("(")[0] || "Unavailable"}
              context="Illustrative sample tracking"
            />
            <StatCard
              label="Budget Consumed"
              value={
                account?.budgetConsumed !== undefined
                  ? `${account.budgetConsumed} / ${account.budgetTarget} ε`
                  : "Not configured"
              }
              badge={
                <StatusBadge
                  status={
                    account?.budgetStatus === "within_budget"
                      ? "normal"
                      : account?.budgetStatus === "near_limit"
                      ? "pending"
                      : "not_configured"
                  }
                />
              }
            />
            <StatCard
              label="Configured Delta"
              value={account?.delta ? String(account.delta) : "—"}
              context="Fixed across rounds"
            />
          </div>

          <ChartContainer
            title="Cumulative Epsilon Progression Across Rounds (Illustrative Demo Data)"
            height={260}
            isEmpty={!account || account.epsilonHistory.length === 0}
            emptyTitle="No privacy accounting curve for this run"
            emptyDescription="Enable Differential Privacy on this run to preview illustrative epsilon progression."
          >
            <LineChart data={account?.epsilonHistory || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="round" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Line
                type="monotone"
                dataKey="cumulativeEpsilon"
                name="Cumulative ε (Illustrative)"
                stroke="#0d9488"
                strokeWidth={2}
              />
            </LineChart>
          </ChartContainer>
        </div>
      )}

      {tab === "utility" && (
        <div className="space-y-5">
          <ChartContainer
            title="Privacy–Utility Trade-Off (Simulated Sample Results)"
            subtitle="Comparison of No DP vs ε=8, ε=3, and ε=1 — real experimental runs pending Module 4 backend."
            height={280}
          >
            <BarChart data={utilityQuery.data || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="epsilonLabel" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Legend />
              <Bar dataKey="auroc" name="AUROC (Sim)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="recall" name="Recall (Sim)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="miaAuc" name="MIA AUC (Sample)" fill="#10233f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>

          <Card title="Privacy–Utility Matrix (Simulated)">
            <DataTable
              columns={utilityCols}
              rows={utilityQuery.data || []}
              rowKey={(p) => p.label}
            />
          </Card>
        </div>
      )}

      {tab === "history" && (
        <Card title="Privacy Configuration Change Log">
          {configsQuery.data && configsQuery.data.length > 0 ? (
            <DataTable
              columns={historyCols}
              rows={configsQuery.data}
              rowKey={(c) => c.id}
            />
          ) : (
            <EmptyState title="No privacy configurations recorded" />
          )}
        </Card>
      )}
    </div>
  );
}
