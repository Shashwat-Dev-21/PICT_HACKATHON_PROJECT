import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { SkeletonLoader } from "../ui/SkeletonLoader";

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  height?: number;
  loading?: boolean;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  children: ReactNode;
}

export function ChartContainer({
  title,
  subtitle,
  height = 240,
  loading = false,
  isEmpty = false,
  emptyTitle = "No chart data available yet",
  emptyDescription = "Data will appear once real backend metrics are recorded.",
  children,
}: ChartContainerProps) {
  return (
    <Card title={title} subtitle={subtitle}>
      {loading ? (
        <SkeletonLoader rows={5} />
      ) : isEmpty ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
