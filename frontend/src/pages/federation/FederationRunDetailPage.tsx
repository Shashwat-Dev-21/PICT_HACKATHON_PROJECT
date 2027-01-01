import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pause, Play, Square, StepForward } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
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
import { ConfirmationDialog } from "../../components/ui/ConfirmationDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { SkeletonLoader } from "../../components/ui/SkeletonLoader";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import {
  federationService,
  privacyService,
} from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";
import type { RunParticipantState, TrainingRoundRecord } from "../../types/domain";

export function FederationRunDetailPage() {
  const { runId = "" } = useParams();
  const { user, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();
  const [stopConfirmOpen, setStopConfirmOpen] = useState(false);

  const canControl = hasPermission("training.start");

  const runQuery = useQuery({
    queryKey: ["federation", "run", runId],
    queryFn: () => federationService.getRunById(runId),
  });

  const privacyQuery = useQuery({
    queryKey: ["privacy", "configs"],
    queryFn: privacyService.listConfigs,
  });

  const controlMutation = useMutation({
    mutationFn: (action: "pause" | "resume" | "stop") =>
      federationService.controlRun(runId, action, user?.full_name || "Admin"),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["federation"] });
      setStopConfirmOpen(false);
      addToast({
        title: `Run ${updated.name} is now ${updated.status}`,
        variant: "info",
      });
    },
    onError: (err: Error) => {
      addToast({ title: "Action rejected", description: err.message, variant: "error" });
    },
  });

  const stepMutation = useMutation({
    mutationFn: () => federationService.stepRound(runId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["federation"] });
      addToast({
        title: `Simulated Round ${updated.currentRound}/${updated.totalRounds} completed`,
        variant: "success",
      });
    },
  });

  if (runQuery.isLoading) return <SkeletonLoader rows={6} />;

  const run = runQuery.data;
  if (!run) {
    return (
      <EmptyState
        title="Federated run not found"
        action={
          <Link to="/federation">
            <Button variant="primary">Back to Federated Learning</Button>
          </Link>
        }
      />
    );
  }

  const associatedPrivacy = (privacyQuery.data || []).find(
    (p) => p.runId === run.id
  );
  const isTerminal = run.status === "completed" || run.status === "stopped" || run.status === "failed";

  const participantCols: ColumnDef<RunParticipantState>[] = [
    { key: "code", header: "Hospital", render: (p) => <strong>{p.hospitalCode}</strong> },
    { key: "name", header: "Institution", render: (p) => p.hospitalName },
    { key: "group", header: "Group", render: (p) => p.groupId },
    { key: "status", header: "Round State", render: (p) => <StatusBadge status={p.roundStatus} /> },
    { key: "reason", header: "Notes", render: (p) => p.exclusionReason || "Active" },
  ];

  const roundCols: ColumnDef<TrainingRoundRecord>[] = [
    { key: "round", header: "Round", render: (r) => `#${r.roundNumber}` },
    { key: "clients", header: "Participants", render: (r) => r.participantCount },
    { key: "loss", header: "Loss (Sim)", render: (r) => r.loss.toFixed(4) },
    { key: "auroc", header: "AUROC (Sim)", render: (r) => r.auroc.toFixed(4) },
    { key: "comm", header: "Payload (MB)", render: (r) => `${r.commCostMb} MB` },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/federation"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d9488] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Federated Learning
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-[#172b4d]">{run.name}</h1>
            <StatusBadge status={run.status} />
            <Badge variant="warning">Simulated Run</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {run.algorithm} • {run.modelName} • {run.datasetName}
          </p>
        </div>

        {canControl && (
          <div className="flex flex-wrap gap-2">
            {run.status === "running" && (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  loading={stepMutation.isPending}
                  onClick={() => stepMutation.mutate()}
                >
                  <StepForward className="h-3.5 w-3.5" />
                  Advance 1 Round (Sim)
                </Button>
                <Button
                  size="sm"
                  onClick={() => controlMutation.mutate("pause")}
                  disabled={controlMutation.isPending}
                >
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </Button>
              </>
            )}
            {run.status === "paused" && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => controlMutation.mutate("resume")}
                disabled={controlMutation.isPending}
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            )}
            {!isTerminal && (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setStopConfirmOpen(true)}
              >
                <Square className="h-3.5 w-3.5" />
                Stop Run
              </Button>
            )}
          </div>
        )}
      </div>

      <Card title="Round Progress & Privacy Binding">
        <ProgressBar
          value={run.currentRound}
          max={run.totalRounds}
          label={`Round ${run.currentRound} of ${run.totalRounds}`}
          showPercent
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Privacy Config:{" "}
            <strong>
              {associatedPrivacy?.enabled
                ? `Enabled (ε = ${associatedPrivacy.epsilon}, δ = ${associatedPrivacy.delta})`
                : "Not configured / Disabled"}
            </strong>
          </span>
          <Link to="/privacy" className="font-semibold text-[#0d9488] hover:underline">
            Manage Privacy Configuration →
          </Link>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartContainer title="Round Metrics (Simulated Example Data)" height={260}>
          <LineChart data={run.rounds}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="roundNumber" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <RechartsTooltip />
            <Legend />
            <Line type="monotone" dataKey="loss" name="Loss" stroke="#10233f" strokeWidth={2} />
            <Line type="monotone" dataKey="auroc" name="AUROC" stroke="#0d9488" strokeWidth={2} />
          </LineChart>
        </ChartContainer>

        <Card title="Run Event Timeline">
          <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
            {run.timeline.map((t, idx) => (
              <div
                key={`${t.time}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <span className="font-medium text-[#172b4d]">{t.message}</span>
                <span className="shrink-0 text-slate-400">{t.time}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Participant Status (15 Simulated Institutions)">
        <DataTable
          columns={participantCols}
          rows={run.participants}
          rowKey={(p) => p.hospitalId}
        />
      </Card>

      <Card title="Round History (Simulated)">
        <DataTable
          columns={roundCols}
          rows={[...run.rounds].reverse().slice(0, 10)}
          rowKey={(r) => String(r.roundNumber)}
        />
      </Card>

      <ConfirmationDialog
        open={stopConfirmOpen}
        onClose={() => setStopConfirmOpen(false)}
        onConfirm={() => controlMutation.mutate("stop")}
        title="Stop Federated Run"
        description={`Stop simulated run ${run.name} at round ${run.currentRound}/${run.totalRounds}? Stopped runs cannot be resumed.`}
        confirmLabel="Stop Run"
        variant="danger"
        loading={controlMutation.isPending}
      />
    </div>
  );
}
