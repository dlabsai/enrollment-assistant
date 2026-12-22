import type { ChatDetailResponse } from "../types";
import type {
    GenerationActivityStatus,
    GenerationAgentStage,
} from "./generation-activity";

interface GenerationAgentActivityEvent {
    event: "agent_stage";
    sequence: number;
    status: GenerationActivityStatus;
    stage: GenerationAgentStage;
    iteration?: number;
    duration_ms?: number;
}

interface GenerationToolActivityEvent {
    event: "tool_call";
    sequence: number;
    status: GenerationActivityStatus;
    stage?: GenerationAgentStage;
    iteration?: number;
    tool_call_id: string;
    tool_name?: string;
}

type GenerationActivityEvent =
    GenerationAgentActivityEvent | GenerationToolActivityEvent;

export interface GenerationAttemptRecord {
    generation_attempt_id: string;
    status: "pending" | "completed" | "failed";
    conversation_id: string;
    user_message_id?: string | null;
    assistant_message_id?: string | null;
    active_agent_stage?: GenerationAgentStage | null;
    active_agent_iteration?: number | null;
    active_agent_elapsed_ms?: number | null;
    activity_events?: GenerationActivityEvent[] | null;
}

export type GenerationAttemptReconciliation =
    | {
          status: "recovered";
          conversationId: string;
          detail: ChatDetailResponse;
      }
    | { status: "retryable"; conversationId: string }
    | {
          status: "pending";
          conversationId: string;
          attempt: GenerationAttemptRecord;
      }
    | { status: "unavailable"; error: unknown; conversationId?: string };

export interface GenerationAttemptObservationOptions {
    pollIntervalMs?: number;
    signal?: AbortSignal;
    shouldContinue?: () => boolean;
    onPending?: (attempt: GenerationAttemptRecord) => void;
}

export type GenerationAttemptObservation =
    | Extract<GenerationAttemptReconciliation, { status: "recovered" }>
    | Extract<GenerationAttemptReconciliation, { status: "retryable" }>
    | { status: "cancelled" };

const waitForNextAttemptCheck = async (
    delayMs: number,
    signal?: AbortSignal,
): Promise<boolean> => {
    if (signal?.aborted === true) {
        return false;
    }

    return new Promise((resolve) => {
        const timer: { value?: ReturnType<typeof setTimeout> } = {};
        const handleAbort = (): void => {
            if (timer.value !== undefined) {
                clearTimeout(timer.value);
            }
            resolve(false);
        };
        timer.value = setTimeout(() => {
            signal?.removeEventListener("abort", handleAbort);
            resolve(true);
        }, delayMs);
        signal?.addEventListener("abort", handleAbort, { once: true });
    });
};

export const reconcileGenerationAttempt = async (
    loadAttempt: () => Promise<GenerationAttemptRecord>,
    loadConversationDetail: (
        conversationId: string,
        assistantMessageId: string,
    ) => Promise<ChatDetailResponse>,
): Promise<GenerationAttemptReconciliation> => {
    let attempt: GenerationAttemptRecord;
    try {
        attempt = await loadAttempt();
    } catch (error) {
        return { status: "unavailable", error };
    }

    if (attempt.status === "failed") {
        return {
            status: "retryable",
            conversationId: attempt.conversation_id,
        };
    }
    if (attempt.status === "pending") {
        return {
            status: "pending",
            conversationId: attempt.conversation_id,
            attempt,
        };
    }

    const assistantMessageId = attempt.assistant_message_id;
    if (assistantMessageId === undefined || assistantMessageId === null) {
        return {
            status: "unavailable",
            conversationId: attempt.conversation_id,
            error: new TypeError(
                "Completed generation attempt has no assistant message",
            ),
        };
    }

    try {
        const detail = await loadConversationDetail(
            attempt.conversation_id,
            assistantMessageId,
        );
        if (
            !detail.messages.some(
                (message) => message.id === assistantMessageId,
            )
        ) {
            throw new TypeError(
                "Completed generation attempt response is absent from conversation detail",
            );
        }
        return {
            status: "recovered",
            conversationId: attempt.conversation_id,
            detail,
        };
    } catch (error) {
        return {
            status: "unavailable",
            conversationId: attempt.conversation_id,
            error,
        };
    }
};

export const observeGenerationAttemptUntilSettled = async (
    loadAttempt: () => Promise<GenerationAttemptRecord>,
    loadConversationDetail: (
        conversationId: string,
        assistantMessageId: string,
    ) => Promise<ChatDetailResponse>,
    options: GenerationAttemptObservationOptions = {},
): Promise<GenerationAttemptObservation> => {
    const shouldContinue = options.shouldContinue ?? ((): boolean => true);
    const isCancelled = (): boolean =>
        options.signal?.aborted === true || !shouldContinue();

    while (!isCancelled()) {
        // Polls are intentionally serial so one attempt read cannot overtake another.
        // eslint-disable-next-line no-await-in-loop
        const reconciliation = await reconcileGenerationAttempt(
            loadAttempt,
            loadConversationDetail,
        );
        if (isCancelled()) {
            return { status: "cancelled" };
        }
        if (
            reconciliation.status === "recovered" ||
            reconciliation.status === "retryable"
        ) {
            return reconciliation;
        }
        if (reconciliation.status === "pending") {
            options.onPending?.(reconciliation.attempt);
        }

        // eslint-disable-next-line no-await-in-loop
        const shouldPollAgain = await waitForNextAttemptCheck(
            options.pollIntervalMs ?? 1000,
            options.signal,
        );
        if (!shouldPollAgain) {
            return { status: "cancelled" };
        }
    }

    return { status: "cancelled" };
};
