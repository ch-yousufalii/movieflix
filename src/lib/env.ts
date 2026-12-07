import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  /** At least 32 chars; signs the admin session cookie. */
  SESSION_SECRET: z.string().min(32),
  ADMIN_USERNAME: z.string().min(1),
  /** bcrypt hash; create with `pnpm hash-password`. */
  ADMIN_PASSWORD_HASH: z
    .string()
    .startsWith("$2", "must be a bcrypt hash; in .env escape every $ as \\$ (pnpm hash-password prints the line)"),

  /** v4 Read Access Token (Bearer). */
  TMDB_READ_TOKEN: z.string().min(1).optional(),
  /** v3 API key (32 hex chars, sent as ?api_key=). Used when no read token is set. */
  TMDB_API_KEY: z.string().regex(/^[0-9a-f]{32}$/i, "must be the 32-character v3 API key").optional(),
  /** Override only for tests (fake TMDB server). */
  TMDB_API_BASE: z.url().default("https://api.themoviedb.org/3"),

  R2_ACCOUNT_ID: z.string().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_BUCKET: z.string().min(1).optional(),
  /** Override only for local S3 stand-ins; defaults to https://<account>.r2.cloudflarestorage.com */
  R2_ENDPOINT: z.url().optional(),

  PLAY_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(604800).default(1800),
  PLAY_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(30),
  JOBS_SECRET: z.string().min(32).optional(),

  /** 32 random bytes as 64 hex chars (openssl rand -hex 32). Encrypts stored media-source credentials. */
  SOURCES_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, "must be 64 hex characters (openssl rand -hex 32)").optional(),
  /** Development only: lets media-source connections reach localhost/LAN addresses over http. Ignored in production. */
  SOURCES_ALLOW_PRIVATE_HOSTS: z.enum(["true", "false"]).default("false"),
  /** Outbound requests per minute to any one media-source connection. */
  SOURCES_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(240),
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

/** Throws a clear error when an optional integration is used without its settings. */
export function requireEnv<K extends keyof Env>(...keys: K[]): Env & { [P in K]-?: NonNullable<Env[P]> } {
  const e = env();
  const missing = keys.filter((k) => e[k] === undefined);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  return e as unknown as Env & { [P in K]-?: NonNullable<Env[P]> };
}
