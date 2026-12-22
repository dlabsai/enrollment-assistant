import { Badge } from "@va/shared/components/ui/badge";
import { Button } from "@va/shared/components/ui/button";
import { Spinner } from "@va/shared/components/ui/spinner";
import { useToastViewportBottomOcclusion } from "@va/shared/hooks/use-toast-viewport-bottom-occlusion";
import { CheckCircle2, CircleMinus, Copy, ExternalLink } from "lucide-react";
import { type JSX, useLayoutEffect, useRef } from "react";

import { InlineError, LoadingState } from "../../components/page-state";
import {
    type ResourceDiagnosticPreferences,
    useResourceDiagnosticPreferences,
} from "../hooks/use-resource-diagnostic-preferences";
import type {
    ProjectedResourceVisibility,
    ResourceVisibilityActionError,
} from "../hooks/use-resource-visibility-actions";
import {
    formatNumber,
    formatTimestamp,
    getFriendlySourceLabel,
    getSourceLabel,
} from "../lib/resource-utils";
import type { RagDocumentDetailData, RagDocumentSummary } from "../types";
import {
    DiagnosticDocumentContent,
    DocumentMarkdown,
} from "./resource-document-content";

interface ResourceVisibilityActions {
    onExclude: (document: RagDocumentSummary) => void;
    onInclude: (document: RagDocumentSummary) => void;
    projectedVisibility: ProjectedResourceVisibility | undefined;
    savingSourceKey: string | undefined;
    visibilityError: ResourceVisibilityActionError | undefined;
}

interface ResourceDocumentDetailProps {
    detailError: string | undefined;
    diagnostic: boolean;
    isDetailLoading: boolean;
    onApproveLargeDocumentRender: () => void;
    onCopyUrl: (url: string) => void;
    onRetry: () => void;
    selectedDetail: RagDocumentDetailData | undefined;
    selectedDocumentId: string | undefined;
    selectedSummary: RagDocumentSummary | undefined;
    shouldGuardRender: boolean;
    visibilityActions?: ResourceVisibilityActions;
}

const statusText = (excluded: boolean): string =>
    excluded ? "Excluded" : "Included";

interface ResourceDiagnosticDetailContentProps {
    detail: RagDocumentDetailData;
    onApproveLargeDocumentRender: () => void;
    preferences: ResourceDiagnosticPreferences;
    shouldGuardRender: boolean;
}

const ResourceDiagnosticDetailContent = ({
    detail,
    onApproveLargeDocumentRender,
    preferences,
    shouldGuardRender,
}: ResourceDiagnosticDetailContentProps): JSX.Element => {
    const handleAllChunksExpandedChange = preferences.setAllChunksExpanded;
    const handleChunkOpenChange = preferences.setChunkExpanded;
    const handleShowChunksPaneChange = preferences.setShowChunksPane;
    const handleViewModeChange = preferences.setMarkdownViewMode;

    return (
        <DiagnosticDocumentContent
            detail={detail}
            expandAllChunks={preferences.expandAllChunks}
            expandedChunkIds={preferences.expandedChunkIds}
            markdownViewMode={preferences.markdownViewMode}
            onAllChunksExpandedChange={handleAllChunksExpandedChange}
            onApproveLargeDocumentRender={onApproveLargeDocumentRender}
            onChunkOpenChange={handleChunkOpenChange}
            onShowChunksPaneChange={handleShowChunksPaneChange}
            onViewModeChange={handleViewModeChange}
            shouldGuardRender={
                preferences.markdownViewMode === "rendered" && shouldGuardRender
            }
            showChunksPane={preferences.showChunksPane}
        />
    );
};

interface ResourceDocumentDetailViewProps extends Omit<
    ResourceDocumentDetailProps,
    "diagnostic"
> {
    diagnosticPreferences?: ResourceDiagnosticPreferences;
}

