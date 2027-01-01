import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { SearchBar } from "../../components/common/SearchBar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmationDialog } from "../../components/ui/ConfirmationDialog";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { StatusIndicator } from "../../components/ui/StatusIndicator";
import { Tabs } from "../../components/ui/Tabs";
import { ROLE_LABELS } from "../../config/navigation";
import { getApiErrorMessage } from "../../services/apiClient";
import { hospitalsService } from "../../services/hospitals.service";
import { usersService } from "../../services/users.service";
import { useAppStore } from "../../store/useAppStore";
import type { AccessRequestItem, UserItem, UserRole } from "../../types/api";

const createUserSchema = z.object({
  full_name: z.string().min(2, "Name required"),
  email: z.string().email("Valid email required"),
  password: z.string().min(8, "Min 8 characters"),
  role: z.enum(["admin", "hospital", "doctor", "privacy"]),
  hospital_id: z.string().optional(),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

export function UsersAndRequestsPage() {
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("requests");
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    req: AccessRequestItem;
    decision: "approved" | "rejected";
  } | null>(null);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("");

  const requestsQuery = useQuery({
    queryKey: ["access-requests"],
    queryFn: () => usersService.listAccessRequests({ page_size: 50 }),
  });

  const usersQuery = useQuery({
    queryKey: ["users", search],
    queryFn: () =>
      usersService.listUsers({
        search: search || undefined,
        page_size: 50,
      }),
  });

  const hospitalsQuery = useQuery({
    queryKey: ["hospitals", "all"],
    queryFn: () => hospitalsService.list({ page_size: 50 }),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      hospital_id,
    }: {
      id: string;
      decision: "approved" | "rejected";
      hospital_id?: string | null;
    }) => usersService.reviewAccessRequest(id, { decision, hospital_id }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["access-requests"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setReviewTarget(null);
      addToast({
        title: `Request ${updated.status} for ${updated.email}`,
        variant: updated.status === "approved" ? "success" : "info",
      });
    },
    onError: (err) => {
      addToast({
        title: "Review failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({
      userId,
      status,
    }: {
      userId: string;
      status: "active" | "inactive";
    }) => usersService.updateUserStatus(userId, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      addToast({
        title: `${updated.full_name} is now ${updated.status}`,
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

  const createUserMutation = useMutation({
    mutationFn: (vals: CreateUserValues) =>
      usersService.createUser({
        ...vals,
        hospital_id: vals.hospital_id ? vals.hospital_id : null,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setInviteOpen(false);
      reset();
      addToast({ title: `User ${created.email} created`, variant: "success" });
    },
    onError: (err) => {
      addToast({
        title: "Failed to create user",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { role: "doctor", hospital_id: "" },
  });

  const requestColumns: ColumnDef<AccessRequestItem>[] = [
    { key: "name", header: "Applicant", render: (r) => r.full_name },
    { key: "email", header: "Email", render: (r) => r.email },
    { key: "org", header: "Organization", render: (r) => r.organization },
    {
      key: "role",
      header: "Requested Role",
      render: (r) => (
        <Badge variant="cyan">
          {ROLE_LABELS[r.requested_role as UserRole] || r.requested_role}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusIndicator status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) =>
        r.status === "pending" ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setSelectedHospitalId(hospitalsQuery.data?.items[0]?.id || "");
                setReviewTarget({ req: r, decision: "approved" });
              }}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => setReviewTarget({ req: r, decision: "rejected" })}
            >
              Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Reviewed</span>
        ),
    },
  ];

  const userColumns: ColumnDef<UserItem>[] = [
    { key: "name", header: "Name", render: (u) => u.full_name },
    { key: "email", header: "Email", render: (u) => u.email },
    {
      key: "role",
      header: "Role",
      render: (u) => <Badge variant="teal">{ROLE_LABELS[u.role]}</Badge>,
    },
    {
      key: "hospital",
      header: "Hospital Scope",
      render: (u) => u.hospital_code || "System-wide",
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <StatusIndicator status={u.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (u) => (
        <Button
          size="sm"
          loading={toggleStatusMutation.isPending}
          onClick={() =>
            toggleStatusMutation.mutate({
              userId: u.id,
              status: u.status === "active" ? "inactive" : "active",
            })
          }
        >
          {u.status === "active" ? "Deactivate" : "Activate"}
        </Button>
      ),
    },
  ];

  const hospitalOptions = [
    { label: "None (System-wide)", value: "" },
    ...(hospitalsQuery.data?.items || []).map((h) => ({
      label: `${h.hospital_code} — ${h.hospital_name}`,
      value: h.id,
    })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Users & Access Requests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Approve institutional access requests and manage RBAC accounts.
          </p>
        </div>
        <Button variant="primary" onClick={() => setInviteOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Provision User
        </Button>
      </div>

      <Tabs
        tabs={[
          { id: "requests", label: "Access Requests" },
          { id: "users", label: "Active & Managed Users" },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {tab === "requests" ? (
        <Card title="Institutional Access Requests">
          <DataTable
            columns={requestColumns}
            rows={requestsQuery.data?.items || []}
            rowKey={(r) => r.id}
            loading={requestsQuery.isLoading}
            emptyTitle="No access requests submitted"
          />
        </Card>
      ) : (
        <Card
          title="Managed Users"
          headerRight={
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search users..."
              className="w-56"
            />
          }
        >
          <DataTable
            columns={userColumns}
            rows={usersQuery.data?.items || []}
            rowKey={(u) => u.id}
            loading={usersQuery.isLoading}
          />
        </Card>
      )}

      {reviewTarget?.decision === "approved" && (
        <Modal
          open
          onClose={() => setReviewTarget(null)}
          title="Approve Access Request"
          footer={
            <>
              <Button variant="secondary" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={reviewMutation.isPending}
                onClick={() =>
                  reviewMutation.mutate({
                    id: reviewTarget.req.id,
                    decision: "approved",
                    hospital_id: selectedHospitalId || null,
                  })
                }
              >
                Approve & Activate
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Approve <strong>{reviewTarget.req.full_name}</strong> (
              {reviewTarget.req.email}) as{" "}
              <strong>{reviewTarget.req.requested_role}</strong>.
            </p>
            <Select
              label="Assign hospital scope (optional for admin/privacy)"
              value={selectedHospitalId}
              onChange={(e) => setSelectedHospitalId(e.target.value)}
              options={hospitalOptions}
            />
          </div>
        </Modal>
      )}

      {reviewTarget?.decision === "rejected" && (
        <ConfirmationDialog
          open
          onClose={() => setReviewTarget(null)}
          onConfirm={() =>
            reviewMutation.mutate({
              id: reviewTarget.req.id,
              decision: "rejected",
            })
          }
          title="Reject Access Request"
          description={`Reject access request from ${reviewTarget.req.email}?`}
          confirmLabel="Reject"
          variant="danger"
          loading={reviewMutation.isPending}
        />
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Provision New User"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createUserMutation.isPending}
              onClick={handleSubmit((vals) => createUserMutation.mutate(vals))}
            >
              Create Account
            </Button>
          </>
        }
      >
        <form className="space-y-4">
          <Input
            label="Full name"
            error={errors.full_name?.message}
            {...register("full_name")}
          />
          <Input
            label="Email"
            type="email"
            error={errors.email?.message}
            {...register("email")}
          />
          <Input
            label="Temporary password"
            type="password"
            error={errors.password?.message}
            {...register("password")}
          />
          <Select
            label="Role"
            options={[
              { label: "Doctor / Clinical User", value: "doctor" },
              { label: "Hospital Administrator", value: "hospital" },
              { label: "Privacy / Security Officer", value: "privacy" },
              { label: "System Administrator", value: "admin" },
            ]}
            {...register("role")}
          />
          <Select
            label="Hospital assignment"
            options={hospitalOptions}
            {...register("hospital_id")}
          />
        </form>
      </Modal>
    </div>
  );
}
