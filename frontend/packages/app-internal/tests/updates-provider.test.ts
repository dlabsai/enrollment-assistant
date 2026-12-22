// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement, type JSX, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";

import {
    type UpdatesContextValue,
    useUpdates,
} from "../src/updates/contexts/updates-context";
import { UpdatesProvider } from "../src/updates/contexts/updates-provider";
import type { UpdateSummary } from "../src/updates/types";

const api = vi.hoisted(() => ({
    get: vi.fn<(endpoint: string) => Promise<UpdateSummary>>(),
    post: vi.fn<(endpoint: string, body: unknown) => Promise<undefined>>(),
}));
const navigate = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => ({ pathname: "/chat" }));
const toastAdd = vi.hoisted(() => vi.fn());
const toastClose = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
    useLocation: () => route,
    useNavigate: () => navigate,
}));
vi.mock("../src/auth/hooks/use-authenticated-api", () => ({
    useAuthenticatedApi: () => api,
}));
vi.mock("@va/shared/lib/logger", () => ({
    logger: { warn: vi.fn() },
}));
vi.mock("@va/shared/components/ui/toast", () => ({
    toast: { add: toastAdd, close: toastClose },
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let current: UpdatesContextValue | undefined;
const settle = async (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));
const Probe = (): JSX.Element => {
    const value = useUpdates();
    useEffect(() => {
        current = value;
    }, [value]);
    return createElement("div");
};
const mount = async (): Promise<void> => {
    await act(async () => {
        root?.render(
            createElement(UpdatesProvider, null, createElement(Probe)),
        );
        await settle();
    });
};

beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    api.post.mockResolvedValue(undefined);
    navigate.mockReset();
    route.pathname = "/chat";
    toastAdd.mockReset();
    toastAdd.mockReturnValue("update-toast");
    toastClose.mockReset();
    window.localStorage.clear();
    current = undefined;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
});

test("an unread update shows one toast that opens the Updates view", async () => {
    api.get.mockResolvedValue({
        unread_count: 2,
        latest_unread_id: "u2",
        latest_update_id: "u2",
    });
    await mount();
    assert.equal(current?.unreadCount, 2);
    assert.equal(toastAdd.mock.calls.length, 1);
    const options = toastAdd.mock.calls[0][0] as {
        actionProps: { onClick: () => void };
        timeout: number;
        title: string;
    };
    assert.equal(options.title, "New update in VA");
    assert.equal(options.timeout, 10_000);
    options.actionProps.onClick();
    assert.deepEqual(toastClose.mock.calls, [["update-toast"]]);
    assert.deepEqual(navigate.mock.calls, [[{ to: "/updates" }]]);

    await act(async () => root?.unmount());
    root = createRoot(host as HTMLDivElement);
    await mount();
    assert.equal(toastAdd.mock.calls.length, 1);
});

test("opening Updates does not show a toast for the update already on screen", async () => {
    route.pathname = "/updates";
    api.get.mockResolvedValue({
        unread_count: 1,
        latest_unread_id: "u1",
        latest_update_id: "u1",
    });
    await mount();
    assert.equal(toastAdd.mock.calls.length, 0);

    await act(async () => root?.unmount());
    route.pathname = "/chat";
    root = createRoot(host as HTMLDivElement);
    await mount();
    assert.equal(toastAdd.mock.calls.length, 0);
});

test("no toast or unseen state when everything is read", async () => {
    api.get.mockResolvedValue({
        unread_count: 0,
        latest_unread_id: null,
        latest_update_id: "u2",
    });
    await mount();
    assert.equal(toastAdd.mock.calls.length, 0);
    assert.equal(current?.hasUnseenUpdate, false);
});

test("marking read decrements the counter once and persists", async () => {
    api.get.mockResolvedValue({
        unread_count: 2,
        latest_unread_id: "u2",
        latest_update_id: "u2",
    });
    await mount();
    await act(async () => {
        current?.markRead("u2");
        current?.markRead("u2");
        await settle();
    });
    assert.equal(current?.unreadCount, 1);
    assert.ok(current?.sessionReadIds.has("u2"));
    assert.deepEqual(api.post.mock.calls, [["/updates/u2/read", {}]]);
});

test("a new update stays unseen until Updates is opened", async () => {
    api.get.mockResolvedValue({
        unread_count: 1,
        latest_unread_id: "u1",
        latest_update_id: "u1",
    });
    await mount();
    assert.equal(current?.hasUnseenUpdate, true);
    await act(async () => {
        current?.markUpdatesSeen();
        await settle();
    });
    assert.equal(current?.hasUnseenUpdate, false);
    assert.equal(current?.unreadCount, 1);

    await act(async () => root?.unmount());
    root = createRoot(host as HTMLDivElement);
    await mount();
    assert.equal(current?.hasUnseenUpdate, false);

    api.get.mockResolvedValue({
        unread_count: 2,
        latest_unread_id: "u2",
        latest_update_id: "u2",
    });
    await act(async () => root?.unmount());
    root = createRoot(host as HTMLDivElement);
    await mount();
    assert.equal(current?.hasUnseenUpdate, true);
});

test("seen state uses the latest published id when the unread head moves backward", async () => {
    api.get.mockResolvedValue({
        unread_count: 2,
        latest_unread_id: "u2",
        latest_update_id: "u2",
    });
    await mount();
    await act(async () => {
        current?.markUpdatesSeen();
        await settle();
    });

    api.get.mockResolvedValue({
        unread_count: 1,
        latest_unread_id: "u1",
        latest_update_id: "u2",
    });
    await act(async () => root?.unmount());
    root = createRoot(host as HTMLDivElement);
    await mount();

    assert.equal(current?.hasUnseenUpdate, false);
    assert.equal(current?.unreadCount, 1);
});
