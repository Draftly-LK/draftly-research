// Review status of an assigned question: icon plus text, never colour alone (DESIGN_SYSTEM.md 8.1).
import { CircleCheck, CircleDashed, Pencil } from "lucide-react";
import type { RowStatus } from "@/lib/reviewer-data/queue";
import { StatusBadge } from "./status-badge";

export function RowStatusBadge({ status }: { status: RowStatus }) {
  if (status === "submitted")
    return (
      <StatusBadge icon={CircleCheck} tone="success">
        Submitted
      </StatusBadge>
    );
  if (status === "draft")
    return (
      <StatusBadge icon={Pencil} tone="info">
        Draft
      </StatusBadge>
    );
  return <StatusBadge icon={CircleDashed}>Not started</StatusBadge>;
}
