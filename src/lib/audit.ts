import "server-only";
import { getDb, schema } from "@/db";

export async function audit(action: string, detail?: unknown, titleId?: number) {
  await getDb().insert(schema.auditLog).values({ action, detail: detail ?? null, titleId });
}
