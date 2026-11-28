import { LinkButton, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { MUSCLES, getSettings } from "@/lib/seed";
import { GeneratorForm } from "./GeneratorForm";

export const metadata = { title: "Smart Generation" };

export default async function NewProgramPage() {
  const settings = await getSettings();
  const gyms = await db.gymProfile.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, isDefault: true } });
  return (
    <>
      <PageHeader title="Smart Generation" subtitle="Answer five quick questions. You can edit everything afterwards." actions={<LinkButton href="/programs">Cancel</LinkButton>} />
      <GeneratorForm gyms={gyms} muscles={MUSCLES} defaultDeload={settings.deloadEveryWeeks} />
    </>
  );
}
