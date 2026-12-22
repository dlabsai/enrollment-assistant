import {
    type ColumnDef,
    columnVisibilityFeature,
    type ColumnVisibilityState,
    createPaginatedRowModel,
    createSortedRowModel,
    flexRender,
    metaHelper,
    type OnChangeFn,
    type PaginationState,
    type ReactTable,
    type RowData,
    rowPaginationFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_text,
    type SortingState,
    tableFeatures,
    useTable,
} from "@tanstack/react-table";
import { Button } from "@va/shared/components/ui/button";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@va/shared/components/ui/select";
import { Skeleton } from "@va/shared/components/ui/skeleton";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@va/shared/components/ui/table";
import { cn } from "@va/shared/lib/utils";
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
} from "lucide-react";
import { createElement, type JSX } from "react";

import { formatLocaleNumber } from "../lib/number-format";
import { DATA_TABLE_PAGE_SIZE_OPTIONS } from "./data-table-constants";

interface DataTableColumnMeta {
    skeleton?: JSX.Element;
}

const DATA_TABLE_FEATURES = tableFeatures({
    columnMeta: metaHelper<DataTableColumnMeta>(),
    columnVisibilityFeature,
    paginatedRowModel: createPaginatedRowModel(),
    rowPaginationFeature,
    rowSortingFeature,
    sortedRowModel: createSortedRowModel(),
    sortFns: {
        alphanumeric: sortFn_alphanumeric,
        text: sortFn_text,
    },
});

type DataTableFeatures = typeof DATA_TABLE_FEATURES;

export type DataTableColumnDef<TData extends RowData> = ColumnDef<
    DataTableFeatures,
    TData
>;

interface DataTablePaginationProps<TData extends RowData> {
    rowCount: number;
    table: ReactTable<DataTableFeatures, TData>;
}

const formatPaginationRange = ({
    pageIndex,
    pageSize,
    rowCount,
}: {
    pageIndex: number;
    pageSize: number;
    rowCount: number;
}): string => {
    const safeRowCount = Math.max(0, rowCount);
    const firstRow =
        safeRowCount === 0
            ? 0
            : Math.min(pageIndex * pageSize + 1, safeRowCount);
    const lastRow =
        safeRowCount === 0
            ? 0
            : Math.min((pageIndex + 1) * pageSize, safeRowCount);

    return `${formatLocaleNumber(firstRow)}-${formatLocaleNumber(lastRow)} of ${formatLocaleNumber(safeRowCount)}`;
};

const DataTablePagination = <TData extends RowData>({
    rowCount,
    table,
}: DataTablePaginationProps<TData>): JSX.Element => {
    const { pageIndex, pageSize } = table.state.pagination;

    return (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="text-muted-foreground text-sm">
                {formatPaginationRange({ pageIndex, pageSize, rowCount })}
            </div>
            <div className="flex items-center gap-2">
                <Select
                    onValueChange={(value) => {
                        table.setPageSize(Number(value));
                    }}
                    value={String(pageSize)}
                >
                    <SelectTrigger
                        aria-label="Rows per page"
                        className="h-8 w-[110px]"
                    >
                        <SelectValue placeholder="Rows" />
                    </SelectTrigger>
                    <SelectContent side="top">
                        <SelectGroup>
                            {DATA_TABLE_PAGE_SIZE_OPTIONS.map((pageSize) => (
                                <SelectItem
                                    key={pageSize}
                                    value={String(pageSize)}
                                >
                                    {pageSize} rows
                                </SelectItem>
                            ))}
                        </SelectGroup>
                    </SelectContent>
                </Select>
                <div className="flex items-center gap-1">
                    <Button
                        aria-label="First page"
                        className="h-8 w-8 p-0"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => {
                            table.firstPage();
                        }}
                        size="icon-sm"
                        variant="outline"
                    >
                        <ChevronsLeft />
                    </Button>
                    <Button
                        aria-label="Previous page"
                        className="h-8 w-8 p-0"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => {
                            table.previousPage();
                        }}
                        size="icon-sm"
                        variant="outline"
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        aria-label="Next page"
                        className="h-8 w-8 p-0"
                        disabled={!table.getCanNextPage()}
                        onClick={() => {
                            table.nextPage();
                        }}
                        size="icon-sm"
                        variant="outline"
                    >
                        <ChevronRight />
                    </Button>
                    <Button
                        aria-label="Last page"
                        className="h-8 w-8 p-0"
                        disabled={!table.getCanNextPage()}
                        onClick={() => {
                            table.lastPage();
                        }}
                        size="icon-sm"
                        variant="outline"
                    >
                        <ChevronsRight />
                    </Button>
                </div>
            </div>
        </div>
    );
};

