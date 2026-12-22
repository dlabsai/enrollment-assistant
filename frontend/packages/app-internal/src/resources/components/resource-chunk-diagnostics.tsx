import type {
    OnChangeFn,
    PaginationState,
    SortingState,
} from "@tanstack/react-table";
import { Badge } from "@va/shared/components/ui/badge";
import type { JSX } from "react";

import {
    DataTable,
    type DataTableColumnDef,
} from "../../components/data-table";
import { isDataTablePageSize } from "../../components/data-table-constants";
import { InlineError } from "../../components/page-state";
import type {
    ResourceDiagnosticSearch,
    ResourceSourceFilter,
} from "../lib/diagnostic-search-state";
import {
    CHUNK_SORT_OPTIONS,
    formatNumber,
    formatTimestamp,
    getSourceLabel,
} from "../lib/resource-utils";
import type { RagChunkListItem, RagChunkSortBy } from "../types";
import {
    type NavigateWithDiagnosticSearch,
    ResourceDiagnosticFilters,
} from "./resource-diagnostic-filters";

interface ResourceChunkDiagnosticsProps {
    chunks: RagChunkListItem[];
    descending: boolean;
    documentFileExtensions: string[];
    error: string | undefined;
    fileExtension: string;
    loading: boolean;
    navigateWithSearch: NavigateWithDiagnosticSearch;
    offset: number;
    onRetry: () => void;
    onSelectChunk: (chunkId: string) => void;
    pageSize: ResourceDiagnosticSearch["pageSize"];
    query: string;
    selectedChunkId: string | undefined;
    sortBy: RagChunkSortBy;
    sourceFilter: ResourceSourceFilter;
    total: number;
}

const isChunkSortBy = (value: unknown): value is RagChunkSortBy =>
    typeof value === "string" &&
    CHUNK_SORT_OPTIONS.some((option) => option.value === value);

const chunkColumns: DataTableColumnDef<RagChunkListItem>[] = [
    {
        id: "chunk",
        header: "Chunk",
        enableSorting: false,
        cell: ({ row }) => (
            <div className="text-muted-foreground text-xs break-words">
                <div className="text-foreground mb-1 font-medium">
                    Chunk #{row.original.sequence_number}
                </div>
                <div className="line-clamp-6">{row.original.content}</div>
            </div>
        ),
    },
    {
        id: "title",
        header: "Name",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="font-medium break-words">
                {row.original.document.title}
                {row.original.document.excluded ? (
                    <Badge
                        className="ml-2"
                        variant="secondary"
                    >
                        Excluded
                    </Badge>
                ) : null}
            </span>
        ),
    },
    {
        id: "source_type",
        accessorFn: (chunk) => getSourceLabel(chunk.document.source_type),
        header: "Type",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words">
                {getSourceLabel(row.original.document.source_type)}
            </span>
        ),
    },
    {
        id: "token_count",
        accessorKey: "token_count",
        header: () => <div className="text-right">Tokens</div>,
        enableSorting: true,
        cell: ({ row }) => (
            <div className="text-right tabular-nums">
                {formatNumber(row.original.token_count)}
            </div>
        ),
    },
    {
        id: "character_count",
        accessorKey: "character_count",
        header: () => <div className="text-right">Chunk chars</div>,
        enableSorting: true,
        cell: ({ row }) => (
            <div className="text-right tabular-nums">
                {formatNumber(row.original.character_count)}
            </div>
        ),
    },
    {
        id: "created_at",
        accessorKey: "created_at",
        header: "Created",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words">
                {formatTimestamp(row.original.created_at)}
            </span>
        ),
    },
    {
        id: "modified_at",
        accessorKey: "updated_at",
        header: "Updated",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words">
                {formatTimestamp(row.original.updated_at)}
            </span>
        ),
    },
    {
        id: "source_id",
        accessorFn: (chunk) => chunk.document.source_id,
        header: "ID",
        enableSorting: true,
        cell: ({ row }) => (
            <span className="text-muted-foreground text-xs break-words tabular-nums">
                {row.original.document.source_id}
            </span>
        ),
    },
];

export const ResourceChunkDiagnostics = ({
    chunks,
    descending,
    documentFileExtensions,
    error,
    fileExtension,
    loading,
    navigateWithSearch,
    offset,
    onRetry,
    onSelectChunk,
    pageSize,
    query,
    selectedChunkId,
    sortBy,
    sourceFilter,
    total,
}: ResourceChunkDiagnosticsProps): JSX.Element => {
    const pagination: PaginationState = {
        pageIndex: Math.floor(offset / pageSize),
        pageSize,
    };
    const sorting: SortingState = [{ desc: descending, id: sortBy }];
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const onPaginationChange: OnChangeFn<PaginationState> = (updater) => {
        const next =
            typeof updater === "function" ? updater(pagination) : updater;
        navigateWithSearch(() => ({
            document: undefined,
            page: next.pageIndex + 1,
            pageSize: isDataTablePageSize(next.pageSize)
                ? next.pageSize
                : pageSize,
        }));
    };
    const onSortingChange: OnChangeFn<SortingState> = (updater) => {
        const next = typeof updater === "function" ? updater(sorting) : updater;
        const [nextSort] = next;
        navigateWithSearch(() => ({
            document: undefined,
            desc: nextSort?.desc ?? false,
            page: 1,
            sortBy: isChunkSortBy(nextSort?.id)
                ? nextSort.id
                : "character_count",
        }));
    };

    return (
        <>
            <ResourceDiagnosticFilters
                documentFileExtensions={documentFileExtensions}
                fileExtension={fileExtension}
                navigateWithSearch={navigateWithSearch}
                query={query}
                sourceFilter={sourceFilter}
            />

            {error !== undefined && (
                <InlineError
                    message={error}
                    onRetry={onRetry}
                />
            )}

            <DataTable
                columns={chunkColumns}
                data={chunks}
                emptyMessage="No chunks matched the current filters."
                isLoading={loading}
                isRowSelected={(chunk) => selectedChunkId === chunk.id}
                manualPagination
                manualSorting
                onPaginationChange={onPaginationChange}
                onRowClick={(chunk) => {
                    onSelectChunk(chunk.id);
                }}
                onSortingChange={onSortingChange}
                pageCount={pageCount}
                pagination={pagination}
                rowCount={total}
                sorting={sorting}
                tableClassName="min-w-[1080px]"
                wrapCellText
            />
        </>
    );
};
