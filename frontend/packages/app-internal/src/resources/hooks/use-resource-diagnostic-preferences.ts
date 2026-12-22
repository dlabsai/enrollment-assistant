import {
    type Dispatch,
    type SetStateAction,
    useCallback,
    useEffect,
    useState,
} from "react";

import {
    EXPAND_ALL_CHUNKS_STORAGE_KEY,
    getStoredBooleanPreference,
    getStoredMarkdownViewMode,
    MARKDOWN_VIEW_MODE_STORAGE_KEY,
    type MarkdownViewMode,
    SHOW_CHUNKS_PANE_STORAGE_KEY,
} from "../lib/resource-utils";

export interface ResourceDiagnosticPreferences {
    expandAllChunks: boolean;
    expandedChunkIds: Set<string>;
    markdownViewMode: MarkdownViewMode;
    setAllChunksExpanded: (checked: boolean) => void;
    setChunkExpanded: (chunkId: string, open: boolean) => void;
    setMarkdownViewMode: Dispatch<SetStateAction<MarkdownViewMode>>;
    setShowChunksPane: Dispatch<SetStateAction<boolean>>;
    showChunksPane: boolean;
}

export const useResourceDiagnosticPreferences = (
    documentId: string | undefined,
): ResourceDiagnosticPreferences => {
    const [markdownViewMode, setMarkdownViewMode] = useState<MarkdownViewMode>(
        getStoredMarkdownViewMode,
    );
    const [showChunksPane, setShowChunksPane] = useState(() =>
        getStoredBooleanPreference(SHOW_CHUNKS_PANE_STORAGE_KEY, true),
    );
    const [expandAllChunks, setExpandAllChunks] = useState(() =>
        getStoredBooleanPreference(EXPAND_ALL_CHUNKS_STORAGE_KEY, false),
    );
    const [expandedChunkIdsByDocument, setExpandedChunkIdsByDocument] =
        useState<Record<string, Set<string> | undefined>>({});

    useEffect(() => {
        window.localStorage.setItem(
            SHOW_CHUNKS_PANE_STORAGE_KEY,
            String(showChunksPane),
        );
    }, [showChunksPane]);

    useEffect(() => {
        window.localStorage.setItem(
            EXPAND_ALL_CHUNKS_STORAGE_KEY,
            String(expandAllChunks),
        );
    }, [expandAllChunks]);

    useEffect(() => {
        window.localStorage.setItem(
            MARKDOWN_VIEW_MODE_STORAGE_KEY,
            markdownViewMode,
        );
    }, [markdownViewMode]);

    const expandedChunkIds =
        documentId === undefined
            ? new Set<string>()
            : (expandedChunkIdsByDocument[documentId] ?? new Set<string>());
    const setAllChunksExpanded = useCallback(
        (checked: boolean): void => {
            setExpandAllChunks(checked);
            if (documentId !== undefined && !checked) {
                setExpandedChunkIdsByDocument((current) => ({
                    ...current,
                    [documentId]: new Set(),
                }));
            }
        },
        [documentId],
    );
    const setChunkExpanded = useCallback(
        (chunkId: string, open: boolean): void => {
            if (documentId === undefined) {
                return;
            }
            setExpandedChunkIdsByDocument((current) => {
                const next = new Set(current[documentId]);
                if (open) {
                    next.add(chunkId);
                } else {
                    next.delete(chunkId);
                }
                return { ...current, [documentId]: next };
            });
        },
        [documentId],
    );

    return {
        expandAllChunks,
        expandedChunkIds,
        markdownViewMode,
        setAllChunksExpanded,
        setChunkExpanded,
        setMarkdownViewMode,
        setShowChunksPane,
        showChunksPane,
    };
};
