import { handleFetchError } from "@va/shared/lib/api-client";
import { useCallback, useState } from "react";

import type { AuthenticatedApi } from "../../auth/hooks/use-authenticated-api";
import { excludeRagDocument, includeRagDocument } from "../lib/api";
import type { RagDocumentSummary } from "../types";

interface UseResourceVisibilityActionsParams {
    api: AuthenticatedApi;
    onChanged: () => void;
}

export interface ResourceVisibilityActionError {
    message: string;
    sourceKey: string;
}

export interface ProjectedResourceVisibility {
    excluded: boolean;
    sourceKey: string;
}

interface ResourceVisibilityActionsState {
    clearProjectedVisibility: (sourceKey: string) => void;
    exclude: (document: RagDocumentSummary) => Promise<void>;
    include: (document: RagDocumentSummary) => Promise<void>;
    projectedVisibility: ProjectedResourceVisibility | undefined;
    savingSourceKey: string | undefined;
    visibilityError: ResourceVisibilityActionError | undefined;
}

export const useResourceVisibilityActions = ({
    api,
    onChanged,
}: UseResourceVisibilityActionsParams): ResourceVisibilityActionsState => {
    const [savingSourceKey, setSavingSourceKey] = useState<
        string | undefined
    >();
    const [projectedVisibility, setProjectedVisibility] = useState<
        ProjectedResourceVisibility | undefined
    >();
    const [visibilityError, setVisibilityError] = useState<
        ResourceVisibilityActionError | undefined
    >();

    const updateVisibility = useCallback(
        async (
            document: RagDocumentSummary,
            excluded: boolean,
            mutate: () => Promise<void>,
        ): Promise<void> => {
            setVisibilityError(undefined);
            setSavingSourceKey(document.source_key);
            try {
                await mutate();
                setProjectedVisibility({
                    excluded,
                    sourceKey: document.source_key,
                });
                onChanged();
            } catch (error: unknown) {
                setVisibilityError({
                    message: handleFetchError(
                        error,
                        "Updating document status",
                    ),
                    sourceKey: document.source_key,
                });
            } finally {
                setSavingSourceKey(undefined);
            }
        },
        [onChanged],
    );

    const include = useCallback(
        async (document: RagDocumentSummary): Promise<void> => {
            await updateVisibility(document, false, async () => {
                await includeRagDocument(api, document.source_key);
            });
        },
        [api, updateVisibility],
    );

    const exclude = useCallback(
        async (document: RagDocumentSummary): Promise<void> => {
            await updateVisibility(document, true, async () => {
                await excludeRagDocument(api, {
                    reason: "Manual exclusion",
                    source_key: document.source_key,
                });
            });
        },
        [api, updateVisibility],
    );

    const clearProjectedVisibility = useCallback((sourceKey: string): void => {
        setProjectedVisibility((current) =>
            current?.sourceKey === sourceKey ? undefined : current,
        );
    }, []);

    return {
        clearProjectedVisibility,
        exclude,
        include,
        projectedVisibility,
        savingSourceKey,
        visibilityError,
    };
};
