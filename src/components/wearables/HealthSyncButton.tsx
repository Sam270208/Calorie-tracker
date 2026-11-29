"use client";

import { useRouter } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";
import { HeartPulse } from "lucide-react";
import { btn } from "@/components/ui";

// The Shortcut's name on the phone. Both versions offered on the Devices screen install under this name.
const SHORTCUT = "Sync to Ember";
const RUN_URL = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`;

const noop = () => () => {};
/** iPhone or iPad: the only place the Shortcut (and Apple Health) exists. iPadOS reports itself as a Mac with a touch screen. */
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/**
 * Runs the Apple Health Shortcut from inside Ember. A website cannot read
 * Health or start a Shortcut silently, so this hands over to the Shortcuts
 * app, which sends the data; when I come back, the screen reloads its numbers.
 */
export function useHealthSync() {
  const router = useRouter();
  const available = useSyncExternalStore(noop, isApplePhone, () => false);
  const run = useCallback(() => {
    const onReturn = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", onReturn);
      // Once straight away, and once more in case the Shortcut was still sending when I switched back.
      router.refresh();
      setTimeout(() => router.refresh(), 5000);
    };
    document.addEventListener("visibilitychange", onReturn);
    window.location.href = RUN_URL;
  }, [router]);
  return { available, run };
}

export function HealthSyncButton({
  variant = "primary",
  size = "md",
  className,
  quietElsewhere,
}: {
  variant?: "primary" | "soft" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Off an iPhone, render nothing instead of an explanation. */
  quietElsewhere?: boolean;
}) {
  const { available, run } = useHealthSync();
  if (!available) {
    return quietElsewhere ? null : <p className={`text-[13px] text-muted ${className ?? ""}`}>Open Ember on your iPhone to sync from Apple Health with one tap.</p>;
  }
  return (
    <button type="button" onClick={run} className={btn({ variant, size }, className)}>
      <HeartPulse size={size === "sm" ? 14 : 16} aria-hidden /> Sync from Health
    </button>
  );
}
