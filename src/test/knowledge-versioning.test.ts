// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  chunkText,
  EMBEDDING_BATCH_SIZE,
  ingestKnowledgeVersion,
  MAX_CHUNKS_PER_SOURCE,
  retrieveFromStore,
  type EmbedFn,
  type KnowledgeStore,
} from "@/lib/knowledge-ingestion";
import {
  createKnowledgeDb,
  createSource,
  createTenant,
  createTestKnowledgeStore,
  fixtureEmbed,
  fixtureEmbedding,
  sourceState,
  storedChunks,
  type Tenant,
} from "@/test/helpers/knowledge-db";

const OLD_GUIDE = "Guest guide. Breakfast ends at 10:30.";
const NEW_GUIDE = "Guest guide. Breakfast ends at 11:30.";
const BREAKFAST_QUESTION = "What time breakfast ends";

let db: PGlite;

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await createKnowledgeDb();
}, 60_000);

async function setup(
  label: string,
): Promise<{ tenant: Tenant; store: KnowledgeStore; sourceId: string }> {
  const tenant = await createTenant(db, label);
  const store = createTestKnowledgeStore(db, tenant.userId);
  const sourceId = await createSource(db, tenant, "Guest guide");
  return { tenant, store, sourceId };
}

function update(
  store: KnowledgeStore,
  sourceId: string,
  content: string,
  embed: EmbedFn = fixtureEmbed,
) {
  return ingestKnowledgeVersion({
    store,
    embed,
    sourceId,
    pending: { content },
    loadContent: async () => content,
  });
}

async function search(store: KnowledgeStore, tenant: Tenant, question: string) {
  return retrieveFromStore(store, fixtureEmbed, tenant.assistantId, question);
}

