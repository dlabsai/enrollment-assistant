import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@va/shared/components/ui/select";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@va/shared/components/ui/tabs";
import type { JSX } from "react";

import type { ResourceDiagnosticsState } from "../hooks/use-resource-diagnostics";
import {
    isResourceChunkSortBy,
    isResourceDiagnosticSortBy,
    type ResourceExclusionFilter,
} from "../lib/diagnostic-search-state";
import { CONTENT_STATUS_FILTER_OPTIONS } from "../lib/resource-filter-options";
import type { ResourcesSearch } from "../lib/search-state";
import { ResourceChunkDiagnostics } from "./resource-chunk-diagnostics";
import type { NavigateWithDiagnosticSearch } from "./resource-diagnostic-filters";
import { ResourceRetrievalDiagnostics } from "./resource-retrieval-diagnostics";

interface ResourceDiagnosticsPaneProps {
    diagnostics: ResourceDiagnosticsState;
    exclusion: ResourceExclusionFilter;
    navigateWithSearch: NavigateWithDiagnosticSearch;
    onToolChange: (tool: ResourcesSearch["diagnosticTool"]) => void;
    search: ResourcesSearch;
    selectedDocumentId: string | undefined;
}

export const ResourceDiagnosticsPane = ({
    diagnostics,
    exclusion,
    navigateWithSearch,
    onToolChange,
    search,
    selectedDocumentId,
}: ResourceDiagnosticsPaneProps): JSX.Element => {
    const {
        desc: descending,
        diagnosticTool,
        fileExtension,
        page,
        pageSize,
        query,
        searchMode,
        sortBy,
        source: sourceFilter,
    } = search;
    const offset = (page - 1) * pageSize;
    const documentSortBy = isResourceDiagnosticSortBy(sortBy)
        ? sortBy
        : "modified_at";
    const chunkSortBy = isResourceChunkSortBy(sortBy)
        ? sortBy
        : "character_count";
    const isFullTextMode = searchMode === "full_text";
    const isSimilarityMode = searchMode === "similarity";
    const isRelevanceRankedMode = isFullTextMode || isSimilarityMode;
    const selectedStatusLabel =
        CONTENT_STATUS_FILTER_OPTIONS.find(
            (option) => option.value === exclusion,
        )?.label ?? exclusion;
    const handleRetryRetrieval = diagnostics.retryRetrieval;
    const handleRetryChunks = diagnostics.retryChunks;
    const handleSelectChunk = diagnostics.selectChunk;

    return (
        <Tabs
            className="min-h-0 min-w-0 flex-1 gap-4"
            onValueChange={(value: string) => {
                if (value === "retrieval" || value === "chunks") {
                    onToolChange(value);
                }
            }}
            value={diagnosticTool}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <TabsList>
                    <TabsTrigger value="retrieval">Retrieval</TabsTrigger>
                    <TabsTrigger value="chunks">Chunks</TabsTrigger>
                </TabsList>
                <Select
                    onValueChange={(value) => {
                        const option = CONTENT_STATUS_FILTER_OPTIONS.find(
                            (item) => item.value === value,
                        );
                        if (option !== undefined) {
                            navigateWithSearch(() => ({
                                document: undefined,
                                exclusion: option.value,
                                page: 1,
                            }));
                        }
                    }}
                    value={exclusion}
                >
                    <SelectTrigger
                        aria-label="Status filter"
                        className="w-[150px]"
                    >
                        <SelectValue>{selectedStatusLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectGroup>
                            {CONTENT_STATUS_FILTER_OPTIONS.map((option) => (
                                <SelectItem
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectGroup>
                    </SelectContent>
                </Select>
            </div>
            <TabsContent
                className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
                value="retrieval"
            >
                <ResourceRetrievalDiagnostics
                    descending={descending}
                    documentFileExtensions={diagnostics.fileExtensions}
                    documents={diagnostics.documents}
                    error={diagnostics.error}
                    fileExtension={fileExtension}
                    hasLoaded={diagnostics.hasLoaded}
                    isFullTextMode={isFullTextMode}
                    isRelevanceRankedMode={isRelevanceRankedMode}
                    isSimilarityMode={isSimilarityMode}
                    loading={diagnostics.loading}
                    navigateWithSearch={navigateWithSearch}
                    offset={offset}
                    onRetry={handleRetryRetrieval}
                    pageSize={pageSize}
                    query={query}
                    searchMode={searchMode}
                    selectedDocumentId={selectedDocumentId}
                    similarityMatches={diagnostics.similarityMatches}
                    sortBy={documentSortBy}
                    sourceFilter={sourceFilter}
                    total={diagnostics.total}
                />
            </TabsContent>
            <TabsContent
                className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
                value="chunks"
            >
                <ResourceChunkDiagnostics
                    chunks={diagnostics.chunks}
                    descending={descending}
                    documentFileExtensions={diagnostics.fileExtensions}
                    error={diagnostics.chunksError}
                    fileExtension={fileExtension}
                    loading={diagnostics.chunksLoading}
                    navigateWithSearch={navigateWithSearch}
                    offset={offset}
                    onRetry={handleRetryChunks}
                    onSelectChunk={handleSelectChunk}
                    pageSize={pageSize}
                    query={query}
                    selectedChunkId={diagnostics.selectedChunk?.id}
                    sortBy={chunkSortBy}
                    sourceFilter={sourceFilter}
                    total={diagnostics.chunksTotal}
                />
            </TabsContent>
        </Tabs>
    );
};
