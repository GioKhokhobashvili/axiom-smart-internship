// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createKnowledgeDb, createTenant, type Tenant } from "@/test/helpers/knowledge-db";
import { customerInput, customerSessionKey } from "@/lib/customer-chat";

let db: PGlite;
let owner: Tenant;
let other: Tenant;
const token = "11111111-1111-4111-8111-111111111111";
beforeAll(async () => {
  db = await createKnowledgeDb();
  owner = await createTenant(db, "qr-owner");
  other = await createTenant(db, "qr-other");
  await db.query(
    "INSERT INTO public.assistant_public_links(token,assistant_id,workspace_id) VALUES ($1,$2,$3)",
    [token, owner.assistantId, owner.workspaceId],
  );
}, 60000);
afterAll(async () => {
  await db.close();
});
async function publicRead() {
  await db.exec("SET ROLE anon");
  try {
    return (await db.query("SELECT * FROM public.get_customer_assistant($1)", [token])).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}

describe("customer QR access", () => {
  it("opens only an enabled link to an active assistant without registration", async () => {
    expect(await publicRead()).toEqual([]);
    await db.query("UPDATE public.assistant_public_links SET enabled=true WHERE token=$1", [token]);
    expect(await publicRead()).toEqual([]);
    await db.query("UPDATE public.assistants SET status='active' WHERE id=$1", [owner.assistantId]);
    const rows = await publicRead();
    expect(rows).toEqual([
      { id: owner.assistantId, name: "qr-owner assistant", welcome_message: "" },
    ]);
  });
  it("disabling a link immediately removes public access", async () => {
    await db.query("UPDATE public.assistant_public_links SET enabled=false WHERE token=$1", [
      token,
    ]);
    expect(await publicRead()).toEqual([]);
  });
  it("another workspace cannot read or change the owner’s link", async () => {
    await db.exec(
      `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${other.userId}', false)`,
    );
    try {
      expect(
        (await db.query("SELECT * FROM public.assistant_public_links WHERE token=$1", [token]))
          .rows,
      ).toEqual([]);
      expect(
        (
          await db.query(
            "UPDATE public.assistant_public_links SET enabled=true WHERE token=$1 RETURNING token",
            [token],
          )
        ).rows,
      ).toEqual([]);
    } finally {
      await db.exec("RESET ROLE");
    }
  });
  it("anonymous visitors cannot list links or access private assistant settings", async () => {
    await db.exec("SET ROLE anon");
    try {
      await expect(db.query("SELECT * FROM public.assistant_public_links")).rejects.toThrow();
      await expect(db.query("SELECT system_instructions FROM public.assistants")).rejects.toThrow();
    } finally {
      await db.exec("RESET ROLE");
    }
  });
  it("separates visitor sessions and links even when their session ids match", () => {
    const session = "22222222-2222-4222-8222-222222222222";
    expect(customerSessionKey(token, session)).not.toEqual(
      customerSessionKey("33333333-3333-4333-8333-333333333333", session),
    );
    expect(customerSessionKey(token, session)).not.toEqual(
      customerSessionKey(token, "44444444-4444-4444-8444-444444444444"),
    );
  });
  it("requires the share token and session for customer requests", () => {
    expect(customerInput.safeParse({ message: "გამარჯობა", sessionId: token }).success).toBe(false);
    expect(customerInput.safeParse({ token, message: "გამარჯობა", sessionId: token }).success).toBe(
      true,
    );
    expect(customerInput.safeParse({ token, action: "speech", messageId: token }).success).toBe(
      false,
    );
  });
});
