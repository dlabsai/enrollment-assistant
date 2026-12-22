import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import type {
    OnChangeFn,
    PaginationState,
    SortingState,
} from "@tanstack/react-table";
import { Button } from "@va/shared/components/ui/button";
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@va/shared/components/ui/resizable";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@va/shared/components/ui/tabs";
import { toast } from "@va/shared/components/ui/toast";
import { RefreshCw } from "lucide-react";
import { type JSX, useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "../../auth/contexts/auth-context";
import { useAuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { hasPermission } from "../../auth/lib/permissions";
import { isDataTablePageSize } from "../../components/data-table-constants";
import { PageHeader } from "../../components/page-header";
import { PageSection, PageShell } from "../../components/page-shell";
import { useResourceDiagnostics } from "../hooks/use-resource-diagnostics";
import { useResourceDocument } from "../hooks/use-resource-document";
import { useResourceVisibilityActions } from "../hooks/use-resource-visibility-actions";
import { useResourcesBrowserData } from "../hooks/use-resources-browser-data";
import {
    isResourceChunkSortBy,
    isResourceDiagnosticSortBy,
    type ResourceDiagnosticSearch,
} from "../lib/diagnostic-search-state";
import { LARGE_MARKDOWN_RENDER_CHARACTER_THRESHOLD } from "../lib/resource-utils";
import {
    defaultResourcesDescending,
    defaultResourcesSortBy,
    isResourcesHistorySortBy,
    isResourcesListSortBy,
    type ResourcesSearch,
} from "../lib/search-state";
import { ResourceBrowserFilters } from "./resource-browser-filters";
import {
    ResourceDocumentsPane,
    ResourceFoldersPane,
    ResourceHistoryPane,
} from "./resource-browser-panes";
import { ResourceChunkDetail } from "./resource-chunk-detail";
import { ResourceDiagnosticsPane } from "./resource-diagnostics-pane";
import { ResourceDocumentDetail } from "./resource-document-detail";

const copySourceUrl = async (url: string): Promise<void> => {
    try {
        await navigator.clipboard.writeText(url);
        toast.add({ title: "Source link copied", type: "success" });
    } catch {
        toast.add({
            priority: "high",
            title: "Could not copy the source link",
            type: "error",
        });
    }
};

export const ResourcesPage = (): JSX.Element => {
    const { user } = useAuth();
    const api = useAuthenticatedApi();
    const searchState = useSearch({ from: "/resources" });
    const searchString = useLocation({
        select: (location) => location.searchStr,
    });
    const navigate = useNavigate({ from: "/resources" });
    const canAccessResources = hasPermission(user, "access_resources");
    const canManageVisibility =
        canAccessResources && hasPermission(user, "access_rag_exclusions");
    const canInspectDiagnostics = hasPermission(user, "access_rag_viewer");
    const {
        diagnosticTool,
        document: selectedDocumentId,
        desc: descending,
        exclusion: requestedExclusionFilter,
        fileExtension,
        page: currentPage,
        pageSize,
        query,
        searchMode,
        sortBy,
        source: sourceFilter,
        view: requestedView,
    } = searchState;
    const view =
        (requestedView === "history" && !canManageVisibility) ||
        (requestedView === "diagnostics" && !canInspectDiagnostics)
            ? "documents"
            : requestedView;
    const exclusionFilter =
        canManageVisibility || (view === "diagnostics" && canInspectDiagnostics)
            ? requestedExclusionFilter
            : "included";
    const listSortBy =
        isResourcesListSortBy(sortBy) &&
        (canManageVisibility || sortBy !== "excluded")
            ? sortBy
            : "title";
    const historySortBy = isResourcesHistorySortBy(sortBy)
        ? sortBy
        : "created_at";
    const diagnosticSortBy = isResourceDiagnosticSortBy(sortBy)
        ? sortBy
        : "modified_at";
    const chunkSortBy = isResourceChunkSortBy(sortBy)
        ? sortBy
        : "character_count";
    const isDiagnosticRetrieval =
        view === "diagnostics" && diagnosticTool === "retrieval";
    const isDiagnosticChunks =
        view === "diagnostics" && diagnosticTool === "chunks";
    const isSimilarityMode = searchMode === "similarity";
    const canonicalSortBy =
        view === "history"
            ? historySortBy
            : view === "diagnostics"
              ? diagnosticTool === "chunks"
                  ? chunkSortBy
                  : diagnosticSortBy
              : listSortBy;
    const rawSortBy = new URLSearchParams(searchString).get("sortBy");

    const [pendingSelectedDocumentId, setPendingSelectedDocumentId] = useState<
        string | undefined
    >();
    const [selectedHistoryEventId, setSelectedHistoryEventId] = useState<
        string | undefined
    >();
    const [refreshCount, setRefreshCount] = useState(0);
    const [approvedLargeDocumentIds, setApprovedLargeDocumentIds] = useState<
        Set<string>
    >(() => new Set());
    const approveLargeDocument = useCallback((documentId: string): void => {
        setApprovedLargeDocumentIds((current) =>
            new Set(current).add(documentId),
        );
    }, []);
    const refreshResources = useCallback((): void => {
        setRefreshCount((current) => current + 1);
    }, []);
    const {
        clearProjectedVisibility,
        exclude: excludeDocument,
        include: includeDocument,
        projectedVisibility,
        savingSourceKey,
        visibilityError,
    } = useResourceVisibilityActions({
        api,
        onChanged: refreshResources,
    });

    const offset = (currentPage - 1) * pageSize;
    const {
        documents,
        documentsError,
        documentsLoading,
        documentsTotal,
        historyError,
        historyEvents,
        historyLoading,
        historyTotal,
        onTreeNodeOpenChange: handleTreeNodeOpenChange,
        openTreeNodeIds,
        retryDocuments,
        retryHistory,
        retryTree,
        tree: documentTree,
        treeError,
        treeLoading,
    } = useResourcesBrowserData({
        api,
        descending,
        exclusion: exclusionFilter,
        historySortBy,
        listSortBy,
        offset,
        pageSize,
        query,
        refreshVersion: refreshCount,
        sourceFilter,
        view,
    });
    const diagnostics = useResourceDiagnostics({
        api,
        descending,
        exclusion: exclusionFilter,
        fileExtension,
        offset,
        pageSize,
        query,
        refreshCount,
        chunkSortBy,
        documentSortBy: diagnosticSortBy,
        searchMode,
        sourceFilter,
        tool: view === "diagnostics" ? diagnosticTool : undefined,
    });
    const {
        chunkDocumentDetail: selectedChunkDocumentDetail,
        chunkDocumentError: selectedChunkDocumentError,
        chunkDocumentLoading: selectedChunkDocumentLoading,
        chunksLoading,
        chunksTotal,
        documents: diagnosticDocuments,
        loading: diagnosticLoading,
        retryChunkDocument,
        selectedChunk,
        setShowChunkDocumentContext,
        showChunkDocumentContext,
        similarityMatches,
        total: diagnosticTotal,
    } = diagnostics;
    const pagedTotal =
        view === "history"
            ? historyTotal
            : isDiagnosticChunks
              ? chunksTotal
              : isDiagnosticRetrieval
                ? diagnosticTotal
                : documentsTotal;
    const pageCount = Math.max(1, Math.ceil(pagedTotal / pageSize));
    const hasPendingSelection =
        pendingSelectedDocumentId !== undefined &&
        pendingSelectedDocumentId !== selectedDocumentId;
    const effectiveSelectedDocumentId = hasPendingSelection
        ? pendingSelectedDocumentId
        : selectedDocumentId;
    const {
        detail: selectedDetail,
        error: detailError,
        loading: detailLoading,
        retry: retryDocumentDetail,
    } = useResourceDocument({
        api,
        documentId: effectiveSelectedDocumentId,
        refreshVersion: refreshCount,
    });
    const currentSelectedDetail =
        selectedDetail?.id === effectiveSelectedDocumentId
            ? selectedDetail
            : undefined;
    useEffect(() => {
        if (
            projectedVisibility !== undefined &&
            currentSelectedDetail?.source_key ===
                projectedVisibility.sourceKey &&
            currentSelectedDetail.excluded === projectedVisibility.excluded
        ) {
            clearProjectedVisibility(projectedVisibility.sourceKey);
        }
    }, [clearProjectedVisibility, currentSelectedDetail, projectedVisibility]);
    const selectedSummary =
        (isDiagnosticRetrieval && isSimilarityMode
            ? similarityMatches.find(
                  (document) => document.id === effectiveSelectedDocumentId,
              )
            : (isDiagnosticRetrieval ? diagnosticDocuments : documents).find(
                  (document) => document.id === effectiveSelectedDocumentId,
              )) ?? currentSelectedDetail;
    const isSelectedDetailPending =
        effectiveSelectedDocumentId !== undefined &&
        detailError === undefined &&
        currentSelectedDetail === undefined;
    const isSelectedDocumentLargeForRendering =
        currentSelectedDetail !== undefined &&
        currentSelectedDetail.character_count >
            LARGE_MARKDOWN_RENDER_CHARACTER_THRESHOLD;
    const canRenderSelectedLargeDocument =
        currentSelectedDetail !== undefined &&
        approvedLargeDocumentIds.has(currentSelectedDetail.id);
    const shouldGuardSelectedDocumentRender =
        isSelectedDocumentLargeForRendering && !canRenderSelectedLargeDocument;

    const navigateWithSearch = useCallback(
        (
            updater: (previous: ResourcesSearch) => Partial<ResourcesSearch>,
            options?: { replace?: boolean },
        ): void => {
            void navigate({
                replace: options?.replace,
                search: (previous: ResourcesSearch) => ({
                    ...previous,
                    ...updater(previous),
                }),
                to: "/resources",
            });
        },
        [navigate],
    );
    const navigateWithDiagnosticSearch = useCallback(
        (
            updater: (
                previous: ResourceDiagnosticSearch,
            ) => Partial<ResourceDiagnosticSearch>,
            options?: { replace?: boolean },
        ): void => {
            void navigate({
                replace: options?.replace,
                search: (previous: ResourcesSearch) => ({
                    ...previous,
                    ...updater({
                        ...previous,
                        sortBy: isResourceDiagnosticSortBy(previous.sortBy)
                            ? previous.sortBy
                            : "modified_at",
                    }),
                }),
                to: "/resources",
            });
        },
        [navigate],
    );
    useEffect(() => {
        const needsViewNormalization = view !== requestedView;
        const needsSortNormalization =
            sortBy !== canonicalSortBy ||
            (rawSortBy !== null && rawSortBy !== canonicalSortBy);
        if (!needsViewNormalization && !needsSortNormalization) {
            return;
        }

        navigateWithSearch(
            () => ({
                ...(needsViewNormalization
                    ? {
                          desc: false,
                          diagnosticTool: "retrieval" as const,
                          document: undefined,
                          view,
                      }
                    : {}),
                page: 1,
                sortBy: canonicalSortBy,
            }),
            { replace: true },
        );
    }, [
        canonicalSortBy,
        navigateWithSearch,
        rawSortBy,
        requestedView,
        sortBy,
        view,
    ]);

    useEffect(() => {
        if (
            !isDiagnosticRetrieval ||
            diagnosticLoading ||
            effectiveSelectedDocumentId === undefined
        ) {
            return;
        }

        const visibleDocumentIds = isSimilarityMode
            ? similarityMatches.map((item) => item.id)
            : diagnosticDocuments.map((item) => item.id);
        if (!visibleDocumentIds.includes(effectiveSelectedDocumentId)) {
            navigateWithSearch(() => ({ document: undefined }), {
                replace: true,
            });
        }
    }, [
        diagnosticDocuments,
        diagnosticLoading,
        effectiveSelectedDocumentId,
        isDiagnosticRetrieval,
        isSimilarityMode,
        navigateWithSearch,
        similarityMatches,
    ]);

    useEffect(() => {
        const isPagedView = view !== "folders";
        const isPagedViewLoading =
            view === "history"
                ? historyLoading
                : isDiagnosticChunks
                  ? chunksLoading
                  : isDiagnosticRetrieval
                    ? diagnosticLoading
                    : documentsLoading;
        if (isPagedView && !isPagedViewLoading && currentPage > pageCount) {
            navigateWithSearch(
                () => ({
                    page: pageCount,
                }),
                { replace: true },
            );
        }
    }, [
        currentPage,
        chunksLoading,
        diagnosticLoading,
        historyLoading,
        isDiagnosticChunks,
        isDiagnosticRetrieval,
        documentsLoading,
        navigateWithSearch,
        pageCount,
        view,
    ]);

    const handleSelectDocument = useCallback(
        (documentId: string, historyEventId?: string): void => {
            setSelectedHistoryEventId(historyEventId);

            if (documentId === effectiveSelectedDocumentId) {
                if (currentSelectedDetail !== undefined || detailLoading) {
                    return;
                }

                retryDocumentDetail();
                return;
            }

            setPendingSelectedDocumentId(documentId);

            void Promise.resolve(
                navigate({
                    search: (previous: ResourcesSearch) => ({
                        ...previous,
                        document: documentId,
                    }),
                    to: "/resources",
                }),
            ).finally(() => {
                setPendingSelectedDocumentId((current) =>
                    current === documentId ? undefined : current,
                );
            });
        },
        [
            currentSelectedDetail,
            detailLoading,
            effectiveSelectedDocumentId,
            navigate,
            retryDocumentDetail,
        ],
    );

    const pagination = useMemo<PaginationState>(
        () => ({ pageIndex: currentPage - 1, pageSize }),
        [currentPage, pageSize],
    );
    const effectiveSortBy = view === "history" ? historySortBy : listSortBy;
    const sorting = useMemo<SortingState>(
        () => [{ desc: descending, id: effectiveSortBy }],
        [descending, effectiveSortBy],
    );
    const onPaginationChange: OnChangeFn<PaginationState> = (updater) => {
        const next =
            typeof updater === "function" ? updater(pagination) : updater;
        const nextPageSize = isDataTablePageSize(next.pageSize)
            ? next.pageSize
            : pageSize;
        navigateWithSearch(() => ({
            page: next.pageIndex + 1,
            pageSize: nextPageSize,
        }));
    };
    const onSortingChange: OnChangeFn<SortingState> = (updater) => {
        const next = typeof updater === "function" ? updater(sorting) : updater;
        const [nextSort] = next;
        const sortId = nextSort?.id;

        const nextSortBy =
            view === "history"
                ? isResourcesHistorySortBy(sortId)
                    ? sortId
                    : "created_at"
                : isResourcesListSortBy(sortId) &&
                    (canManageVisibility || sortId !== "excluded")
                  ? sortId
                  : "title";

        navigateWithSearch(() => ({
            desc: nextSort?.desc ?? view === "history",
            page: 1,
            sortBy: nextSortBy,
        }));
    };

    return (
        <PageShell
            className="min-h-0 overflow-hidden"
            variant="dashboard"
        >
            <PageHeader title="Resources">
                <Button
                    onClick={refreshResources}
                    type="button"
                    variant="outline"
                >
                    <RefreshCw data-icon="inline-start" />
                    Refresh
                </Button>
            </PageHeader>
            <PageSection className="flex min-h-0 flex-1">
                <ResizablePanelGroup
                    className="h-full min-h-0 min-w-0"
                    id="resources-layout"
                    orientation="horizontal"
                    style={{ overflow: "visible" }}
                >
                    <ResizablePanel
                        className="min-h-0 min-w-0"
                        defaultSize="50%"
                        id="resources-list-panel"
                        minSize="22%"
                        style={{ overflow: "visible" }}
                    >
                        <section className="flex h-full min-h-0 min-w-0 flex-col">
                            <Tabs
                                className="min-h-0 flex-1 gap-4"
                                onValueChange={(value: string) => {
                                    if (
                                        value === "documents" ||
                                        value === "folders" ||
                                        value === "history" ||
                                        value === "diagnostics"
                                    ) {
                                        setSelectedHistoryEventId(undefined);
                                        navigateWithSearch(() => ({
                                            desc: defaultResourcesDescending(
                                                value,
                                            ),
                                            document: undefined,
                                            page: 1,
                                            sortBy: defaultResourcesSortBy(
                                                value,
                                            ),
                                            view: value,
                                        }));
                                    }
                                }}
                                value={view}
                            >
                                <TabsList>
                                    <TabsTrigger value="documents">
                                        Documents
                                    </TabsTrigger>
                                    <TabsTrigger value="folders">
                                        Folders
                                    </TabsTrigger>
                                    {canManageVisibility ? (
                                        <TabsTrigger value="history">
                                            Visibility history
                                        </TabsTrigger>
                                    ) : null}
                                    {canInspectDiagnostics ? (
                                        <TabsTrigger value="diagnostics">
                                            Diagnostics
                                        </TabsTrigger>
                                    ) : null}
                                </TabsList>
                                {view === "diagnostics" ? null : (
                                    <ResourceBrowserFilters
                                        canManageVisibility={
                                            canManageVisibility
                                        }
                                        exclusion={exclusionFilter}
                                        navigateWithSearch={navigateWithSearch}
                                        query={query}
                                        source={sourceFilter}
                                        view={view}
                                    />
                                )}
                                <ResourceDocumentsPane
                                    canManageVisibility={canManageVisibility}
                                    documents={documents}
                                    error={documentsError}
                                    loading={documentsLoading}
                                    onPaginationChange={onPaginationChange}
                                    onRetry={retryDocuments}
                                    onSelectDocument={handleSelectDocument}
                                    onSortingChange={onSortingChange}
                                    pageCount={pageCount}
                                    pagination={pagination}
                                    selectedDocumentId={
                                        effectiveSelectedDocumentId
                                    }
                                    sorting={sorting}
                                    total={documentsTotal}
                                />
                                <ResourceFoldersPane
                                    canManageVisibility={canManageVisibility}
                                    error={treeError}
                                    loading={treeLoading}
                                    onNodeOpenChange={handleTreeNodeOpenChange}
                                    onRetry={retryTree}
                                    onSelectDocument={handleSelectDocument}
                                    openNodeIds={openTreeNodeIds}
                                    query={query}
                                    selectedDocumentId={
                                        effectiveSelectedDocumentId
                                    }
                                    sourceFilter={sourceFilter}
                                    tree={documentTree}
                                />
                                {canManageVisibility ? (
                                    <ResourceHistoryPane
                                        error={historyError}
                                        events={historyEvents}
                                        loading={historyLoading}
                                        onPaginationChange={onPaginationChange}
                                        onRetry={retryHistory}
                                        onSelectEvent={(event) => {
                                            if (event.document_id !== null) {
                                                handleSelectDocument(
                                                    event.document_id,
                                                    event.id,
                                                );
                                            }
                                        }}
                                        onSortingChange={onSortingChange}
                                        pageCount={pageCount}
                                        pagination={pagination}
                                        selectedDocumentId={selectedDocumentId}
                                        selectedEventId={selectedHistoryEventId}
                                        sorting={sorting}
                                        total={historyTotal}
                                    />
                                ) : null}
                                {canInspectDiagnostics ? (
                                    <TabsContent
                                        className="flex min-h-0 min-w-0 flex-1"
                                        value="diagnostics"
                                    >
                                        <ResourceDiagnosticsPane
                                            diagnostics={diagnostics}
                                            exclusion={exclusionFilter}
                                            navigateWithSearch={
                                                navigateWithDiagnosticSearch
                                            }
                                            onToolChange={(tool) => {
                                                navigateWithSearch(() => ({
                                                    desc: true,
                                                    diagnosticTool: tool,
                                                    document: undefined,
                                                    page: 1,
                                                    sortBy: "modified_at",
                                                }));
                                            }}
                                            search={searchState}
                                            selectedDocumentId={
                                                effectiveSelectedDocumentId
                                            }
                                        />
                                    </TabsContent>
                                ) : null}
                            </Tabs>
                        </section>
                    </ResizablePanel>

                    <ResizableHandle
                        className="mx-2 aria-[orientation=horizontal]:mx-0 aria-[orientation=horizontal]:my-2"
                        withHandle
                    />

                    <ResizablePanel
                        className="min-h-0 min-w-0"
                        defaultSize="50%"
                        id="resources-detail-panel"
                        minSize="22%"
                        style={{ overflow: "visible" }}
                    >
                        {isDiagnosticChunks ? (
                            <ResourceChunkDetail
                                documentChunks={
                                    selectedChunkDocumentDetail?.chunks ?? []
                                }
                                documentChunksError={selectedChunkDocumentError}
                                isDocumentChunksLoading={
                                    selectedChunkDocumentLoading
                                }
                                onRetryDocumentChunks={retryChunkDocument}
                                onShowDocumentChunksChange={
                                    setShowChunkDocumentContext
                                }
                                selectedChunk={selectedChunk}
                                showDocumentChunks={showChunkDocumentContext}
                            />
                        ) : (
                            <ResourceDocumentDetail
                                detailError={detailError}
                                diagnostic={view === "diagnostics"}
                                isDetailLoading={
                                    detailLoading || isSelectedDetailPending
                                }
                                onApproveLargeDocumentRender={() => {
                                    if (
                                        effectiveSelectedDocumentId !==
                                        undefined
                                    ) {
                                        approveLargeDocument(
                                            effectiveSelectedDocumentId,
                                        );
                                    }
                                }}
                                onCopyUrl={(url) => {
                                    void copySourceUrl(url);
                                }}
                                onRetry={retryDocumentDetail}
                                selectedDetail={currentSelectedDetail}
                                selectedDocumentId={effectiveSelectedDocumentId}
                                selectedSummary={selectedSummary}
                                shouldGuardRender={
                                    shouldGuardSelectedDocumentRender
                                }
                                visibilityActions={
                                    canManageVisibility
                                        ? {
                                              onExclude: (document): void => {
                                                  void excludeDocument(
                                                      document,
                                                  );
                                              },
                                              onInclude: (document): void => {
                                                  void includeDocument(
                                                      document,
                                                  );
                                              },
                                              projectedVisibility,
                                              savingSourceKey,
                                              visibilityError,
                                          }
                                        : undefined
                                }
                            />
                        )}
                    </ResizablePanel>
                </ResizablePanelGroup>
            </PageSection>
        </PageShell>
    );
};
