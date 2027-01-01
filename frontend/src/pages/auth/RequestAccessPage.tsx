import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { BrandLogo } from "../../components/common/BrandLogo";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { getApiErrorMessage } from "../../services/apiClient";
import { authService } from "../../services/auth.service";

const requestSchema = z
  .object({
    full_name: z.string().min(2, "Full name must be at least 2 characters"),
    email: z.string().email("Enter a valid institutional email"),
    organization: z.string().min(2, "Organization / Hospital is required"),
    requested_role: z.enum(["hospital", "doctor", "privacy", "admin"]),
    reason: z
      .string()
      .min(10, "Please provide at least 10 characters explaining your access need"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type RequestFormValues = z.infer<typeof requestSchema>;

export function RequestAccessPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RequestFormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { requested_role: "doctor" },
  });

  const onSubmit = async (values: RequestFormValues) => {
    setServerError(null);
    try {
      const created = await authService.requestAccess(values);
      setSubmittedEmail(created.email);
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Failed to submit access request"));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <Link
            to="/login"
            className="text-xs font-semibold text-[#0d9488] hover:underline"
          >
            Back to Sign In
          </Link>
        </div>

        {submittedEmail ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-4 text-xl font-extrabold text-[#172b4d]">
              Access Request Submitted
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your request for <strong>{submittedEmail}</strong> is now{" "}
              <span className="font-semibold text-amber-700">pending</span>{" "}
              administrator review. You will be able to sign in once approved.
            </p>
            <Link to="/login" className="mt-6 inline-block">
              <Button variant="primary">Return to Login</Button>
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold text-[#172b4d]">
              Request Institutional Access
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Unrestricted signup is disabled. All requests require System
              Administrator approval.
            </p>

            {serverError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  placeholder="Dr. Ananya Verma"
                  error={errors.full_name?.message}
                  {...register("full_name")}
                />
                <Input
                  label="Institutional email"
                  type="email"
                  placeholder="ananya@hospital.org"
                  error={errors.email?.message}
                  {...register("email")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Organization / Hospital"
                  placeholder="Apollo City Medical Centre"
                  error={errors.organization?.message}
                  {...register("organization")}
                />
                <Select
                  label="Requested role"
                  error={errors.requested_role?.message}
                  options={[
                    { label: "Doctor / Clinical User", value: "doctor" },
                    { label: "Hospital Administrator", value: "hospital" },
                    { label: "Privacy / Security Officer", value: "privacy" },
                    { label: "System Administrator", value: "admin" },
                  ]}
                  {...register("requested_role")}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reason"
                  className="text-xs font-semibold text-[#172b4d]"
                >
                  Reason for access
                </label>
                <textarea
                  id="reason"
                  rows={3}
                  placeholder="Describe your institutional role and intended workflow..."
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#172b4d] outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20 ${
                    errors.reason ? "border-red-400" : "border-slate-200"
                  }`}
                  {...register("reason")}
                />
                {errors.reason && (
                  <p className="text-xs text-red-600">{errors.reason.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Password"
                  type="password"
                  placeholder="Min 8 characters"
                  error={errors.password?.message}
                  {...register("password")}
                />
                <Input
                  label="Confirm password"
                  type="password"
                  placeholder="Repeat password"
                  error={errors.confirm_password?.message}
                  {...register("confirm_password")}
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isSubmitting}
                className="w-full"
              >
                Submit Access Request
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
