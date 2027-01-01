import { Download, Printer } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { Button } from "../ui/Button";
import { Dropdown } from "../ui/Dropdown";

interface ExportMenuProps {
  filenamePrefix: string;
  rows: Record<string, string | number | boolean | null | undefined>[];
  title: string;
}

export function ExportMenu({ filenamePrefix, rows, title }: ExportMenuProps) {
  const { addToast } = useAppStore();

  const exportCsv = () => {
    if (!rows.length) {
      addToast({ title: "No rows available to export", variant: "warning" });
      return;
    }
    const headers = Object.keys(rows[0]);
    const csvLines = [
      `# MEDNEXUS AI Demo Export - ${title} (Simulated/Demo Data)`,
      headers.join(","),
      ...rows.map((r) =>
        headers
          .map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob([csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filenamePrefix}-demo.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast({
      title: "Demo CSV exported",
      description: `${filenamePrefix}-demo.csv downloaded`,
      variant: "success",
    });
  };

  const printPreview = () => {
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      addToast({
        title: "Pop-up blocked",
        description: "Allow pop-ups to print demo report",
        variant: "warning",
      });
      return;
    }
    const headers = rows[0] ? Object.keys(rows[0]) : [];
    const tableRows = rows
      .slice(0, 30)
      .map(
        (r) =>
          `<tr>${headers.map((h) => `<td>${String(r[h] ?? "")}</td>`).join("")}</tr>`
      )
      .join("");
    win.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font-family:Inter,Arial,sans-serif;padding:32px;color:#172b4d}table{border-collapse:collapse;width:100%;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:12px}th{background:#f8fafc}.banner{background:#fffbeb;border:1px solid #fde68a;padding:10px;font-size:12px;margin-top:12px}</style></head><body><h1>MEDNEXUS AI — ${title}</h1><p>Generated: ${new Date().toLocaleString()}</p><div class="banner">Demo / Simulated Frontend Export — Not a clinically validated or certified report.</div><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${tableRows}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`);
    win.document.close();
  };

  return (
    <Dropdown
      trigger={
        <Button variant="secondary" size="sm">
          <Download className="h-3.5 w-3.5" />
          Export Demo
        </Button>
      }
    >
      <div className="space-y-1 p-1">
        <button
          type="button"
          onClick={exportCsv}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5 text-[#0d9488]" />
          Export CSV (Demo)
        </button>
        <button
          type="button"
          onClick={printPreview}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Printer className="h-3.5 w-3.5 text-[#0d9488]" />
          Print / Save PDF (Demo)
        </button>
      </div>
    </Dropdown>
  );
}