const ResourceDocumentDetailView = ({
    detailError,
    diagnosticPreferences,
    isDetailLoading,
    onApproveLargeDocumentRender,
    onCopyUrl,
    onRetry,
    selectedDetail,
    selectedDocumentId,
    selectedSummary,
    shouldGuardRender,
    visibilityActions,
}: ResourceDocumentDetailViewProps): JSX.Element => {
    const displayDocument = selectedDetail ?? selectedSummary;
    const diagnostic = diagnosticPreferences !== undefined;
    const isSaving =
        displayDocument !== undefined &&
        visibilityActions?.savingSourceKey === displayDocument.source_key;
    const isVisibilityMutationPending =
        visibilityActions?.savingSourceKey !== undefined;
    const projectedExcluded =
        displayDocument !== undefined &&
        visibilityActions?.projectedVisibility?.sourceKey ===
            displayDocument.source_key
            ? visibilityActions.projectedVisibility.excluded
            : undefined;
    const visibilityError =
        displayDocument !== undefined &&
        visibilityActions?.visibilityError?.sourceKey ===
            displayDocument.source_key
            ? visibilityActions.visibilityError.message
            : undefined;
    const visibilityFooterRef = useRef<HTMLElement | null>(null);
    const setToastViewportBottomOcclusion = useToastViewportBottomOcclusion();
    const hasVisibilityActions = visibilityActions !== undefined;
    const displaySourceKey = displayDocument?.source_key;

    useLayoutEffect((): undefined | (() => void) => {
        const footer = visibilityFooterRef.current;
        if (
            !hasVisibilityActions ||
            displaySourceKey === undefined ||
            !footer
        ) {
            setToastViewportBottomOcclusion(undefined);
            return undefined;
        }

        const { visualViewport } = window;
        const updateOcclusion = (): void => {
            const viewportBottom = visualViewport
                ? visualViewport.offsetTop + visualViewport.height
                : window.innerHeight;
            const bounds = footer.getBoundingClientRect();
            const footerIsVisible =
                bounds.bottom > 0 && bounds.top < viewportBottom;
            setToastViewportBottomOcclusion(
                footerIsVisible
                    ? {
                          occluder: footer,
                          pixels: viewportBottom - bounds.top,
                      }
                    : undefined,
            );
        };
        const observer = new ResizeObserver(updateOcclusion);

        observer.observe(footer);
        visualViewport?.addEventListener("resize", updateOcclusion);
        visualViewport?.addEventListener("scroll", updateOcclusion);
        updateOcclusion();

        return () => {
            observer.disconnect();
            visualViewport?.removeEventListener("resize", updateOcclusion);
            visualViewport?.removeEventListener("scroll", updateOcclusion);
            setToastViewportBottomOcclusion(undefined);
        };
    }, [
        displaySourceKey,
        hasVisibilityActions,
        setToastViewportBottomOcclusion,
    ]);

    if (selectedDocumentId === undefined) {
        return (
            <div className="text-muted-foreground text-sm">
                No document selected.
            </div>
        );
    }

    if (isDetailLoading && selectedDetail === undefined) {
        return <LoadingState className="min-h-40 text-sm" />;
    }

    return (
        <section className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
            {displayDocument !== undefined && (
                <header className="flex shrink-0 flex-col gap-2">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                        <h2 className="min-w-0 flex-1 text-base leading-snug font-medium break-words">
                            {displayDocument.title}
                        </h2>
                        {(visibilityActions !== undefined || diagnostic) && (
                            <span
                                aria-live="polite"
                                className="text-muted-foreground text-sm"
                            >
                                {statusText(
                                    projectedExcluded ??
                                        displayDocument.excluded,
                                )}
                            </span>
                        )}
                    </div>
                    <div className="text-muted-foreground text-xs">
                        {getFriendlySourceLabel(displayDocument.source_type)}
                    </div>
                    {selectedDetail !== undefined && (
                        <div className="grid max-w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                            <a
                                className="text-primary inline-flex min-w-0 flex-1 items-center gap-1 hover:underline"
                                href={selectedDetail.url}
                                rel="noreferrer"
                                target="_blank"
                            >
                                <span className="min-w-0 flex-1 truncate text-left">
                                    {selectedDetail.url}
                                </span>
                                <ExternalLink className="size-3 shrink-0" />
                            </a>
                            <Button
                                aria-label="Copy source link"
                                onClick={() => {
                                    onCopyUrl(selectedDetail.url);
                                }}
                                size="icon-sm"
                                type="button"
                                variant="outline"
                            >
                                <Copy />
                            </Button>
                        </div>
                    )}
                    {diagnostic && selectedDetail !== undefined && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="secondary">
                                {getSourceLabel(selectedDetail.source_type)}
                            </Badge>
                            <Badge variant="outline">
                                ID {selectedDetail.source_id}
                            </Badge>
                            <Badge
                                className="max-w-full truncate"
                                variant="outline"
                            >
                                Key {selectedDetail.source_key}
                            </Badge>
                            <Badge variant="outline">
                                Tokens{" "}
                                {formatNumber(selectedDetail.token_count)}
                            </Badge>
                            <Badge variant="outline">
                                Chars{" "}
                                {formatNumber(selectedDetail.character_count)}
                            </Badge>
                            <Badge variant="outline">
                                Chunks{" "}
                                {formatNumber(selectedDetail.chunk_count)}
                            </Badge>
                            <Badge variant="outline">
                                Created{" "}
                                {formatTimestamp(selectedDetail.created_at)}
                            </Badge>
                            <Badge variant="outline">
                                Modified{" "}
                                {formatTimestamp(selectedDetail.modified_at)}
                            </Badge>
                        </div>
                    )}
                </header>
            )}

            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
                {detailError !== undefined && (
                    <InlineError
                        message={detailError}
                        onRetry={onRetry}
                    />
                )}
                {selectedDetail === undefined ? (
                    detailError === undefined ? null : (
                        <div className="text-muted-foreground text-sm">
                            Unable to load this document.
                        </div>
                    )
                ) : diagnosticPreferences === undefined ? (
                    <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border-t pt-3">
                        <DocumentMarkdown
                            content={selectedDetail.markdown_content}
                            diagnostic={false}
                            markdownViewMode="rendered"
                            onApproveLargeDocumentRender={
                                onApproveLargeDocumentRender
                            }
                            shouldGuardRender={shouldGuardRender}
                        />
                    </div>
                ) : (
                    <ResourceDiagnosticDetailContent
                        detail={selectedDetail}
                        onApproveLargeDocumentRender={
                            onApproveLargeDocumentRender
                        }
                        preferences={diagnosticPreferences}
                        shouldGuardRender={shouldGuardRender}
                    />
                )}
            </div>

            {visibilityActions !== undefined &&
                displayDocument !== undefined && (
                    <footer
                        className="flex shrink-0 flex-col gap-3 border-t pt-3"
                        ref={visibilityFooterRef}
                    >
                        {visibilityError !== undefined && (
                            <InlineError
                                className="mb-0"
                                message={visibilityError}
                            />
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-muted-foreground text-xs">
                                Excluding a document stops the assistant from
                                using it in answers. It does not delete the
                                document.
                            </div>
                            {(projectedExcluded ?? displayDocument.excluded) ? (
                                <Button
                                    aria-busy={isSaving}
                                    disabled={isVisibilityMutationPending}
                                    onClick={() => {
                                        visibilityActions.onInclude(
                                            displayDocument,
                                        );
                                    }}
                                    type="button"
                                >
                                    {isSaving ? (
                                        <Spinner data-icon="inline-start" />
                                    ) : (
                                        <CheckCircle2 data-icon="inline-start" />
                                    )}
                                    {isSaving ? "Including..." : "Include"}
                                </Button>
                            ) : (
                                <Button
                                    aria-busy={isSaving}
                                    disabled={isVisibilityMutationPending}
                                    onClick={() => {
                                        visibilityActions.onExclude(
                                            displayDocument,
                                        );
                                    }}
                                    type="button"
                                    variant="destructive"
                                >
                                    {isSaving ? (
                                        <Spinner data-icon="inline-start" />
                                    ) : (
                                        <CircleMinus data-icon="inline-start" />
                                    )}
                                    {isSaving ? "Excluding..." : "Exclude"}
                                </Button>
                            )}
                        </div>
                    </footer>
                )}
        </section>
    );
};

const ResourceDiagnosticDocumentDetail = ({
    selectedDocumentId,
    ...props
}: Omit<ResourceDocumentDetailProps, "diagnostic">): JSX.Element => {
    const preferences = useResourceDiagnosticPreferences(selectedDocumentId);
    return (
        <ResourceDocumentDetailView
            {...props}
            diagnosticPreferences={preferences}
            selectedDocumentId={selectedDocumentId}
        />
    );
};

export const ResourceDocumentDetail = ({
    diagnostic,
    ...props
}: ResourceDocumentDetailProps): JSX.Element =>
    diagnostic ? (
        <ResourceDiagnosticDocumentDetail {...props} />
    ) : (
        <ResourceDocumentDetailView {...props} />
    );