interface DataTableProps<TData extends RowData> {
    columns: DataTableColumnDef<TData>[];
    data: TData[];
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    pagination: PaginationState;
    onPaginationChange: OnChangeFn<PaginationState>;
    pageCount: number;
    rowCount: number;
    rowMarker?: string;
    tableClassName?: string;
    wrapCellText?: boolean;
    manualPagination?: boolean;
    manualSorting?: boolean;
    enableSortingRemoval?: boolean;
    emptyMessage?: string;
    showPagination?: boolean;
    isLoading?: boolean;
    onRowClick?: (row: TData) => void;
    canRowClick?: (row: TData) => boolean;
    isRowSelected?: (row: TData) => boolean;
    getRowId?: (row: TData) => string;
    getRowActionLabel?: (row: TData) => string;
    columnVisibility?: ColumnVisibilityState;
}

const EMPTY_SORTING: SortingState = [];

export const DataTable = <TData extends RowData>({
    columns,
    data,
    sorting = EMPTY_SORTING,
    onSortingChange,
    pagination,
    onPaginationChange,
    pageCount,
    rowCount,
    rowMarker,
    tableClassName,
    wrapCellText = false,
    manualPagination = true,
    manualSorting = true,
    enableSortingRemoval = true,
    emptyMessage = "No results.",
    showPagination = true,
    isLoading = false,
    onRowClick,
    canRowClick,
    isRowSelected,
    getRowId,
    getRowActionLabel,
    columnVisibility,
}: DataTableProps<TData>): JSX.Element => {
    const table = useTable({
        features: DATA_TABLE_FEATURES,
        data,
        columns,
        getRowId,
        onSortingChange,
        onPaginationChange,
        manualPagination,
        manualSorting,
        enableSorting: onSortingChange !== undefined,
        enableSortingRemoval,
        pageCount,
        state: {
            sorting,
            pagination,
            columnVisibility: columnVisibility ?? {},
        },
    });

    const columnCount = table.getVisibleLeafColumns().length;
    const { rows } = table.getRowModel();
    const cellClassName = wrapCellText
        ? "whitespace-normal break-words"
        : undefined;

    let bodyContent: JSX.Element | JSX.Element[] = (
        <TableRow>
            <TableCell
                className={cn("py-10 text-center text-sm", cellClassName)}
                colSpan={columnCount}
            >
                {emptyMessage}
            </TableCell>
        </TableRow>
    );
    if (isLoading) {
        if (rows.length > 0) {
            bodyContent = rows.map((row) => (
                <TableRow
                    data-state={undefined}
                    key={row.id}
                >
                    {row.getVisibleCells().map((cell) => {
                        const skeletonContent = cell.column.columnDef.meta
                            ?.skeleton ?? <Skeleton className="h-5 w-full" />;
                        return (
                            <TableCell
                                className={cellClassName}
                                key={cell.id}
                            >
                                <div className="relative">
                                    <div className="invisible">
                                        {flexRender(
                                            cell.column.columnDef.cell,
                                            cell.getContext(),
                                        )}
                                    </div>
                                    <div
                                        aria-hidden="true"
                                        className="absolute inset-0 flex items-center"
                                    >
                                        {skeletonContent}
                                    </div>
                                </div>
                            </TableCell>
                        );
                    })}
                </TableRow>
            ));
        } else {
            const skeletonRowCount = pagination.pageSize;
            bodyContent = Array.from(
                { length: skeletonRowCount },
                (_unused, rowIndex) => (
                    <TableRow key={`skeleton-${rowIndex}`}>
                        {table.getVisibleLeafColumns().map((column) => {
                            const skeleton = column.columnDef.meta?.skeleton;
                            return (
                                <TableCell
                                    className={cellClassName}
                                    key={column.id}
                                >
                                    {skeleton ?? (
                                        <Skeleton className="h-5 w-full" />
                                    )}
                                </TableCell>
                            );
                        })}
                    </TableRow>
                ),
            );
        }
    } else if (rows.length > 0) {
        bodyContent = rows.map((row) => {
            const selected = isRowSelected?.(row.original) ?? false;
            const clickable =
                onRowClick !== undefined &&
                (canRowClick?.(row.original) ?? true);
            const rowActionLabel = clickable
                ? getRowActionLabel?.(row.original)
                : undefined;
            return (
                <TableRow
                    className={cn(
                        clickable && "hover:bg-muted/60 cursor-pointer",
                    )}
                    data-row-marker={rowMarker}
                    data-state={selected && "selected"}
                    key={row.id}
                    onClick={() => {
                        if (clickable) {
                            onRowClick?.(row.original);
                        }
                    }}
                >
                    {row.getVisibleCells().map((cell, index) => {
                        const content = flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                        );
                        return (
                            <TableCell
                                className={cellClassName}
                                key={cell.id}
                            >
                                {index === 0 && rowActionLabel !== undefined ? (
                                    <div className="relative">
                                        {content}
                                        <button
                                            aria-label={rowActionLabel}
                                            className="focus-visible:ring-ring absolute inset-0 cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                onRowClick?.(row.original);
                                            }}
                                            type="button"
                                        />
                                    </div>
                                ) : (
                                    content
                                )}
                            </TableCell>
                        );
                    })}
                </TableRow>
            );
        });
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="border-border flex min-h-0 flex-1 flex-col overflow-auto rounded-md border">
                <Table className={tableClassName}>
                    <TableHeader className="bg-background sticky top-0 z-10">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    if (header.isPlaceholder) {
                                        return (
                                            <TableHead
                                                className="bg-background sticky top-0 z-10"
                                                key={header.id}
                                            />
                                        );
                                    }

                                    const canSort = header.column.getCanSort();
                                    const sortState =
                                        header.column.getIsSorted();
                                    let sortIcon = ArrowUpDown;
                                    if (sortState === "asc") {
                                        sortIcon = ArrowUp;
                                    } else if (sortState === "desc") {
                                        sortIcon = ArrowDown;
                                    }

                                    return (
                                        <TableHead
                                            className="bg-background sticky top-0 z-10"
                                            key={header.id}
                                        >
                                            {canSort ? (
                                                <button
                                                    className="hover:text-foreground inline-flex items-center gap-2 text-sm font-medium transition"
                                                    onClick={header.column.getToggleSortingHandler()}
                                                    type="button"
                                                >
                                                    {flexRender(
                                                        header.column.columnDef
                                                            .header,
                                                        header.getContext(),
                                                    )}
                                                    {createElement(sortIcon, {
                                                        className:
                                                            "text-muted-foreground size-3",
                                                    })}
                                                </button>
                                            ) : (
                                                flexRender(
                                                    header.column.columnDef
                                                        .header,
                                                    header.getContext(),
                                                )
                                            )}
                                        </TableHead>
                                    );
                                })}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>{bodyContent}</TableBody>
                </Table>
            </div>
            {showPagination && (
                <div className="shrink-0">
                    <DataTablePagination
                        rowCount={rowCount}
                        table={table}
                    />
                </div>
            )}
        </div>
    );
};
