// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

import { RagRunMenu } from "../src/rag/components/rag-run-menu";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
});

const settle = async (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));

const open = async (disabled = false) => {
    const onRun = vi.fn();
    const onSyncEvalKb = vi.fn();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
        root?.render(
            createElement(RagRunMenu, { disabled, onRun, onSyncEvalKb }),
        ),
    );
    const trigger = host.querySelector("button");
    assert.ok(trigger);
    await act(async () => {
        trigger.click();
        await settle();
    });
    return { onRun, onSyncEvalKb, trigger };
};

const item = (label: string): HTMLElement => {
    const found = [
        ...document.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ].find((entry) => entry.textContent === label);
    assert.ok(found, `Missing item: ${label}`);
    return found;
};

test.each([
    ["Update KB", false],
    ["Rebuild KB", true],
])(
    "%s starts a run with the matching rebuild mode",
    async (label, forceRebuild) => {
        const { onRun } = await open();

        await act(async () => {
            item(label).click();
            await settle();
        });
        assert.deepEqual(onRun.mock.calls, [[forceRebuild]]);
    },
);

test("Sync Eval KB has its own action", async () => {
    const { onRun, onSyncEvalKb } = await open();

    await act(async () => {
        item("Sync Eval KB").click();
        await settle();
    });
    assert.equal(onSyncEvalKb.mock.calls.length, 1);
    assert.equal(onRun.mock.calls.length, 0);
});

test("the menu cannot be opened while an operation runs", async () => {
    const { trigger } = await open(true);
    assert.ok(trigger.disabled);
    assert.equal(document.querySelectorAll("[role=menuitem]").length, 0);
});
