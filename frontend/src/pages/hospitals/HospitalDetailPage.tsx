import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SkeletonLoader } from "../../components/ui/SkeletonLoader";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import { module1Service } from "../../services/module1.service";
import { hospitalModuleService } from "../../services/moduleServices";

export function HospitalDetailPage() {
  const { hospitalId = "" } = useParams();
  const { isDemoSession, hasPermission } = useAuth();
  const [tab, setTab] = useState("overview");

  const backendHospitalQuery = useQuery({
    queryKey: ["backend-hospitals", "detail", hospitalId],
    queryFn: () => module1Service.getHospital(hospitalId),
    enabled: !isDemoSession,
  });

  const backendDatasetsQuery = useQuery({
    queryKey: ["backend-hospitals", "datasets", hospitalId],
    queryFn: () => module1Service.getHospitalDatasets(hospitalId),
    enabled: !isDemoSession && hasPermission("datasets.read"),
  });

  const backendStatsQuery = useQuery({
    queryKey: ["backend-hospitals", "statistics", hospitalId],
    queryFn: () => module1Service.getHospitalStatistics(hospitalId),
    enabled: !isDemoSession && hasPermission("datasets.statistics.read"),
  });

  const demoQuery = useQuery({
    queryKey: ["module-hospitals", "detail", hospitalId],
    queryFn: () => hospitalModuleService.getById(hospitalId),
    enabled: isDemoSession,
  });

  if (isDemoSession ? demoQuery.isLoading : backendHospitalQuery.isLoading) {
    return <SkeletonLoader rows={6} />;
  }

  if (!isDemoSession && backendHospitalQuery.isError) {
    return (
      <EmptyState
        title="Unable to inspect hospital"
        description={getApiErrorMessage(backendHospitalQuery.error)}
        action={
          <Link to="/hospitals">
            <Button variant="primary">Back to Directory</Button>
          </Link>
        }
      />
    );
  }

  const h = isDemoSession
    ? demoQuery.data
      ? {
          id: demoQuery.data.id,
          code: demoQuery.data.code,
          name: demoQuery.data.name,
          location: demoQuery.data.region,
          type: "Simulated Institution",
          group: demoQuery.data.groupId,
          status: demoQuery.data.status,
          isSimulated: demoQuery.data.isSimulated,
        }
      : null
    : backendHospitalQuery.data
    ? {
        id: backendHospitalQuery.data.id,
        code: backendHospitalQuery.data.hospital_code,
        name: backendHospitalQuery.data.hospital_name,
        location: backendHospitalQuery.data.location,
        type: backendHospitalQuery.data.hospital_type,
        group: backendHospitalQuery.data.group_code || "—",
        status: backendHospitalQuery.data.status,
        isSimulated: backendHospitalQuery.data.is_simulated,
      }
    : null;

  if (!h) {
    return (
      <EmptyState
        title="Hospital not found"
        action={
          <Link to="/hospitals">
            <Button variant="primary">Back to Directory</Button>
          </Link>
        }
      />
    );
  }

  const stats = backendStatsQuery.data?.statistics;
  const partitions = backendDatasetsQuery.data?.partitions || [];

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/hospitals"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d9488] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Hospitals & Network
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-extrabold text-[#172b4d]">{h.name}</h1>
          <StatusBadge status={h.status} />
          {h.isSimulated && <Badge variant="cyan">Simulated Institution</Badge>}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {h.code} • {h.location} • {h.type} • Group {h.group}
        </p>
      </div>

      <Tabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "datasets", label: "Local Partitions & Statistics" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Hospital Code" value={h.code} context={h.type} />
            <StatCard label="Location" value={h.location} context="Simulated site" />
            <StatCard label="Logical Group" value={h.group} context="5 groups × 3 hospitals" />
            <StatCard
              label="Local Samples"
              value={stats ? stats.total_assigned_samples.toLocaleString() : "None yet"}
              context="Processed training partition"
            />
          </div>
          <Card title="Data Isolation Guarantee">
            <p className="text-sm text-slate-600">
              Patient records and partitions assigned to <strong>{h.code}</strong>{" "}
              are strictly isolated by backend RBAC scope. Hospital administrators
              for other institutions receive <code>403 Forbidden</code> when
              attempting to query this institution.
            </p>
          </Card>
        </div>
      )}

      {tab === "datasets" && (
        <div className="space-y-5">
          {stats ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Assigned Samples"
                value={stats.total_assigned_samples.toLocaleString()}
                context={`${stats.num_features} processed features`}
              />
              <StatCard
                label="Positive (<30d)"
                value={`${stats.positive_samples.toLocaleString()} (${stats.positive_percentage}%)`}
                context={`Global rate: ${stats.global_positive_percentage}%`}
              />
              <StatCard
                label="Non-IID Rate Delta"
                value={`${stats.positive_rate_diff_from_global_pct >= 0 ? "+" : ""}${stats.positive_rate_diff_from_global_pct}%`}
                context={`Strategy: ${stats.distribution_strategy} (α=${stats.dirichlet_alpha})`}
              />
              <StatCard
                label="Partition Status"
                value={stats.partition_status}
                context="Stored in backend object storage"
              />
            </div>
          ) : (
            <EmptyState
              title="No processed partition statistics yet"
              description="Upload and preprocess a dataset in Dataset Management to generate this hospital's non-IID partition."
            />
          )}

          <Card title="Assigned Dataset Partitions">
            {partitions.length > 0 ? (
              <div className="divide-y divide-slate-100 text-xs">
                {partitions.map((p) => (
                  <div
                    key={p.partition_id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <p className="font-bold text-[#172b4d]">
                        {p.dataset_name} ({p.version_label})
                      </p>
                      <p className="text-slate-500">
                        {p.total_samples.toLocaleString()} samples •{" "}
                        {p.positive_samples} positive • α = {p.dirichlet_alpha}
                      </p>
                    </div>
                    <Badge variant="teal">
                      {(p.positive_ratio * 100).toFixed(2)}% positive
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No partitions linked to this hospital yet" />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
