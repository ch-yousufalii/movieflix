import "server-only";
import { z } from "zod";

// The site has no database: TMDB is its only server-side dependency.
const schema = z.object({
  /** v4 Read Access Token (Bearer). */
  TMDB_READ_TOKEN: z.string().min(1).optional(),
  /** v3 API key (32 hex chars, sent as ?api_key=). Used when no read token is set. */
  TMDB_API_KEY: z.string().regex(/^[0-9a-f]{32}$/i, "must be the 32-character v3 API key").optional(),
  /** Override only for tests (fake TMDB server). */
  TMDB_API_BASE: z.url().default("https://api.themoviedb.org/3"),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** `FOO=` in a .env file means "not set", not "set to an empty string". */
function withoutBlanks(source: NodeJS.ProcessEnv) {
  return Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ""));
}

/** Validated server env. Throws with a readable list of problems on first use. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(withoutBlanks(process.env));
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
