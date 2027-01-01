import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stethoscope } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import {
  module2Service,
  type BackendClinicalPrediction,
} from "../../services/module2.service";
import { useAppStore } from "../../store/useAppStore";

const clinicalSchema = z.object({
  age: z.string().min(2),
  gender: z.enum(["Female", "Male", "Unknown/Invalid"]),
  race: z.string().min(1),
  admission_type_id: z.coerce.number().min(1).max(8),
  time_in_hospital: z.coerce.number().min(1).max(30),
  num_lab_procedures: z.coerce.number().min(0).max(200),
  num_procedures: z.coerce.number().min(0).max(20),
  num_medications: z.coerce.number().min(0).max(100),
  number_outpatient: z.coerce.number().min(0).max(60),
  number_emergency: z.coerce.number().min(0).max(60),
  number_inpatient: z.coerce.number().min(0).max(60),
  number_diagnoses: z.coerce.number().min(1).max(20),
  max_glu_serum: z.enum(["None", "Norm", ">200", ">300"]),
  A1Cresult: z.enum(["None", "Norm", ">7", ">8"]),
  insulin: z.enum(["No", "Steady", "Up", "Down"]),
  change: z.enum(["No", "Ch"]),
  diabetesMed: z.enum(["Yes", "No"]),
  threshold: z.coerce.number().min(0.05).max(0.95),
});

type ClinicalFormValues = z.infer<typeof clinicalSchema>;

const DEFAULTS: ClinicalFormValues = {
  age: "[60-70)",
  gender: "Female",
  race: "Caucasian",
  admission_type_id: 1,
  time_in_hospital: 4,
  num_lab_procedures: 42,
  num_procedures: 1,
  num_medications: 12,
  number_outpatient: 0,
  number_emergency: 1,
  number_inpatient: 2,
  number_diagnoses: 7,
  max_glu_serum: "Norm",
  A1Cresult: ">8",
  insulin: "Up",
  change: "Ch",
  diabetesMed: "Yes",
  threshold: 0.5,
};

