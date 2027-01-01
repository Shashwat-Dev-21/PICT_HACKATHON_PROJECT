import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, FolderOpen, Trash2 } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { DataTable, type ColumnDef } from "../../components/common/DataTable";
import { FilterPanel } from "../../components/common/FilterPanel";
import { SearchBar } from "../../components/common/SearchBar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmationDialog } from "../../components/ui/ConfirmationDialog";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import { getApiErrorMessage } from "../../services/apiClient";
import {
  module1Service,
  type BackendDataset,
} from "../../services/module1.service";
import { datasetService } from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";

function downloadSyntheticDevCsv(): void {
  const header =
    "encounter_id,patient_nbr,race,gender,age,weight,admission_type_id,discharge_disposition_id,time_in_hospital,num_lab_procedures,num_procedures,num_medications,number_outpatient,number_emergency,number_inpatient,number_diagnoses,max_glu_serum,A1Cresult,insulin,change,diabetesMed,readmitted";
  const rows: string[] = [header];
  const ages = ["[40-50)", "[50-60)", "[60-70)", "[70-80)"];
  const races = ["Caucasian", "AfricanAmerican", "Asian", "?"];
  const a1cs = ["None", "Norm", ">7", ">8"];
  for (let p = 1; p <= 180; p++) {
    const visits = (p % 3) + 1;
    for (let v = 0; v < visits; v++) {
      const enc = 10000 + p * 10 + v;
      const disp = p % 25 === 0 ? 11 : 1;
      const inp = p % 4;
      const em = p % 3;
      const a1c = a1cs[p % 4];
      const readmit = (inp >= 2 && a1c === ">8") || p % 8 === 0 ? "<30" : v % 2 === 0 ? ">30" : "NO";
      rows.push(
        [
          enc,
          50000 + p,
          races[p % 4],
          p % 2 === 0 ? "Female" : "Male",
          ages[p % 4],
          "?",
          1,
          disp,
          (p % 9) + 1,
          25 + (p % 40),
          p % 4,
          6 + (p % 15),
          p % 2,
          em,
          inp,
          4 + (p % 5),
          "None",
          a1c,
          p % 2 === 0 ? "Steady" : "Up",
          p % 2 === 0 ? "No" : "Ch",
          "Yes",
          readmit,
        ].join(",")
      );
    }
  }
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "synthetic_uci_diabetes_dev_fixture.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function DatasetsPage() {
  const { isDemoSession, hasPermission } = useAuth();
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState("UCI Diabetes 130-US Hospitals");
  const [sourceName, setSourceName] = useState("UCI ML Repository (1999–2008)");
  const [isSimulated, setIsSimulated] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<BackendDataset | null>(null);

  const canUpload = hasPermission("datasets.upload") || hasPermission("datasets.prepare");
  const canDelete = hasPermission("datasets.delete");

  const backendQuery = useQuery({
    queryKey: ["backend-datasets", search, statusFilter],
    queryFn: () =>
      module1Service.listDatasets({
        search: search || undefined,
        upload_status: statusFilter || undefined,
        page_size: 50,
      }),
    enabled: !isDemoSession,
  });

  const demoQuery = useQuery({
    queryKey: ["datasets", search, statusFilter],
    queryFn: () =>
      datasetService.list(search || undefined, statusFilter || undefined),
    enabled: isDemoSession,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error("Please select a CSV file");
      return module1Service.uploadDataset({
        file: selectedFile,
        dataset_name: datasetName,
        source: sourceName,
        dataset_version: "v1",
        is_simulated: isSimulated,
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["backend-datasets"] });
      setSelectedFile(null);
      addToast({
        title: `Uploaded ${created.dataset_name}`,
        description: `Status: ${created.upload_status} (${created.row_count.toLocaleString()} rows)`,
        variant: created.upload_status === "validated" ? "success" : "warning",
      });
      navigate(`/datasets/${created.id}`);
    },
    onError: (err) => {
      addToast({
        title: "Dataset upload failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => module1Service.archiveDataset(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["backend-datasets"] });
      setArchiveTarget(null);
      addToast({ title: res.message, variant: "info" });
    },
    onError: (err) => {
      addToast({
        title: "Archive failed",
        description: getApiErrorMessage(err),
        variant: "error",
      });
    },
  });

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file && file.name.toLowerCase().includes("synthetic")) {
      setIsSimulated(true);
      setDatasetName("Synthetic UCI Diabetes Dev Fixture");
      setSourceName("Synthetic Development Fixture (Not Original UCI)");
    }
  };

  const backendColumns: ColumnDef<BackendDataset>[] = [
    {
      key: "name",
      header: "Dataset",
      render: (d) => (
        <div>
          <button
            type="button"
            onClick={() => navigate(`/datasets/${d.id}`)}
            className="font-bold text-[#0d9488] hover:underline"
          >
            {d.dataset_name}
          </button>
          <p className="text-xs text-slate-500">
            {d.source} • {d.filename}
          </p>
        </div>
      ),
    },
    {
      key: "rows",
      header: "Rows × Cols",
      render: (d) => `${d.row_count.toLocaleString()} × ${d.column_count}`,
    },
    {
      key: "storage",
      header: "Storage",
      render: (d) => <Badge variant="cyan">{d.storage_backend}</Badge>,
    },
    {
      key: "status",
      header: "Validation",
      render: (d) => <StatusBadge status={d.upload_status} />,
    },
    {
      key: "checksum",
      header: "SHA-256",
      render: (d) => (
        <code className="text-[11px] text-slate-500">
          {d.checksum.slice(0, 12)}…
        </code>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (d) => (
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => navigate(`/datasets/${d.id}`)}>
            <FolderOpen className="h-3.5 w-3.5" />
            Open & Process
          </Button>
          {canDelete && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => setArchiveTarget(d)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Archive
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
            Dataset Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload UCI Diabetes 130-US Hospitals CSVs, validate schema &
            checksums, and run backend Pandas/Scikit-learn preprocessing.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={downloadSyntheticDevCsv}>
          <Download className="h-3.5 w-3.5" />
          Download Synthetic Test CSV
        </Button>
      </div>

      {!isDemoSession && canUpload && (
        <Card
          title="Upload CSV Dataset"
          subtitle="Files are validated, SHA-256 checksummed, and persisted via backend StorageService (Supabase Storage or local fallback)."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Dataset name"
              value={datasetName}
              onChange={(e) => setDatasetName(e.target.value)}
            />
            <Input
              label="Source"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
            />
            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={isSimulated}
                  onChange={(e) => setIsSimulated(e.target.checked)}
                />
                Mark as synthetic dev fixture
              </label>
            </div>
            <div className="flex flex-col justify-end">
              <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#172b4d] hover:bg-slate-50">
                <FileUp className="h-4 w-4 text-[#0d9488]" />
                {selectedFile ? selectedFile.name : "Choose .csv file"}
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {selectedFile && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-[#f0fdfa] px-4 py-3 text-xs">
              <span>
                Ready to upload <strong>{selectedFile.name}</strong> (
                {(selectedFile.size / 1024).toFixed(1)} KB)
              </span>
              <Button
                size="sm"
                variant="primary"
                loading={uploadMutation.isPending}
                onClick={() => uploadMutation.mutate()}
              >
                Upload & Validate CSV
              </Button>
            </div>
          )}
        </Card>
      )}

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search datasets..."
          className="w-full sm:w-72"
        />
        <div className="w-full sm:w-48">
          <Select
            aria-label="Filter by upload status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { label: "All statuses", value: "" },
              { label: "Validated", value: "validated" },
              { label: "Validation failed", value: "validation_failed" },
            ]}
          />
        </div>
      </FilterPanel>

      <Card title="Uploaded Datasets">
        {isDemoSession ? (
          <DataTable
            columns={[
              {
                key: "name",
                header: "Dataset (Demo)",
                render: (d) => (
                  <button
                    type="button"
                    onClick={() => navigate(`/datasets/${d.id}`)}
                    className="font-bold text-[#0d9488] hover:underline"
                  >
                    {d.name}
                  </button>
                ),
              },
              { key: "status", header: "Status", render: (d) => <StatusBadge status={d.status} /> },
              {
                key: "open",
                header: "Actions",
                render: (d) => (
                  <Button size="sm" onClick={() => navigate(`/datasets/${d.id}`)}>
                    Open
                  </Button>
                ),
              },
            ]}
            rows={demoQuery.data || []}
            rowKey={(d) => d.id}
            loading={demoQuery.isLoading}
          />
        ) : (
          <DataTable
            columns={backendColumns}
            rows={backendQuery.data?.items || []}
            rowKey={(d) => d.id}
            loading={backendQuery.isLoading}
            emptyTitle="No CSV datasets uploaded yet"
            emptyDescription="Upload diabetic_data.csv (or download the Synthetic Test CSV above) to begin validation and partitioning."
          />
        )}
      </Card>

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) archiveMutation.mutate(archiveTarget.id);
        }}
        title="Archive Dataset"
        description={`Archive "${archiveTarget?.dataset_name}"? Existing versions and lineage metadata are preserved safely.`}
        confirmLabel="Archive Dataset"
        variant="danger"
        loading={archiveMutation.isPending}
      />
    </div>
  );
}
