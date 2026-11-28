import { Check } from "lucide-react";
import { Badge, Field, Input, LinkButton, PageHeader, SectionTitle, btn } from "@/components/ui";
import { miniLabel } from "@/components/workouts/bits";
import { db } from "@/lib/db";
import { EQUIPMENT } from "@/lib/seed";
import { deleteGym, saveGym, setDefaultGym } from "../actions";

export const metadata = { title: "Gym profiles" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function GymForm({ gym, id }: { gym?: { id: number; name: string; equipment: string[] }; id: string }) {
  return (
    <form id={id} action={saveGym} className="space-y-4">
      {gym && <input type="hidden" name="id" value={gym.id} />}
      <Field label="Name">
        <Input name="name" defaultValue={gym?.name} required placeholder="e.g. Home gym" />
      </Field>
      <fieldset>
        <legend className={miniLabel}>Equipment available</legend>
        <div className="flex flex-wrap gap-1.5">
          {EQUIPMENT.map((e) => (
            <label
              key={e}
              className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-raised pl-3 pr-4 text-[14px] font-medium text-muted transition hover:bg-hover has-[:checked]:bg-accent/16 has-[:checked]:text-accent-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
            >
              <input type="checkbox" name="equipment" value={e} defaultChecked={gym ? gym.equipment.includes(e) : e === "bodyweight"} className="peer sr-only" />
              <Check size={15} strokeWidth={2.8} aria-hidden className="hidden peer-checked:block" />
              <span className="pl-1.5 peer-checked:pl-0">{cap(e)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </form>
  );
}

export default async function GymsPage() {
  const gyms = await db.gymProfile.findMany({ orderBy: { id: "asc" } });
  return (
    <>
      <PageHeader
        eyebrow="Programs"
        title="Gym profiles"
        subtitle="Save each place you train. Programs only use exercises that gym has equipment for."
        actions={
          <LinkButton href="/programs" size="sm">
            Back to programs
          </LinkButton>
        }
      />
      <div className="space-y-3 sm:space-y-4">
        {gyms.map((g) => (
          <section key={g.id} className="card p-5">
            <h2 className="mb-4 flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em]">
              {g.name} {g.isDefault && <Badge tone="accent">Default</Badge>}
            </h2>
            <GymForm gym={g} id={`gym-${g.id}`} />
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <button form={`gym-${g.id}`} className={btn({ size: "sm" })}>
                Save
              </button>
              {!g.isDefault && (
                <form action={setDefaultGym}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className={btn({ variant: "ghost", size: "sm" })}>Make default</button>
                </form>
              )}
              {gyms.length > 1 && (
                <form action={deleteGym} className="ml-auto">
                  <input type="hidden" name="id" value={g.id} />
                  <button className={btn({ variant: "ghost", size: "sm" })}>Delete</button>
                </form>
              )}
            </div>
          </section>
        ))}
      </div>

      <SectionTitle>New gym</SectionTitle>
      <section className="card p-5">
        <GymForm id="gym-new" />
        <div className="mt-5">
          <button form="gym-new" className={btn({ variant: "primary" })}>
            Add gym
          </button>
        </div>
      </section>
    </>
  );
}
