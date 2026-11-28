import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Unlock" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="glass w-full max-w-sm rounded-3xl p-7">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="text-xl font-semibold">Ember</h1>
            <p className="text-sm text-muted">Nutrition and training, in one place.</p>
          </div>
        </div>
        <LoginForm next={next ?? "/"} />
      </div>
    </main>
  );
}
