import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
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
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SkeletonLoader } from "../../components/ui/SkeletonLoader";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import { module2Service } from "../../services/module2.service";
import { modelService } from "../../services/moduleServices";

export function ModelDetailPage() {
  const { modelId = "" } = useParams();
  const { isDemoSession } = useAuth();
  const [tab, setTab] = useState("metrics");

  const backendQuery = useQuery({
    queryKey: ["backend-models", "detail", modelId],
    queryFn: () => module2Service.getModel(modelId),
    enabled: !isDemoSession,
  });

  const historyQuery = useQuery({
    queryKey: ["backend-models", "history", modelId],
    queryFn: () => module2Service.getModelHistory(modelId),
    enabled: !isDemoSession && backendQuery.data?.model_type === "mlp",
  });

  const demoQuery = useQuery({
    queryKey: ["models", "detail", modelId],
    queryFn: () => modelService.getById(modelId),
    enabled: isDemoSession,
  });

  if (isDemoSession ? demoQuery.isLoading : backendQuery.isLoading) {
    return <SkeletonLoader rows={6} />;
  }

  if (isDemoSession) {
    const dm = demoQuery.data;
    if (!dm) return <EmptyState title="Model not found" />;
    return (
      <div className="space-y-4">
        <Link to="/models" className="text-xs font-semibold text-[#0d9488]">
          ← Back to Models
        </Link>
        <h1 className="text-2xl font-extrabold">{dm.name} (Demo Preview)</h1>
      </div>
    );
  }

  const m = backendQuery.data;
  if (!m) {
    return (
      <EmptyState
        title="Model not found"
        action={
          <Link to="/models">
            <Button variant="primary">Back to Models</Button>
          </Link>
        }
      />
    );
  }

  const metrics = m.metrics;
  const cm = metrics.confusion_matrix;
  const history = historyQuery.data || [];
  const importanceFeatures = m.global_feature_importance?.features || [];
  const cal = m.calibration_data;

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/models"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d9488] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          ML Models
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-extrabold text-[#172b4d]">{m.model_name}</h1>
          <Badge variant="cyan">v{m.model_version}</Badge>
          <StatusBadge
            status={m.training_status === "trained" ? "ready" : m.training_status}
            label={m.training_status}
          />
          {m.is_active && <Badge variant="success">Active</Badge>}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {m.algorithm} • {m.training_type} • {m.sample_count.toLocaleString()}{" "}
          training samples • Duration: {m.training_duration_sec ?? "—"}s
        </p>
      </div>

      {m.training_status !== "trained" ? (
        <Card title="Training Skipped / Incomplete">
          <p className="text-sm text-amber-800">
            {m.status_reason || "Model did not complete training."}
          </p>
        </Card>
      ) : (
        <>
          <Tabs
            tabs={[
              { id: "metrics", label: "Held-Out Test Metrics" },
              ...(history.length > 0 ? [{ id: "history", label: "Epoch Training History" }] : []),
              { id: "explain", label: "Global Feature Importance" },
              { id: "calibration", label: "Calibration & Brier" },
            ]}
            activeTab={tab}
            onChange={setTab}
          />

          {tab === "metrics" && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <StatCard label="ROC-AUC" value={metrics.roc_auc?.toFixed(4) ?? "N/A"} />
                <StatCard label="PR-AUC" value={metrics.pr_auc?.toFixed(4) ?? "N/A"} />
                <StatCard label="Recall" value={metrics.recall?.toFixed(4) ?? "N/A"} />
                <StatCard label="Precision" value={metrics.precision?.toFixed(4) ?? "N/A"} />
                <StatCard label="F1 Score" value={metrics.f1_score?.toFixed(4) ?? "N/A"} />
                <StatCard label="Brier Score" value={metrics.brier_score?.toFixed(4) ?? "N/A"} />
              </div>

              {cm && (
                <Card title="Confusion Matrix (Global Held-Out Test Set)">
                  <table className="w-full max-w-md border-collapse text-center text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50">
                        <th className="p-3" />
                        <th className="p-3">Pred 0</th>
                        <th className="p-3">Pred 1</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-100">
                        <th className="bg-slate-50 p-3 text-left">Actual 0</th>
                        <td className="p-3 font-bold text-emerald-700">{cm.tn} (TN)</td>
                        <td className="p-3 text-amber-700">{cm.fp} (FP)</td>
                      </tr>
                      <tr>
                        <th className="bg-slate-50 p-3 text-left">Actual 1</th>
                        <td className="p-3 text-red-700">{cm.fn} (FN)</td>
                        <td className="p-3 font-bold text-[#0d9488]">{cm.tp} (TP)</td>
                      </tr>
                    </tbody>
                  </table>
                </Card>
              )}
            </div>
          )}

          {tab === "history" && history.length > 0 && (
            <ChartContainer title="PyTorch MLP Epoch Loss & Validation AUROC" height={280}>
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="epoch" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Legend />
                <Line type="monotone" dataKey="train_loss" name="Train Loss" stroke="#10233f" strokeWidth={2} />
                <Line type="monotone" dataKey="val_loss" name="Val Loss" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="val_auroc" name="Val AUROC" stroke="#0d9488" strokeWidth={2} />
              </LineChart>
            </ChartContainer>
          )}

          {tab === "explain" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
                <strong>Method:</strong> {m.global_feature_importance?.method} —
                reflects model associations, not clinical causation.
              </div>
              <ChartContainer
                title="Top Global Contributing Features"
                height={320}
                isEmpty={importanceFeatures.length === 0}
              >
                <BarChart
                  data={importanceFeatures.slice(0, 10)}
                  layout="vertical"
                  margin={{ left: 100, right: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="feature" type="category" tick={{ fontSize: 11 }} width={180} />
                  <RechartsTooltip />
                  <Bar dataKey="importance" fill="#0d9488" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          )}

          {tab === "calibration" && (
            <div className="space-y-4">
              {cal?.available ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-4">
                    <StatCard label="Method" value="Platt Scaling" context="Fit strictly on validation split" />
                    <StatCard label="Brier (Uncalibrated)" value={cal.brier_uncalibrated ?? "—"} />
                    <StatCard label="Brier (Calibrated)" value={cal.brier_calibrated ?? "—"} />
                    <StatCard label="ECE (Calibrated)" value={cal.ece_calibrated ?? "—"} />
                  </div>
                  <ChartContainer title="Reliability Diagram (Calibrated Probabilities)" height={260}>
                    <LineChart data={cal.reliability_curve_calibrated || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="mean_predicted" type="number" domain={[0, 1]} />
                      <YAxis domain={[0, 1]} />
                      <RechartsTooltip />
                      <Line type="monotone" dataKey="fraction_positive" name="Observed Positive Rate" stroke="#0d9488" strokeWidth={2} />
                    </LineChart>
                  </ChartContainer>
                </>
              ) : (
                <EmptyState
                  title="Calibration report unavailable"
                  description={cal?.reason || "Not enough validation samples for calibration."}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
