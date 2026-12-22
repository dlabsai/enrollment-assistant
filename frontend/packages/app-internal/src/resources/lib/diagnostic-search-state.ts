import {
    DATA_TABLE_DEFAULT_PAGE_SIZE,
    type DataTablePageSize,
    isDataTablePageSize,
} from "../../components/data-table-constants";
import { parsePositiveSafeInteger } from "../../lib/route-search";
import type {
    RagChunkSortBy,
    RagDocumentListSortBy,
    RagSourceType,
} from "../types";

export type ResourceSourceFilter =
    RagSourceType | "all" | "website" | "catalog" | "training";
export type ResourceExclusionFilter = "all" | "included" | "excluded";
type ResourceSearchMode = "exact" | "full_text" | "similarity";

export interface ResourceDiagnosticSearch {
    document: string | undefined;
    query: string;
    fileExtension: string;
    searchMode: ResourceSearchMode;
    source: ResourceSourceFilter;
    exclusion: ResourceExclusionFilter;
    sortBy: RagDocumentListSortBy;
    desc: boolean;
    page: number;
    pageSize: DataTablePageSize;
}

export const isResourceChunkSortBy = (
    value: unknown,
): value is RagChunkSortBy =>
    value === "modified_at" ||
    value === "created_at" ||
    value === "title" ||
    value === "source_type" ||
    value === "source_id" ||
    value === "token_count" ||
    value === "character_count";

export const isResourceDiagnosticSortBy = (
    value: unknown,
): value is RagDocumentListSortBy =>
    value === "modified_at" ||
    value === "created_at" ||
    value === "title" ||
    value === "url" ||
    value === "source_type" ||
    value === "source_id" ||
    value === "token_count" ||
    value === "character_count" ||
    value === "chunk_count";

const isResourceSourceFilter = (value: string): value is ResourceSourceFilter =>
    value === "all" ||
    value === "website" ||
    value === "catalog" ||
    value === "training" ||
    value === "website_page" ||
    value === "website_program" ||
    value === "catalog_page" ||
    value === "catalog_program" ||
    value === "catalog_course" ||
    value === "training_material";

export const isResourceExclusionFilter = (
    value: string,
): value is ResourceExclusionFilter =>
    value === "all" || value === "included" || value === "excluded";

const isSearchMode = (value: string): value is ResourceSearchMode =>
    value === "exact" || value === "full_text" || value === "similarity";

const parseSearchMode = (value: unknown): ResourceSearchMode => {
    if (typeof value !== "string") {
        return "exact";
    }

    if (value === "text") {
        return "exact";
    }

    return isSearchMode(value) ? value : "exact";
};

const parseDescending = (value: unknown): boolean | undefined => {
    if (typeof value === "boolean") {
        return value;
    }

    if (typeof value !== "string") {
        return undefined;
    }

    if (value === "true") {
        return true;
    }

    if (value === "false") {
        return false;
    }

    return undefined;
};

const parseFileExtension = (value: unknown): string => {
    if (typeof value !== "string") {
        return "";
    }

    let normalized = value.trim().toLowerCase();
    while (normalized.startsWith(".")) {
        normalized = normalized.slice(1);
    }

    if (!/^[\da-z]+$/u.test(normalized)) {
        return "";
    }

    return normalized;
};

export const validateResourceDiagnosticSearch = (
    search: Record<string, unknown>,
): ResourceDiagnosticSearch => {
    const pageSize = parsePositiveSafeInteger(search.pageSize);

    return {
        document:
            typeof search.document === "string" && search.document !== ""
                ? search.document
                : undefined,
        query: typeof search.query === "string" ? search.query : "",
        fileExtension: parseFileExtension(search.fileExtension),
        searchMode: parseSearchMode(search.searchMode),
        source:
            typeof search.source === "string" &&
            isResourceSourceFilter(search.source)
                ? search.source
                : "all",
        exclusion:
            typeof search.exclusion === "string" &&
            isResourceExclusionFilter(search.exclusion)
                ? search.exclusion
                : "included",
        sortBy: isResourceDiagnosticSortBy(search.sortBy)
            ? search.sortBy
            : "modified_at",
        desc: parseDescending(search.desc) ?? true,
        page: parsePositiveSafeInteger(search.page) ?? 1,
        pageSize: isDataTablePageSize(pageSize)
            ? pageSize
            : DATA_TABLE_DEFAULT_PAGE_SIZE,
    };
};
