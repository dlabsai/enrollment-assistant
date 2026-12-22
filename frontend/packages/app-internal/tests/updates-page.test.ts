// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";

import { UpdatesPage } from "../src/updates/components/updates-page";
import type { UpdateEntry, UpdateList } from "../src/updates/types";

const api = vi.hoisted(() => ({
    get: vi.fn<(endpoint: string) => Promise<UpdateList>>(),
}));
const updates = vi.hoisted(() => ({
    hasUnseenUpdate: false,
    markRead: vi.fn<(id: string) => void>(),
    markUpdatesSeen: vi.fn<() => void>(),
    sessionReadIds: new Set<string>(),
}));
vi.mock("../src/auth/hooks/use-authenticated-api", () => ({
    useAuthenticatedApi: () => api,
}));
vi.mock("../src/updates/contexts/updates-context", () => ({
    useUpdates: () => updates,
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const entry = (
    id: string,
    read: boolean,
    type: UpdateEntry["type"] = "new_feature",
): UpdateEntry => ({
    id,
    published_at: "2026-09-22",
    type,
    title: `Title ${id}`,
    summary: `Summary ${id}`,
    goal: `Goal ${id}`,
    how_it_works: { steps: ["Step"], examples: ["Example"], media: null },
    location: `Location ${id}`,
    read,
});

let root: Root | undefined;
let host: HTMLDivElement | undefined;
const settle = async (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));
const row = (title: string): HTMLButtonElement => {
    const found = [...document.querySelectorAll("button")].find((item) =>
        item.textContent?.includes(title),
    );
    assert.ok(found, `Missing row: ${title}`);
    return found;
};
const toggle = async (title: string): Promise<void> => {
    await act(async () => {
        row(title).click();
        await settle();
    });
};

const mountPage = async (): Promise<void> => {
    await act(async () => {
        root?.render(createElement(UpdatesPage));
        await settle();
    });
};

beforeEach(() => {
    api.get.mockReset();
    updates.markRead.mockReset();
    updates.markUpdatesSeen.mockReset();
    updates.hasUnseenUpdate = false;
    updates.sessionReadIds = new Set();
    api.get.mockResolvedValue({
        items: [
            entry("a", false),
            entry("b", false, "bug_fix"),
            entry("c", true),
        ],
        total: 3,
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
});

test("rows start collapsed showing the type chip and NEW only on unread updates", async () => {
    await mountPage();
    assert.match(row("Title a").textContent ?? "", /New feature/u);
    assert.match(row("Title b").textContent ?? "", /Bug fix/u);
    assert.equal(row("Title a").getAttribute("aria-expanded"), "false");
    assert.match(row("Title a").textContent ?? "", /NEW/u);
    assert.doesNotMatch(row("Title c").textContent ?? "", /NEW/u);
});

test("opening a row closes the others and marks an unread update read once", async () => {
    await mountPage();
    await toggle("Title a");
    assert.equal(row("Title a").getAttribute("aria-expanded"), "true");
    assert.deepEqual(updates.markRead.mock.calls, [["a"]]);

    await toggle("Title b");
    assert.equal(row("Title a").getAttribute("aria-expanded"), "false");
    assert.equal(row("Title b").getAttribute("aria-expanded"), "true");
    assert.deepEqual(updates.markRead.mock.calls, [["a"], ["b"]]);
});

test("collapsing and opening read updates does not mark anything read", async () => {
    await mountPage();
    await toggle("Title c");
    assert.equal(row("Title c").getAttribute("aria-expanded"), "true");
    await toggle("Title c");
    assert.equal(row("Title c").getAttribute("aria-expanded"), "false");
    assert.equal(updates.markRead.mock.calls.length, 0);
});

test("Show older requests a longer list while more updates exist", async () => {
    api.get.mockResolvedValue({ items: [entry("a", true)], total: 21 });
    await mountPage();
    assert.match(String(api.get.mock.calls.at(-1)?.[0]), /limit=20/u);

    await toggle("Show older");
    assert.match(String(api.get.mock.calls.at(-1)?.[0]), /limit=40/u);
});

test("opening the page acknowledges an unseen update", async () => {
    updates.hasUnseenUpdate = true;
    await mountPage();
    assert.equal(updates.markUpdatesSeen.mock.calls.length, 1);
});
