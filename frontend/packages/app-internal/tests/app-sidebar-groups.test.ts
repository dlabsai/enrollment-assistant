// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { SidebarProvider } from "@va/shared/components/ui/sidebar";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

import { AppSidebar } from "../src/app/components/app-sidebar";
import type { AppView } from "../src/app/feature-flags";
import type { UserProfile } from "../src/auth/types";

const setTheme = vi.hoisted(() => vi.fn<(value: string) => void>());
vi.mock("../src/lib/theme-context", () => ({
    useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme }),
}));
vi.mock("../src/updates/contexts/updates-context", () => ({
    useUpdates: () => ({ unreadCount: 0 }),
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const OPEN_GROUPS_KEY = "internal-sidebar-open-groups";
const GROUPED_PERMISSIONS = {
    access_chats: true,
    access_evals: true,
    access_rbac: true,
    access_usage: true,
} satisfies Partial<UserProfile["permissions"]>;

afterEach(async () => {
    window.localStorage.clear();
    await act(async () => root?.unmount());
    host?.remove();
    root = undefined;
    host = undefined;
});

const render = async (
    permissions: Partial<UserProfile["permissions"]>,
    groupSlug = "user",
    activeView: AppView = "chat",
    defaultOpen = true,
): Promise<HTMLDivElement> => {
    const user = {
        id: "user-1",
        email: "user@example.com",
        name: "Test User",
        group: { id: "group", slug: groupSlug, name: groupSlug },
        permissions,
        is_active: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
    } as UserProfile;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
        root?.render(
            createElement(
                SidebarProvider,
                { defaultOpen },
                createElement(AppSidebar, {
                    activeView,
                    onViewChange: vi.fn(),
                    onLogout: async () => undefined,
                    user,
                }),
            ),
        ),
    );
    return host;
};

const groupsOf = (container: HTMLElement) =>
    [
        ...container.querySelectorAll(
            '[data-sidebar="content"] [data-sidebar="group"]',
        ),
    ].map((group) => ({
        label:
            group.querySelector('[data-sidebar="group-label"]')?.textContent ??
            undefined,
        items: [...group.querySelectorAll("[data-nav]")].map(
            (item) => item.textContent,
        ),
    }));

test("more than five visible items render in labelled groups", async () => {
    window.localStorage.setItem(
        OPEN_GROUPS_KEY,
        JSON.stringify([
            "conversations",
            "llm",
            "observability",
            "administration",
        ]),
    );
    const container = await render({
        access_chats: true,
        access_evals: true,
        access_traces: true,
        access_rbac: true,
    });

    assert.deepEqual(groupsOf(container), [
        { label: undefined, items: ["Chat"] },
        { label: "Review", items: ["All chats", "Feedback"] },
        {
            label: "LLM",
            items: ["Eval Cases", "Eval Runner", "Eval Reports"],
        },
        { label: "Observability", items: ["Main Traces", "Eval Traces"] },
        { label: "Administration", items: ["Access Controls"] },
    ]);
});

test("sections start collapsed and remember the user's expanded sections", async () => {
    let container = await render(GROUPED_PERMISSIONS);
    const header = (label: string) => {
        const found = [...container.querySelectorAll("button")].find(
            (button) => button.textContent === label,
        );
        assert.ok(found, `Missing header: ${label}`);
        return found;
    };
    const visible = (id: string) =>
        container.querySelector(`[data-nav="${id}"]`) !== null;

    assert.ok(visible("chat"));
    assert.equal(visible("usage"), false);
    assert.equal(visible("rbac"), false);

    await act(async () => header("Dashboards").click());
    assert.ok(visible("usage"));
    assert.equal(visible("rbac"), false);
    assert.equal(window.localStorage.getItem(OPEN_GROUPS_KEY), '["analytics"]');

    await act(async () => root?.unmount());
    host?.remove();
    container = await render(GROUPED_PERMISSIONS);
    assert.ok(visible("usage"));

    await act(async () => header("Dashboards").click());
    assert.equal(visible("usage"), false);
    assert.equal(window.localStorage.getItem(OPEN_GROUPS_KEY), "[]");
});

test("opening a page expands only its section, and the user can collapse it again", async () => {
    const container = await render(GROUPED_PERMISSIONS, "user", "usage");

    assert.ok(container.querySelector('[data-nav="usage"]'));
    assert.equal(container.querySelector('[data-nav="rbac"]'), null);
    assert.equal(window.localStorage.getItem(OPEN_GROUPS_KEY), '["analytics"]');

    const header = [...container.querySelectorAll("button")].find(
        (button) => button.textContent === "Dashboards",
    );
    assert.ok(header);
    await act(async () => header.click());
    assert.equal(container.querySelector('[data-nav="usage"]'), null);
});

test("unreadable stored sections fall back to all collapsed", async () => {
    window.localStorage.setItem(OPEN_GROUPS_KEY, "{not json");
    const container = await render(GROUPED_PERMISSIONS);

    assert.equal(container.querySelector('[data-nav="usage"]'), null);
    assert.ok(container.querySelector('[data-nav="chat"]'));
});

test("five visible items render as one flat group", async () => {
    const container = await render({
        access_chats: true,
        access_rbac: true,
        access_usage: true,
    });

    assert.deepEqual(groupsOf(container), [
        {
            label: undefined,
            items: ["Chat", "All chats", "Feedback", "Cost", "Access Controls"],
        },
    ]);
});

test("Viewer-only permission overrides expose Resources", async () => {
    const container = await render({
        access_rag_viewer: true,
        access_resources: false,
    });

    assert.ok(container.querySelector('[data-nav="resources"]'));
});

test("footer exposes Updates to standard users", async () => {
    const container = await render({});
    const updates = container.querySelector('[data-nav="updates"]');
    assert.ok(updates);
    assert.equal(updates.textContent, "Updates");
});

test("footer lists the Application items, then the account button", async () => {
    const container = await render({}, "dev");
    const footer = container.querySelector('[data-sidebar="footer"]');
    assert.ok(footer);
    const labels = [...footer.querySelectorAll('[data-sidebar="menu-button"]')]
        .map((item) => item.textContent?.trim())
        .filter((label) => label !== undefined);

    assert.equal(labels[0], "Updates");
    assert.ok(labels.at(-1)?.includes("Test User"));
});

test("the account menu sets the theme", async () => {
    await render({});
    const click = async (element: Element | undefined) => {
        assert.ok(element);
        await act(async () => {
            (element as HTMLElement).click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    };
    const byText = (selector: string, text: string) =>
        [...document.querySelectorAll(selector)].find((item) =>
            item.textContent?.includes(text),
        );

    await click(byText("button", "Test User"));
    await click(byText("[role=menuitem]", "Theme"));
    await click(byText("[role=menuitemradio]", "Dark"));

    assert.deepEqual(setTheme.mock.calls, [["dark"]]);
});

test("the collapsed sidebar keeps a toggle per section, labelled with the section name", async () => {
    const container = await render(GROUPED_PERMISSIONS, "user", "chat", false);
    const toggle = [...container.querySelectorAll("button")].find(
        (button) => button.textContent === "Dashboards",
    );
    assert.ok(toggle);
    assert.equal(container.querySelector('[data-nav="usage"]'), null);

    await act(async () => toggle.click());
    assert.ok(container.querySelector('[data-nav="usage"]'));

    await act(async () => toggle.click());
    assert.equal(container.querySelector('[data-nav="usage"]'), null);
});

test("collapsed item tooltips are prefixed with their section", async () => {
    const container = await render(GROUPED_PERMISSIONS, "user", "usage", false);
    const item = container.querySelector<HTMLElement>('[data-nav="usage"]');
    assert.ok(item);

    await act(async () => {
        item.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }));
        item.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
        item.focus();
        await new Promise((resolve) => setTimeout(resolve, 50));
    });

    assert.match(
        document.body.querySelector("[data-slot=tooltip-content]")
            ?.textContent ?? "",
        /Dashboards > Cost/u,
    );
});
