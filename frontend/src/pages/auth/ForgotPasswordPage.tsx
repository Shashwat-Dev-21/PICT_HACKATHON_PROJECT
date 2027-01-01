import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { BrandLogo } from "../../components/common/BrandLogo";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { getApiErrorMessage } from "../../services/apiClient";
import { authService } from "../../services/auth.service";

const forgotSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    setDevToken(null);
    try {
      const res = await authService.forgotPassword(values.email);
      setResultMessage(res.message);
      if (res.dev_reset_token) {
        setDevToken(res.dev_reset_token);
      }
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Failed to request password reset"));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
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

        <h1 className="text-xl font-extrabold text-[#172b4d]">
          Reset Password
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your account email to receive password-reset instructions.
        </p>

        {serverError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {serverError}
          </div>
        )}

        {resultMessage && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
            <p className="font-semibold">{resultMessage}</p>
            {devToken && (
              <div className="mt-2 rounded border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                <p className="font-bold">
                  Development-Only Email Simulation Token:
                </p>
                <code className="mt-1 block break-all font-mono text-[11px]">
                  {devToken}
                </code>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                  className="mt-2 inline-block font-bold text-[#0d9488] underline"
                >
                  Continue to Reset Password →
                </Link>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <Input
            label="Email address"
            type="email"
            placeholder="name@hospital.org"
            error={errors.email?.message}
            {...register("email")}
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
            className="w-full"
          >
            Send Reset Request
          </Button>
        </form>
      </div>
    </div>
  );
}
