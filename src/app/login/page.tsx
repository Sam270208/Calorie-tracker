import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Unlock" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-[340px] text-center">
        <div className="mx-auto w-fit">
          <Logo size={64} />
        </div>
        <h1 className="mt-6 text-[34px] font-bold leading-none tracking-[-0.03em]">Ember</h1>
        <p className="mt-2 text-[15px] text-muted">Nutrition and training, in one place.</p>
        <LoginForm next={next ?? "/"} />
      </div>
    </main>
  );
}
