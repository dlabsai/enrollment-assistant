// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { toast, Toaster } from "@va/shared/components/ui/toast";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const settle = async (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));

let root: Root | undefined;

afterEach(async () => {
    await act(async () => {
        toast.close();
        root?.unmount();
        await settle();
    });
    root = undefined;
    document.body.replaceChildren();
});

test("the toaster renders managed messages and actions", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const undo = vi.fn();

    await act(async () => {
        root?.render(createElement(Toaster));
        await settle();
    });
    await act(async () => {
        toast.add({
            actionProps: { children: "Undo", onClick: undo },
            title: "Saved changes",
            type: "success",
        });
        await settle();
    });

    const notificationRegion = document.querySelector<HTMLElement>(
        '[role="region"][aria-label="Notifications"]',
    );
    assert.ok(notificationRegion);
    assert.match(notificationRegion.textContent ?? "", /Saved changes/u);

    const previousFocus = document.createElement("button");
    document.body.prepend(previousFocus);
    await act(async () => {
        previousFocus.focus();
        window.dispatchEvent(
            new KeyboardEvent("keydown", { bubbles: true, key: "F6" }),
        );
        await settle();
    });
    assert.equal(document.activeElement, notificationRegion);

    const undoButton = [
        ...notificationRegion.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "Undo");
    assert.ok(undoButton);

    await act(async () => {
        undoButton.click();
        await settle();
    });
    assert.equal(undo.mock.calls.length, 1);
});
