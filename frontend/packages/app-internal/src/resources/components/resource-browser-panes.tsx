import type {
    OnChangeFn,
    PaginationState,
    SortingState,
} from "@tanstack/react-table";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@va/shared/components/ui/collapsible";
import { TabsContent } from "@va/shared/components/ui/tabs";
import { cn } from "@va/shared/lib/utils";
import { FileText, Folder, FolderOpen } from "lucide-react";
import { type JSX, memo, useMemo } from "react";

import {
    DataTable,
    type DataTableColumnDef,
} from "../../components/data-table";
import { InlineError, LoadingState } from "../../components/page-state";
import { getAppFormatSettings } from "../../lib/time-zone";
import type { ResourceSourceFilter } from "../lib/diagnostic-search-state";
import {
    formatNumber,
    getFriendlySourceLabel,
    getSourceTypesForFilter,
} from "../lib/resource-utils";
import type {
    RagDocumentExclusionEvent,
    RagDocumentSummary,
    RagDocumentTreeNode,
    RagSourceType,
} from "../types";

const RESOURCE_SOURCE_TYPES: RagSourceType[] = [
    "website_page",
    "website_program",
    "catalog_page",
    "catalog_program",
    "catalog_course",
    "training_material",
];

const getFriendlyTreeLabel = (node: RagDocumentTreeNode): string => {
    switch (node.label) {
        case "Website": {
            return "Website";
        }
        case "Website pages": {
            return "Website pages";
        }
        case "Website programs": {
            return "Website program pages";
        }
        default: {
            return node.label;
        }
    }
};

const getResourceSourceTypesForFilter = (
    sourceFilter: ResourceSourceFilter,
): RagSourceType[] =>
    sourceFilter === "all"
        ? RESOURCE_SOURCE_TYPES
        : (getSourceTypesForFilter(sourceFilter) ?? RESOURCE_SOURCE_TYPES);

const filterDocumentTree = (
    nodes: RagDocumentTreeNode[],
    sourceFilter: ResourceSourceFilter,
    query: string,
): RagDocumentTreeNode[] => {
    const allowedSourceTypes = getResourceSourceTypesForFilter(sourceFilter);
    const normalizedQuery = query.trim().toLocaleLowerCase();

    const filterNode = (
        node: RagDocumentTreeNode,
        ancestorMatchesQuery: boolean,
    ): RagDocumentTreeNode | undefined => {
        const nodeMatchesQuery =
            normalizedQuery === "" ||
            getFriendlyTreeLabel(node)
                .toLocaleLowerCase()
                .includes(normalizedQuery);

        if (node.document_id !== null) {
            const typeMatches =
                node.source_type !== null &&
                allowedSourceTypes.includes(node.source_type);
            const searchMatches =
                normalizedQuery === "" ||
                ancestorMatchesQuery ||
                nodeMatchesQuery;
            return typeMatches && searchMatches ? node : undefined;
        }

        const children = node.children
            .map((child) =>
                filterNode(
                    child,
                    ancestorMatchesQuery ||
                        (normalizedQuery !== "" && nodeMatchesQuery),
                ),
            )
            .filter(
                (child): child is RagDocumentTreeNode => child !== undefined,
            );
        return children.length > 0 ? { ...node, children } : undefined;
    };

    return nodes
        .map((node) => filterNode(node, false))
        .filter((node): node is RagDocumentTreeNode => node !== undefined);
};

const buildTreeDocumentCounts = (
    nodes: RagDocumentTreeNode[],
): Record<string, number> => {
    const counts: Record<string, number> = {};
    const countNode = (node: RagDocumentTreeNode): number => {
        const count =
            node.document_id === null
                ? node.children.reduce(
                      (total, child) => total + countNode(child),
                      0,
                  )
                : 1;
        counts[node.id] = count;
        return count;
    };
    for (const node of nodes) {
        countNode(node);
    }
    return counts;
};

