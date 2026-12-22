import { logger } from "@va/shared/lib/logger";
import { isRecord } from "@va/shared/lib/type-guards";

const STORAGE_KEY = "va:pending-generations";
const SNAPSHOT_MAX_AGE_MS = 30 * 60 * 1000;

export interface PendingGenerationStorage {
    getItem: (key: string) => string | null;
    removeItem: (key: string) => void;
    setItem: (key: string, value: string) => void;
}

export interface PendingGenerationSnapshot {
    collectionKind: "chat" | "investigation";
    content: string;
    conversationId?: string;
    createdAt: number;
    isRegeneration: boolean;
    parentMessageId?: string;
}

export interface PendingGenerationBootstrap {
    generationAttemptId: string;
    snapshot: PendingGenerationSnapshot;
}

type PendingGenerationRegistry = Record<string, PendingGenerationSnapshot>;

const getSessionStorage = (): PendingGenerationStorage | undefined => {
    if (typeof window === "undefined") {
        return undefined;
    }
    try {
        return window.sessionStorage;
    } catch (error) {
        logger.debug("Session storage is unavailable", error);
        return undefined;
    }
};

const parseSnapshot = (
    value: unknown,
): PendingGenerationSnapshot | undefined => {
    if (
        !isRecord(value) ||
        (value.collectionKind !== "chat" &&
            value.collectionKind !== "investigation") ||
        typeof value.content !== "string" ||
        typeof value.createdAt !== "number" ||
        !Number.isFinite(value.createdAt) ||
        typeof value.isRegeneration !== "boolean" ||
        (value.conversationId !== undefined &&
            typeof value.conversationId !== "string") ||
        (value.parentMessageId !== undefined &&
            typeof value.parentMessageId !== "string")
    ) {
        return undefined;
    }
    return {
        collectionKind: value.collectionKind,
        content: value.content,
        createdAt: value.createdAt,
        isRegeneration: value.isRegeneration,
        ...(value.conversationId === undefined
            ? {}
            : { conversationId: value.conversationId }),
        ...(value.parentMessageId === undefined
            ? {}
            : { parentMessageId: value.parentMessageId }),
    };
};

const writeRegistry = (
    storage: PendingGenerationStorage,
    registry: PendingGenerationRegistry,
): void => {
    if (Object.keys(registry).length === 0) {
        storage.removeItem(STORAGE_KEY);
    } else {
        storage.setItem(STORAGE_KEY, JSON.stringify(registry));
    }
};

const readRegistry = (
    storage: PendingGenerationStorage,
    nowMs: number = Date.now(),
): PendingGenerationRegistry => {
    const value = storage.getItem(STORAGE_KEY);
    if (value === null) {
        return {};
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(value);
    } catch {
        storage.removeItem(STORAGE_KEY);
        return {};
    }
    if (!isRecord(parsed)) {
        storage.removeItem(STORAGE_KEY);
        return {};
    }

    const registry: PendingGenerationRegistry = {};
    for (const [generationAttemptId, candidate] of Object.entries(parsed)) {
        const snapshot = parseSnapshot(candidate);
        if (
            snapshot !== undefined &&
            nowMs - snapshot.createdAt <= SNAPSHOT_MAX_AGE_MS
        ) {
            registry[generationAttemptId] = snapshot;
        }
    }
    writeRegistry(storage, registry);
    return registry;
};

export const savePendingGenerationSnapshot = (
    generationAttemptId: string,
    snapshot: PendingGenerationSnapshot,
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
): void => {
    if (storage === undefined) {
        return;
    }
    try {
        writeRegistry(storage, {
            ...readRegistry(storage),
            [generationAttemptId]: snapshot,
        });
    } catch (error) {
        logger.debug("Could not persist pending generation snapshot", error);
    }
};

export const loadPendingGenerationSnapshot = (
    generationAttemptId: string,
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
    nowMs: number = Date.now(),
): PendingGenerationSnapshot | undefined => {
    if (storage === undefined) {
        return undefined;
    }
    try {
        return readRegistry(storage, nowMs)[generationAttemptId];
    } catch (error) {
        logger.debug("Could not restore pending generation snapshot", error);
        return undefined;
    }
};

export const loadPendingGenerationBootstrap = (
    collectionKind: PendingGenerationSnapshot["collectionKind"],
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
    nowMs: number = Date.now(),
): PendingGenerationBootstrap | undefined => {
    if (storage === undefined) {
        return undefined;
    }
    try {
        return Object.entries(readRegistry(storage, nowMs))
            .flatMap(([generationAttemptId, snapshot]) =>
                snapshot.collectionKind === collectionKind &&
                snapshot.conversationId === undefined
                    ? [{ generationAttemptId, snapshot }]
                    : [],
            )
            .toSorted(
                (left, right) =>
                    right.snapshot.createdAt - left.snapshot.createdAt,
            )[0];
    } catch (error) {
        logger.debug("Could not find pending generation snapshot", error);
        return undefined;
    }
};

export const bindPendingGenerationSnapshotToConversation = (
    generationAttemptId: string,
    conversationId: string,
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
): void => {
    if (storage === undefined) {
        return;
    }
    try {
        const registry = readRegistry(storage);
        const snapshot = registry[generationAttemptId];
        if (
            snapshot === undefined ||
            snapshot.conversationId === conversationId
        ) {
            return;
        }
        registry[generationAttemptId] = { ...snapshot, conversationId };
        writeRegistry(storage, registry);
    } catch (error) {
        logger.debug("Could not bind pending generation snapshot", error);
    }
};

export const removePendingGenerationSnapshotsForConversation = (
    conversationId: string,
    exceptGenerationAttemptId?: string,
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
    nowMs: number = Date.now(),
): void => {
    if (storage === undefined) {
        return;
    }
    try {
        const registry = Object.fromEntries(
            Object.entries(readRegistry(storage, nowMs)).filter(
                ([generationAttemptId, snapshot]) =>
                    snapshot.conversationId !== conversationId ||
                    generationAttemptId === exceptGenerationAttemptId,
            ),
        );
        writeRegistry(storage, registry);
    } catch (error) {
        logger.debug("Could not clean pending generation snapshots", error);
    }
};

export const removePendingGenerationSnapshot = (
    generationAttemptId: string,
    storage: PendingGenerationStorage | undefined = getSessionStorage(),
): void => {
    if (storage === undefined) {
        return;
    }
    try {
        const registry = Object.fromEntries(
            Object.entries(readRegistry(storage)).filter(
                ([item]) => item !== generationAttemptId,
            ),
        );
        writeRegistry(storage, registry);
    } catch (error) {
        logger.debug("Could not remove pending generation snapshot", error);
    }
};
