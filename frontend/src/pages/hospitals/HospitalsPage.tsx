import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Eye, Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { ExportMenu } from "../../components/common/ExportMenu";
import { FilterPanel } from "../../components/common/FilterPanel";
import { Pagination } from "../../components/common/Pagination";
import { SearchBar } from "../../components/common/SearchBar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import { module1Service, type BackendHospital } from "../../services/module1.service";
import { hospitalModuleService } from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";

const hospitalSchema = z.object({
  id: z.string().optional(),
  hospital_code: z
    .string()
    .min(2, "Hospital code is required")
    .regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, dashes or underscores only"),
  hospital_name: z.string().min(2, "Hospital name is required"),
  location: z.string().min(2, "Location is required"),
  hospital_type: z.string().min(2, "Type is required"),
  group_code: z.string().optional(),
  status: z.enum(["online", "offline", "inactive"]),
});

type HospitalFormValues = z.infer<typeof hospitalSchema>;

interface UnifiedHospitalRow {
  id: string;
  code: string;
  name: string;
  location: string;
  type: string;
  group: string;
  status: "online" | "offline" | "inactive" | "pending" | "restricted" | "unknown";
  isSimulated: boolean;
  updatedAt: string;
}

export function HospitalsPage() {
  const { user, isDemoSession, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [regionFilter, setRegionFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const canManage = hasPermission("hospitals.manage");
  const scopedCode = user?.role === "hospital" ? user.hospital_code : null;

  const backendQuery = useQuery({
    queryKey: [
      "backend-hospitals",
      search,
      statusFilter,
      regionFilter,
      groupFilter,
      page,
    ],
    queryFn: () =>
      module1Service.listHospitals({
        search: search || undefined,
        status: statusFilter || undefined,
        region: regionFilter || undefined,
        group_code: groupFilter || undefined,
        page,
        page_size: 15,
      }),
    enabled: !isDemoSession,
  });

  const demoQuery = useQuery({
    queryKey: [
      "module-hospitals",
      search,
      statusFilter,
      regionFilter,
      groupFilter,
      scopedCode,
    ],
    queryFn: () =>
      hospitalModuleService.list({
        search: search || undefined,
        status: statusFilter || undefined,
        region: regionFilter || undefined,
        groupId: groupFilter || undefined,
        scopedHospitalCode: scopedCode,
      }),
    enabled: isDemoSession,
  });

  const rows: UnifiedHospitalRow[] = isDemoSession
    ? (demoQuery.data || []).map((h) => ({
        id: h.id,
        code: h.code,
        name: h.name,
        location: h.region,
        type: "Simulated Institution",
        group: h.groupId,
        status: h.status,
        isSimulated: h.isSimulated,
        updatedAt: h.lastActiveAt,
      }))
    : (backendQuery.data?.items || []).map((h: BackendHospital) => ({
        id: h.id,
        code: h.hospital_code,
        name: h.hospital_name,
        location: h.location,
        type: h.hospital_type,
        group: h.group_code || "—",
        status: h.status,
        isSimulated: h.is_simulated,
        updatedAt: h.updated_at,
      }));

  const totalCount = isDemoSession
    ? rows.length
    : backendQuery.data?.total ?? 0;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<HospitalFormValues>({
    resolver: zodResolver(hospitalSchema),
    defaultValues: {
      hospital_type: "Simulated General Hospital",
      status: "online",
      group_code: "G-01",
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (vals: HospitalFormValues) => {
      if (isDemoSession) {
        return hospitalModuleService.saveHospital(
          {
            id: vals.id,
            code: vals.hospital_code,
            name: vals.hospital_name,
            region: vals.location,
            status: vals.status === "inactive" ? "offline" : vals.status,
            adminName: user?.full_name || "Admin",
          },
          user?.full_name || "Admin"
        );
      }
      if (vals.id) {
        return module1Service.updateHospital(vals.id, {
          hospital_name: vals.hospital_name,
          location: vals.location,
          hospital_type: vals.hospital_type,
          status: vals.status,
        });
      }
      return module1Service.createHospital({
        hospital_code: vals.hospital_code,
        hospital_name: vals.hospital_name,
        location: vals.location,
        hospital_type: vals.hospital_type,
        group_code: vals.group_code || null,
        status: vals.status,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["backend-hospitals"] });
      queryClient.invalidateQueries({ queryKey: ["module-hospitals"] });
      setModalOpen(false);
      reset();
      addToast({ title: "Hospital record saved", variant: "success" });
    },
    onError: (err) => {
      addToast({
        title: "Unable to save hospital",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      nextStatus,
    }: {
      id: string;
      nextStatus: "online" | "offline";
    }) => module1Service.updateHospitalStatus(id, nextStatus),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["backend-hospitals"] });
      addToast({
        title: `${updated.hospital_code} set to ${updated.status}`,
        variant: "success",
      });
    },
    onError: (err) => {
      addToast({
        title: "Status update failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const openCreateModal = () => {
    reset({
      id: undefined,
      hospital_code: `H-${String(totalCount + 1).padStart(3, "0")}`,
      hospital_name: "",
      location: "",
      hospital_type: "Simulated General Hospital",
      group_code: "G-01",
      status: "online",
    });
    setModalOpen(true);
  };

  const openEditModal = (h: UnifiedHospitalRow) => {
    reset({
      id: h.id,
      hospital_code: h.code,
      hospital_name: h.name,
      location: h.location,
      hospital_type: h.type,
      group_code: h.group === "—" ? "" : h.group,
      status:
        h.status === "offline" || h.status === "inactive" ? h.status : "online",
    });
    setModalOpen(true);
  };

  const columns: ColumnDef<UnifiedHospitalRow>[] = [
    {
      key: "code",
      header: "Hospital ID",
      render: (h) => <span className="font-bold text-[#10233f]">{h.code}</span>,
    },
    {
      key: "name",
      header: "Institution",
      render: (h) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/hospitals/${h.id}`)}
            className="text-left font-semibold text-[#0d9488] hover:underline"
          >
            {h.name}
          </button>
          {h.isSimulated && <Badge variant="cyan">Simulated</Badge>}
        </div>
      ),
    },
    { key: "location", header: "Location", render: (h) => h.location },
    { key: "type", header: "Type", render: (h) => h.type },
    { key: "group", header: "Group", render: (h) => h.group },
    {
      key: "status",
      header: "Status",
      render: (h) => <StatusBadge status={h.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (h) => (
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => navigate(`/hospitals/${h.id}`)}>
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
          {!isDemoSession &&
            (isAdmin || (canManage && h.code === scopedCode)) && (
              <Button
                size="sm"
                loading={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    id: h.id,
                    nextStatus: h.status === "online" ? "offline" : "online",
                  })
                }
              >
                {h.status === "online" ? "Set Offline" : "Set Online"}
              </Button>
            )}
          {(isAdmin || (canManage && h.code === scopedCode)) && (
            <Button size="sm" onClick={() => openEditModal(h)}>
              <Edit2 className="h-3.5 w-3.5" />
              Edit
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
            Hospitals & Network Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isDemoSession
              ? "Previewing simulated hospital directory."
              : "Live PostgreSQL directory of simulated participating institutions (H-001 to H-015)."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            filenamePrefix="hospitals-network"
            title="Hospital Network Directory"
            rows={rows.map((h) => ({
              Code: h.code,
              Name: h.name,
              Location: h.location,
              Group: h.group,
              Status: h.status,
              Simulated: h.isSimulated,
            }))}
          />
          {isAdmin && (
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Hospital
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
        <strong>Simulated Institutions Notice:</strong> H-001 through H-015 are
        simulated healthcare nodes used for federated partitioning; online/offline
        status does not represent physical hospital connectivity.
      </div>

      {!scopedCode && (
        <FilterPanel>
          <SearchBar
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search ID, name or city..."
            className="w-full sm:w-64"
          />
          <div className="w-full sm:w-40">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { label: "All statuses", value: "" },
                { label: "Online", value: "online" },
                { label: "Offline", value: "offline" },
                { label: "Inactive", value: "inactive" },
              ]}
            />
          </div>
          <div className="w-full sm:w-40">
            <Select
              aria-label="Filter by group"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { label: "All groups", value: "" },
                ...["G-01", "G-02", "G-03", "G-04", "G-05"].map((g) => ({
                  label: g,
                  value: g,
                })),
              ]}
            />
          </div>
          {(search || statusFilter || regionFilter || groupFilter) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
                setRegionFilter("");
                setGroupFilter("");
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          )}
        </FilterPanel>
      )}

      <Card
        title="Participating Institutions"
        headerRight={<Badge variant="neutral">{totalCount} total</Badge>}
      >
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(h) => h.id}
          loading={isDemoSession ? demoQuery.isLoading : backendQuery.isLoading}
        />
        {!isDemoSession && (
          <Pagination
            page={page}
            pageSize={15}
            total={totalCount}
            onPageChange={setPage}
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register / Edit Simulated Hospital"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              onClick={handleSubmit((vals) => saveMutation.mutate(vals))}
            >
              Save Hospital
            </Button>
          </>
        }
      >
        <form className="space-y-4">
          <Input
            label="Hospital ID / Code"
            error={errors.hospital_code?.message}
            {...register("hospital_code")}
          />
          <Input
            label="Institution Name"
            error={errors.hospital_name?.message}
            {...register("hospital_name")}
          />
          <Input
            label="Location / City"
            error={errors.location?.message}
            {...register("location")}
          />
          <Input
            label="Hospital Type"
            error={errors.hospital_type?.message}
            {...register("hospital_type")}
          />
          <Select
            label="Initial Group"
            options={["G-01", "G-02", "G-03", "G-04", "G-05"].map((g) => ({
              label: g,
              value: g,
            }))}
            {...register("group_code")}
          />
          <Select
            label="Participation Status"
            options={[
              { label: "Online", value: "online" },
              { label: "Offline", value: "offline" },
              { label: "Inactive", value: "inactive" },
            ]}
            {...register("status")}
          />
        </form>
      </Modal>
    </div>
  );
}
