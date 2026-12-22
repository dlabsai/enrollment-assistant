import assert from "node:assert/strict";

import { describe, it } from "vitest";

import {
    bindPendingGenerationSnapshotToConversation,
    loadPendingGenerationBootstrap,
    loadPendingGenerationSnapshot,
    type PendingGenerationStorage,
    removePendingGenerationSnapshotsForConversation,
    savePendingGenerationSnapshot,
} from "../src/chat/lib/pending-generation-snapshot";

class MemoryStorage implements PendingGenerationStorage {
    readonly values = new Map<string, string>();

    getItem(key: string): string | null {
        return this.values.get(key) ?? null;
    }

    removeItem(key: string): void {
        this.values.delete(key);
    }

    setItem(key: string, value: string): void {
        this.values.set(key, value);
    }
}

const snapshot = {
    collectionKind: "chat" as const,
    content: "What documents are needed?",
    createdAt: Date.now(),
    isRegeneration: false,
    parentMessageId: "assistant-1",
};

describe("pending generation snapshots", () => {
    it("discovers a new-chat attempt before its conversation event arrives", () => {
        const storage = new MemoryStorage();
        savePendingGenerationSnapshot("attempt-1", snapshot, storage);

        assert.deepEqual(
            loadPendingGenerationBootstrap("chat", storage, 2000),
            {
                generationAttemptId: "attempt-1",
                snapshot,
            },
        );

        bindPendingGenerationSnapshotToConversation(
            "attempt-1",
            "chat-1",
            storage,
        );

        assert.equal(
            loadPendingGenerationBootstrap("chat", storage, 2000),
            undefined,
        );
        assert.equal(
            loadPendingGenerationSnapshot("attempt-1", storage, 2000)
                ?.conversationId,
            "chat-1",
        );
    });

    it("cleans snapshots when conversation detail proves they settled", () => {
        const storage = new MemoryStorage();
        savePendingGenerationSnapshot(
            "attempt-1",
            { ...snapshot, conversationId: "chat-1" },
            storage,
        );

        removePendingGenerationSnapshotsForConversation(
            "chat-1",
            undefined,
            storage,
            2000,
        );

        assert.equal(
            loadPendingGenerationSnapshot("attempt-1", storage, 2000),
            undefined,
        );
        assert.equal(storage.values.size, 0);
    });

    it("keeps only the pending attempt named by conversation detail", () => {
        const storage = new MemoryStorage();
        savePendingGenerationSnapshot(
            "attempt-old",
            { ...snapshot, conversationId: "chat-1" },
            storage,
        );
        savePendingGenerationSnapshot(
            "attempt-current",
            {
                ...snapshot,
                conversationId: "chat-1",
                createdAt: 1500,
            },
            storage,
        );

        removePendingGenerationSnapshotsForConversation(
            "chat-1",
            "attempt-current",
            storage,
            2000,
        );

        assert.equal(
            loadPendingGenerationSnapshot("attempt-old", storage, 2000),
            undefined,
        );
        assert.equal(
            loadPendingGenerationSnapshot("attempt-current", storage, 2000)
                ?.content,
            snapshot.content,
        );
    });

    it("removes malformed and expired indexed snapshots", () => {
        const storage = new MemoryStorage();
        storage.setItem(
            "va:pending-generations",
            JSON.stringify({
                malformed: { content: 42 },
                expired: { ...snapshot, createdAt: 1234 },
            }),
        );

        assert.equal(
            loadPendingGenerationBootstrap("chat", storage, 31 * 60 * 1000),
            undefined,
        );
        assert.equal(storage.values.size, 0);
    });
});
