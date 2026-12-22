import type { ResourceExclusionFilter } from "./diagnostic-search-state";
import type { ResourcesSearch } from "./search-state";

export const CONTENT_STATUS_FILTER_OPTIONS: {
    label: string;
    value: ResourceExclusionFilter;
}[] = [
    { label: "All statuses", value: "all" },
    { label: "Included", value: "included" },
    { label: "Excluded", value: "excluded" },
];

export const HISTORY_STATUS_FILTER_OPTIONS: {
    label: string;
    value: ResourceExclusionFilter;
}[] = [
    { label: "All changes", value: "all" },
    { label: "Include", value: "included" },
    { label: "Exclude", value: "excluded" },
];

export const CONTENT_SOURCE_FILTER_OPTIONS: {
    label: string;
    value: ResourcesSearch["source"];
}[] = [
    { label: "All document types", value: "all" },
    { label: "Website", value: "website" },
    { label: "Catalog", value: "catalog" },
    { label: "Training materials", value: "training" },
    { label: "Website pages", value: "website_page" },
    { label: "Website program pages", value: "website_program" },
    { label: "Catalog pages", value: "catalog_page" },
    { label: "Catalog programs", value: "catalog_program" },
    { label: "Catalog courses", value: "catalog_course" },
    { label: "Training files", value: "training_material" },
];

export const getStatusFilterLabel = (
    value: ResourceExclusionFilter,
    view: ResourcesSearch["view"],
): string => {
    const options =
        view === "history"
            ? HISTORY_STATUS_FILTER_OPTIONS
            : CONTENT_STATUS_FILTER_OPTIONS;
    return options.find((option) => option.value === value)?.label ?? value;
};

export const getSourceFilterLabel = (
    value: ResourcesSearch["source"],
): string =>
    CONTENT_SOURCE_FILTER_OPTIONS.find((option) => option.value === value)
        ?.label ?? value;
