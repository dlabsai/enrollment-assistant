// @vitest-environment happy-dom
import assert from "node:assert/strict";

import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    RouterProvider,
} from "@tanstack/react-router";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

import type { AuthenticatedApi } from "../src/auth/hooks/use-authenticated-api";
import { ResourceDiagnosticFilters } from "../src/resources/components/resource-diagnostic-filters";
import { ResourcesPage } from "../src/resources/components/resources-page";
import { useResourceDiagnostics } from "../src/resources/hooks/use-resource-diagnostics";
import {
    EXPAND_ALL_CHUNKS_STORAGE_KEY,
    MARKDOWN_VIEW_MODE_STORAGE_KEY,
    SHOW_CHUNKS_PANE_STORAGE_KEY,
} from "../src/resources/lib/resource-utils";
import { validateResourcesSearch } from "../src/resources/lib/search-state";
import type {
    RagChunkListItem,
    RagDocumentDetailData,
} from "../src/resources/types";

const testState: {
    documentDetail: RagDocumentDetailData | undefined;
    documentDetailRequest:
        Promise<RagDocumentDetailData | undefined> | undefined;
    permissions: Record<string, boolean>;
} = vi.hoisted(() => ({
    documentDetail: undefined,
    documentDetailRequest: undefined,
    permissions: {},
}));
const resourceApiMutations = vi.hoisted(() => ({
    delete: vi.fn<(endpoint: string) => Promise<void>>(),
    put: vi.fn<(endpoint: string, body: unknown) => Promise<void>>(),
}));

vi.mock("../src/auth/contexts/auth-context", () => ({
    useAuth: () => ({
        user: {
            group: { slug: "user" },
            permissions: testState.permissions,
        },
    }),
}));
vi.mock("../src/auth/hooks/use-authenticated-api", () => {
    const api = {
        get: async (endpoint: string) => {
            if (endpoint.includes("file-extensions")) {
                return { extensions: [] };
            }
            if (endpoint.includes("/tree")) {
                return [];
            }
            if (endpoint === "/rag/documents/document-1") {
                return (
                    testState.documentDetailRequest ?? testState.documentDetail
                );
            }
            return {
                excluded: { chunks: 0, documents: 0, tokens: 0 },
                items:
                    testState.documentDetail === undefined
                        ? []
                        : [testState.documentDetail],
                total: testState.documentDetail === undefined ? 0 : 1,
            };
        },
        delete: resourceApiMutations.delete,
        post: async () => ({}),
        put: resourceApiMutations.put,
    };
    return { useAuthenticatedApi: () => api };
});
vi.mock("@va/shared/components/streamdown", () => ({
    Streamdown: ({ children }: { children?: ReactNode }) =>
        createElement("div", null, children),
}));
vi.mock("@va/shared/components/ui/resizable", () => ({
    ResizableHandle: () => createElement("div"),
    ResizablePanel: ({ children }: { children?: ReactNode }) =>
        createElement("div", null, children),
    ResizablePanelGroup: ({ children }: { children?: ReactNode }) =>
        createElement("div", null, children),
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let history: ReturnType<typeof createMemoryHistory> | undefined;

const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const mountResources = async (
    url: string,
    permissions: Record<string, boolean>,
) => {
    testState.permissions = permissions;
    history = createMemoryHistory({ initialEntries: [url] });
    const rootRoute = createRootRoute();
    const resourcesRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/resources",
        validateSearch: validateResourcesSearch,
        component: ResourcesPage,
    });
    const router = createRouter({
        history,
        routeTree: rootRoute.addChildren([resourcesRoute]),
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
        await router.load();
        root?.render(createElement(RouterProvider, { router }));
        await settle();
    });
    await act(settle);
    return { container: host, router };
};

const mountComponent = async (element: ReactNode): Promise<HTMLDivElement> => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
        root?.render(element);
        await settle();
    });
    return host;
};

const cleanupCurrentMount = async (): Promise<void> => {
    await act(async () => root?.unmount());
    host?.remove();
    history?.destroy();
    root = undefined;
    host = undefined;
    history = undefined;
};

afterEach(async () => {
    await cleanupCurrentMount();
    window.localStorage.clear();
    resourceApiMutations.delete.mockReset();
    resourceApiMutations.put.mockReset();
    testState.documentDetail = undefined;
    testState.documentDetailRequest = undefined;
});

