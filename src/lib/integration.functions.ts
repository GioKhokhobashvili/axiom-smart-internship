import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listApiKeys = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: keys, error } = await context.supabase
      .from("api_keys")
      .select("id,name,key_prefix,scopes,last_used_at,revoked_at,created_at")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return keys ?? [];
  });

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ workspaceId: z.string().uuid(), name: z.string().trim().min(2).max(80) }),
  )
  .handler(async ({ data, context }) => {
    const { createHash, randomBytes } = await import("node:crypto");
    const key = `ax_${randomBytes(30).toString("base64url")}`;
    const { data: record, error } = await context.supabase
      .from("api_keys")
      .insert({
        workspace_id: data.workspaceId,
        name: data.name,
        key_prefix: key.slice(0, 10),
        key_hash: createHash("sha256").update(key).digest("hex"),
        scopes: ["chat"],
      })
      .select("id,name,key_prefix")
      .single();
    if (error) throw error;
    return { ...record, key };
  });

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ keyId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.keyId);
    if (error) throw error;
    return { ok: true };
  });
