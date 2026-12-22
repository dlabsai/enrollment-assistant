import type {
    LoadingActivityItem,
    LoadingActivityLogEntry,
    LoadingToolState,
} from "@va/shared/types";

import type { GenerationAttemptRecord } from "./generation-attempt";

export type GenerationAgentStage = "chatbot" | "guardrails" | "investigation";

export type GenerationActivityStatus = "start" | "end" | "error";

export const GENERATION_AGENT_STAGE_LABELS: Record<
    GenerationAgentStage,
    string
> = {
    chatbot: "Chatbot agent",
    guardrails: "Guardrails agent",
    investigation: "Investigation agent",
};

interface GenerationAgentActivityUpdate {
    kind: "agent";
    durationMs?: number;
    iteration?: number;
    stage: GenerationAgentStage;
    startedAtMs?: number;
    status: GenerationActivityStatus;
}

interface GenerationToolActivityUpdate {
    kind: "tool";
    iteration?: number;
    stage?: GenerationAgentStage;
    status: GenerationActivityStatus;
    toolCallId: string;
    toolErrorText?: string;
    toolInput?: unknown;
    toolName?: string;
    toolOutput?: unknown;
}

export type GenerationActivityUpdateEvent =
    GenerationAgentActivityUpdate | GenerationToolActivityUpdate;

interface GenerationActivityUpdate {
    item: LoadingActivityItem;
    logEntry: Omit<LoadingActivityLogEntry, "sequence">;
}

interface ObservedGenerationActivity {
    activityItems: LoadingActivityItem[];
    activityLog: LoadingActivityLogEntry[];
}

const toActivityStatus = (
    status: GenerationActivityStatus,
): LoadingActivityItem["status"] => {
    if (status === "start") {
        return "in_progress";
    }
    return status === "end" ? "complete" : "error";
};

const toToolState = (status: GenerationActivityStatus): LoadingToolState => {
    if (status === "start") {
        return "input-available";
    }
    return status === "error" ? "output-error" : "output-available";
};

const getAgentActivityId = (
    stage: GenerationAgentStage,
    iteration?: number,
): string =>
    iteration === undefined ? `agent:${stage}` : `agent:${stage}:${iteration}`;

export const getGenerationActivityId = (
    event: GenerationActivityUpdateEvent,
): string =>
    event.kind === "agent"
        ? getAgentActivityId(event.stage, event.iteration)
        : `tool:${event.toolCallId}`;

export const buildGenerationActivityUpdate = (
    event: GenerationActivityUpdateEvent,
    existingItem?: LoadingActivityItem,
    existingLog?: LoadingActivityLogEntry,
    nowMs: number = Date.now(),
): GenerationActivityUpdate => {
    const id = getGenerationActivityId(event);
    const status = toActivityStatus(event.status);

    if (event.kind === "agent") {
        const label = GENERATION_AGENT_STAGE_LABELS[event.stage];
        const startedAtMs =
            event.status === "start"
                ? (event.startedAtMs ?? existingLog?.startedAtMs)
                : existingLog?.startedAtMs;
        const durationMs =
            event.status === "start"
                ? undefined
                : (event.durationMs ??
                  existingLog?.durationMs ??
                  (startedAtMs === undefined
                      ? undefined
                      : nowMs - startedAtMs));
        const item: LoadingActivityItem = {
            id,
            label,
            status,
            kind: "agent",
        };
        return {
            item,
            logEntry: {
                ...item,
                startedAtMs,
                durationMs,
            },
        };
    }

    const toolName = event.toolName ?? existingItem?.toolName;
    const label =
        toolName === undefined || toolName === ""
            ? (existingItem?.label ?? "Using tool")
            : `Using tool: ${toolName}`;
    const parentId =
        event.stage === undefined
            ? existingItem?.parentId
            : getAgentActivityId(event.stage, event.iteration);
    const toolErrorText = event.toolErrorText ?? existingItem?.toolErrorText;
    const item: LoadingActivityItem = {
        id,
        label,
        status,
        parentId,
        kind: "tool",
        toolState:
            event.status === "start" || toolErrorText === undefined
                ? toToolState(event.status)
                : "output-error",
        toolName,
        toolInput: event.toolInput ?? existingItem?.toolInput,
        toolOutput: event.toolOutput ?? existingItem?.toolOutput,
        toolErrorText,
    };
    return { item, logEntry: item };
};

export const buildObservedGenerationActivity = (
    attempt: GenerationAttemptRecord,
    nowMs: number = Date.now(),
): ObservedGenerationActivity => {
    const itemsById = new Map<string, LoadingActivityItem>();
    const logById = new Map<string, LoadingActivityLogEntry>();
    const events = (attempt.activity_events ?? []).toSorted(
        (left, right) => left.sequence - right.sequence,
    );

    const applyUpdate = (
        event: GenerationActivityUpdateEvent,
        sequence: number,
    ): void => {
        const id = getGenerationActivityId(event);
        const update = buildGenerationActivityUpdate(
            event,
            itemsById.get(id),
            logById.get(id),
            nowMs,
        );
        itemsById.set(id, update.item);
        logById.set(id, {
            ...update.logEntry,
            sequence: logById.get(id)?.sequence ?? sequence,
        });
    };

    for (const event of events) {
        if (event.event === "agent_stage") {
            const isActive =
                attempt.active_agent_stage === event.stage &&
                (attempt.active_agent_iteration ?? undefined) ===
                    event.iteration;
            const elapsedMs = attempt.active_agent_elapsed_ms;
            applyUpdate(
                {
                    kind: "agent",
                    stage: event.stage,
                    status: event.status,
                    iteration: event.iteration,
                    durationMs: event.duration_ms,
                    startedAtMs:
                        event.status === "start" &&
                        isActive &&
                        typeof elapsedMs === "number" &&
                        Number.isFinite(elapsedMs)
                            ? nowMs - Math.max(0, elapsedMs)
                            : undefined,
                },
                event.sequence,
            );
        } else {
            applyUpdate(
                {
                    kind: "tool",
                    stage: event.stage,
                    status: event.status,
                    iteration: event.iteration,
                    toolCallId: event.tool_call_id,
                    toolName: event.tool_name,
                },
                event.sequence,
            );
        }
    }

    const activeStage = attempt.active_agent_stage ?? undefined;
    if (activeStage !== undefined) {
        const activeIteration = attempt.active_agent_iteration ?? undefined;
        const elapsedMs = attempt.active_agent_elapsed_ms;
        const firstChildSequence = events.find(
            (event) =>
                event.event === "tool_call" &&
                event.stage === activeStage &&
                event.iteration === activeIteration,
        )?.sequence;
        applyUpdate(
            {
                kind: "agent",
                stage: activeStage,
                status: "start",
                iteration: activeIteration,
                startedAtMs:
                    typeof elapsedMs === "number" && Number.isFinite(elapsedMs)
                        ? nowMs - Math.max(0, elapsedMs)
                        : nowMs,
            },
            firstChildSequence === undefined
                ? (events.at(-1)?.sequence ?? 0) + 1
                : firstChildSequence - 0.5,
        );
    }

    const activityLog = [...logById.values()].toSorted(
        (left, right) => left.sequence - right.sequence,
    );
    const activityItems = activityLog.flatMap((entry) => {
        const item = itemsById.get(entry.id);
        return item === undefined ? [] : [item];
    });
    return { activityItems, activityLog };
};
