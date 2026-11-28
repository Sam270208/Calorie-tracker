import { Submit } from "@/components/client";
import { Badge, Card, Field, Input, LinkButton, PageHeader, btn } from "@/components/ui";
import { db } from "@/lib/db";
import { EQUIPMENT } from "@/lib/seed";
import { deleteGym, saveGym, setDefaultGym } from "../actions";

export const metadata = { title: "Gym profiles" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function GymForm({ gym }: { gym?: { id: number; name: string; equipment: string[] } }) {
  return (
    <form action={saveGym} className="space-y-3">
      {gym && <input type="hidden" name="id" value={gym.id} />}
      <Field label="Name">
        <Input name="name" defaultValue={gym?.name} required placeholder="e.g. Home gym" />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-muted">Equipment available</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EQUIPMENT.map((e) => (
            <label key={e} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-white/6">
              <input type="checkbox" name="equipment" value={e} defaultChecked={gym ? gym.equipment.includes(e) : e === "bodyweight"} className="h-5 w-5 accent-amber-400" />
              {cap(e)}
            </label>
          ))}
        </div>
      </fieldset>
      <Submit>{gym ? "Save gym" : "Add gym"}</Submit>
    </form>
  );
}

export default async function GymsPage() {
  const gyms = await db.gymProfile.findMany({ orderBy: { id: "asc" } });
  return (
    <>
      <PageHeader
        title="Gym profiles"
        subtitle="Save each place you train. Programs and workouts only use exercises that gym has equipment for."
        actions={<LinkButton href="/programs">Back to programs</LinkButton>}
      />
      <div className="space-y-3">
        {gyms.map((g) => (
          <Card
            key={g.id}
            title={
              <span className="flex items-center gap-2 text-base text-fg">
                {g.name} {g.isDefault && <Badge tone="accent">Default</Badge>}
              </span>
            }
          >
            <GymForm gym={g} />
            <div className="mt-3 flex gap-2">
              {!g.isDefault && (
                <form action={setDefaultGym}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className={btn({ size: "sm" })}>Make default</button>
                </form>
              )}
              {gyms.length > 1 && (
                <form action={deleteGym}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className={btn({ variant: "ghost", size: "sm" })}>Delete</button>
                </form>
              )}
            </div>
          </Card>
        ))}
        <Card title="New gym">
          <GymForm />
        </Card>
      </div>
    </>
  );
}
