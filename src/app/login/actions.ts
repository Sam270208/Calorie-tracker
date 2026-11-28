"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, authToken, safeEqual } from "@/lib/auth";

export async function login(_prev: string | null, formData: FormData): Promise<string | null> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return "APP_PASSWORD is not set on the server yet.";
  const given = String(formData.get("password") ?? "");
  if (!safeEqual(await authToken(given), await authToken(expected))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return "That password didn't match.";
  }
  (await cookies()).set(AUTH_COOKIE, await authToken(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  const next = String(formData.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/login");
}
