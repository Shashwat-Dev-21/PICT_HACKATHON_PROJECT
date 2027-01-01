import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { DetailDrawer } from "../../components/common/DetailDrawer";
import { ExportMenu } from "../../components/common/ExportMenu";
import { FilterPanel } from "../../components/common/FilterPanel";
import { Pagination } from "../../components/common/Pagination";
import { SearchBar } from "../../components/common/SearchBar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import { auditService } from "../../services/audit.service";
import { platformIntegrationService } from "../../services/moduleServices";

interface UnifiedAuditRow {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  resource: string;
  result: string;
  source: "Backend DB" | "Demo Module";
  details: string;
}

export function AuditLogsPage() {
  const { isDemoSession } = useAuth();
  const [search, setSearch] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<UnifiedAuditRow | null>(null);

  const backendAuditQuery = useQuery({
    queryKey: ["audit", "backend", search],
    queryFn: () => auditService.list({ search: search || undefined, page_size: 30 }),
    enabled: !isDemoSession,
  });

  const demoAuditQuery = useQuery({
    queryKey: ["demo-audit", search, resultFilter],
    queryFn: () =>
      platformIntegrationService.listDemoAuditEvents({
        search: search || undefined,
        result: resultFilter || undefined,
      }),
  });

  const backendRows: UnifiedAuditRow[] = (backendAuditQuery.data?.items || []).map(
    (l) => ({
      id: l.id,
      timestamp: l.timestamp,
      actor: l.actor_email || l.actor_name || "System",
      role: "backend",
      action: l.action,
      resource: l.resource_id ? `${l.resource_type}:${l.resource_id}` : l.resource_type,
      result: "success",
      source: "Backend DB",
      details: JSON.stringify(l.metadata || {}),
    })
  );

  const demoRows: UnifiedAuditRow[] = (demoAuditQuery.data || []).map((d) => ({
    id: d.id,
    timestamp: d.timestamp,
    actor: d.actorName,
    role: d.actorRole,
    action: d.action,
    resource: d.resource,
    result: d.result,
    source: "Demo Module",
    details: d.details,
  }));

  const combined = [...demoRows, ...backendRows].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const pageSize = 15;
  const paged = combined.slice((page - 1) * pageSize, page * pageSize);

  const columns: ColumnDef<UnifiedAuditRow>[] = [
    {
      key: "timestamp",
      header: "Timestamp",
      render: (r) => new Date(r.timestamp).toLocaleString(),
    },
    { key: "actor", header: "Actor", render: (r) => r.actor },
    { key: "action", header: "Action", render: (r) => <strong>{r.action}</strong> },
    { key: "resource", header: "Resource", render: (r) => r.resource },
    { key: "result", header: "Result", render: (r) => <StatusBadge status={r.result} /> },
    {
      key: "source",
      header: "Origin",
      render: (r) => (
        <Badge variant={r.source === "Backend DB" ? "teal" : "warning"}>
          {r.source}
        </Badge>
      ),
    },
    {
      key: "inspect",
      header: "Details",
      render: (r) => (
        <Button size="sm" onClick={() => setSelected(r)}>
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">Audit Logs</h1>
          <p className="mt-1 text-sm text-slate-500">
            Chronological log of authentication, RBAC, dataset, training, privacy,
            and security review events.
          </p>
        </div>
        <ExportMenu
          filenamePrefix="audit-logs"
          title="Platform Audit Logs"
          rows={combined.map((r) => ({
            Timestamp: r.timestamp,
            Actor: r.actor,
            Action: r.action,
            Resource: r.resource,
            Result: r.result,
            Origin: r.source,
          }))}
        />
      </div>

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search actor, action or resource..."
          className="w-full sm:w-72"
        />
        <div className="w-full sm:w-44">
          <Select
            aria-label="Filter by result"
            value={resultFilter}
            onChange={(e) => {
              setResultFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { label: "All results", value: "" },
              { label: "Success", value: "success" },
              { label: "Reviewed", value: "reviewed" },
              { label: "Blocked", value: "blocked" },
            ]}
          />
        </div>
      </FilterPanel>

      <Card title="Audit Stream">
        <DataTable
          columns={columns}
          rows={paged}
          rowKey={(r) => r.id}
          loading={demoAuditQuery.isLoading}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={combined.length}
          onPageChange={setPage}
        />
      </Card>

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.action || "Audit Event"}
        subtitle={
          selected ? new Date(selected.timestamp).toLocaleString() : undefined
        }
      >
        {selected && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <StatusBadge status={selected.result} />
              <Badge variant={selected.source === "Backend DB" ? "teal" : "warning"}>
                {selected.source}
              </Badge>
            </div>
            <p>
              <strong>Actor:</strong> {selected.actor} ({selected.role})
            </p>
            <p>
              <strong>Resource:</strong> {selected.resource}
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <strong>Details:</strong>
              <p className="mt-1 break-words text-slate-600">
                {selected.details}
              </p>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
