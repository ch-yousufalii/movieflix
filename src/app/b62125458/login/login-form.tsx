"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const next = useSearchParams().get("next") ?? "";

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        Username
        <input
          name="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          autoComplete="username"
          required
          className="rounded-md border border-white/15 bg-white/5 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-md border border-white/15 bg-white/5 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="rounded-md bg-sky-500 px-4 py-2 font-medium text-black hover:bg-sky-400 disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
