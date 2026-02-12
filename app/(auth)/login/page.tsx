import { redirect } from "next/navigation";
import LoginButton from "./LoginButton";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

export default async function LoginPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold tracking-tight">
            Smart Bookmark
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Save your favorite links securely with Google login.
          </p>
        </header>

        <main className="flex-1">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-8 shadow-xl shadow-slate-950/70">
            <h2 className="text-lg font-semibold tracking-tight">
              Sign in to continue
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Authentication is powered by Supabase using Google OAuth only.
            </p>
            <div className="mt-6">
              <LoginButton />
            </div>
          </div>
        </main>

        <footer className="mt-8 text-xs text-slate-500">
          Your bookmarks are private and only visible to your account.
        </footer>
      </div>
    </div>
  );
}

