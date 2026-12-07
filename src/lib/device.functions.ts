import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listDevices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: devices, error } = await context.supabase
      .from("devices")
      .select(
        "id,workspace_id,assistant_id,name,device_uid,device_type,connection_status,configuration,last_activity_at,revoked_at,created_at",
      )
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return devices ?? [];
  });

export const registerDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      name: z.string().trim().min(2).max(100),
      deviceType: z.enum([
        "reception_robot",
        "retail_robot",
        "education_robot",
        "smart_speaker",
        "iot",
        "website_widget",
        "mobile_app",
      ]),
      assistantId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { createHash, randomBytes } = await import("node:crypto");
    const credential = `axd_${randomBytes(24).toString("base64url")}`;
    const deviceUid = `AX-${randomBytes(5).toString("hex").toUpperCase()}`;
    const { data: device, error } = await context.supabase
      .from("devices")
      .insert({
        workspace_id: data.workspaceId,
        name: data.name,
        device_uid: deviceUid,
        device_type: data.deviceType,
        assistant_id: data.assistantId ?? null,
        credential_hash: createHash("sha256").update(credential).digest("hex"),
        connection_status: "simulated",
        configuration: { mode: "simulation", hardwareConnected: false },
      })
      .select("id,name,device_uid")
      .single();
    if (error) throw error;
    return { ...device, credential };
  });

export const testDeviceConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("devices")
      .update({
        connection_status: "simulated",
        last_activity_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.deviceId)
      .is("revoked_at", null);
    if (error) throw error;
    return { ok: true, mode: "simulated" as const };
  });

export const revokeDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("devices")
      .update({
        connection_status: "revoked",
        revoked_at: new Date().toISOString(),
        credential_hash: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.deviceId);
    if (error) throw error;
    return { ok: true };
  });
