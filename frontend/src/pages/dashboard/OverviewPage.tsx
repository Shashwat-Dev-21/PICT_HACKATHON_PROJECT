import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Cpu,
  Database,
  Lock,
  Network,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "../../components/charts/ChartContainer";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import {
  datasetService,
  federationService,
  hospitalModuleService,
  modelService,
  platformIntegrationService,
  privacyService,
  securityService,
} from "../../services/moduleServices";

export function OverviewPage() {
  const { user, hasPermission } = useAuth();
  const scopedCode = user?.role === "hospital" ? user.hospital_code : null;

  const hospitalsQuery = useQuery({
    queryKey: ["module-hospitals", scopedCode],
    queryFn: () => hospitalModuleService.list({ scopedHospitalCode: scopedCode }),
  });
  const datasetsQuery = useQuery({
    queryKey: ["datasets"],
    queryFn: () => datasetService.list(),
  });
  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: () => modelService.list(),
  });
  const runsQuery = useQuery({
    queryKey: ["federation", "runs"],
    queryFn: federationService.listRuns,
  });
  const privacyQuery = useQuery({
    queryKey: ["privacy", "configs"],
    queryFn: privacyService.listConfigs,
  });
  const eventsQuery = useQuery({
    queryKey: ["security", "events"],
    queryFn: () => securityService.listEvents(),
  });
  const auditQuery = useQuery({
    queryKey: ["demo-audit", "overview"],
    queryFn: () => platformIntegrationService.listDemoAuditEvents(),
  });

  const hospitals = hospitalsQuery.data || [];
  const datasets = datasetsQuery.data || [];
  const models = modelsQuery.data || [];
  const runs = runsQuery.data || [];
  const privacyConfigs = privacyQuery.data || [];
  const events = eventsQuery.data || [];
  const auditEvents = auditQuery.data || [];

  const onlineHospitals = hospitals.filter((h) => h.status === "online").length;
  const offlineHospitals = hospitals.filter((h) => h.status === "offline").length;
  const quarantinedHospitals = hospitals.filter(
    (h) => h.trustStatus === "quarantined"
  ).length;
  const readyDatasets = datasets.filter((d) => d.status === "ready").length;
  const availableModels = models.filter((m) => m.status === "available").length;
  const latestRun = runs[0];
  const latestPrivacy = privacyConfigs[0];
  const openSecurityEvents = events.filter(
    (e) => e.status === "open" || e.status === "under_review"
  ).length;

  const hospitalChartData = [
    { status: "Online", count: onlineHospitals },
    { status: "Offline", count: offlineHospitals },
    { status: "Quarantined", count: quarantinedHospitals },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            {scopedCode
              ? `${user?.hospital_name || scopedCode} Overview`
              : "MEDNEXUS AI — Network Overview"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cross-module summary across hospitals, datasets, models, federated
            runs, differential privacy, and security.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="warning">Simulated Module Metrics</Badge>
          {hasPermission("clinical.predict") && (
            <Link to="/clinical">
              <Button variant="primary" size="sm">
                New Clinical Assessment
              </Button>
            </Link>
          )}
          {hasPermission("training.start") && (
            <Link to="/federation">
              <Button variant="secondary" size="sm">
                Open Federated Console
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Hospital Network"
          value={`${onlineHospitals} / ${hospitals.length}`}
          context={`${offlineHospitals} offline • ${quarantinedHospitals} quarantined`}
          icon={<Building2 className="h-4 w-4" />}
          badge={<Badge variant="cyan">Simulated Partitions</Badge>}
        />
        <StatCard
          label="Datasets"
          value={`${readyDatasets} / ${datasets.length} Ready`}
          context={`${datasets.length - readyDatasets} pending preparation`}
          icon={<Database className="h-4 w-4" />}
          badge={<StatusBadge status={readyDatasets > 0 ? "ready" : "needs_preparation"} />}
        />
        <StatCard
          label="ML Models"
          value={`${availableModels} Available`}
          context={`Latest: ${models[0]?.version || "N/A"} (${models[0]?.family || ""})`}
          icon={<Cpu className="h-4 w-4" />}
        />
        <StatCard
          label="Federated Learning"
          value={
            latestRun
              ? `Round ${latestRun.currentRound}/${latestRun.totalRounds}`
              : "No runs"
          }
          context={latestRun ? `${latestRun.name} (${latestRun.algorithm})` : "Create a run"}
          icon={<Network className="h-4 w-4" />}
          badge={latestRun ? <StatusBadge status={latestRun.status} /> : undefined}
        />
        <StatCard
          label="Differential Privacy"
          value={
            latestPrivacy?.enabled
              ? `ε = ${latestPrivacy.epsilon}`
              : "Not configured"
          }
          context={`δ = ${latestPrivacy?.delta ?? "N/A"} • Illustrative preview`}
          icon={<Lock className="h-4 w-4" />}
        />
        <StatCard
          label="Security & Trust"
          value={`${openSecurityEvents} Open Events`}
          context={`${quarantinedHospitals} hospital(s) quarantined (< 0.40)`}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartContainer
          title="Participating Institutions Breakdown (Simulated)"
          subtitle="Live counts synchronized with Module 1 & Module 5 state"
          height={250}
        >
          <BarChart data={hospitalChartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="status" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <RechartsTooltip />
            <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>

        <Card
          title="Recent Cross-Module Activity"
          subtitle="Synchronized actions across datasets, runs, privacy, and security"
          headerRight={
            hasPermission("audit.read") ? (
              <Link
                to="/audit"
                className="text-xs font-semibold text-[#0d9488] hover:underline"
              >
                Audit Logs →
              </Link>
            ) : null
          }
        >
          <div className="divide-y divide-slate-100 text-xs">
            {auditEvents.slice(0, 6).map((evt) => (
              <div
                key={evt.id}
                className="flex items-start justify-between gap-3 py-2.5"
              >
                <div>
                  <p className="font-bold text-[#172b4d]">{evt.action}</p>
                  <p className="text-slate-500">
                    {evt.actorName} • {evt.details}
                  </p>
                </div>
                <StatusBadge status={evt.result} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
