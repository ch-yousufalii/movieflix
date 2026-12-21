import { onTeamHost, signIn, signOut } from "@/_lib/admin-auth";

// A plain form post and redirect: a Server Action's redirect loses the team host behind the "/" rewrite.

// Best-effort guess limit: counts per server instance, on top of the Vercel firewall.
const failures = new Map<string, { count: number; until: number }>();

const back = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

export async function POST(request: Request) {
  if (!(await onTeamHost())) return new Response(null, { status: 404 });
  // Only our own pages may sign someone in or out.
  const origin = request.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== request.headers.get("host")) return new Response(null, { status: 403 });

  const form = await request.formData();
  if (form.has("signout")) {
    await signOut();
    return back("/");
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const seen = failures.get(ip);
  const recent = seen && seen.until > Date.now() ? seen.count : 0;
  if (recent >= 5) return back("/?error=wait");
  if (!(await signIn(String(form.get("email") ?? ""), String(form.get("password") ?? "")))) {
    failures.set(ip, { count: recent + 1, until: Date.now() + 15 * 60_000 });
    await new Promise((r) => setTimeout(r, 1000));
    return back("/?error=login");
  }
  failures.delete(ip);
  return back("/");
}