test("Resources exposes and normalizes views by effective capability", async () => {
    let mounted = await mountResources("/resources?view=diagnostics", {
        access_resources: true,
    });
    assert.equal(mounted.router.state.location.search.view, "documents");
    assert.equal(mounted.router.state.location.search.sortBy, "title");
    assert.doesNotMatch(mounted.container.textContent ?? "", /Diagnostics/u);
    assert.equal(
        window.localStorage.getItem(SHOW_CHUNKS_PANE_STORAGE_KEY),
        null,
    );
    assert.equal(
        window.localStorage.getItem(EXPAND_ALL_CHUNKS_STORAGE_KEY),
        null,
    );
    assert.equal(
        window.localStorage.getItem(MARKDOWN_VIEW_MODE_STORAGE_KEY),
        null,
    );

    await cleanupCurrentMount();

    mounted = await mountResources(
        "/resources?view=diagnostics&diagnosticTool=chunks&sortBy=url",
        {
            access_rag_exclusions: true,
            access_rag_viewer: true,
            access_resources: false,
        },
    );
    assert.equal(mounted.router.state.location.search.view, "diagnostics");
    assert.equal(
        mounted.router.state.location.search.sortBy,
        "character_count",
    );
    assert.match(mounted.router.state.location.href, /sortBy=character_count/u);
    assert.doesNotMatch(mounted.router.state.location.href, /sortBy=url/u);
    assert.match(mounted.container.textContent ?? "", /Diagnostics/u);
    assert.match(mounted.container.textContent ?? "", /Retrieval/u);
    assert.doesNotMatch(
        mounted.container.textContent ?? "",
        /Visibility history/u,
    );

    await cleanupCurrentMount();

    mounted = await mountResources("/resources?view=history", {
        access_rag_exclusions: true,
        access_resources: true,
    });
    assert.equal(mounted.router.state.location.search.view, "history");
    assert.match(mounted.container.textContent ?? "", /Visibility history/u);
    assert.doesNotMatch(mounted.container.textContent ?? "", /Diagnostics/u);
});

test("diagnostic query input follows external route state", async () => {
    const navigateWithSearch = vi.fn();
    const renderFilters = async (query: string): Promise<void> => {
        await act(async () => {
            root?.render(
                createElement(ResourceDiagnosticFilters, {
                    documentFileExtensions: [],
                    fileExtension: "",
                    navigateWithSearch,
                    query,
                    sourceFilter: "all",
                }),
            );
        });
    };
    const container = await mountComponent(
        createElement(ResourceDiagnosticFilters, {
            documentFileExtensions: [],
            fileExtension: "",
            navigateWithSearch,
            query: "",
            sourceFilter: "all",
        }),
    );
    const input = container.querySelector<HTMLInputElement>("input");
    assert.ok(input);

    vi.useFakeTimers();
    try {
        await act(async () => {
            Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value",
            )?.set?.call(input, "financial aid");
            input.dispatchEvent(new InputEvent("input", { bubbles: true }));
            await vi.advanceTimersByTimeAsync(300);
        });
        assert.equal(navigateWithSearch.mock.calls.length, 1);

        await renderFilters("financial aid");
        await renderFilters("");
        assert.equal(input.value, "");
    } finally {
        vi.useRealTimers();
    }
});

test("diagnostic source filters use their technical labels", async () => {
    const container = await mountComponent(
        createElement(ResourceDiagnosticFilters, {
            documentFileExtensions: [],
            fileExtension: "",
            navigateWithSearch: () => undefined,
            query: "",
            sourceFilter: "website_program",
        }),
    );

    assert.match(container.textContent ?? "", /Website program/u);
    assert.doesNotMatch(container.textContent ?? "", /Website files/u);
});

const detail: RagDocumentDetailData = {
    character_count: 12,
    chunk_count: 0,
    chunks: [],
    created_at: "2026-01-01T00:00:00Z",
    excluded: false,
    exclusion_reason: null,
    id: "document-1",
    markdown_content: "Document body",
    modified_at: "2026-01-02T00:00:00Z",
    source_id: 42,
    source_key: "website_page:42",
    source_type: "website_page",
    title: "Financial Aid",
    token_count: 2,
    url: "https://example.edu/financial-aid",
};

test("visibility actions show pending, local failure, and immediate success feedback", async () => {
    testState.documentDetail = detail;
    let rejectMutation: ((reason: Error) => void) | undefined;
    resourceApiMutations.put.mockImplementationOnce(
        () =>
            new Promise<void>((_resolve, reject) => {
                rejectMutation = reject;
            }),
    );
    const { container } = await mountResources(
        "/resources?view=documents&document=document-1",
        {
            access_rag_exclusions: true,
            access_resources: true,
        },
    );
    const findButton = (name: string): HTMLButtonElement | undefined =>
        [...container.querySelectorAll("button")].find(
            (button) => button.textContent?.trim() === name,
        );

    const excludeButton = findButton("Exclude");
    assert.ok(excludeButton);
    await act(async () => {
        excludeButton.click();
        await settle();
    });
    const pendingButton = findButton("Excluding...");
    assert.ok(pendingButton);
    assert.equal(pendingButton.disabled, true);
    assert.equal(pendingButton.getAttribute("aria-busy"), "true");

    await act(async () => {
        rejectMutation?.(new Error("Visibility update denied"));
        await settle();
    });
    const alert = container.querySelector<HTMLElement>("[role='alert']");
    assert.match(alert?.textContent ?? "", /Visibility update denied/u);
    assert.equal(findButton("Exclude")?.disabled, false);

    const refreshedDetail = { ...detail, excluded: true };
    let resolveDetailRefresh:
        ((value: RagDocumentDetailData | undefined) => void) | undefined;
    testState.documentDetailRequest = new Promise((resolve) => {
        resolveDetailRefresh = resolve;
    });
    resourceApiMutations.put.mockResolvedValueOnce(undefined);

    await act(async () => {
        findButton("Exclude")?.click();
        await settle();
    });
    assert.equal(
        container.querySelector<HTMLElement>("[aria-live='polite']")
            ?.textContent,
        "Excluded",
    );
    assert.equal(findButton("Include")?.disabled, false);
    assert.doesNotMatch(
        container.textContent ?? "",
        /Visibility update denied/u,
    );

    testState.documentDetail = refreshedDetail;
    await act(async () => {
        resolveDetailRefresh?.(refreshedDetail);
        await settle();
    });
    testState.documentDetailRequest = undefined;
    assert.equal(findButton("Include")?.disabled, false);
});