export function ClinicalPage() {
  const { isDemoSession } = useAuth();
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();

  const [selectedModelId, setSelectedModelId] = useState("");
  const [latestPrediction, setLatestPrediction] =
    useState<BackendClinicalPrediction | null>(null);

  const modelsQuery = useQuery({
    queryKey: ["backend-models", "clinical"],
    queryFn: () => module2Service.listModels(),
    enabled: !isDemoSession,
  });

  const historyQuery = useQuery({
    queryKey: ["backend-clinical-predictions"],
    queryFn: () => module2Service.listPredictions(),
    enabled: !isDemoSession,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ClinicalFormValues>({
    resolver: zodResolver(clinicalSchema),
    defaultValues: DEFAULTS,
  });

  const predictMutation = useMutation({
    mutationFn: (vals: ClinicalFormValues) =>
      module2Service.predict({
        ...vals,
        model_id: selectedModelId || null,
      }),
    onSuccess: (res) => {
      setLatestPrediction(res);
      queryClient.invalidateQueries({ queryKey: ["backend-clinical-predictions"] });
      addToast({
        title: `Prediction computed (${res.risk_category} risk)`,
        variant: "success",
      });
    },
    onError: (err) => {
      addToast({
        title: "Clinical prediction failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  if (isDemoSession) {
    return (
      <Card title="Clinical Prediction (Requires Live Backend Session)">
        <p className="text-sm text-slate-600">
          Clinical inference uses real trained Logistic Regression / PyTorch MLP
          models and Module 1 preprocessing pipelines on the FastAPI backend. Sign
          in with backend credentials to run live inference.
        </p>
      </Card>
    );
  }

  const trainedModels = (modelsQuery.data?.items || []).filter(
    (m) => m.training_status === "trained"
  );
  const activeModel = trainedModels.find((m) => m.is_active) || trainedModels[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">
            Clinical Readmission Risk Assessment
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real model-backed 30-day diabetic readmission inference using the
            fitted Module 1 preprocessing pipeline and model explainability.
          </p>
        </div>
        <Link to="/models">
          <Button variant="secondary" size="sm">
            View Model Registry
          </Button>
        </Link>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
        <strong>Research Prototype Notice:</strong> Outputs are generated by a
        hackathon research model for 30-day readmission risk exploration. Not a
        clinically validated diagnostic system or medical advice.
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Clinical Input Schema (UCI Diabetes Features)"
            headerRight={
              <div className="w-64">
                <Select
                  aria-label="Select trained model"
                  value={selectedModelId || activeModel?.id || ""}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  options={
                    trainedModels.length > 0
                      ? trainedModels.map((m) => ({
                          label: `${m.model_name} v${m.model_version}${m.is_active ? " (Active)" : ""}`,
                          value: m.id,
                        }))
                      : [{ label: "No trained model available", value: "" }]
                  }
                />
              </div>
            }
          >
            <form
              onSubmit={handleSubmit((vals) => predictMutation.mutate(vals))}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  label="Age group"
                  options={[
                    "[30-40)",
                    "[40-50)",
                    "[50-60)",
                    "[60-70)",
                    "[70-80)",
                    "[80-90)",
                  ].map((a) => ({ label: a, value: a }))}
                  {...register("age")}
                />
                <Select
                  label="Gender"
                  options={[
                    { label: "Female", value: "Female" },
                    { label: "Male", value: "Male" },
                    { label: "Unknown/Invalid", value: "Unknown/Invalid" },
                  ]}
                  {...register("gender")}
                />
                <Select
                  label="Race"
                  options={["Caucasian", "AfricanAmerican", "Asian", "Hispanic"].map(
                    (r) => ({ label: r, value: r })
                  )}
                  {...register("race")}
                />
                <Input
                  label="Admission type ID (1–8)"
                  type="number"
                  error={errors.admission_type_id?.message}
                  {...register("admission_type_id")}
                />
                <Input
                  label="Time in hospital (days)"
                  type="number"
                  error={errors.time_in_hospital?.message}
                  {...register("time_in_hospital")}
                />
                <Input
                  label="Number of diagnoses"
                  type="number"
                  error={errors.number_diagnoses?.message}
                  {...register("number_diagnoses")}
                />
                <Input
                  label="Prior inpatient visits"
                  type="number"
                  error={errors.number_inpatient?.message}
                  {...register("number_inpatient")}
                />
                <Input
                  label="Prior emergency visits"
                  type="number"
                  error={errors.number_emergency?.message}
                  {...register("number_emergency")}
                />
                <Input
                  label="Prior outpatient visits"
                  type="number"
                  error={errors.number_outpatient?.message}
                  {...register("number_outpatient")}
                />
                <Input
                  label="Lab procedures"
                  type="number"
                  error={errors.num_lab_procedures?.message}
                  {...register("num_lab_procedures")}
                />
                <Input
                  label="Procedures"
                  type="number"
                  error={errors.num_procedures?.message}
                  {...register("num_procedures")}
                />
                <Input
                  label="Medications"
                  type="number"
                  error={errors.num_medications?.message}
                  {...register("num_medications")}
                />
                <Select
                  label="Max glucose serum"
                  options={["None", "Norm", ">200", ">300"].map((v) => ({
                    label: v,
                    value: v,
                  }))}
                  {...register("max_glu_serum")}
                />
                <Select
                  label="A1Cresult"
                  options={["None", "Norm", ">7", ">8"].map((v) => ({
                    label: v,
                    value: v,
                  }))}
                  {...register("A1Cresult")}
                />
                <Select
                  label="Insulin"
                  options={["No", "Steady", "Up", "Down"].map((v) => ({
                    label: v,
                    value: v,
                  }))}
                  {...register("insulin")}
                />
                <Select
                  label="Medication change"
                  options={[
                    { label: "No", value: "No" },
                    { label: "Changed (Ch)", value: "Ch" },
                  ]}
                  {...register("change")}
                />
                <Select
                  label="Diabetes medication"
                  options={[
                    { label: "Yes", value: "Yes" },
                    { label: "No", value: "No" },
                  ]}
                  {...register("diabetesMed")}
                />
                <Input
                  label="Decision threshold"
                  type="number"
                  step="0.05"
                  error={errors.threshold?.message}
                  {...register("threshold")}
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                loading={predictMutation.isPending}
                disabled={trainedModels.length === 0}
              >
                <Stethoscope className="h-4 w-4" />
                Run Real Model Prediction
              </Button>
            </form>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <Card title="Model Prediction & Explanation">
            {latestPrediction ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      Predicted Probability (
                      {latestPrediction.calibrated_probability !== null
                        ? "Platt-Calibrated"
                        : "Raw"}
                      )
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-[#172b4d]">
                      {(
                        (latestPrediction.calibrated_probability ??
                          latestPrediction.probability) * 100
                      ).toFixed(1)}
                      %
                    </p>
                  </div>
                  <StatusBadge
                    status={latestPrediction.risk_category}
                    label={`${latestPrediction.risk_category} risk`}
                  />
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <p>
                    <strong>Model:</strong> {latestPrediction.model_name} v
                    {latestPrediction.model_version}
                  </p>
                  <p>
                    <strong>Threshold:</strong> {latestPrediction.threshold} (Class:{" "}
                    {latestPrediction.predicted_class})
                  </p>
                  {latestPrediction.uncertainty.available ? (
                    <p>
                      <strong>Uncertainty ({latestPrediction.uncertainty.method}):</strong>{" "}
                      mean {(latestPrediction.uncertainty.mean_probability! * 100).toFixed(1)}% ±{" "}
                      {(latestPrediction.uncertainty.std_dev! * 100).toFixed(1)}% (
                      {latestPrediction.uncertainty.sample_count} MC samples)
                    </p>
                  ) : (
                    <p className="text-slate-500">
                      <strong>Uncertainty:</strong> {latestPrediction.uncertainty.reason}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#172b4d] uppercase">
                      Top 5 Contributing Features
                    </h4>
                    <Badge variant="cyan">{latestPrediction.explanation.method}</Badge>
                  </div>
                  <div className="space-y-1.5">
                    {latestPrediction.explanation.top_features.map((f) => (
                      <div
                        key={f.feature}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="truncate font-medium">
                          {f.feature}
                          {f.original_value !== null && f.original_value !== undefined
                            ? ` (${String(f.original_value)})`
                            : ""}
                        </span>
                        <strong
                          className={
                            f.direction === "increases_risk"
                              ? "text-red-600"
                              : "text-emerald-700"
                          }
                        >
                          {f.contribution >= 0 ? "+" : ""}
                          {f.contribution.toFixed(4)}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                title="No prediction submitted yet"
                description="Submit the clinical encounter form to run real inference with the active model."
              />
            )}
          </Card>

          <Card title="Recent Prediction History (De-Identified)">
            {(historyQuery.data?.items || []).length > 0 ? (
              <div className="divide-y divide-slate-100 text-xs">
                {(historyQuery.data?.items || []).slice(0, 6).map((p) => (
                  <div
                    key={p.prediction_id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-bold text-[#172b4d]">{p.model_name}</p>
                      <p className="text-slate-500">
                        {new Date(p.created_at).toLocaleString()}
                      </p>
                    </div>
                    <StatusBadge
                      status={p.risk_category}
                      label={`${((p.calibrated_probability ?? p.probability) * 100).toFixed(1)}%`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No saved predictions yet" />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