describe("Knowledge document updates", () => {
  it("answers and cites the new passage after an update, and drops the old one", async () => {
    const { tenant, store, sourceId } = await setup("update");
    expect((await update(store, sourceId, OLD_GUIDE)).status).toBe("activated");
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);

    const result = await update(store, sourceId, NEW_GUIDE);

    expect(result).toMatchObject({ status: "activated", chunks: 1 });
    const hits = await search(store, tenant, BREAKFAST_QUESTION);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ sourceId, name: "Guest guide", content: NEW_GUIDE });
    expect(hits.some((hit) => hit.content.includes("10:30"))).toBe(false);
    expect((await storedChunks(db, sourceId)).map((chunk) => chunk.content)).toEqual([NEW_GUIDE]);
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: NEW_GUIDE,
      status: "ready",
      update_status: "idle",
      active_chunk_count: 1,
    });
  });

  it("switches the citation name together with the new content", async () => {
    const { tenant, store, sourceId } = await setup("rename");
    await update(store, sourceId, OLD_GUIDE);

    await ingestKnowledgeVersion({
      store,
      embed: fixtureEmbed,
      sourceId,
      name: "Guest guide 2027",
      pending: { content: NEW_GUIDE, name: "Guest guide 2027" },
      loadContent: async () => NEW_GUIDE,
    });

    expect(await search(store, tenant, BREAKFAST_QUESTION)).toMatchObject([
      { name: "Guest guide 2027", content: NEW_GUIDE },
    ]);
  });

  it("keeps the previous version searchable while the replacement is still being prepared", async () => {
    const { tenant, store, sourceId } = await setup("in-flight");
    await update(store, sourceId, OLD_GUIDE);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slowEmbed: EmbedFn = async (texts) => {
      await gate;
      return fixtureEmbed(texts);
    };

    const running = update(store, sourceId, NEW_GUIDE, slowEmbed);
    await vi.waitFor(async () =>
      expect((await sourceState(db, sourceId)).update_status).toBe("processing"),
    );

    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);
    expect((await sourceState(db, sourceId)).status).toBe("ready");
    release();
    expect((await running).status).toBe("activated");
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      NEW_GUIDE,
    ]);
  });

  it("keeps the previous version when embedding fails, and a retry activates exactly one replacement", async () => {
    const { tenant, store, sourceId } = await setup("embed-fail");
    await update(store, sourceId, OLD_GUIDE);
    const failingEmbed: EmbedFn = async () => {
      throw new Error("AI gateway unavailable");
    };

    const failed = await update(store, sourceId, NEW_GUIDE, failingEmbed);

    expect(failed).toMatchObject({ status: "failed", code: "embedding_failed" });
    expect(await search(store, tenant, BREAKFAST_QUESTION)).toMatchObject([
      { sourceId, name: "Guest guide", content: OLD_GUIDE },
    ]);
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: OLD_GUIDE,
      status: "ready",
      update_status: "failed",
      update_error: "embedding_failed",
      pending_content: NEW_GUIDE,
    });

    const pending = (await sourceState(db, sourceId)).pending_content ?? "";
    const retried = await ingestKnowledgeVersion({
      store,
      embed: fixtureEmbed,
      sourceId,
      loadContent: async () => pending,
    });

    expect(retried.status).toBe("activated");
    expect((await storedChunks(db, sourceId)).map((chunk) => chunk.content)).toEqual([NEW_GUIDE]);
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      NEW_GUIDE,
    ]);
    expect(await sourceState(db, sourceId)).toMatchObject({
      update_status: "idle",
      update_error: null,
      pending_content: null,
    });
  });

  it("rejects an incomplete embedding result instead of indexing part of the document", async () => {
    const { tenant, store, sourceId } = await setup("short-vector");
    await update(store, sourceId, OLD_GUIDE);
    const brokenEmbed: EmbedFn = async (texts) => texts.map(() => [0.1, 0.2, 0.3]);

    const failed = await update(store, sourceId, NEW_GUIDE, brokenEmbed);

    expect(failed).toMatchObject({ status: "failed", code: "embedding_failed" });
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);
  });

  it("keeps the previous version when storing the replacement fails part-way, and a retry activates exactly one replacement", async () => {
    const { tenant, store, sourceId } = await setup("storage-fail");
    await update(store, sourceId, OLD_GUIDE);
    // More than one storage batch: the first is really written, the second fails.
    const longGuide = Array.from(
      { length: 40 },
      (_, index) => `${"Breakfast ends at 11:30. ".repeat(36)}Part ${index}.`,
    ).join("\n\n");
    const expectedChunks = chunkText(longGuide).length;
    expect(expectedChunks).toBeGreaterThan(EMBEDDING_BATCH_SIZE);
    let calls = 0;
    const flakyStore: KnowledgeStore = {
      ...store,
      stageChunks: async (...args) => {
        calls += 1;
        if (calls === 2) throw new Error("connection lost while storing chunks");
        return store.stageChunks(...args);
      },
    };

    const failed = await update(flakyStore, sourceId, longGuide);

    expect(calls).toBe(2);
    expect(failed).toMatchObject({ status: "failed", code: "storage_failed" });
    expect(await search(store, tenant, BREAKFAST_QUESTION)).toMatchObject([
      { sourceId, name: "Guest guide", content: OLD_GUIDE },
    ]);
    expect((await storedChunks(db, sourceId)).map((chunk) => chunk.content)).toEqual([OLD_GUIDE]);
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: OLD_GUIDE,
      status: "ready",
      update_status: "failed",
      update_error: "storage_failed",
    });

    const retried = await update(store, sourceId, longGuide);

    expect(retried).toMatchObject({ status: "activated", chunks: expectedChunks });
    const chunks = await storedChunks(db, sourceId);
    expect(new Set(chunks.map((chunk) => chunk.version)).size).toBe(1);
    expect(chunks.map((chunk) => chunk.chunk_index)).toEqual(
      Array.from({ length: expectedChunks }, (_, index) => index),
    );
    const hits = await search(store, tenant, BREAKFAST_QUESTION);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.content.includes("11:30"))).toBe(true);
  });

  it("refuses to activate a version whose chunks are not all stored", async () => {
    const { tenant, store, sourceId } = await setup("partial");
    await update(store, sourceId, OLD_GUIDE);
    const job = await store.beginJob(sourceId, { content: NEW_GUIDE });
    await store.stageChunks(sourceId, job, [
      { chunk_index: 0, content: NEW_GUIDE, embedding: fixtureEmbedding(NEW_GUIDE) },
    ]);

    await expect(
      store.activate(sourceId, job, { content: NEW_GUIDE, chunkCount: 2 }),
    ).rejects.toThrow(/incomplete knowledge version/);

    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);
  });

  it("marks a first upload that never succeeded as failed and not searchable, then lets a retry succeed", async () => {
    const { tenant, store, sourceId } = await setup("first-fail");
    const failingEmbed: EmbedFn = async () => {
      throw new Error("AI gateway unavailable");
    };

    const failed = await update(store, sourceId, OLD_GUIDE, failingEmbed);

    expect(failed.status).toBe("failed");
    expect(await sourceState(db, sourceId)).toMatchObject({
      status: "failed",
      error_message: "embedding_failed",
      update_status: "idle",
      pending_content: OLD_GUIDE,
    });
    expect(await search(store, tenant, BREAKFAST_QUESTION)).toEqual([]);

    expect((await update(store, sourceId, OLD_GUIDE)).status).toBe("activated");
    expect(await sourceState(db, sourceId)).toMatchObject({ status: "ready", error_message: null });
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);
  });

  it("does not duplicate active chunks when the same update is repeated", async () => {
    const { tenant, store, sourceId } = await setup("repeat");
    await update(store, sourceId, NEW_GUIDE);
    await update(store, sourceId, NEW_GUIDE);
    await update(store, sourceId, NEW_GUIDE);

    expect(await storedChunks(db, sourceId)).toHaveLength(1);
    expect(await search(store, tenant, BREAKFAST_QUESTION)).toHaveLength(1);
  });

  it("keeps the newer update active when an older one finishes late", async () => {
    const { tenant, store, sourceId } = await setup("out-of-order");
    await update(store, sourceId, "Guest guide. Breakfast ends at 09:30.");
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slowEmbed: EmbedFn = async (texts) => {
      await gate;
      return fixtureEmbed(texts);
    };

    const older = update(store, sourceId, OLD_GUIDE, slowEmbed);
    await vi.waitFor(async () =>
      expect((await sourceState(db, sourceId)).update_status).toBe("processing"),
    );
    const newer = await update(store, sourceId, NEW_GUIDE);
    release();
    const olderResult = await older;

    expect(newer.status).toBe("activated");
    expect(olderResult.status).toBe("superseded");
    expect(olderResult.version).toBeLessThan(newer.version);
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      NEW_GUIDE,
    ]);
    expect((await storedChunks(db, sourceId)).map((chunk) => chunk.content)).toEqual([NEW_GUIDE]);
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: NEW_GUIDE,
      status: "ready",
      update_status: "idle",
      update_error: null,
    });
  });

  it("does not let an older update that fails late disturb the newer active version", async () => {
    const { tenant, store, sourceId } = await setup("late-failure");
    await update(store, sourceId, "Guest guide. Breakfast ends at 09:30.");
    let fail: (error: Error) => void = () => {};
    const gate = new Promise<number[][]>((_, reject) => {
      fail = reject;
    });
    const older = update(store, sourceId, OLD_GUIDE, () => gate);
    await vi.waitFor(async () =>
      expect((await sourceState(db, sourceId)).update_status).toBe("processing"),
    );
    await update(store, sourceId, NEW_GUIDE);
    fail(new Error("AI gateway unavailable"));

    expect((await older).status).toBe("failed");
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: NEW_GUIDE,
      status: "ready",
      update_status: "idle",
      update_error: null,
    });
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      NEW_GUIDE,
    ]);
  });
});

