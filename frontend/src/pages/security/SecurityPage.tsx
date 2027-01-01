import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { DetailDrawer } from "../../components/common/DetailDrawer";
import { FilterPanel } from "../../components/common/FilterPanel";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmationDialog } from "../../components/ui/ConfirmationDialog";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAuth } from "../../hooks/useAuth";
import { securityService } from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";
import type { SecurityEvent, TrustRecord } from "../../types/domain";

export function SecurityPage() {
  const { user, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();

  const canReview = hasPermission("security.review");
  const [tab, setTab] = useState("aggregation");
  const [selectedRound, setSelectedRound] = useState(30);
  const [severityFilter, setSeverityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<SecurityEvent | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [quarantineTarget, setQuarantineTarget] = useState<{
    record: TrustRecord;
    quarantine: boolean;
  } | null>(null);
  const [quarantineReason, setQuarantineReason] = useState("");

  const groupsQuery = useQuery({
    queryKey: ["security", "groups", "run-001", selectedRound],
    queryFn: () => securityService.getAggregationGroups("run-001", selectedRound),
  });

  const trustQuery = useQuery({
    queryKey: ["security", "trust"],
    queryFn: securityService.listTrustRecords,
  });

  const eventsQuery = useQuery({
    queryKey: ["security", "events", severityFilter, statusFilter],
    queryFn: () =>
      securityService.listEvents({
        severity: severityFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  const postureQuery = useQuery({
    queryKey: ["security", "posture"],
    queryFn: securityService.getPosture,
  });

  const updateEventMutation = useMutation({
    mutationFn: ({
      id,
      status,
      note,
    }: {
      id: string;
      status: SecurityEvent["status"];
      note: string;
    }) =>
      securityService.updateEventStatus(
        id,
        status,
        note,
        user?.full_name || "Privacy Officer"
      ),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["security"] });
      setSelectedEvent(updated);
      addToast({ title: `Event marked ${updated.status}`, variant: "success" });
    },
  });

  const quarantineMutation = useMutation({
    mutationFn: ({
      hospitalId,
      quarantine,
      reason,
    }: {
      hospitalId: string;
      quarantine: boolean;
      reason: string;
    }) =>
      securityService.setQuarantineState(
        hospitalId,
        quarantine,
        reason,
        user?.full_name || "Privacy Officer"
      ),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["security"] });
      queryClient.invalidateQueries({ queryKey: ["module-hospitals"] });
      setQuarantineTarget(null);
      setQuarantineReason("");
      addToast({
        title: `${updated.hospitalCode} trust status: ${updated.status}`,
        variant: "info",
      });
    },
  });

  const groups = groupsQuery.data || [];
  const aggregatedCount = groups.filter((g) => g.status === "aggregated").length;

  const trustColumns: ColumnDef<TrustRecord>[] = [
    { key: "code", header: "Hospital", render: (t) => <strong>{t.hospitalCode}</strong> },
    { key: "name", header: "Institution", render: (t) => t.hospitalName },
    {
      key: "score",
      header: "Trust Score (Demo)",
      render: (t) => (
        <div className="flex items-center gap-2">
          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full ${
                t.score < 0.4 ? "bg-red-500" : t.score < 0.75 ? "bg-amber-500" : "bg-[#0d9488]"
              }`}
              style={{ width: `${Math.round(t.score * 100)}%` }}
            />
          </div>
          <span className="font-mono text-xs font-bold">{t.score.toFixed(2)}</span>
        </div>
      ),
    },
    { key: "flags", header: "Flags", render: (t) => t.flaggedRoundsCount },
    { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (t) =>
        canReview ? (
          <Button
            size="sm"
            variant={t.status === "quarantined" ? "primary" : "danger"}
            onClick={() => {
              setQuarantineReason(
                t.status === "quarantined"
                  ? "Cleared after human review of recent round updates."
                  : "Quarantined for suspicious group deviations."
              );
              setQuarantineTarget({
                record: t,
                quarantine: t.status !== "quarantined",
              });
            }}
          >
            {t.status === "quarantined" ? "Unquarantine" : "Quarantine"}
          </Button>
        ) : (
          <span className="text-xs text-slate-400">Read only</span>
        ),
    },
  ];

  const eventColumns: ColumnDef<SecurityEvent>[] = [
    { key: "type", header: "Event Type", render: (e) => <strong>{e.type}</strong> },
    { key: "severity", header: "Severity", render: (e) => <StatusBadge status={e.severity} /> },
    { key: "scope", header: "Affected Scope", render: (e) => e.affectedResource },
    { key: "round", header: "Round", render: (e) => `#${e.roundNumber}` },
    { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
    {
      key: "actions",
      header: "Inspect",
      render: (e) => (
        <Button
          size="sm"
          onClick={() => {
            setSelectedEvent(e);
            setReviewNote(e.reviewNote || "");
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Security, Secure Aggregation & Trust
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect conceptual group masking, reshuffled aggregation rounds,
            illustrative trust scores, and demo security events.
          </p>
        </div>
        <Badge variant="warning">Conceptual / Seeded Demo Data</Badge>
      </div>

      <Tabs
        tabs={[
          { id: "aggregation", label: "Secure Aggregation & Groups" },
          { id: "trust", label: "Trust Monitoring" },
          { id: "events", label: "Anomaly & Security Events" },
          { id: "posture", label: "Security Posture" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "aggregation" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard label="Active Reference Run" value="run-001" context="Proposed Median + Masking" />
            <StatCard
              label="Groups Aggregated"
              value={`${aggregatedCount} / ${groups.length}`}
              context={`Round ${selectedRound} (3 hospitals/group)`}
            />
            <StatCard
              label="Individual Updates Exposed"
              value="0"
              context="Server receives group totals only (conceptual)"
            />
            <StatCard
              label="Aggregation Status"
              value={aggregatedCount === groups.length ? "Aggregated" : "Incomplete Groups"}
              context="Incomplete groups skipped safely"
            />
          </div>

          <Card
            title="Conceptual Secure Group Aggregation Flow"
            subtitle="Cryptographic mask cancellation and Ed25519 verification are backend scope."
            headerRight={
              <div className="w-40">
                <Select
                  aria-label="Select round"
                  value={String(selectedRound)}
                  onChange={(e) => setSelectedRound(Number(e.target.value))}
                  options={[30, 29, 28, 27, 25].map((r) => ({
                    label: `Round ${r}`,
                    value: String(r),
                  }))}
                />
              </div>
            }
          >
            <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <strong>1. Local DP-SGD & Masking</strong>
                <p className="mt-1 text-slate-500">
                  Hospitals apply pairwise masks inside groups of 3
                </p>
              </div>
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <strong>2. Group Sum Only</strong>
                <p className="mt-1 text-slate-500">
                  Masks cancel; server sees only 5 group totals
                </p>
              </div>
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <strong>3. Coordinate-Wise Median</strong>
                <p className="mt-1 text-slate-500">
                  Resists up to 2 compromised groups out of 5
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#172b4d]">
                      {g.groupCode}
                    </h3>
                    <StatusBadge status={g.status} />
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-600">
                    Members: {g.hospitalCodes.join(", ")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Updates received: {g.receivedUpdateCount}/{g.expectedCount}
                  </p>
                  {g.note && (
                    <p className="mt-2 text-[11px] text-slate-500">{g.note}</p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "trust" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
            <strong>Illustrative Trust Score Scale (0.00–1.00):</strong> Computed
            via EMA <code>0.8 × old + 0.2 × (0 if flagged else 1)</code>. Scores
            below <code>0.40</code> trigger quarantine pending human review.
          </div>
          <Card title="Hospital Trust Monitoring (Demo Records)">
            <DataTable
              columns={trustColumns}
              rows={trustQuery.data || []}
              rowKey={(t) => t.hospitalId}
              loading={trustQuery.isLoading}
            />
          </Card>
        </div>
      )}

      {tab === "events" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Seeded Demo Events Notice:</strong> These records illustrate
            the review workflow; no live cryptographic attack detection is active
            in the frontend phase.
          </div>
          <FilterPanel>
            <div className="w-44">
              <Select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                options={[
                  { label: "All severities", value: "" },
                  { label: "High", value: "high" },
                  { label: "Medium", value: "medium" },
                  { label: "Low", value: "low" },
                ]}
              />
            </div>
            <div className="w-44">
              <Select
                aria-label="Filter by event status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { label: "All statuses", value: "" },
                  { label: "Open", value: "open" },
                  { label: "Under review", value: "under_review" },
                  { label: "Reviewed", value: "reviewed" },
                  { label: "Escalated", value: "escalated" },
                ]}
              />
            </div>
          </FilterPanel>
          <Card title="Security Event Stream">
            <DataTable
              columns={eventColumns}
              rows={eventsQuery.data || []}
              rowKey={(e) => e.id}
              loading={eventsQuery.isLoading}
            />
          </Card>
        </div>
      )}

      {tab === "posture" && (
        <div className="grid gap-4 md:grid-cols-2">
          {(postureQuery.data || []).map((item) => (
            <Card
              key={item.id}
              title={item.control}
              headerRight={<StatusBadge status={item.status} />}
            >
              <p className="text-xs text-slate-600">{item.summary}</p>
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                <strong>Backend Requirement:</strong> {item.backendRequirement}
              </p>
            </Card>
          ))}
        </div>
      )}

      <DetailDrawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.type || "Security Event"}
        subtitle={
          selectedEvent
            ? `${selectedEvent.affectedResource} • Round ${selectedEvent.roundNumber}`
            : undefined
        }
        footer={
          canReview && selectedEvent ? (
            <>
              <Button
                variant="secondary"
                loading={updateEventMutation.isPending}
                onClick={() =>
                  updateEventMutation.mutate({
                    id: selectedEvent.id,
                    status: "reviewed",
                    note: reviewNote,
                  })
                }
              >
                Mark Reviewed
              </Button>
              <Button
                variant="danger"
                loading={updateEventMutation.isPending}
                onClick={() =>
                  updateEventMutation.mutate({
                    id: selectedEvent.id,
                    status: "escalated",
                    note: reviewNote,
                  })
                }
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Escalate
              </Button>
            </>
          ) : undefined
        }
      >
        {selectedEvent && (
          <div className="space-y-4 text-xs">
            <div className="flex gap-2">
              <StatusBadge status={selectedEvent.severity} />
              <StatusBadge status={selectedEvent.status} />
              <Badge variant="warning">Seeded Demo Event</Badge>
            </div>
            <p className="text-sm text-slate-700">{selectedEvent.description}</p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <strong>Observed Signal:</strong> {selectedEvent.observedSignal}
            </div>
            {canReview && (
              <Input
                label="Review / Escalation Note"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Document investigation findings..."
              />
            )}
          </div>
        )}
      </DetailDrawer>

      <ConfirmationDialog
        open={Boolean(quarantineTarget)}
        onClose={() => setQuarantineTarget(null)}
        onConfirm={() => {
          if (quarantineTarget) {
            quarantineMutation.mutate({
              hospitalId: quarantineTarget.record.hospitalId,
              quarantine: quarantineTarget.quarantine,
              reason: quarantineReason || "Manual review decision",
            });
          }
        }}
        title={
          quarantineTarget?.quarantine
            ? "Quarantine Institution"
            : "Restore Institution from Quarantine"
        }
        description={`Confirm ${
          quarantineTarget?.quarantine ? "quarantine" : "unquarantine"
        } for ${quarantineTarget?.record.hospitalCode}? Reason: ${quarantineReason}`}
        confirmLabel={
          quarantineTarget?.quarantine ? "Confirm Quarantine" : "Restore Access"
        }
        variant={quarantineTarget?.quarantine ? "danger" : "primary"}
        loading={quarantineMutation.isPending}
      />
    </div>
  );
}
