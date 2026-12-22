import { handleFetchError } from "@va/shared/lib/api-client";
import { useCallback, useState } from "react";

import type { AuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { useAsyncData } from "../../lib/hooks/use-async-data";
import {
    fetchRagDocumentExclusionEvents,
    fetchRagDocuments,
    fetchRagDocumentTree,
} from "../lib/api";
import type {
    ResourceExclusionFilter,
    ResourceSourceFilter,
} from "../lib/diagnostic-search-state";
import { getSourceTypesForFilter } from "../lib/resource-utils";
import type { ResourcesListSortBy, ResourcesView } from "../lib/search-state";
import type {
    RagDocumentExclusionEvent,
    RagDocumentExclusionEventSortBy,
    RagDocumentSummary,
    RagDocumentTreeNode,
} from "../types";

interface UseResourcesBrowserDataParams {
    api: AuthenticatedApi;
    descending: boolean;
    exclusion: ResourceExclusionFilter;
    historySortBy: RagDocumentExclusionEventSortBy;
    listSortBy: ResourcesListSortBy;
    offset: number;
    pageSize: number;
    query: string;
    refreshVersion: number;
    sourceFilter: ResourceSourceFilter;
    view: ResourcesView;
}

export interface ResourcesBrowserData {
    documents: RagDocumentSummary[];
    documentsError: string | undefined;
    documentsLoading: boolean;
    documentsTotal: number;
    historyError: string | undefined;
    historyEvents: RagDocumentExclusionEvent[];
    historyLoading: boolean;
    historyTotal: number;
    onTreeNodeOpenChange: (nodeId: string, open: boolean) => void;
    openTreeNodeIds: Set<string>;
    retryDocuments: () => void;
    retryHistory: () => void;
    retryTree: () => void;
    tree: RagDocumentTreeNode[];
    treeError: string | undefined;
    treeLoading: boolean;
}

const EMPTY_DOCUMENTS = {
    excluded: { chunks: 0, documents: 0, tokens: 0 },
    items: [],
    total: 0,
};
const EMPTY_HISTORY = { items: [], total: 0 };
const EMPTY_TREE: RagDocumentTreeNode[] = [];

const contextualError = (error: unknown, context: string): Error =>
    new Error(handleFetchError(error, context), { cause: error });

const collectDefaultOpenTreeNodeIds = (
    nodes: RagDocumentTreeNode[],
    depth = 0,
): Set<string> => {
    const openNodeIds = new Set<string>();

    for (const node of nodes) {
        if (node.children.length > 0) {
            if (depth <= 1) {
                openNodeIds.add(node.id);
            }
            for (const childId of collectDefaultOpenTreeNodeIds(
                node.children,
                depth + 1,
            )) {
                openNodeIds.add(childId);
            }
        }
    }

    return openNodeIds;
};

export const useResourcesBrowserData = ({
    api,
    descending,
    exclusion,
    historySortBy,
    listSortBy,
    offset,
    pageSize,
    query,
    refreshVersion,
    sourceFilter,
    view,
}: UseResourcesBrowserDataParams): ResourcesBrowserData => {
    const loadDocuments = useCallback(
        async (signal: AbortSignal) => {
            try {
                return await fetchRagDocuments(
                    api,
                    {
                        descending,
                        exclusion,
                        limit: pageSize,
                        offset,
                        search: query,
                        searchMode: "exact",
                        sortBy: listSortBy,
                        types: getSourceTypesForFilter(sourceFilter),
                    },
                    signal,
                );
            } catch (error: unknown) {
                throw contextualError(error, "Loading documents");
            }
        },
        [
            api,
            descending,
            exclusion,
            listSortBy,
            offset,
            pageSize,
            query,
            sourceFilter,
        ],
    );
    const documents = useAsyncData({
        clearDataOnError: true,
        enabled: view === "documents",
        errorMessage: "Loading documents failed.",
        initialData: EMPTY_DOCUMENTS,
        load: loadDocuments,
        requestKey: refreshVersion,
    });

    const loadHistory = useCallback(
        async (signal: AbortSignal) => {
            try {
                return await fetchRagDocumentExclusionEvents(
                    api,
                    {
                        action: exclusion,
                        descending,
                        limit: pageSize,
                        offset,
                        search: query,
                        sortBy: historySortBy,
                        types: getSourceTypesForFilter(sourceFilter),
                    },
                    signal,
                );
            } catch (error: unknown) {
                throw contextualError(error, "Loading history");
            }
        },
        [
            api,
            descending,
            exclusion,
            historySortBy,
            offset,
            pageSize,
            query,
            sourceFilter,
        ],
    );
    const history = useAsyncData({
        clearDataOnError: true,
        enabled: view === "history",
        errorMessage: "Loading history failed.",
        initialData: EMPTY_HISTORY,
        load: loadHistory,
        requestKey: refreshVersion,
    });

    const loadTree = useCallback(
        async (signal: AbortSignal): Promise<RagDocumentTreeNode[]> => {
            try {
                return await fetchRagDocumentTree(api, exclusion, signal);
            } catch (error: unknown) {
                throw contextualError(error, "Loading document tree");
            }
        },
        [api, exclusion],
    );
    const tree = useAsyncData({
        clearDataOnError: true,
        enabled: view === "folders",
        errorMessage: "Loading document tree failed.",
        initialData: EMPTY_TREE,
        load: loadTree,
        requestKey: refreshVersion,
    });
    const [openTreeState, setOpenTreeState] = useState<{
        nodeIds: Set<string>;
        tree: RagDocumentTreeNode[];
    }>(() => ({ nodeIds: new Set(), tree: EMPTY_TREE }));
    const openTreeNodeIds =
        openTreeState.tree === tree.data
            ? openTreeState.nodeIds
            : collectDefaultOpenTreeNodeIds(tree.data);
    const onTreeNodeOpenChange = useCallback(
        (nodeId: string, open: boolean): void => {
            setOpenTreeState(() => {
                const next = new Set(openTreeNodeIds);
                if (open) {
                    next.add(nodeId);
                } else {
                    next.delete(nodeId);
                }
                return { nodeIds: next, tree: tree.data };
            });
        },
        [openTreeNodeIds, tree.data],
    );

    return {
        documents: documents.data.items,
        documentsError: documents.error,
        documentsLoading: documents.loading,
        documentsTotal: documents.data.total,
        historyError: history.error,
        historyEvents: history.data.items,
        historyLoading: history.loading,
        historyTotal: history.data.total,
        onTreeNodeOpenChange,
        openTreeNodeIds,
        retryDocuments: documents.refresh,
        retryHistory: history.refresh,
        retryTree: tree.refresh,
        tree: tree.data,
        treeError: tree.error,
        treeLoading: tree.loading,
    };
};
