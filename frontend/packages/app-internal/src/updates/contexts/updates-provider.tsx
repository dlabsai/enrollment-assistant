import { useLocation, useNavigate } from "@tanstack/react-router";
import { toast } from "@va/shared/components/ui/toast";
import { isAbortError } from "@va/shared/lib/api-client";
import { logger } from "@va/shared/lib/logger";
import {
    type JSX,
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import {
    type AuthenticatedApi,
    useAuthenticatedApi,
} from "../../auth/hooks/use-authenticated-api";
import { fetchUpdateSummary, markUpdateRead } from "../lib/api";
import { UpdatesContext, type UpdatesContextValue } from "./updates-context";

const LAST_TOASTED_KEY = "updates-last-toasted-id";
const LAST_SEEN_KEY = "updates-last-seen-id";
const READ_RETRY_DELAYS_MS = [1000, 5000, 15_000];

const wasAlreadyToasted = (updateId: string): boolean => {
    try {
        return window.localStorage.getItem(LAST_TOASTED_KEY) === updateId;
    } catch {
        return false;
    }
};

const rememberToasted = (updateId: string): void => {
    try {
        window.localStorage.setItem(LAST_TOASTED_KEY, updateId);
    } catch {
        // Storage is only a convenience; at worst the toast shows again.
    }
};

const readLastSeen = (): string | null => {
    try {
        return window.localStorage.getItem(LAST_SEEN_KEY);
    } catch {
        return null;
    }
};

const rememberSeen = (updateId: string): void => {
    try {
        window.localStorage.setItem(LAST_SEEN_KEY, updateId);
    } catch {
        // Storage is only a convenience; at worst the star fills again.
    }
};

const persistRead = (
    api: Pick<AuthenticatedApi, "post">,
    updateId: string,
    attempt = 0,
): void => {
    markUpdateRead(api, updateId).catch((error: unknown) => {
        logger.warn("Failed to save update read state", error);
        if (attempt < READ_RETRY_DELAYS_MS.length) {
            setTimeout(() => {
                persistRead(api, updateId, attempt + 1);
            }, READ_RETRY_DELAYS_MS[attempt]);
        }
    });
};

export const UpdatesProvider = ({
    children,
}: {
    children: ReactNode;
}): JSX.Element => {
    const api = useAuthenticatedApi();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [unreadCount, setUnreadCount] = useState(0);
    const [sessionReadIds, setSessionReadIds] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const sessionReadRef = useRef(new Set<string>());
    const [latestUnreadId, setLatestUnreadId] = useState<string | null>(null);
    const [latestUpdateId, setLatestUpdateId] = useState<string | null>(null);
    const [lastSeenId, setLastSeenId] = useState(readLastSeen);

    useEffect(() => {
        const controller = new AbortController();
        void fetchUpdateSummary(api, controller.signal).then(
            (summary) => {
                setUnreadCount(summary.unread_count);
                setLatestUnreadId(summary.latest_unread_id);
                setLatestUpdateId(summary.latest_update_id);
            },
            (error: unknown) => {
                if (!isAbortError(error)) {
                    logger.warn("Failed to load update summary", error);
                }
            },
        );
        return (): void => {
            controller.abort();
        };
    }, [api]);

    useEffect(() => {
        if (latestUnreadId === null || wasAlreadyToasted(latestUnreadId)) {
            return;
        }
        rememberToasted(latestUnreadId);
        if (pathname === "/updates") {
            return;
        }
        const toastId = toast.add({
            actionProps: {
                children: "Check more",
                onClick: () => {
                    toast.close(toastId);
                    void navigate({ to: "/updates" });
                },
            },
            timeout: 10_000,
            title: "New update in VA",
        });
    }, [latestUnreadId, navigate, pathname]);

    const markRead = useCallback(
        (updateId: string): void => {
            if (sessionReadRef.current.has(updateId)) {
                return;
            }
            sessionReadRef.current.add(updateId);
            setSessionReadIds(new Set(sessionReadRef.current));
            setUnreadCount((current) => Math.max(0, current - 1));
            // The UI stays optimistic; a failed save is retried quietly.
            persistRead(api, updateId);
        },
        [api],
    );

    const hasUnseenUpdate =
        unreadCount > 0 &&
        latestUpdateId !== null &&
        latestUpdateId !== lastSeenId;

    const markUpdatesSeen = useCallback((): void => {
        if (latestUpdateId === null) {
            return;
        }
        rememberSeen(latestUpdateId);
        setLastSeenId(latestUpdateId);
    }, [latestUpdateId]);

    const value = useMemo<UpdatesContextValue>(
        () => ({
            hasUnseenUpdate,
            markRead,
            markUpdatesSeen,
            sessionReadIds,
            unreadCount,
        }),
        [
            hasUnseenUpdate,
            markRead,
            markUpdatesSeen,
            sessionReadIds,
            unreadCount,
        ],
    );

    return <UpdatesContext value={value}>{children}</UpdatesContext>;
};
