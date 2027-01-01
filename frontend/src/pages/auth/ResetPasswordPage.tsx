import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { BrandLogo } from "../../components/common/BrandLogo";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { getApiErrorMessage } from "../../services/apiClient";
import { authService } from "../../services/auth.service";
import { useAppStore } from "../../store/useAppStore";

const resetSchema = z
  .object({
    token: z.string().min(16, "Valid reset token is required"),
    new_password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your new password"),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: searchParams.get("token") || "" },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      const res = await authService.resetPassword(values);
      addToast({ title: res.message, variant: "success" });
      navigate("/login", { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Failed to reset password"));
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
          Set New Password
        </h1>

        {serverError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <Input
            label="Reset token"
            placeholder="Paste reset token"
            error={errors.token?.message}
            {...register("token")}
          />
          <Input
            label="New password"
            type="password"
            error={errors.new_password?.message}
            {...register("new_password")}
          />
          <Input
            label="Confirm new password"
            type="password"
            error={errors.confirm_password?.message}
            {...register("confirm_password")}
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
            className="w-full"
          >
            Reset Password
          </Button>
        </form>
      </div>
    </div>
  );
}
