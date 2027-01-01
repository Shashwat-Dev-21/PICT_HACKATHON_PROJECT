import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { ROLE_LABELS } from "../../config/navigation";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import { usersService } from "../../services/users.service";
import { useAppStore } from "../../store/useAppStore";

const profileSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters"),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),
    new_password: z.string().min(8, "New password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your new password"),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const { addToast } = useAppStore();
  const navigate = useNavigate();

  const [emailAlerts, setEmailAlerts] = useState(
    Boolean(user?.notification_preferences?.email_alerts ?? true)
  );
  const [securityAlerts, setSecurityAlerts] = useState(
    Boolean(user?.notification_preferences?.security_alerts ?? true)
  );

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user?.full_name || "" },
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  const updateMutation = useMutation({
    mutationFn: usersService.updateMe,
    onSuccess: async () => {
      await refreshUser();
      addToast({ title: "Settings updated", variant: "success" });
    },
    onError: (err) => {
      addToast({
        title: "Update failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#172b4d]">
          Profile & Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your account profile, security credentials, and alert preferences.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile & Organization">
          <form
            onSubmit={profileForm.handleSubmit((vals) =>
              updateMutation.mutate({
                full_name: vals.full_name,
                notification_preferences: {
                  email_alerts: emailAlerts,
                  security_alerts: securityAlerts,
                },
              })
            )}
            className="space-y-4"
          >
            <Input
              label="Full name"
              error={profileForm.formState.errors.full_name?.message}
              {...profileForm.register("full_name")}
            />
            <Input label="Email address" value={user.email} disabled />
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned Role</span>
                <Badge variant="teal">{ROLE_LABELS[user.role]}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Organization Scope</span>
                <span className="font-semibold text-[#172b4d]">
                  {user.hospital_name
                    ? `${user.hospital_code} — ${user.hospital_name}`
                    : "System-wide"}
                </span>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold text-[#172b4d]">
                Notification Preferences
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                />
                Training & platform status notifications
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={securityAlerts}
                  onChange={(e) => setSecurityAlerts(e.target.checked)}
                />
                Security & trust anomaly notifications
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={updateMutation.isPending}
            >
              Save Profile & Preferences
            </Button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="Change Password">
            <form
              onSubmit={passwordForm.handleSubmit((vals) =>
                updateMutation.mutate(
                  {
                    current_password: vals.current_password,
                    new_password: vals.new_password,
                  },
                  {
                    onSuccess: () => passwordForm.reset(),
                  }
                )
              )}
              className="space-y-4"
            >
              <Input
                label="Current password"
                type="password"
                error={passwordForm.formState.errors.current_password?.message}
                {...passwordForm.register("current_password")}
              />
              <Input
                label="New password"
                type="password"
                error={passwordForm.formState.errors.new_password?.message}
                {...passwordForm.register("new_password")}
              />
              <Input
                label="Confirm new password"
                type="password"
                error={passwordForm.formState.errors.confirm_password?.message}
                {...passwordForm.register("confirm_password")}
              />
              <Button
                type="submit"
                variant="secondary"
                loading={updateMutation.isPending}
              >
                Update Password
              </Button>
            </form>
          </Card>

          <Card title="Session Management">
            <p className="text-xs text-slate-600">
              Sign out from your current authenticated session and revoke the
              active refresh token.
            </p>
            <Button
              variant="danger"
              className="mt-4"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
            >
              Logout
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
