import { Input } from "@va/shared/components/ui/input";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@va/shared/components/ui/select";
import type { JSX } from "react";

import { useDebouncedSearchQuery } from "../hooks/use-debounced-search-query";
import type {
    ResourceDiagnosticSearch,
    ResourceSourceFilter,
} from "../lib/diagnostic-search-state";
import { SOURCE_FILTER_OPTIONS } from "../lib/resource-utils";

export type NavigateWithDiagnosticSearch = (
    updater: (
        previous: ResourceDiagnosticSearch,
    ) => Partial<ResourceDiagnosticSearch>,
    options?: { replace?: boolean },
) => void;

interface ResourceDiagnosticFiltersProps {
    documentFileExtensions: string[];
    fileExtension: string;
    navigateWithSearch: NavigateWithDiagnosticSearch;
    query: string;
    sourceFilter: ResourceSourceFilter;
}

export const ResourceDiagnosticFilters = ({
    documentFileExtensions,
    fileExtension,
    navigateWithSearch,
    query,
    sourceFilter,
}: ResourceDiagnosticFiltersProps): JSX.Element => {
    const handleQueryChange = (nextQuery: string): void => {
        navigateWithSearch(
            () => ({
                document: undefined,
                page: 1,
                query: nextQuery,
            }),
            { replace: true },
        );
    };
    const { queryInput, setQueryInput } = useDebouncedSearchQuery({
        onQueryChange: handleQueryChange,
        query,
    });
    const selectedSourceFilterLabel =
        SOURCE_FILTER_OPTIONS.find((option) => option.value === sourceFilter)
            ?.label ?? sourceFilter;

    return (
        <div className="flex flex-wrap items-center gap-3">
            <Input
                className="min-w-64 flex-1"
                onChange={(event) => {
                    setQueryInput(event.target.value);
                }}
                placeholder="Search..."
                value={queryInput}
            />
            <Select
                onValueChange={(value) => {
                    if (value === null) {
                        return;
                    }
                    navigateWithSearch(() => ({
                        document: undefined,
                        fileExtension: value === "all" ? "" : value,
                        page: 1,
                    }));
                }}
                value={fileExtension === "" ? "all" : fileExtension}
            >
                <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="File extension">
                        {fileExtension === ""
                            ? "All file extensions"
                            : `.${fileExtension}`}
                    </SelectValue>
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        <SelectItem value="all">All file extensions</SelectItem>
                        {documentFileExtensions.map((extension) => (
                            <SelectItem
                                key={extension}
                                value={extension}
                            >
                                .{extension}
                            </SelectItem>
                        ))}
                    </SelectGroup>
                </SelectContent>
            </Select>
            <Select
                onValueChange={(value) => {
                    const option = SOURCE_FILTER_OPTIONS.find(
                        (item) => item.value === value,
                    );
                    if (option !== undefined) {
                        navigateWithSearch(() => ({
                            document: undefined,
                            page: 1,
                            source: option.value,
                        }));
                    }
                }}
                value={sourceFilter}
            >
                <SelectTrigger className="w-[220px]">
                    <SelectValue placeholder="Source type">
                        {selectedSourceFilterLabel}
                    </SelectValue>
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        {SOURCE_FILTER_OPTIONS.map((option) => (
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
    );
};
