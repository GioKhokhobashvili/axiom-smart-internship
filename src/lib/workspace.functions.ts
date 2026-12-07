import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { languages } from "@/lib/i18n";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const industrySchema = z.enum([
  "hotel",
  "restaurant",
  "retail",
  "healthcare",
  "education",
  "office",
  "other",
]);

export const getWorkspaceBootstrap = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile }, { data: memberships, error }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id,full_name,avatar_url,preferred_language")
        .eq("id", userId)
        .maybeSingle(),
      supabase.from("workspace_members").select("workspace_id,role").eq("user_id", userId),
    ]);
    if (error) throw error;
    const workspaceIds = (memberships ?? []).map((membership) => membership.workspace_id);
    const { data: workspaces, error: workspaceError } = workspaceIds.length
      ? await supabase
          .from("workspaces")
          .select("id,name,slug,industry,is_demo,data_retention_days")
          .in("id", workspaceIds)
          .eq("is_demo", false)
      : { data: [], error: null };
    if (workspaceError) throw workspaceError;
    return {
      profile: profile ?? {
        id: userId,
        full_name: "",
        avatar_url: null,
        preferred_language: "ka" as const,
      },
      workspaces: workspaces ?? [],
      memberships: memberships ?? [],
    };
  });

export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ name: z.string().trim().min(2).max(80), industry: industrySchema }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const randomSuffix = crypto.randomUUID().slice(0, 8);
    const asciiSlug =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "workspace";
    const workspaceId = crypto.randomUUID();
    const { error } = await supabase.from("workspaces").insert({
      id: workspaceId,
      name: data.name,
      slug: `${asciiSlug}-${randomSuffix}`,
      industry: data.industry,
      created_by: userId,
    });
    if (error) throw error;
    const { error: memberError } = await supabase
      .from("workspace_members")
      .insert({ workspace_id: workspaceId, user_id: userId, role: "owner" });
    if (memberError) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("workspaces")
        .delete()
        .eq("id", workspaceId)
        .eq("created_by", userId);
      throw memberError;
    }
    const { data: workspace, error: readError } = await supabase
      .from("workspaces")
      .select("id,name,slug,industry,is_demo,data_retention_days")
      .eq("id", workspaceId)
      .single();
    if (readError) throw readError;
    return workspace;
  });

export const updateWorkspaceSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      name: z.string().trim().min(2).max(80),
      industry: industrySchema,
      dataRetentionDays: z.number().int().min(7).max(365),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("workspaces")
      .update({
        name: data.name,
        industry: data.industry,
        data_retention_days: data.dataRetentionDays,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.workspaceId)
      .eq("is_demo", false);
    if (error) throw error;
    return { ok: true };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ fullName: z.string().trim().min(2).max(80), language: z.enum(languages) }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({
        full_name: data.fullName,
        preferred_language: data.language,
        updated_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    if (error) throw error;
    return { ok: true };
  });
