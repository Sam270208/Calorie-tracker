"use client";

import { useState, useTransition } from "react";
import { addPhoto } from "@/app/(app)/progress/actions";
import { Button, Field, Input } from "@/components/ui";

/** Downscale in the browser so photos stay small enough to live in the database. */
async function shrink(file: File, max = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function PhotoUpload({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Note, optional">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Front, morning" />
        </Field>
      </div>
      <input
        type="file"
        accept="image/*"
        aria-label="Choose photo"
        className="block w-full text-sm text-muted file:mr-3 file:rounded-xl file:border-0 file:bg-white/10 file:px-4 file:py-2.5 file:text-sm file:font-medium file:text-fg hover:file:bg-white/15"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          setError(null);
          if (!f) return setImage(null);
          try {
            setImage(await shrink(f));
          } catch {
            setError("That file could not be read as an image.");
          }
        }}
      />
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="Preview" className="max-h-64 rounded-xl border border-line" />
      )}
      {error && <p className="text-sm text-accent-soft">{error}</p>}
      <Button
        variant="primary"
        disabled={!image || pending}
        onClick={() =>
          start(async () => {
            try {
              await addPhoto({ date, image: image!, note });
              setImage(null);
              setNote("");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not save");
            }
          })
        }
      >
        {pending ? "Saving…" : "Save photo"}
      </Button>
    </div>
  );
}
