import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export const getCustomerLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ assistantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: link, error } = await context.supabase
      .from("assistant_public_links")
      .select("token,enabled")
      .eq("assistant_id", data.assistantId)
      .maybeSingle();
    if (error) throw error;
    return link;
  });

/** How many of the assistant's ready sources guests of the public chat can be answered from. */
export const getGuestSourceCounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ assistantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: sources, error } = await context.supabase
      .from("knowledge_sources")
      .select("guest_visible")
      .eq("assistant_id", data.assistantId)
      .eq("status", "ready");
    if (error) throw error;
    return {
      total: sources.length,
      shared: sources.filter((source) => source.guest_visible).length,
    };
  });

export const setCustomerLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ assistantId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { data: assistant, error: assistantError } = await context.supabase
      .from("assistants")
      .select("id,workspace_id,status")
      .eq("id", data.assistantId)
      .single();
    if (assistantError) throw assistantError;
    if (data.enabled && assistant.status !== "active") throw new Error("ASSISTANT_INACTIVE");
    const { data: link, error } = await context.supabase
      .from("assistant_public_links")
      .upsert(
        { assistant_id: assistant.id, workspace_id: assistant.workspace_id, enabled: data.enabled },
        { onConflict: "assistant_id" },
      )
      .select("token,enabled")
      .single();
    if (error) throw error;
    return link;
  });

export const getCustomerAssistant = createServerFn({ method: "GET" })
  .inputValidator(z.object({ token: z.string().uuid() }))
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw new Error("UNAVAILABLE");
    const client = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const { data: rows, error } = await client.rpc("get_customer_assistant", {
      p_token: data.token,
    });
    if (error) throw new Error("UNAVAILABLE");
    return rows?.[0] ?? null;
  });