describe("Large knowledge documents", () => {
  const filler = (index: number) =>
    `${"General hotel information paragraph. ".repeat(24)}Section ${index}.`;

  it("makes a fact that sits after chunk 100 searchable", async () => {
    const { tenant, store, sourceId } = await setup("large");
    const paragraphs = Array.from({ length: 130 }, (_, index) =>
      index === 120 ? "The rooftop pool closes at 21:45. ".repeat(26).trim() : filler(index),
    );

    const result = await update(store, sourceId, paragraphs.join("\n\n"));

    expect(result.status).toBe("activated");
    const chunks = await storedChunks(db, sourceId);
    expect(chunks.length).toBeGreaterThan(100);
    expect((await sourceState(db, sourceId)).active_chunk_count).toBe(chunks.length);
    const hits = await search(store, tenant, "rooftop pool closes");
    expect(hits[0]?.content).toContain("The rooftop pool closes at 21:45.");
    const factChunk = chunks.find((chunk) => chunk.content === hits[0]?.content);
    expect(factChunk?.chunk_index).toBeGreaterThan(100);
  }, 60_000);

  it("reports an explicit limit error instead of indexing part of an oversized document", async () => {
    const { tenant, store, sourceId } = await setup("oversized");
    await update(store, sourceId, OLD_GUIDE);
    const embed = vi.fn(fixtureEmbed);
    const oversized = Array.from({ length: MAX_CHUNKS_PER_SOURCE + 40 }, (_, index) =>
      filler(index),
    ).join("\n\n");

    const result = await update(store, sourceId, oversized, embed);

    expect(result).toMatchObject({ status: "failed", code: "document_too_large" });
    expect(embed).not.toHaveBeenCalled();
    expect(await sourceState(db, sourceId)).toMatchObject({
      content: OLD_GUIDE,
      status: "ready",
      update_status: "failed",
      update_error: "document_too_large",
      active_chunk_count: 1,
    });
    expect((await search(store, tenant, BREAKFAST_QUESTION)).map((hit) => hit.content)).toEqual([
      OLD_GUIDE,
    ]);
  });
});

