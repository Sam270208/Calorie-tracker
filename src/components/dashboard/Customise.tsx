"use client";

import { useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { saveHiddenCards } from "@/app/(app)/settings/actions";
import { Sheet } from "@/components/client";
import { Button, IconButton } from "@/components/ui";
import { DASH_CARDS } from "./cards";

export function Customise({ hidden }: { hidden: string[] }) {
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState(new Set(hidden));
  const [pending, start] = useTransition();
  return (
    <>
      <IconButton aria-label="Choose dashboard cards" title="Customise" onClick={() => setOpen(true)} className="-mr-2">
        <SlidersHorizontal size={19} aria-hidden />
      </IconButton>
      <Sheet open={open} onClose={() => setOpen(false)} title="Dashboard cards">
        <ul className="space-y-1">
          {DASH_CARDS.map((c) => (
            <li key={c.id}>
              <label className="flex h-12 cursor-pointer items-center gap-3 rounded-xl px-2 text-[15px] hover:bg-white/6">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={!off.has(c.id)}
                  onChange={(e) => {
                    const next = new Set(off);
                    if (e.target.checked) next.delete(c.id);
                    else next.add(c.id);
                    setOff(next);
                  }}
                />
                {c.label}
              </label>
            </li>
          ))}
        </ul>
        <Button
          variant="primary"
          size="lg" className="mt-5 w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await saveHiddenCards([...off]);
              setOpen(false);
            })
          }
        >
          {pending ? "Saving…" : "Done"}
        </Button>
      </Sheet>
    </>
  );
}
