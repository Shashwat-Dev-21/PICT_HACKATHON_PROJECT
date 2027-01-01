import { Layers } from "lucide-react";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";

interface PendingModuleViewProps {
  moduleNumber: number;
  title: string;
  description: string;
  plannedCapabilities: string[];
  branchName: string;
}

export function PendingModuleView({
  moduleNumber,
  title,
  description,
  plannedCapabilities,
  branchName,
}: PendingModuleViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172b4d]">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <Badge variant="warning">Pending Module {moduleNumber}</Badge>
      </div>

      <Card
        title="Phase 0 Foundation Ready — Awaiting Module Integration"
        subtitle={`Target feature branch: ${branchName}`}
      >
        <EmptyState
          icon={<Layers className="h-5 w-5 text-[#0d9488]" />}
          title={`Module ${moduleNumber} is not yet integrated`}
          description="Per Phase 0 standards, no synthetic or mock ML/FL metrics are fabricated before the backend module is wired."
        />
        <div className="mt-5">
          <h4 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Planned Capabilities for Module {moduleNumber}
          </h4>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {plannedCapabilities.map((item) => (
              <li
                key={item}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#172b4d]"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
