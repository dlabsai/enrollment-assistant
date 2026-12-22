import assert from "node:assert/strict";

import { afterEach, describe, it, vi } from "vitest";

import type { AuthenticatedApi } from "../src/auth/hooks/use-authenticated-api";
import {
    loadPendingGenerationSnapshot,
    type PendingGenerationStorage,
    savePendingGenerationSnapshot,
} from "../src/chat/lib/pending-generation-snapshot";
import { createChatStore } from "../src/chat/lib/store";
import type { ChatDetailResponse } from "../src/chat/types";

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

const pendingDetail: ChatDetailResponse = {
    id: "chat-1",
    title: "Applicant documents",
    is_public: false,
    pending_generation_attempt_id: "attempt-1",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    messages: [],
};

const completedDetail: ChatDetailResponse = {
    ...pendingDetail,
    pending_generation_attempt_id: null,
    messages: [
        {
            id: "user-1",
            role: "user",
            content:
                "What documents are needed to complete an undergraduate applicant’s file?",
            created_at: "2026-01-01T00:00:01Z",
        },
        {
            id: "assistant-1",
            role: "assistant",
            content: "A completed answer",
            parent_id: "user-1",
            created_at: "2026-01-01T00:00:02Z",
        },
    ],
};

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("chat generation reconnect", () => {
    it("recovers before conversation routing and hydrates the final answer without replaying POST", async () => {
        const storage = new MemoryStorage();
        vi.stubGlobal("window", { sessionStorage: storage });
        savePendingGenerationSnapshot(
            "attempt-1",
            {
                collectionKind: "chat",
                content:
                    "What documents are needed to complete an undergraduate applicant’s file?",
                createdAt: Date.now(),
                isRegeneration: false,
            },
            storage,
        );

        let attemptReads = 0;
        let streamPosts = 0;
        const api = {
            get: async <T>(endpoint: string): Promise<T> => {
                if (endpoint.includes("/generation-attempts/attempt-1")) {
                    attemptReads += 1;
                    return (
                        attemptReads === 1
                            ? {
                                  generation_attempt_id: "attempt-1",
                                  status: "pending",
                                  conversation_id: "chat-1",
                                  active_agent_stage: "guardrails",
                                  active_agent_iteration: 1,
                                  active_agent_elapsed_ms: 2000,
                                  activity_events: [
                                      {
                                          event: "agent_stage",
                                          sequence: 1,
                                          status: "end",
                                          stage: "chatbot",
                                          iteration: 1,
                                          duration_ms: 5000,
                                      },
                                      {
                                          event: "tool_call",
                                          sequence: 2,
                                          status: "end",
                                          stage: "chatbot",
                                          iteration: 1,
                                          tool_call_id: "tool-1",
                                          tool_name: "find_document_chunks",
                                      },
                                  ],
                              }
                            : {
                                  generation_attempt_id: "attempt-1",
                                  status: "completed",
                                  conversation_id: "chat-1",
                                  assistant_message_id: "assistant-1",
                                  activity_events: [],
                              }
                    ) as T;
                }
                if (endpoint.includes("/tree?")) {
                    return {
                        messages: [],
                        current_branch_path: [],
                    } as T;
                }
                if (endpoint.includes("target_message_id=assistant-1")) {
                    return completedDetail as T;
                }
                if (endpoint.startsWith("/conversations/chat-1?")) {
                    return pendingDetail as T;
                }
                throw new Error(`Unexpected GET ${endpoint}`);
            },
            getBlob: async () => {
                throw new Error("Unexpected blob request");
            },
            post: async () => {
                throw new Error("Unexpected POST");
            },
            postStream: async () => {
                streamPosts += 1;
                throw new Error("Generation must not be replayed");
            },
            put: async () => {
                throw new Error("Unexpected PUT");
            },
            delete: async () => {
                throw new Error("Unexpected DELETE");
            },
        } as AuthenticatedApi;
        const store = createChatStore(api);

        await store
            .getState()
            .restorePendingGeneration(new AbortController().signal);

        const restored = store.getState().chats.get("chat-1");
        assert.equal(store.getState().currentChatId, "chat-1");
        assert.equal(restored?.isLoading, true);
        assert.equal(restored?.messages[0]?.role, "user");
        assert.equal(restored?.loadingActivity?.length, 3);
        assert.equal(
            loadPendingGenerationSnapshot("attempt-1", storage)?.conversationId,
            "chat-1",
        );

        await store
            .getState()
            .observePendingGeneration(
                "chat-1",
                "attempt-1",
                new AbortController().signal,
            );

        const completed = store.getState().chats.get("chat-1");
        assert.equal(completed?.isLoading, false);
        assert.deepEqual(
            completed?.messages.map((message) => [
                message.role,
                message.content,
            ]),
            [
                [
                    "user",
                    "What documents are needed to complete an undergraduate applicant’s file?",
                ],
                ["assistant", "A completed answer"],
            ],
        );
        assert.equal(
            loadPendingGenerationSnapshot("attempt-1", storage),
            undefined,
        );
        assert.equal(streamPosts, 0);
    });
});
