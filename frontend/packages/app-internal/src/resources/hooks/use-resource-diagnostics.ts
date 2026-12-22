import { toast } from "@va/shared/components/ui/toast";
import { handleFetchError } from "@va/shared/lib/api-client";
import { useCallback, useEffect, useState } from "react";

import type { AuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { useAsyncData } from "../../lib/hooks/use-async-data";
import {
    fetchRagChunks,
    fetchRagDocumentFileExtensions,
    fetchRagDocuments,
    searchRagDocumentChunksBySimilarity,
} from "../lib/api";
import type {
    ResourceDiagnosticSearch,
    ResourceExclusionFilter,
    ResourceSourceFilter,
} from "../lib/diagnostic-search-state";
import { getSourceTypesForFilter } from "../lib/resource-utils";
import type {
    RagChunkListItem,
    RagChunkSortBy,
    RagDocumentDetailData,
    RagDocumentListSortBy,
    RagDocumentSimilarityMatch,
    RagDocumentSummary,
} from "../types";
import { useResourceDocument } from "./use-resource-document";

type DiagnosticTool = "retrieval" | "chunks";

interface UseResourceDiagnosticsParams {
    api: AuthenticatedApi;
    chunkSortBy: RagChunkSortBy;
    descending: boolean;
    documentSortBy: RagDocumentListSortBy;
    exclusion: ResourceExclusionFilter;
    fileExtension: string;
    offset: number;
    pageSize: ResourceDiagnosticSearch["pageSize"];
    query: string;
    refreshCount: number;
    searchMode: ResourceDiagnosticSearch["searchMode"];
    sourceFilter: ResourceSourceFilter;
    tool: DiagnosticTool | undefined;
}

export interface ResourceDiagnosticsState {
    chunkDocumentDetail: RagDocumentDetailData | undefined;
    chunkDocumentError: string | undefined;
    chunkDocumentLoading: boolean;
    chunks: RagChunkListItem[];
    chunksError: string | undefined;
    chunksLoading: boolean;
    chunksTotal: number;
    documents: RagDocumentSummary[];
    error: string | undefined;
    fileExtensions: string[];
    hasLoaded: boolean;
    loading: boolean;
    retryChunkDocument: () => void;
    retryChunks: () => void;
    retryRetrieval: () => void;
    selectedChunk: RagChunkListItem | undefined;
    selectChunk: (chunkId: string) => void;
    setShowChunkDocumentContext: (show: boolean) => void;
    showChunkDocumentContext: boolean;
    similarityMatches: RagDocumentSimilarityMatch[];
    total: number;
}

interface RetrievalData {
    documents: RagDocumentSummary[];
    similarityMatches: RagDocumentSimilarityMatch[];
    total: number;
}

const EMPTY_RETRIEVAL_DATA: RetrievalData = {
    documents: [],
    similarityMatches: [],
    total: 0,
};
const EMPTY_CHUNKS_DATA = { items: [], total: 0 };
const EMPTY_FILE_EXTENSIONS: string[] = [];

const contextualError = (error: unknown, context: string): Error =>
    new Error(handleFetchError(error, context), { cause: error });

export const useResourceDiagnostics = ({
    api,
    chunkSortBy,
    descending,
    documentSortBy,
    exclusion,
    fileExtension,
    offset,
    pageSize,
    query,
    refreshCount,
    searchMode,
    sourceFilter,
    tool,
}: UseResourceDiagnosticsParams): ResourceDiagnosticsState => {
    const [selectedChunkId, setSelectedChunkId] = useState<
        string | undefined
    >();
    const [showChunkDocumentContext, setShowChunkDocumentContext] =
        useState(false);
    const isSimilarityMode = searchMode === "similarity";
    const isFullTextMode = searchMode === "full_text";

    const loadRetrieval = useCallback(
        async (signal: AbortSignal): Promise<RetrievalData> => {
            try {
                if (isSimilarityMode) {
                    const response =
                        query.trim() === ""
                            ? { items: [], total: 0 }
                            : await searchRagDocumentChunksBySimilarity(
                                  api,
                                  {
                                      exclusion,
                                      fileExtension,
                                      limit: pageSize,
                                      query,
                                      types: getSourceTypesForFilter(
                                          sourceFilter,
                                      ),
                                  },
                                  signal,
                              );
                    return {
                        documents: [],
                        similarityMatches: response.items,
                        total: response.total,
                    };
                }

                const response =
                    isFullTextMode && query.trim() === ""
                        ? { items: [], total: 0 }
                        : await fetchRagDocuments(
                              api,
                              {
                                  descending,
                                  exclusion,
                                  fileExtension,
                                  limit: pageSize,
                                  offset,
                                  search: query,
                                  searchMode: isFullTextMode
                                      ? "full_text"
                                      : "exact",
                                  sortBy: documentSortBy,
                                  types: getSourceTypesForFilter(sourceFilter),
                              },
                              signal,
                          );
                return {
                    documents: response.items,
                    similarityMatches: [],
                    total: response.total,
                };
            } catch (error: unknown) {
                throw contextualError(error, "Loading documents");
            }
        },
        [
            api,
            descending,
            documentSortBy,
            exclusion,
            fileExtension,
            isFullTextMode,
            isSimilarityMode,
            offset,
            pageSize,
            query,
            sourceFilter,
        ],
    );
    const retrieval = useAsyncData({
        clearDataOnError: true,
        enabled: tool === "retrieval",
        errorMessage: "Loading documents failed.",
        initialData: EMPTY_RETRIEVAL_DATA,
        load: loadRetrieval,
        requestKey: refreshCount,
    });

    const loadFileExtensions = useCallback(
        async (signal: AbortSignal): Promise<string[]> => {
            try {
                const response = await fetchRagDocumentFileExtensions(
                    api,
                    signal,
                );
                return response.extensions;
            } catch (error: unknown) {
                throw contextualError(
                    error,
                    "Loading document file extensions",
                );
            }
        },
        [api],
    );
    const fileExtensions = useAsyncData({
        clearDataOnError: true,
        enabled: tool !== undefined,
        errorMessage: "Loading document file extensions failed.",
        initialData: EMPTY_FILE_EXTENSIONS,
        load: loadFileExtensions,
        requestKey: refreshCount,
    });

    useEffect(() => {
        if (fileExtensions.error !== undefined) {
            toast.add({
                priority: "high",
                title: fileExtensions.error,
                type: "error",
            });
        }
    }, [fileExtensions.error]);

    const loadChunks = useCallback(
        async (signal: AbortSignal) => {
            try {
                return await fetchRagChunks(
                    api,
                    {
                        descending,
                        exclusion,
                        fileExtension,
                        limit: pageSize,
                        offset,
                        search: query,
                        sortBy: chunkSortBy,
                        types: getSourceTypesForFilter(sourceFilter),
                    },
                    signal,
                );
            } catch (error: unknown) {
                throw contextualError(error, "Loading chunks");
            }
        },
        [
            api,
            chunkSortBy,
            descending,
            exclusion,
            fileExtension,
            offset,
            pageSize,
            query,
            sourceFilter,
        ],
    );
    const chunks = useAsyncData({
        clearDataOnError: true,
        enabled: tool === "chunks",
        errorMessage: "Loading chunks failed.",
        initialData: EMPTY_CHUNKS_DATA,
        load: loadChunks,
        requestKey: refreshCount,
    });
    const selectedChunk = chunks.loading
        ? undefined
        : (chunks.data.items.find((chunk) => chunk.id === selectedChunkId) ??
          chunks.data.items[0]);
    const chunkDocumentId =
        tool === "chunks" && showChunkDocumentContext
            ? selectedChunk?.document.id
            : undefined;
    const chunkDocument = useResourceDocument({
        api,
        documentId: chunkDocumentId,
        refreshVersion: refreshCount,
    });

    return {
        chunkDocumentDetail: chunkDocument.detail,
        chunkDocumentError: chunkDocument.error,
        chunkDocumentLoading: chunkDocument.loading,
        chunks: chunks.data.items,
        chunksError: chunks.error,
        chunksLoading: chunks.loading,
        chunksTotal: chunks.data.total,
        documents: retrieval.data.documents,
        error: retrieval.error,
        fileExtensions: fileExtensions.data,
        hasLoaded: retrieval.hasLoaded,
        loading: retrieval.loading,
        retryChunkDocument: chunkDocument.retry,
        retryChunks: chunks.refresh,
        retryRetrieval: retrieval.refresh,
        selectedChunk,
        selectChunk: setSelectedChunkId,
        setShowChunkDocumentContext,
        showChunkDocumentContext,
        similarityMatches: retrieval.data.similarityMatches,
        total: retrieval.data.total,
    };
};
