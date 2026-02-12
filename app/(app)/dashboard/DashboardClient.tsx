"use client";

import { useEffect, useState, useCallback } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export type Bookmark = {
  id: string;
  title: string;
  url: string;
  created_at: string;
};

type Props = {
  initialUser: User;
};

export default function DashboardClient({ initialUser }: Props) {
  const [user] = useState<User>(initialUser);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchBookmarks = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from("bookmarks")
      .select("id, title, url, created_at")
      .order("created_at", { ascending: false });

    if (fetchError) {
      console.error("Fetch bookmarks error:", fetchError);
      setError("Failed to load bookmarks.");
    } else {
      setBookmarks(data || []);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let isMounted = true;

    const setupRealtime = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user?.id) {
        console.warn("[Realtime] No session, skipping subscription");
        if (isMounted) await fetchBookmarks();
        return;
      }

      if (isMounted) await fetchBookmarks();

      if (!isMounted) return;

      const userId = session.user.id;
      const opts = {
        schema: "public" as const,
        table: "bookmarks" as const,
        filter: `user_id=eq.${userId}` as const,
      };

      channel = supabase
        .channel("bookmarks", { config: { broadcast: { self: true } } })
        .on("postgres_changes", { ...opts, event: "INSERT" }, fetchBookmarks)
        .on("postgres_changes", { ...opts, event: "UPDATE" }, fetchBookmarks)
        .on("postgres_changes", { ...opts, event: "DELETE" }, fetchBookmarks)
        .subscribe((status) => {
          console.log("[Realtime] subscription status:", status);
          if (status === "CHANNEL_ERROR") {
            console.error("[Realtime] channel error");
          }
        });
    };

    setupRealtime();

    return () => {
      isMounted = false;
      if (channel) {
        supabase.removeChannel(channel);
        console.log("[Realtime] channel removed");
      }
    };
  }, [fetchBookmarks]);

  const handleRefresh = async () => {
    await fetchBookmarks();
  };

  const handleAddBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();

    setError(null);

    try {
      new URL(url);
    } catch {
      setError("Please enter a valid URL.");
      return;
    }

    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();

    if (!currentUser) {
      setError("You must be logged in to add bookmarks.");
      return;
    }

    setAdding(true);
    const { error: insertError } = await supabase.from("bookmarks").insert({
      user_id: currentUser.id,
      title: title.trim(),
      url: url.trim(),
    });

    if (insertError) {
      console.error(insertError);
      setError("Failed to add bookmark.");
      setAdding(false);
      return;
    }

    setTitle("");
    setUrl("");
    setAdding(false);
    await fetchBookmarks();
  };

  const handleDeleteBookmark = async (id: string) => {
    const supabase = getSupabaseBrowserClient();
    setError(null);
    setDeletingId(id);

    const { error } = await supabase.from("bookmarks").delete().eq("id", id);

    if (error) {
      console.error(error);
      setError("Failed to delete bookmark.");
      setDeletingId(null);
      return;
    }

    setDeletingId(null);
    await fetchBookmarks();
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    setError(null);

    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error(error);
      setError("Failed to sign out.");
      return;
    }

    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Smart Bookmark
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Save your favorite links and access them anywhere.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-300 sm:inline">
              {user.email}
            </span>
            <button
              onClick={handleSignOut}
              className="inline-flex items-center rounded-full border border-slate-700 px-4 py-1.5 text-sm font-medium text-slate-200 shadow-sm transition hover:bg-slate-800"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 space-y-6">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
              {error}
            </div>
          )}

          <section className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-lg shadow-slate-950/60 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
                Add bookmark
              </h2>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            <form
              onSubmit={handleAddBookmark}
              className="mt-4 space-y-3 sm:space-y-0 sm:flex sm:items-end sm:gap-3"
            >
              <div className="flex-1 space-y-2">
                <label className="block text-xs font-medium uppercase tracking-[0.2em] text-slate-400">
                  Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My favorite article"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 shadow-inner shadow-slate-950/40 outline-none ring-0 transition focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>
              <div className="flex-1 space-y-2">
                <label className="block text-xs font-medium uppercase tracking-[0.2em] text-slate-400">
                  URL
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 shadow-inner shadow-slate-950/40 outline-none ring-0 transition focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={adding}
                className="mt-3 inline-flex items-center justify-center rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm shadow-sky-500/40 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-0"
              >
                {adding ? "Saving..." : "Save"}
              </button>
            </form>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
                Your bookmarks
              </h2>
              <span className="text-xs text-slate-500">
                {bookmarks.length} saved
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center rounded-2xl border border-slate-800/80 bg-slate-900/40 px-4 py-8">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-500 border-t-transparent" />
              </div>
            ) : bookmarks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800/80 bg-slate-900/40 px-4 py-6 text-center text-sm text-slate-400">
                No bookmarks yet. Add your first one above.
              </div>
            ) : (
              <ul className="space-y-2">
                {bookmarks.map((bookmark) => (
                  <li
                    key={bookmark.id}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/60 px-4 py-3 text-sm shadow-sm shadow-slate-950/60"
                  >
                    <div className="min-w-0 flex-1">
                      <a
                        href={bookmark.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate font-medium text-slate-100 hover:text-sky-400"
                      >
                        {bookmark.title}
                      </a>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {bookmark.url}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteBookmark(bookmark.id)}
                      disabled={deletingId === bookmark.id}
                      className="shrink-0 rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 opacity-70 transition hover:border-red-500 hover:text-red-300 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {deletingId === bookmark.id ? "Deleting..." : "Delete"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>

        <footer className="mt-10 border-t border-slate-800/80 pt-4 text-xs text-slate-500">
          Bookmarks are stored securely in Supabase and are only visible to
          your account.
        </footer>
      </div>
    </div>
  );
}
