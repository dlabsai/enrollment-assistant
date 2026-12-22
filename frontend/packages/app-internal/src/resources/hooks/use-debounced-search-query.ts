import { useCallback, useEffect, useRef, useState } from "react";

const SEARCH_DEBOUNCE_DELAY_MS = 300;

interface UseDebouncedSearchQueryParams {
    onQueryChange: (query: string) => void;
    query: string;
}

interface DebouncedSearchQuery {
    queryInput: string;
    setQueryInput: (value: string) => void;
}

export const useDebouncedSearchQuery = ({
    onQueryChange,
    query,
}: UseDebouncedSearchQueryParams): DebouncedSearchQuery => {
    const timeoutRef = useRef<number | undefined>(undefined);
    const [previousQuery, setPreviousQuery] = useState(query);
    const [draftQuery, setDraftQuery] = useState(query);

    const clearPendingChange = useCallback((): void => {
        if (timeoutRef.current !== undefined) {
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = undefined;
        }
    }, []);

    if (previousQuery !== query) {
        setPreviousQuery(query);
        setDraftQuery(query);
    }

    useEffect(() => clearPendingChange, [clearPendingChange, query]);

    const setQueryInput = useCallback(
        (value: string): void => {
            setDraftQuery(value);
            clearPendingChange();
            timeoutRef.current = window.setTimeout((): void => {
                timeoutRef.current = undefined;
                const nextQuery = value.trim();
                if (nextQuery !== query) {
                    onQueryChange(nextQuery);
                }
            }, SEARCH_DEBOUNCE_DELAY_MS);
        },
        [clearPendingChange, onQueryChange, query],
    );

    return { queryInput: draftQuery, setQueryInput };
};
