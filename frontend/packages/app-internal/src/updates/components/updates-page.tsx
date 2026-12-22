import { Alert, AlertDescription } from "@va/shared/components/ui/alert";
import { Button } from "@va/shared/components/ui/button";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from "@va/shared/components/ui/empty";
import { Input } from "@va/shared/components/ui/input";
import { Label } from "@va/shared/components/ui/label";
import { cn } from "@va/shared/lib/utils";
import {
    type JSX,
    type ReactNode,
    useCallback,
    useEffect,
    useId,
    useState,
} from "react";

import { useAuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { PageHeader } from "../../components/page-header";
import { PageSection, PageShell } from "../../components/page-shell";
import { useAsyncData } from "../../lib/hooks/use-async-data";
import { useDebouncedValue } from "../../lib/hooks/use-debounced-value";
import { useUpdates } from "../contexts/updates-context";
import { fetchUpdates, UPDATES_PAGE_SIZE } from "../lib/api";
import type { UpdateEntry, UpdateList } from "../types";
import { UpdateRow } from "./update-row";

const SEARCH_DEBOUNCE_MS = 250;
const EMPTY_LIST: UpdateList = { items: [], total: 0 };

export const UpdatesPage = (): JSX.Element => {
    const api = useAuthenticatedApi();
    const { hasUnseenUpdate, markRead, markUpdatesSeen, sessionReadIds } =
        useUpdates();

    // Opening Updates acknowledges new entries, even before any row is read.
    useEffect(() => {
        if (hasUnseenUpdate) {
            markUpdatesSeen();
        }
    }, [hasUnseenUpdate, markUpdatesSeen]);
    const searchId = useId();
    const [searchInput, setSearchInput] = useState("");
    const query = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);
    const [openId, setOpenId] = useState<string>();
    // "Show older" asks for a longer list; a new query starts from one page.
    const [requestedPages, setRequestedPages] = useState({ query, count: 1 });
    const pageCount = requestedPages.query === query ? requestedPages.count : 1;

    const load = useCallback(
        async (signal: AbortSignal) =>
            fetchUpdates(api, {
                limit: UPDATES_PAGE_SIZE * pageCount,
                query,
                signal,
            }),
        [api, pageCount, query],
    );
    const { data, error, loading, refresh } = useAsyncData({
        errorMessage: "Couldn't load updates.",
        initialData: EMPTY_LIST,
        load,
    });

    const toggle = (update: UpdateEntry, isNew: boolean): void => {
        if (openId === update.id) {
            setOpenId(undefined);
            return;
        }
        setOpenId(update.id);
        if (isNew) {
            markRead(update.id);
        }
    };

    const renderBody = (): ReactNode => {
        if (error !== undefined) {
            return (
                <Alert variant="destructive">
                    <AlertDescription>
                        <div className="flex items-center justify-between gap-2">
                            <span>Couldn&apos;t load updates.</span>
                            <Button
                                className="h-11"
                                onClick={refresh}
                                variant="outline"
                            >
                                Try again
                            </Button>
                        </div>
                    </AlertDescription>
                </Alert>
            );
        }
        if (data.items.length === 0) {
            // Until the first response arrives there is nothing to show.
            return loading ? null : (
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>
                            {query === ""
                                ? "No updates yet."
                                : `No updates match "${query}".`}
                        </EmptyTitle>
                        <EmptyDescription>
                            {query === "" ? (
                                "New features and improvements will appear here."
                            ) : (
                                <Button
                                    className="h-11"
                                    onClick={() => {
                                        setSearchInput("");
                                    }}
                                    variant="link"
                                >
                                    Clear search
                                </Button>
                            )}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            );
        }
        return (
            <>
                <ul
                    aria-busy={loading}
                    className={cn(
                        "bg-card overflow-hidden rounded-xl border transition-opacity",
                        loading && "opacity-60",
                    )}
                >
                    {data.items.map((update) => {
                        const isNew =
                            !update.read && !sessionReadIds.has(update.id);
                        return (
                            <UpdateRow
                                isNew={isNew}
                                key={update.id}
                                onToggle={() => {
                                    toggle(update, isNew);
                                }}
                                open={openId === update.id}
                                update={update}
                            />
                        );
                    })}
                </ul>
                {data.items.length < data.total && (
                    <div className="mt-6 flex justify-center">
                        <Button
                            className="h-11 px-5"
                            disabled={loading}
                            onClick={() => {
                                setRequestedPages({
                                    query,
                                    count: pageCount + 1,
                                });
                            }}
                            variant="outline"
                        >
                            Show older
                        </Button>
                    </div>
                )}
            </>
        );
    };

    return (
        <PageShell>
            <PageHeader
                className="shrink-0"
                title="Updates"
            >
                <Label
                    className="sr-only"
                    htmlFor={searchId}
                >
                    Search updates
                </Label>
                <Input
                    className="h-11 w-[260px] rounded-lg"
                    id={searchId}
                    onChange={(event) => {
                        setSearchInput(event.target.value);
                    }}
                    placeholder="Search updates…"
                    type="search"
                    value={searchInput}
                />
            </PageHeader>
            <PageSection className="shrink-0">
                <p className="text-muted-foreground text-sm">
                    New features and improvements, newest first. Click an entry
                    to see the details.
                </p>
            </PageSection>
            <PageSection className="shrink-0 pb-12">{renderBody()}</PageSection>
        </PageShell>
    );
};