describe("Workspace isolation", () => {
  it("never retrieves or cites another workspace's source", async () => {
    const hotel = await setup("hotel");
    const clinic = await setup("clinic");
    await update(hotel.store, hotel.sourceId, OLD_GUIDE);
    await update(
      clinic.store,
      clinic.sourceId,
      "Clinic guide. Breakfast ends at 08:00 for patients.",
    );

    const ownHits = await search(hotel.store, hotel.tenant, BREAKFAST_QUESTION);
    expect(ownHits.map((hit) => hit.sourceId)).toEqual([hotel.sourceId]);
    // The hotel owner asks for the clinic's assistant directly: nothing comes back.
    expect(await search(hotel.store, clinic.tenant, BREAKFAST_QUESTION)).toEqual([]);
    expect(
      await hotel.store.match(clinic.tenant.assistantId, fixtureEmbedding(BREAKFAST_QUESTION), 8),
    ).toEqual([]);
    // The clinic still finds its own source.
    expect(
      (await search(clinic.store, clinic.tenant, BREAKFAST_QUESTION)).map((hit) => hit.sourceId),
    ).toEqual([clinic.sourceId]);
  });

  it("does not let one workspace update or fail another workspace's source", async () => {
    const hotel = await setup("hotel-writer");
    const clinic = await setup("clinic-target");
    const clinicGuide = "Clinic guide. Breakfast ends at 08:00 for patients.";
    await update(clinic.store, clinic.sourceId, clinicGuide);

    await expect(
      update(hotel.store, clinic.sourceId, "Injected. Breakfast ends at 23:00."),
    ).rejects.toThrow(/knowledge source not found/);
    await expect(
      hotel.store.stageChunks(clinic.sourceId, 2, [
        { chunk_index: 0, content: "Injected", embedding: fixtureEmbedding("Injected") },
      ]),
    ).rejects.toThrow(/knowledge source not found/);
    await expect(hotel.store.failJob(clinic.sourceId, 2, "storage_failed")).rejects.toThrow(
      /knowledge source not found/,
    );

    expect(await sourceState(db, clinic.sourceId)).toMatchObject({
      content: clinicGuide,
      status: "ready",
      update_status: "idle",
    });
    expect(
      (await search(clinic.store, clinic.tenant, BREAKFAST_QUESTION)).map((hit) => hit.content),
    ).toEqual([clinicGuide]);
  });

  it("answers guests only from sources the owner shares with them", async () => {
    const { tenant, store, sourceId } = await setup("guest");
    expect((await update(store, sourceId, OLD_GUIDE)).status).toBe("activated");
    const guestSearch = () =>
      retrieveFromStore(store, fixtureEmbed, tenant.assistantId, BREAKFAST_QUESTION, "guest");
    // The owner still finds it; a guest does not until it is shared.
    expect(await search(store, tenant, BREAKFAST_QUESTION)).toHaveLength(1);
    expect(await guestSearch()).toEqual([]);
    await db.query("UPDATE public.knowledge_sources SET guest_visible = true WHERE id = $1", [
      sourceId,
    ]);
    expect((await guestSearch()).map((hit) => hit.content)).toEqual([OLD_GUIDE]);
    // The guest search is not callable with a visitor's or a signed-in user's own access.
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`SET ROLE ${role}`);
      try {
        await expect(
          db.query(
            "SELECT * FROM public.match_guest_knowledge_chunks($1, $2::extensions.vector, 5)",
            [tenant.assistantId, JSON.stringify(fixtureEmbedding(BREAKFAST_QUESTION))],
          ),
        ).rejects.toThrow();
      } finally {
        await db.exec("RESET ROLE");
      }
    }
  });
});
