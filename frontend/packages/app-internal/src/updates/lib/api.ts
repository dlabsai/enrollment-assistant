import type { AuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import type { UpdateList, UpdateSummary } from "../types";

export const UPDATES_PAGE_SIZE = 20;

export const fetchUpdateSummary = async (
    api: Pick<AuthenticatedApi, "get">,
    signal: AbortSignal,
): Promise<UpdateSummary> =>
    api.get<UpdateSummary>("/updates/summary", { signal });

export const fetchUpdates = async (
    api: Pick<AuthenticatedApi, "get">,
    {
        limit,
        query,
        signal,
    }: { limit: number; query: string; signal: AbortSignal },
): Promise<UpdateList> => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (query !== "") {
        params.set("q", query);
    }
    return api.get<UpdateList>(`/updates?${params.toString()}`, { signal });
};

export const markUpdateRead = async (
    api: Pick<AuthenticatedApi, "post">,
    updateId: string,
): Promise<void> => {
    await api.post(`/updates/${encodeURIComponent(updateId)}/read`, {});
};