const statusText = (excluded: boolean): string =>
    excluded ? "Excluded" : "Included";

const contentColumns: DataTableColumnDef<RagDocumentSummary>[] = [
    {
        id: "title",
        accessorKey: "title",
        header: "Name",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="font-medium break-words">
                {row.original.title}
            </span>
        ),
    },
    {
        id: "source_type",
        accessorFn: (document) => getFriendlySourceLabel(document.source_type),
        header: "Type",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words">
                {getFriendlySourceLabel(row.original.source_type)}
            </span>
        ),
    },
    {
        id: "excluded",
        accessorFn: (document) => statusText(document.excluded),
        header: "Status",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs">
                {statusText(row.original.excluded)}
            </span>
        ),
    },
];
const readOnlyContentColumns = contentColumns.filter(
    (column) => column.id !== "excluded",
);

const appFormatSettings = getAppFormatSettings();
const HISTORY_DATE_TIME_FORMATTER = new Intl.DateTimeFormat(
    appFormatSettings.locale,
    {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: appFormatSettings.timeZone,
    },
);
const historyActionText = (
    action: RagDocumentExclusionEvent["action"],
): string => (action === "excluded" ? "Exclude" : "Include");
const formatHistoryTimestamp = (value: string): string => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : HISTORY_DATE_TIME_FORMATTER.format(date);
};
const formatHistoryActor = (event: RagDocumentExclusionEvent): string =>
    event.actor_name ?? event.actor_email ?? "Unknown user";

const historyColumns: DataTableColumnDef<RagDocumentExclusionEvent>[] = [
    {
        id: "document_title",
        accessorFn: (event) =>
            event.document_title ?? "Document no longer available",
        header: "Name",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="font-medium break-words">
                {row.original.document_title ?? "Document no longer available"}
            </span>
        ),
    },
    {
        id: "source_type",
        accessorFn: (event) =>
            event.source_type === null
                ? "Source unavailable"
                : getFriendlySourceLabel(event.source_type),
        header: "Type",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words">
                {row.original.source_type === null
                    ? "Source unavailable"
                    : getFriendlySourceLabel(row.original.source_type)}
            </span>
        ),
    },
    {
        id: "action",
        accessorKey: "action",
        header: "Change",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs">
                {historyActionText(row.original.action)}
            </span>
        ),
    },
    {
        id: "actor",
        accessorFn: formatHistoryActor,
        header: "By",
        enableSorting: true,
        cell: ({ row }) => (
            <div className="flex flex-col gap-1 text-xs">
                <span>{formatHistoryActor(row.original)}</span>
                {row.original.actor_name !== null &&
                row.original.actor_email !== null ? (
                    <span className="text-muted-foreground">
                        {row.original.actor_email}
                    </span>
                ) : null}
            </div>
        ),
    },
    {
        id: "created_at",
        accessorKey: "created_at",
        header: "When",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs">
                {formatHistoryTimestamp(row.original.created_at)}
            </span>
        ),
    },
];

interface ContentFolderTreeProps {
    documentCountsByNodeId: Record<string, number>;
    nodes: RagDocumentTreeNode[];
    onNodeOpenChange: (nodeId: string, open: boolean) => void;
    onSelectDocument: (documentId: string) => void;
    openNodeIds: Set<string>;
    selectedDocumentId: string | undefined;
    showVisibilityStatus: boolean;
}

