import { Input } from "@va/shared/components/ui/input";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@va/shared/components/ui/select";
import { type JSX, useCallback } from "react";

import { useDebouncedSearchQuery } from "../hooks/use-debounced-search-query";
import {
    CONTENT_SOURCE_FILTER_OPTIONS,
    CONTENT_STATUS_FILTER_OPTIONS,
    getSourceFilterLabel,
    getStatusFilterLabel,
    HISTORY_STATUS_FILTER_OPTIONS,
} from "../lib/resource-filter-options";
import type { ResourcesSearch } from "../lib/search-state";

type NavigateWithResourcesSearch = (
    updater: (previous: ResourcesSearch) => Partial<ResourcesSearch>,
    options?: { replace?: boolean },
) => void;

interface ResourceBrowserFiltersProps {
    canManageVisibility: boolean;
    exclusion: ResourcesSearch["exclusion"];
    navigateWithSearch: NavigateWithResourcesSearch;
    query: string;
    source: ResourcesSearch["source"];
    view: ResourcesSearch["view"];
}

export const ResourceBrowserFilters = ({
    canManageVisibility,
    exclusion,
    navigateWithSearch,
    query,
    source,
    view,
}: ResourceBrowserFiltersProps): JSX.Element => {
    const handleQueryChange = useCallback(
        (nextQuery: string): void => {
            navigateWithSearch(
                () => ({
                    document: undefined,
                    page: 1,
                    query: nextQuery,
                }),
                { replace: true },
            );
        },
        [navigateWithSearch],
    );
    const { queryInput, setQueryInput } = useDebouncedSearchQuery({
        onQueryChange: handleQueryChange,
        query,
    });
    const statusOptions =
        view === "history"
            ? HISTORY_STATUS_FILTER_OPTIONS
            : CONTENT_STATUS_FILTER_OPTIONS;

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
            {canManageVisibility ? (
                <Select
                    onValueChange={(value) => {
                        const option = statusOptions.find(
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
                        className="w-[140px]"
                    >
                        <SelectValue>
                            {getStatusFilterLabel(exclusion, view)}
                        </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectGroup>
                            {statusOptions.map((option) => (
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
            ) : null}
            <Select
                onValueChange={(value) => {
                    const option = CONTENT_SOURCE_FILTER_OPTIONS.find(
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
                value={source}
            >
                <SelectTrigger
                    aria-label="Document type filter"
                    className="w-[180px]"
                >
                    <SelectValue>{getSourceFilterLabel(source)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        {CONTENT_SOURCE_FILTER_OPTIONS.map((option) => (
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
