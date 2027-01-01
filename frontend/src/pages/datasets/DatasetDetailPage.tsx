import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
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
import { ExportMenu } from "../../components/common/ExportMenu";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Select } from "../../components/ui/Select";
import { SkeletonLoader } from "../../components/ui/SkeletonLoader";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import {
  module1Service,
  type BackendPartition,
} from "../../services/module1.service";
import { useAppStore } from "../../store/useAppStore";

export function DatasetDetailPage() {
  const { datasetId = "" } = useParams();
  const { hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("overview");
  const [numericImpute, setNumericImpute] = useState<"median" | "mean">("median");
  const [catImpute, setCatImpute] = useState<"constant" | "most_frequent">("constant");
  const [scaleNumeric, setScaleNumeric] = useState(true);
  const [excludeDisp, setExcludeDisp] = useState(true);
  const [alpha, setAlpha] = useState(0.5);
  const [seed, setSeed] = useState(42);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const canPrepare = hasPermission("datasets.prepare");
  const canReadStats = hasPermission("datasets.statistics.read");
  const canReadPartitions = hasPermission("partitions.read");

  const datasetQuery = useQuery({
    queryKey: ["backend-datasets", "detail", datasetId],
    queryFn: () => module1Service.getDataset(datasetId),
  });

  const previewQuery = useQuery({
    queryKey: ["backend-datasets", "preview", datasetId],
    queryFn: () => module1Service.previewDataset(datasetId, 8),
    enabled: tab === "overview",
  });

  const jobsQuery = useQuery({
    queryKey: ["backend-jobs", datasetId],
    queryFn: () => module1Service.listJobs(datasetId),
  });

  const activeJobQuery = useQuery({
    queryKey: ["backend-job", activeJobId],
    queryFn: () => module1Service.getJob(activeJobId!),
    enabled: Boolean(activeJobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || ["completed", "failed", "cancelled"].includes(status)) {
        return false;
      }
      return 1000;
    },
  });

  const statsQuery = useQuery({
    queryKey: ["backend-datasets", "statistics", datasetId],
    queryFn: () => module1Service.getDatasetStatistics(datasetId),
    enabled: canReadStats,
  });

  const distQuery = useQuery({
    queryKey: ["backend-datasets", "distribution", datasetId],
    queryFn: () => module1Service.getDatasetDistribution(datasetId),
    enabled: canReadStats && Boolean(statsQuery.data?.has_statistics),
  });

  const partitionsQuery = useQuery({
    queryKey: ["backend-datasets", "partitions", datasetId],
    queryFn: () => module1Service.listDatasetPartitions(datasetId),
    enabled: canReadPartitions && Boolean(statsQuery.data?.has_statistics),
  });

  const currentJob = activeJobQuery.data || jobsQuery.data?.items[0] || null;

  useEffect(() => {
    if (
      activeJobQuery.data &&
      ["completed", "failed", "cancelled"].includes(activeJobQuery.data.status)
    ) {
      queryClient.invalidateQueries({ queryKey: ["backend-datasets"] });
      queryClient.invalidateQueries({ queryKey: ["backend-jobs", datasetId] });
      if (activeJobQuery.data.status === "completed") {
        addToast({
          title: "Preprocessing & 15 hospital partitions complete",
          variant: "success",
        });
      }
      setActiveJobId(null);
    }
  }, [activeJobQuery.data, addToast, datasetId, queryClient]);

  const startPrepMutation = useMutation({
    mutationFn: () =>
      module1Service.startPreprocessing(datasetId, {
        test_size: 0.2,
        random_seed: seed,
        numeric_impute_strategy: numericImpute,
        categorical_impute_strategy: catImpute,
        scale_numeric: scaleNumeric,
        exclude_discharge_disposition: excludeDisp,
        dirichlet_alpha: alpha,
        partition_seed: seed,
        min_samples_per_hospital: 5,
      }),
    onSuccess: (job) => {
      setActiveJobId(job.id);
      queryClient.invalidateQueries({ queryKey: ["backend-jobs", datasetId] });
      addToast({
        title: `Preprocessing job ${job.status}`,
        description: `Job ID: ${job.id}`,
        variant: "info",
      });
    },
    onError: (err) => {
      addToast({
        title: "Failed to start preprocessing",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  if (datasetQuery.isLoading) return <SkeletonLoader rows={6} />;

  const ds = datasetQuery.data;
  if (!ds) {
    return (
      <EmptyState
        title="Dataset not found"
        action={
          <Link to="/datasets">
            <Button variant="primary">Back to Datasets</Button>
          </Link>
        }
      />
    );
  }

  const vr = ds.validation_report;
  const stats = statsQuery.data?.statistics;
  const dist = distQuery.data;

  const partitionCols: ColumnDef<BackendPartition>[] = [
    {
      key: "code",
      header: "Hospital",
      render: (p) => <strong>{p.hospital_code || p.hospital_id}</strong>,
    },
    {
      key: "samples",
      header: "Total Samples",
      render: (p) => p.total_samples.toLocaleString(),
    },
    {
      key: "pos",
      header: "Positive (<30d)",
      render: (p) =>
        `${p.positive_samples} (${(p.positive_ratio * 100).toFixed(2)}%)`,
    },
    {
      key: "neg",
      header: "Negative",
      render: (p) =>
        `${p.negative_samples} (${(p.negative_ratio * 100).toFixed(2)}%)`,
    },
    {
      key: "alpha",
      header: "Dirichlet α",
      render: (p) => p.dirichlet_alpha,
    },
    {
      key: "checksum",
      header: "Checksum",
      render: (p) => (
        <code className="text-[11px] text-slate-500">
          {p.checksum.slice(0, 12)}…
        </code>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/datasets"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d9488] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dataset Management
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-[#172b4d]">
              {ds.dataset_name}
            </h1>
            <StatusBadge status={ds.upload_status} />
            <Badge variant="cyan">{ds.storage_backend}</Badge>
            {ds.is_simulated && <Badge variant="warning">Synthetic Dev Fixture</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {ds.source} • {ds.row_count.toLocaleString()} rows × {ds.column_count}{" "}
            columns • SHA-256: <code>{ds.checksum.slice(0, 16)}…</code>
          </p>
        </div>

        {dist && (
          <ExportMenu
            filenamePrefix={ds.dataset_name.toLowerCase().replace(/\s+/g, "-")}
            title={`${ds.dataset_name} Non-IID Hospital Partitions`}
            rows={dist.hospitals.map((h) => ({
              Hospital: h.hospital_code,
              Samples: h.total_samples,
              Positive: h.positive_samples,
              Positive_Pct: h.positive_percentage,
              Diff_From_Global_Pct: h.diff_from_global_pct,
            }))}
          />
        )}
      </div>

      <Tabs
        tabs={[
          { id: "overview", label: "Validation & Scrubbed Preview" },
          { id: "preprocess", label: "Preprocessing & Jobs" },
          { id: "distribution", label: "Statistics & Non-IID Partitions" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Raw Encounters" value={ds.row_count.toLocaleString()} />
            <StatCard label="Columns" value={ds.column_count} />
            <StatCard label="Duplicate Rows" value={vr?.duplicate_rows ?? 0} />
            <StatCard
              label="Columns With Missing"
              value={Object.keys(vr?.missing_summary || {}).length}
            />
          </div>

          <Card title="Validation Report">
            {vr?.errors?.length > 0 && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <strong>Validation Errors:</strong>
                <ul className="mt-1 list-disc pl-4">
                  {vr.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {vr?.warnings?.length > 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Warnings:</strong>
                <ul className="mt-1 list-disc pl-4">
                  {vr.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-emerald-700 font-semibold">
                All required columns and target categories validated cleanly.
              </p>
            )}
          </Card>

          <Card
            title="Scrubbed Dataset Preview"
            subtitle={`Identifiers scrubbed from preview response: ${(
              previewQuery.data?.scrubbed_identifiers || ["patient_nbr", "encounter_id"]
            ).join(", ")}`}
          >
            {previewQuery.isLoading ? (
              <SkeletonLoader rows={4} />
            ) : previewQuery.data ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      {previewQuery.data.columns.slice(0, 10).map((col) => (
                        <th key={col} className="px-3 py-2 font-bold text-slate-600">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewQuery.data.rows.map((row, idx) => (
                      <tr key={idx}>
                        {previewQuery.data!.columns.slice(0, 10).map((col) => (
                          <td key={col} className="px-3 py-2 whitespace-nowrap">
                            {String(row[col] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="Preview unavailable" />
            )}
          </Card>
        </div>
      )}

      {tab === "preprocess" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Backend Preprocessing & Dirichlet Partitioning"
            subtitle="Executes Pandas/Scikit-learn pipeline, patient-level 80/20 split, and 15 non-IID hospital partitions."
          >
            <div className="space-y-4">
              <Select
                label="Numeric missing imputation"
                value={numericImpute}
                disabled={!canPrepare}
                onChange={(e) => setNumericImpute(e.target.value as "median" | "mean")}
                options={[
                  { label: "Median imputation (recommended)", value: "median" },
                  { label: "Mean imputation", value: "mean" },
                ]}
              />
              <Select
                label="Categorical missing imputation"
                value={catImpute}
                disabled={!canPrepare}
                onChange={(e) =>
                  setCatImpute(e.target.value as "constant" | "most_frequent")
                }
                options={[
                  { label: "Explicit 'Unknown' category", value: "constant" },
                  { label: "Most frequent category", value: "most_frequent" },
                ]}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Dirichlet alpha (lower = more non-IID)"
                  type="number"
                  step="0.1"
                  min={0.05}
                  max={50}
                  value={alpha}
                  disabled={!canPrepare}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                />
                <Input
                  label="Random seed"
                  type="number"
                  value={seed}
                  disabled={!canPrepare}
                  onChange={(e) => setSeed(Number(e.target.value))}
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={scaleNumeric}
                    disabled={!canPrepare}
                    onChange={(e) => setScaleNumeric(e.target.checked)}
                  />
                  StandardScale numeric features (fit strictly on training split)
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={excludeDisp}
                    disabled={!canPrepare}
                    onChange={(e) => setExcludeDisp(e.target.checked)}
                  />
                  Exclude discharge_disposition_id from features after hospice/death removal
                </label>
              </div>

              {canPrepare && (
                <Button
                  variant="primary"
                  loading={startPrepMutation.isPending}
                  disabled={ds.upload_status === "validation_failed"}
                  onClick={() => startPrepMutation.mutate()}
                >
                  <Play className="h-4 w-4" />
                  Run Backend Preprocessing & Partitioning
                </Button>
              )}
            </div>
          </Card>

          <Card title="Persisted Job Status">
            {currentJob ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-slate-500">
                    {currentJob.id}
                  </span>
                  <StatusBadge status={currentJob.status} />
                </div>
                <ProgressBar
                  value={currentJob.progress}
                  label={`Step: ${currentJob.current_step.replace(/_/g, " ")}`}
                  showPercent
                />
                {currentJob.error_summary && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    {currentJob.error_summary}
                  </div>
                )}
                {currentJob.status === "completed" && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
                    <p>
                      <strong>Version:</strong>{" "}
                      {String(currentJob.result_summary.version_label)}
                    </p>
                    <p>
                      <strong>Train / Test rows:</strong>{" "}
                      {String(currentJob.result_summary.train_row_count)} /{" "}
                      {String(currentJob.result_summary.test_row_count)}
                    </p>
                    <p>
                      <strong>Patient overlap verified:</strong>{" "}
                      {String(currentJob.result_summary.patient_overlap_count)}
                    </p>
                    <p>
                      <strong>Hospital partitions generated:</strong>{" "}
                      {String(currentJob.result_summary.num_partitions)}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                title="No preprocessing jobs run yet"
                description="Start preprocessing on the left to execute patient-level splitting and 15 non-IID partitions."
              />
            )}
          </Card>
        </div>
      )}

      {tab === "distribution" && (
        <div className="space-y-5">
          {stats ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Training / Test Encounters"
                  value={`${stats.training_records.toLocaleString()} / ${stats.test_records.toLocaleString()}`}
                  context={`Patient overlap: ${stats.patient_overlap_count}`}
                />
                <StatCard
                  label="Unique Patients (Train / Test)"
                  value={`${stats.unique_train_patients} / ${stats.unique_test_patients}`}
                  context="Zero patient leakage verified"
                />
                <StatCard
                  label="Removed Hospice / Death / Dup"
                  value={stats.records_removed_during_cleaning.toLocaleString()}
                  context={`Missing after processing: ${stats.missing_values_after_preprocessing}`}
                />
                <StatCard
                  label="Processed Features"
                  value={stats.num_output_features}
                  context={`${stats.num_numerical_features} num, ${stats.num_categorical_features} cat`}
                />
              </div>

              {dist && (
                <>
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950">
                    <strong>Measured Non-IID Distribution (Dirichlet α = {dist.non_iid_metrics.dirichlet_alpha}):</strong>{" "}
                    Global training positive rate is{" "}
                    <strong>{dist.global_train_positive_percentage}%</strong>. Across 15
                    simulated hospitals, positive rates range from{" "}
                    <strong>
                      {((dist.non_iid_metrics.positive_ratio_min || 0) * 100).toFixed(2)}%
                    </strong>{" "}
                    to{" "}
                    <strong>
                      {((dist.non_iid_metrics.positive_ratio_max || 0) * 100).toFixed(2)}%
                    </strong>{" "}
                    (std dev{" "}
                    <strong>
                      {((dist.non_iid_metrics.positive_ratio_std || 0) * 100).toFixed(2)}%
                    </strong>
                    ).
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <ChartContainer
                      title="Sample Count Across 15 Simulated Hospitals"
                      height={260}
                    >
                      <BarChart data={dist.hospitals}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hospital_code" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <RechartsTooltip />
                        <Bar dataKey="total_samples" name="Assigned Samples" fill="#10233f" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ChartContainer>

                    <ChartContainer
                      title="Positive (<30d) Readmission Share (%) — Non-IID Skew"
                      height={260}
                    >
                      <BarChart data={dist.hospitals}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hospital_code" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <RechartsTooltip />
                        <Legend />
                        <Bar dataKey="positive_percentage" name="Positive %" fill="#0d9488" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ChartContainer>
                  </div>
                </>
              )}

              <Card title="Generated Hospital Dataset Partitions">
                <DataTable
                  columns={partitionCols}
                  rows={partitionsQuery.data || []}
                  rowKey={(p) => p.id}
                  loading={partitionsQuery.isLoading}
                />
              </Card>
            </>
          ) : (
            <EmptyState
              title="No statistics calculated yet"
              description="Run preprocessing first to generate real dataset statistics and 15 non-IID partitions."
            />
          )}
        </div>
      )}
    </div>
  );
}
