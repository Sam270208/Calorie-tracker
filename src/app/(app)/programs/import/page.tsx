import { PageHeader } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { ImportPlan } from "./ImportPlan";

export const metadata = { title: "Import my plan" };
export const maxDuration = 120;

export default function ImportProgramPage() {
  return (
    <>
      <PageHeader
        eyebrow="Programs"
        title="Start from my current plan"
        subtitle="Add screenshots of the routine you follow now. It is copied across as it is, and the coach then adjusts it gradually."
      />
      <ImportPlan enabled={hasAI()} />
    </>
  );
}
