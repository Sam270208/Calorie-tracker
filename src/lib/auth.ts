// Single-password gate. The cookie holds a hash derived from APP_PASSWORD,
// so changing the password signs every device out.
export const AUTH_COOKIE = "ember_auth";

export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode("ember-fitness:v1:" + password);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