const ContentFolderTree = memo(
    ({
        documentCountsByNodeId,
        nodes,
        onNodeOpenChange,
        onSelectDocument,
        openNodeIds,
        selectedDocumentId,
        showVisibilityStatus,
    }: ContentFolderTreeProps): JSX.Element => {
        const renderNodes = (
            treeNodes: RagDocumentTreeNode[],
            depth: number,
        ): JSX.Element[] =>
            treeNodes.map((node) => {
                const isFolder = node.children.length > 0;
                const isOpen = openNodeIds.has(node.id);
                const isSelected = node.document_id === selectedDocumentId;
                const label = getFriendlyTreeLabel(node);

                if (!isFolder) {
                    return (
                        <button
                            aria-current={isSelected ? "true" : undefined}
                            className={cn(
                                "hover:bg-muted/70 focus:bg-muted focus:ring-primary/20 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus:ring-1 focus:outline-none",
                                isSelected && "bg-muted ring-primary/20 ring-1",
                            )}
                            key={node.id}
                            onClick={() => {
                                if (node.document_id !== null) {
                                    onSelectDocument(node.document_id);
                                }
                            }}
                            style={{ paddingLeft: `${depth * 16 + 8}px` }}
                            type="button"
                        >
                            <FileText className="text-muted-foreground size-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">
                                {label}
                            </span>
                            {showVisibilityStatus && node.excluded ? (
                                <span className="text-muted-foreground shrink-0 text-xs">
                                    Excluded
                                </span>
                            ) : null}
                        </button>
                    );
                }

                return (
                    <Collapsible
                        key={node.id}
                        onOpenChange={(open) => {
                            onNodeOpenChange(node.id, open);
                        }}
                        open={isOpen}
                    >
                        <CollapsibleTrigger
                            className="hover:bg-muted/70 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium"
                            style={{ paddingLeft: `${depth * 16 + 8}px` }}
                        >
                            {isOpen ? (
                                <FolderOpen className="text-muted-foreground size-4 shrink-0" />
                            ) : (
                                <Folder className="text-muted-foreground size-4 shrink-0" />
                            )}
                            <span className="min-w-0 flex-1 truncate">
                                {label}
                            </span>
                            <span className="text-muted-foreground shrink-0 text-xs">
                                {formatNumber(
                                    documentCountsByNodeId[node.id] ?? 0,
                                )}
                            </span>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                            {renderNodes(node.children, depth + 1)}
                        </CollapsibleContent>
                    </Collapsible>
                );
            });

        return (
            <div className="flex flex-col gap-1">{renderNodes(nodes, 0)}</div>
        );
    },
);
ContentFolderTree.displayName = "ContentFolderTree";

interface SharedTablePaneProps {
    onPaginationChange: OnChangeFn<PaginationState>;
    onSortingChange: OnChangeFn<SortingState>;
    pageCount: number;
    pagination: PaginationState;
    sorting: SortingState;
}

interface ResourceDocumentsPaneProps extends SharedTablePaneProps {
    canManageVisibility: boolean;
    documents: RagDocumentSummary[];
    error: string | undefined;
    loading: boolean;
    onRetry: () => void;
    onSelectDocument: (documentId: string) => void;
    selectedDocumentId: string | undefined;
    total: number;
}

export const ResourceDocumentsPane = ({
    canManageVisibility,
    documents,
    error,
    loading,
    onPaginationChange,
    onRetry,
    onSelectDocument,
    onSortingChange,
    pageCount,
    pagination,
    selectedDocumentId,
    sorting,
    total,
}: ResourceDocumentsPaneProps): JSX.Element => (
    <TabsContent
        className="flex min-h-0 flex-1 flex-col gap-4"
        value="documents"
    >
        {error !== undefined && (
            <InlineError
                message={error}
                onRetry={onRetry}
            />
        )}
        <DataTable
            columns={
                canManageVisibility ? contentColumns : readOnlyContentColumns
            }
            data={documents}
            emptyMessage="No documents matched the current filters."
            isLoading={loading}
            isRowSelected={(document) => selectedDocumentId === document.id}
            manualPagination
            manualSorting
            onPaginationChange={onPaginationChange}
            onRowClick={(document) => {
                onSelectDocument(document.id);
            }}
            onSortingChange={onSortingChange}
            pageCount={pageCount}
            pagination={pagination}
            rowCount={total}
            sorting={sorting}
            tableClassName="min-w-[560px]"
            wrapCellText
        />
    </TabsContent>
);