test("chunk context never exposes detail for the previously selected document", async () => {
    const secondDetail: RagDocumentDetailData = {
        ...detail,
        id: "document-2",
        source_id: 43,
        source_key: "website_page:43",
        title: "Admissions",
    };
    const chunks: RagChunkListItem[] = [
        {
            character_count: 12,
            content: "First chunk",
            created_at: "2026-01-01T00:00:00Z",
            document: detail,
            id: "chunk-1",
            sequence_number: 1,
            token_count: 2,
            updated_at: "2026-01-02T00:00:00Z",
        },
        {
            character_count: 12,
            content: "Second chunk",
            created_at: "2026-01-01T00:00:00Z",
            document: secondDetail,
            id: "chunk-2",
            sequence_number: 1,
            token_count: 2,
            updated_at: "2026-01-02T00:00:00Z",
        },
    ];
    let resolveSecondDetail:
        ((value: RagDocumentDetailData) => void) | undefined;
    const secondDetailRequest = new Promise<RagDocumentDetailData>(
        (resolve) => {
            resolveSecondDetail = resolve;
        },
    );
    const api = {
        get: async <T,>(endpoint: string): Promise<T> => {
            if (endpoint.includes("file-extensions")) {
                return { extensions: [] } as T;
            }
            if (endpoint.includes("/chunks?")) {
                return { items: chunks, total: chunks.length } as T;
            }
            if (endpoint.endsWith("/document-1")) {
                return detail as T;
            }
            if (endpoint.endsWith("/document-2")) {
                return secondDetailRequest as Promise<T>;
            }
            throw new Error(`Unexpected endpoint: ${endpoint}`);
        },
    } as unknown as AuthenticatedApi;
    let diagnostics: ReturnType<typeof useResourceDiagnostics> | undefined;
    const Harness = (): ReactNode => {
        diagnostics = useResourceDiagnostics({
            api,
            chunkSortBy: "character_count",
            descending: true,
            documentSortBy: "modified_at",
            exclusion: "all",
            fileExtension: "",
            offset: 0,
            pageSize: 25,
            query: "",
            refreshCount: 0,
            searchMode: "exact",
            sourceFilter: "all",
            tool: "chunks",
        });
        return null;
    };
    const currentDiagnostics = (): ReturnType<
        typeof useResourceDiagnostics
    > => {
        if (diagnostics === undefined) {
            throw new Error("Diagnostics hook has not rendered.");
        }
        return diagnostics;
    };

    await mountComponent(createElement(Harness));
    await act(settle);
    assert.equal(currentDiagnostics().selectedChunk?.id, "chunk-1");

    await act(async () => {
        currentDiagnostics().setShowChunkDocumentContext(true);
        await settle();
    });
    assert.equal(currentDiagnostics().chunkDocumentDetail?.id, "document-1");

    await act(async () => {
        currentDiagnostics().selectChunk("chunk-2");
    });
    assert.equal(currentDiagnostics().selectedChunk?.id, "chunk-2");
    assert.equal(currentDiagnostics().chunkDocumentDetail, undefined);

    await act(async () => {
        resolveSecondDetail?.(secondDetail);
        await settle();
    });
    assert.equal(currentDiagnostics().chunkDocumentDetail?.id, "document-2");
});

test("Diagnostics composes metadata with visibility actions from permissions", async () => {
    testState.documentDetail = detail;
    const { container } = await mountResources(
        "/resources?view=diagnostics&document=document-1",
        {
            access_rag_exclusions: true,
            access_rag_viewer: true,
            access_resources: true,
        },
    );

    assert.match(container.textContent ?? "", /Key website_page:42/u);
    assert.match(container.textContent ?? "", /Formatted/u);
    assert.match(container.textContent ?? "", /Exclude/u);
});
