import { handleFetchError } from "@va/shared/lib/api-client";
import { useCallback } from "react";

import type { AuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { useAsyncData } from "../../lib/hooks/use-async-data";
import { fetchRagDocument } from "../lib/api";
import type { RagDocumentDetailData } from "../types";

interface UseResourceDocumentParams {
    api: AuthenticatedApi;
    documentId: string | undefined;
    refreshVersion?: number;
}

interface ResourceDocumentState {
    detail: RagDocumentDetailData | undefined;
    error: string | undefined;
    loading: boolean;
    retry: () => void;
}

export const useResourceDocument = ({
    api,
    documentId,
    refreshVersion = 0,
}: UseResourceDocumentParams): ResourceDocumentState => {
    const load = useCallback(
        async (signal: AbortSignal): Promise<RagDocumentDetailData> => {
            if (documentId === undefined) {
                throw new Error("No document selected.");
            }

            try {
                return await fetchRagDocument(api, documentId, signal);
            } catch (error: unknown) {
                throw new Error(
                    handleFetchError(error, "Loading document preview"),
                    { cause: error },
                );
            }
        },
        [api, documentId],
    );
    const { data, error, loading, refresh } = useAsyncData<
        RagDocumentDetailData | undefined
    >({
        clearDataOnError: true,
        enabled: documentId !== undefined,
        errorMessage: "Loading document preview failed.",
        initialData: undefined,
        load,
        requestKey: refreshVersion,
    });

    return {
        detail: data?.id === documentId ? data : undefined,
        error,
        loading,
        retry: refresh,
    };
};