interface ResourceFoldersPaneProps {
    canManageVisibility: boolean;
    error: string | undefined;
    loading: boolean;
    onNodeOpenChange: (nodeId: string, open: boolean) => void;
    onRetry: () => void;
    onSelectDocument: (documentId: string) => void;
    openNodeIds: Set<string>;
    query: string;
    selectedDocumentId: string | undefined;
    sourceFilter: ResourceSourceFilter;
    tree: RagDocumentTreeNode[];
}

export const ResourceFoldersPane = ({
    canManageVisibility,
    error,
    loading,
    onNodeOpenChange,
    onRetry,
    onSelectDocument,
    openNodeIds,
    query,
    selectedDocumentId,
    sourceFilter,
    tree,
}: ResourceFoldersPaneProps): JSX.Element => {
    const filteredTree = useMemo(
        () => filterDocumentTree(tree, sourceFilter, query),
        [query, sourceFilter, tree],
    );
    const documentCountsByNodeId = useMemo(
        () => buildTreeDocumentCounts(filteredTree),
        [filteredTree],
    );

    return (
        <TabsContent
            className="min-h-0 flex-1"
            value="folders"
        >
            <div className="flex h-full min-h-0 flex-col rounded-md border">
                {error !== undefined && (
                    <div className="p-3">
                        <InlineError
                            message={error}
                            onRetry={onRetry}
                        />
                    </div>
                )}
                <div className="min-h-0 flex-1 overflow-auto p-2">
                    {loading ? (
                        <LoadingState className="min-h-40 text-sm" />
                    ) : filteredTree.length === 0 ? (
                        <div className="text-muted-foreground p-2 text-sm">
                            No documents matched the current filters.
                        </div>
                    ) : (
                        <ContentFolderTree
                            documentCountsByNodeId={documentCountsByNodeId}
                            nodes={filteredTree}
                            onNodeOpenChange={onNodeOpenChange}
                            onSelectDocument={onSelectDocument}
                            openNodeIds={openNodeIds}
                            selectedDocumentId={selectedDocumentId}
                            showVisibilityStatus={canManageVisibility}
                        />
                    )}
                </div>
            </div>
        </TabsContent>
    );
};

interface ResourceHistoryPaneProps extends SharedTablePaneProps {
    error: string | undefined;
    events: RagDocumentExclusionEvent[];
    loading: boolean;
    onRetry: () => void;
    onSelectEvent: (event: RagDocumentExclusionEvent) => void;
    selectedDocumentId: string | undefined;
    selectedEventId: string | undefined;
    total: number;
}

export const ResourceHistoryPane = ({
    error,
    events,
    loading,
    onPaginationChange,
    onRetry,
    onSelectEvent,
    onSortingChange,
    pageCount,
    pagination,
    selectedDocumentId,
    selectedEventId,
    sorting,
    total,
}: ResourceHistoryPaneProps): JSX.Element => (
    <TabsContent
        className="flex min-h-0 flex-1 flex-col gap-4"
        value="history"
    >
        {error !== undefined && (
            <InlineError
                message={error}
                onRetry={onRetry}
            />
        )}
        <DataTable
            canRowClick={(event) => event.document_id !== null}
            columns={historyColumns}
            data={events}
            emptyMessage="No history matched the current filters."
            isLoading={loading}
            isRowSelected={(event) =>
                selectedEventId === event.id &&
                selectedDocumentId === event.document_id
            }
            manualPagination
            manualSorting
            onPaginationChange={onPaginationChange}
            onRowClick={onSelectEvent}
            onSortingChange={onSortingChange}
            pageCount={pageCount}
            pagination={pagination}
            rowCount={total}
            sorting={sorting}
            tableClassName="min-w-[820px]"
            wrapCellText
        />
    </TabsContent>
);
