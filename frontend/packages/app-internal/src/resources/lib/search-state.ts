import type {
    RagDocumentExclusionEventSortBy,
    RagDocumentListSortBy,
} from "../types";
import {
    isResourceChunkSortBy,
    isResourceExclusionFilter,
    type ResourceDiagnosticSearch,
    validateResourceDiagnosticSearch,
} from "./diagnostic-search-state";

export type ResourcesView = "documents" | "folders" | "history" | "diagnostics";
type ResourcesDiagnosticTool = "retrieval" | "chunks";
export type ResourcesListSortBy =
    Extract<RagDocumentListSortBy, "title" | "source_type"> | "excluded";
export type ResourcesSortBy =
    RagDocumentListSortBy | RagDocumentExclusionEventSortBy | "excluded";

export interface ResourcesSearch extends Omit<
    ResourceDiagnosticSearch,
    "sortBy"
> {
    view: ResourcesView;
    diagnosticTool: ResourcesDiagnosticTool;
    sortBy: ResourcesSortBy;
}

const parseBoolean = (value: unknown): boolean | undefined => {
    if (typeof value === "boolean") {
        return value;
    }

    if (value === "true") {
        return true;
    }

    if (value === "false") {
        return false;
    }

    return undefined;
};

const parseView = (value: unknown): ResourcesView => {
    if (value === "folders" || value === "browse") {
        return "folders";
    }

    if (value === "history") {
        return "history";
    }

    if (value === "diagnostics") {
        return "diagnostics";
    }

    return "documents";
};

const parseDiagnosticTool = (value: unknown): ResourcesDiagnosticTool =>
    value === "chunks" ? "chunks" : "retrieval";

export const isResourcesListSortBy = (
    value: unknown,
): value is ResourcesListSortBy =>
    value === "title" || value === "source_type" || value === "excluded";

export const isResourcesHistorySortBy = (
    value: unknown,
): value is RagDocumentExclusionEventSortBy =>
    value === "created_at" ||
    value === "action" ||
    value === "document_title" ||
    value === "source_type" ||
    value === "actor";

export const defaultResourcesSortBy = (
    view: ResourcesView,
): ResourcesSortBy => {
    if (view === "history") {
        return "created_at";
    }

    return view === "diagnostics" ? "modified_at" : "title";
};

export const defaultResourcesDescending = (view: ResourcesView): boolean =>
    view === "history" || view === "diagnostics";

const parseSortBy = (
    value: unknown,
    view: ResourcesView,
    diagnosticTool: ResourcesDiagnosticTool,
    diagnosticSortBy: RagDocumentListSortBy,
): ResourcesSortBy => {
    if (view === "history") {
        return isResourcesHistorySortBy(value) ? value : "created_at";
    }

    if (view === "diagnostics") {
        return diagnosticTool === "chunks"
            ? isResourceChunkSortBy(value)
                ? value
                : "character_count"
            : diagnosticSortBy;
    }

    return isResourcesListSortBy(value) ? value : "title";
};

export const validateResourcesSearch = (
    search: Record<string, unknown>,
): ResourcesSearch => {
    const view = parseView(search.view);
    const diagnosticTool = parseDiagnosticTool(search.diagnosticTool);
    const diagnosticSearch = validateResourceDiagnosticSearch(search);

    return {
        ...diagnosticSearch,
        desc: parseBoolean(search.desc) ?? defaultResourcesDescending(view),
        diagnosticTool,
        exclusion:
            typeof search.exclusion === "string" &&
            isResourceExclusionFilter(search.exclusion)
                ? search.exclusion
                : "all",
        sortBy: parseSortBy(
            search.sortBy,
            view,
            diagnosticTool,
            diagnosticSearch.sortBy,
        ),
        view,
    };
};

export const getDefaultResourcesSearch = (): ResourcesSearch =>
    validateResourcesSearch({});
