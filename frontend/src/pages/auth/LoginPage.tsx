import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { BrandLogo } from "../../components/common/BrandLogo";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { ROLE_HOME_ROUTE } from "../../config/navigation";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import { useAppStore } from "../../store/useAppStore";
import type { UserRole } from "../../types/api";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  remember_me: z.boolean().default(false),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEV_ACCOUNTS: { label: string; role: UserRole; email: string; pass: string }[] = [
  { label: "System Admin", role: "admin", email: "admin@mednexus.ai", pass: "Admin@123" },
  { label: "Hospital Admin", role: "hospital", email: "hospital@mednexus.ai", pass: "Hospital@123" },
  { label: "Doctor", role: "doctor", email: "doctor@mednexus.ai", pass: "Doctor@123" },
  { label: "Privacy Officer", role: "privacy", email: "privacy@mednexus.ai", pass: "Privacy@123" },
];

export function LoginPage() {
  const { login, enterDemoRole } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember_me: false },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values);
      addToast({
        title: `Welcome back, ${user.full_name}`,
        variant: "success",
      });
      navigate(ROLE_HOME_ROUTE[user.role] || "/overview", { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Unable to sign in"));
    }
  };

  const handleDemoPreview = (role: UserRole) => {
    const demoUser = enterDemoRole(role);
    addToast({
      title: `Demo Preview: ${demoUser.full_name}`,
      description: "Frontend demo mode active (not real backend authentication).",
      variant: "info",
    });
    navigate(ROLE_HOME_ROUTE[role], { replace: true });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <section className="hidden flex-col justify-between bg-[#10233f] p-12 text-white lg:col-span-5 lg:flex">
        <Link to="/">
          <BrandLogo dark />
        </Link>
        <div>
          <h2 className="text-3xl font-extrabold leading-tight">
            Zero-Trust Federated Healthcare Network
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-sky-100/80">
            Authenticated institutional access with role-scoped permissions,
            encrypted sessions, and full audit traceability.
          </p>
        </div>
        <p className="text-xs text-slate-400">
          MEDNEXUS AI • Simulated institutional environment • Backend RBAC enforced
        </p>
      </section>

      <main className="flex items-center justify-center bg-white p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <BrandLogo />
          </div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Sign in to MEDNEXUS AI
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter your institutional credentials to access your role workspace.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <Input
              label="Email address"
              type="email"
              placeholder="name@hospital.org"
              error={errors.email?.message}
              {...register("email")}
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold text-[#172b4d]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  className={`w-full rounded-lg border bg-white py-2 pr-10 pl-3 text-sm text-[#172b4d] outline-none transition focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20 ${
                    errors.password ? "border-red-400" : "border-slate-200"
                  }`}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 text-[#0d9488] focus:ring-[#0d9488]"
                  {...register("remember_me")}
                />
                Remember me
              </label>
              <Link
                to="/forgot-password"
                className="font-semibold text-[#0d9488] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full"
            >
              Sign In
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            Need an account?{" "}
            <Link
              to="/request-access"
              className="font-semibold text-[#0d9488] hover:underline"
            >
              Request Institutional Access
            </Link>
          </p>

          {import.meta.env.DEV && (
            <div className="mt-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Development Demo Credentials (Fill Form)
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {DEV_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setValue("email", acc.email);
                        setValue("password", acc.pass);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-xs transition hover:border-[#0d9488]"
                    >
                      <span className="block font-bold text-[#172b4d]">
                        {acc.label}
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {acc.email}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <p className="text-[11px] font-bold tracking-wider text-amber-700 uppercase">
                  Frontend Demo Role Switcher (Offline Preview Only)
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {DEV_ACCOUNTS.map((acc) => (
                    <Button
                      key={`demo-${acc.role}`}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDemoPreview(acc.role)}
                    >
                      Preview {acc.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
