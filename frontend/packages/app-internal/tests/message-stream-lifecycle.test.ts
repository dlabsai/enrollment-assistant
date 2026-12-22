import assert from "node:assert/strict";

import { describe, it } from "vitest";

import type { AuthenticatedApi } from "../src/auth/hooks/use-authenticated-api";
import { sendMessageStream } from "../src/chat/lib/api";

type StreamCallbacks = Parameters<typeof sendMessageStream>[2];

const assistantEvent = [
    "event: assistant_message",
    'data: {"assistant_message_id":"assistant-1","assistant_message":"Answer"}',
    "",
    "",
].join("\n");

const callbacks = (): StreamCallbacks => ({
    onChatId: (): void => undefined,
    onSensitiveInputDetected: (): void => undefined,
    onTitleUpdate: (): void => undefined,
    onAgentStage: (): void => undefined,
    onToolCall: (): void => undefined,
    onThinking: (): void => undefined,
    onAssistantMessage: (): void => undefined,
    onGroundingSources: (): void => undefined,
    onError: (): void => undefined,
});

const consume = async (
    body: string,
    eventCallbacks = callbacks(),
): Promise<void> => {
    const api = {
        postStream: async (): Promise<Response> => new Response(body),
    } satisfies Pick<AuthenticatedApi, "postStream">;
    await sendMessageStream(
        api,
        {
            userMessage: "Question",
            generationAttemptId: "attempt-1",
        },
        eventCallbacks,
    );
};

describe("primary message stream lifecycle", () => {
    it("rejects EOF before an assistant or generation failure", async () => {
        await assert.rejects(
            consume(
                'event: conversation\ndata: {"conversation_id":"chat-1"}\n\n',
            ),
            /ended before a primary outcome/u,
        );
    });

    it("rejects a second primary outcome", async () => {
        const failureEvent = [
            "event: error",
            'data: {"code":"message_generation_failed","message":"The response could not be completed.","retryable":true}',
            "",
            "",
        ].join("\n");

        await assert.rejects(
            consume(`${assistantEvent}${failureEvent}`),
            /multiple primary outcomes/u,
        );
    });

    it("accepts sensitive-input detection as a terminal outcome", async () => {
        const detected: {
            message: string;
            redactedUserPrompt: string;
            detectedCategories: string[];
        }[] = [];
        const eventCallbacks = {
            ...callbacks(),
            onSensitiveInputDetected: (
                payload: (typeof detected)[number],
            ): void => {
                detected.push(payload);
            },
        };
        const sensitiveInputEvent = [
            "event: sensitive_input_detected",
            'data: {"message":"Remove sensitive information.","redacted_user_prompt":"Student [REDACTED_STUDENT_ID] needs help.","detected_categories":["student_id"],"redaction_count":1}',
            "",
            "",
        ].join("\n");

        await consume(sensitiveInputEvent, eventCallbacks);

        assert.deepEqual(detected, [
            {
                message: "Remove sensitive information.",
                redactedUserPrompt: "Student [REDACTED_STUDENT_ID] needs help.",
                detectedCategories: ["student_id"],
                redactionCount: 1,
            },
        ]);
    });

    it("rejects sensitive-input detection without a category", async () => {
        const sensitiveInputEvent = [
            "event: sensitive_input_detected",
            'data: {"message":"Remove sensitive information.","redacted_user_prompt":"Redacted","detected_categories":[],"redaction_count":1}',
            "",
            "",
        ].join("\n");

        await assert.rejects(
            consume(sensitiveInputEvent),
            /Invalid sensitive_input_detected payload/u,
        );
    });

    it("does not deliver a malformed assistant payload", async () => {
        let assistantCalls = 0;
        const eventCallbacks = {
            ...callbacks(),
            onAssistantMessage: (): void => {
                assistantCalls += 1;
            },
        };
        const malformedAssistant = [
            "event: assistant_message",
            'data: {"assistant_message_id":"assistant-1","assistant_message":"Answer","tool_sources_used":{}}',
            "",
            "",
        ].join("\n");

        await assert.rejects(
            consume(malformedAssistant, eventCallbacks),
            /Invalid tool_sources_used payload/u,
        );
        assert.equal(assistantCalls, 0);
    });

    it("keeps the delivered assistant primary when a later grounding patch is malformed", async () => {
        let assistantCalls = 0;
        const eventCallbacks = {
            ...callbacks(),
            onAssistantMessage: (): void => {
                assistantCalls += 1;
            },
        };
        const malformedGrounding = [
            "event: grounding_sources",
            'data: {"assistant_message_id":"assistant-1","grounding_sources_used":{},"grounding_source_status":"failed"}',
            "",
            "",
        ].join("\n");

        await assert.rejects(
            consume(`${assistantEvent}${malformedGrounding}`, eventCallbacks),
            /Invalid grounding_sources_used payload/u,
        );
        assert.equal(assistantCalls, 1);
    });
});
