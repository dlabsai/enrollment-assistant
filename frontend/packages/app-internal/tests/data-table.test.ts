// @vitest-environment happy-dom
import assert from "node:assert/strict";

import type { PaginationState, SortingState } from "@tanstack/react-table";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test } from "vitest";

import {
    DataTable,
    type DataTableColumnDef,
} from "../src/components/data-table";

interface TestRow {
    name: string;
    score: number;
}

const columns: DataTableColumnDef<TestRow>[] = [
    { accessorKey: "name", header: "Name" },
    { accessorKey: "score", header: "Score" },
];

const data: TestRow[] = [
    { name: "Item 10", score: 10 },
    { name: "Item 2", score: 2 },
];

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
    root = undefined;
    host = undefined;
});

const Harness = () => {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 1,
    });

    return createElement(DataTable<TestRow>, {
        columnVisibility: { score: false },
        columns,
        data,
        manualPagination: false,
        manualSorting: false,
        onPaginationChange: setPagination,
        onSortingChange: setSorting,
        pageCount: 2,
        pagination,
        rowCount: data.length,
        sorting,
    });
};

const bodyRows = (container: HTMLElement): string[] =>
    [...container.querySelectorAll("tbody tr")].map(
        (row) => row.textContent ?? "",
    );

test("client-side tables sort, paginate, and hide columns", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(createElement(Harness)));

    assert.deepEqual(bodyRows(host), ["Item 10"]);
    assert.deepEqual(
        [...host.querySelectorAll("thead th")].map((header) =>
            header.textContent?.trim(),
        ),
        ["Name"],
    );

    const nameHeader = [
        ...host.querySelectorAll<HTMLButtonElement>("thead button"),
    ].find((button) => button.textContent?.includes("Name") === true);
    assert.ok(nameHeader);
    await act(async () => nameHeader.click());
    assert.deepEqual(bodyRows(host), ["Item 2"]);

    const nextPage = host.querySelector<HTMLButtonElement>(
        'button[aria-label="Next page"]',
    );
    assert.ok(nextPage);
    await act(async () => nextPage.click());
    assert.deepEqual(bodyRows(host), ["Item 10"]);
});
