import assert from "node:assert/strict";

import { describe, it } from "vitest";

import {
    buildGenerationActivityUpdate,
    buildObservedGenerationActivity,
} from "../src/chat/lib/generation-activity";
import type { GenerationAttemptRecord } from "../src/chat/lib/generation-attempt";

describe("generation activity", () => {
    it("restores completed agents and tool names while timing the active agent", () => {
        const attempt: GenerationAttemptRecord = {
            generation_attempt_id: "attempt-1",
            status: "pending",
            conversation_id: "chat-1",
            active_agent_stage: "guardrails",
            active_agent_iteration: 1,
            active_agent_elapsed_ms: 3000,
            activity_events: [
                {
                    event: "agent_stage",
                    sequence: 1,
                    stage: "chatbot",
                    status: "start",
                    iteration: 1,
                },
                {
                    event: "tool_call",
                    sequence: 2,
                    stage: "chatbot",
                    status: "start",
                    iteration: 1,
                    tool_call_id: "tool-1",
                    tool_name: "find_document_chunks",
                },
                {
                    event: "tool_call",
                    sequence: 3,
                    stage: "chatbot",
                    status: "end",
                    iteration: 1,
                    tool_call_id: "tool-1",
                    tool_name: "find_document_chunks",
                },
                {
                    event: "agent_stage",
                    sequence: 4,
                    stage: "chatbot",
                    status: "end",
                    iteration: 1,
                    duration_ms: 8000,
                },
                {
                    event: "agent_stage",
                    sequence: 5,
                    stage: "guardrails",
                    status: "start",
                    iteration: 1,
                },
            ],
        };

        const result = buildObservedGenerationActivity(attempt, 10_000);

        assert.deepEqual(
            result.activityLog.map(({ id, label, status }) => ({
                id,
                label,
                status,
            })),
            [
                {
                    id: "agent:chatbot:1",
                    label: "Chatbot agent",
                    status: "complete",
                },
                {
                    id: "tool:tool-1",
                    label: "Using tool: find_document_chunks",
                    status: "complete",
                },
                {
                    id: "agent:guardrails:1",
                    label: "Guardrails agent",
                    status: "in_progress",
                },
            ],
        );
        assert.equal(result.activityLog[0]?.durationMs, 8000);
        assert.equal(result.activityLog[2]?.startedAtMs, 7000);
        assert.equal(result.activityLog[1]?.toolInput, undefined);
        assert.equal(result.activityLog[1]?.toolOutput, undefined);
    });

    it("uses one normalizer for live and reconnected tool status", () => {
        const start = buildGenerationActivityUpdate({
            kind: "tool",
            stage: "chatbot",
            status: "start",
            iteration: 2,
            toolCallId: "tool-1",
            toolName: "retrieve_documents",
            toolInput: { query: "documents" },
        });
        const end = buildGenerationActivityUpdate(
            {
                kind: "tool",
                stage: "chatbot",
                status: "end",
                iteration: 2,
                toolCallId: "tool-1",
                toolName: "retrieve_documents",
                toolOutput: { matches: 3 },
            },
            start.item,
        );

        assert.equal(end.item.id, "tool:tool-1");
        assert.equal(end.item.parentId, "agent:chatbot:2");
        assert.equal(end.item.status, "complete");
        assert.equal(end.item.toolState, "output-available");
        assert.deepEqual(end.item.toolInput, { query: "documents" });
        assert.deepEqual(end.item.toolOutput, { matches: 3 });
    });

    it("restores an active agent when older events were capped", () => {
        const result = buildObservedGenerationActivity(
            {
                generation_attempt_id: "attempt-1",
                status: "pending",
                conversation_id: "chat-1",
                active_agent_stage: "investigation",
                active_agent_elapsed_ms: 2500,
                activity_events: [
                    {
                        event: "tool_call",
                        sequence: 100,
                        status: "end",
                        stage: "investigation",
                        tool_call_id: "tool-100",
                        tool_name: "retrieve_documents",
                    },
                ],
            },
            10_000,
        );

        assert.deepEqual(
            result.activityLog.map((entry) => entry.id),
            ["agent:investigation", "tool:tool-100"],
        );
        assert.equal(result.activityLog[0]?.startedAtMs, 7500);
    });
});
