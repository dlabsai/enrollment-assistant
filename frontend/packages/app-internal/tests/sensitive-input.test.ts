import assert from "node:assert/strict";

import { afterEach, describe, it, vi } from "vitest";

import type { AuthenticatedApi } from "../src/auth/hooks/use-authenticated-api";
import type { PendingGenerationStorage } from "../src/chat/lib/pending-generation-snapshot";
import {
    createChatStore,
    selectCurrentDraft,
    selectCurrentSensitiveInputReview,
} from "../src/chat/lib/store";
import type {
    Chat,
    MessageSendOptions,
    ModelOverrides,
} from "../src/chat/types";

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

const sensitiveInputEvent = [
    "event: sensitive_input_detected",
    'data: {"message":"Remove or redact sensitive information.","redacted_user_prompt":"Student [REDACTED_STUDENT_ID] needs help.","detected_categories":["student_id"],"redaction_count":1}',
    "",
    "",
].join("\n");

const createSensitiveInputApi = (
    requestBodies: unknown[] = [],
    beforeResponse?: (requestCount: number) => Promise<void>,
): AuthenticatedApi =>
    ({
        get: async () => {
            throw new Error("Sensitive input must not trigger reconciliation");
        },
        getBlob: async () => {
            throw new Error("Unexpected blob request");
        },
        post: async () => {
            throw new Error("Unexpected POST");
        },
        postStream: async (_endpoint: string, body: unknown) => {
            requestBodies.push(body);
            await beforeResponse?.(requestBodies.length);
            return new Response(sensitiveInputEvent);
        },
        put: async () => {
            throw new Error("Unexpected PUT");
        },
        delete: async () => {
            throw new Error("Unexpected DELETE");
        },
    }) as AuthenticatedApi;

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("sensitive input", () => {
    it("removes the optimistic chat and restores the redacted draft", async () => {
        const storage = new MemoryStorage();
        vi.stubGlobal("window", { sessionStorage: storage });
        let statusReads = 0;
        const api = createSensitiveInputApi();
        api.get = async () => {
            statusReads += 1;
            throw new Error("Sensitive input must not trigger reconciliation");
        };
        const store = createChatStore(api);

        await store.getState().sendDraftMessage("Student DU123456 needs help.");

        assert.equal(store.getState().currentChatId, undefined);
        assert.equal(store.getState().chats.size, 0);
        assert.equal(
            selectCurrentDraft(store.getState()),
            "Student [REDACTED_STUDENT_ID] needs help.",
        );
        assert.equal(storage.values.size, 0);
        assert.equal(statusReads, 0);
        const review = selectCurrentSensitiveInputReview(store.getState());
        assert.equal(
            review?.message,
            "Remove or redact sensitive information.",
        );
        assert.deepEqual(review?.detectedCategories, ["student_id"]);
        assert.equal(review?.redactionCount, 1);
    });

    it("keeps the review until it is dismissed", async () => {
        vi.stubGlobal("window", { sessionStorage: new MemoryStorage() });
        const store = createChatStore(createSensitiveInputApi());

        await store.getState().sendDraftMessage("Student DU123456 needs help.");
        assert.notEqual(
            selectCurrentSensitiveInputReview(store.getState()),
            undefined,
        );

        store
            .getState()
            .setDraft(undefined, "Student [REDACTED_STUDENT_ID] needs help!");
        assert.notEqual(
            selectCurrentSensitiveInputReview(store.getState()),
            undefined,
        );

        store.getState().dismissSensitiveInputReview(undefined);
        assert.equal(
            selectCurrentSensitiveInputReview(store.getState()),
            undefined,
        );
        assert.equal(
            selectCurrentDraft(store.getState()),
            "Student [REDACTED_STUDENT_ID] needs help!",
        );
    });

    it("abandons the review when the composer is cleared", async () => {
        vi.stubGlobal("window", { sessionStorage: new MemoryStorage() });
        const store = createChatStore(createSensitiveInputApi());

        await store.getState().sendDraftMessage("Student DU123456 needs help.");
        store.getState().setDraft(undefined, "");

        assert.equal(
            selectCurrentSensitiveInputReview(store.getState()),
            undefined,
        );
    });

    const originalChat: Chat = {
        id: "chat-1",
        title: "Existing chat",
        updatedAt: 4,
        isPublic: false,
        messages: [
            {
                id: "user-root",
                role: "user",
                content: "Initial question",
                createdAt: 1,
            },
            {
                id: "assistant-parent",
                role: "assistant",
                content: "Initial answer",
                createdAt: 2,
                parentId: "user-root",
            },
            {
                id: "user-current",
                role: "user",
                content: "Current question",
                createdAt: 3,
                parentId: "assistant-parent",
            },
            {
                id: "assistant-current",
                role: "assistant",
                content: "Current answer",
                createdAt: 4,
                parentId: "user-current",
            },
        ],
        isLoading: false,
        hasUnread: false,
        parentMessageId: "assistant-current",
    };
    const reviewScenarios: {
        name: string;
        options: MessageSendOptions;
        expectedParentMessageId: string;
        expectedRegeneration: boolean;
        expectedOptimisticContents: string[];
    }[] = [
        {
            name: "edit",
            options: {
                parentMessageId: "assistant-parent",
                trimToMessageId: "assistant-parent",
            },
            expectedParentMessageId: "assistant-parent",
            expectedRegeneration: false,
            expectedOptimisticContents: [
                "Initial question",
                "Initial answer",
                "Student [REDACTED_STUDENT_ID] needs help.",
            ],
        },
        {
            name: "regeneration",
            options: {
                parentMessageId: "user-current",
                trimToMessageId: "user-current",
                isRegeneration: true,
            },
            expectedParentMessageId: "user-current",
            expectedRegeneration: true,
            expectedOptimisticContents: [
                "Initial question",
                "Initial answer",
                "Current question",
            ],
        },
    ];

    it.each(reviewScenarios)(
        "restores an existing chat and preserves $name intent for explicit resubmission",
        async ({
            options,
            expectedParentMessageId,
            expectedRegeneration,
            expectedOptimisticContents,
        }) => {
            const storage = new MemoryStorage();
            vi.stubGlobal("window", { sessionStorage: storage });
            const requestBodies: unknown[] = [];
            let releaseSecondResponse: () => void = () => undefined;
            const secondResponseGate = new Promise<void>((resolve) => {
                releaseSecondResponse = resolve;
            });
            const api = createSensitiveInputApi(
                requestBodies,
                async (requestCount) => {
                    if (requestCount === 2) {
                        await secondResponseGate;
                    }
                },
            );
            const store = createChatStore(api);
            store.setState({
                chats: new Map([[originalChat.id, originalChat]]),
                currentChatId: originalChat.id,
            });
            const originalModelOverrides: ModelOverrides = {
                chatbotModel: "original-model",
                chatbotReasoningEffort: "high",
            };

            await store
                .getState()
                .sendMessage(
                    "Student DU123456 needs help.",
                    originalModelOverrides,
                    options,
                );

            assert.deepEqual(
                store.getState().chats.get(originalChat.id),
                originalChat,
            );
            assert.equal(
                selectCurrentDraft(store.getState()),
                "Student [REDACTED_STUDENT_ID] needs help.",
            );

            const resubmissionPromise = store
                .getState()
                .sendDraftMessage("Student [REDACTED_STUDENT_ID] needs help.", {
                    chatbotModel: "changed-model",
                });
            await vi.waitFor(() => {
                assert.equal(requestBodies.length, 2);
            });
            assert.deepEqual(
                store
                    .getState()
                    .chats.get(originalChat.id)
                    ?.messages.map((message) => message.content),
                expectedOptimisticContents,
            );

            const resubmission = requestBodies[1] as Record<string, unknown>;
            assert.equal(resubmission.conversation_id, originalChat.id);
            assert.equal(
                resubmission.parent_message_id,
                expectedParentMessageId,
            );
            assert.equal(resubmission.chatbot_model, "original-model");
            assert.equal(resubmission.chatbot_reasoning_effort, "high");
            assert.equal(
                resubmission.is_regeneration === true,
                expectedRegeneration,
            );
            releaseSecondResponse();
            await resubmissionPromise;
        },
    );
});
