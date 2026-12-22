// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { ConfirmDialog } from "@va/shared/components/dialog";
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { test, vi } from "vitest";

const findButton = (label: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === label,
    );

test("a controlled confirmation can be cancelled, confirmed, and reopened", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const onConfirm = vi.fn();

    const Harness = () => {
        const [open, setOpen] = useState(true);
        return createElement(
            "div",
            null,
            createElement(
                "button",
                {
                    onClick: () => {
                        setOpen(true);
                    },
                    type: "button",
                },
                "Open",
            ),
            createElement(ConfirmDialog, {
                confirmLabel: "Delete",
                onConfirm,
                onOpenChange: setOpen,
                open,
                title: "Delete chat",
            }),
        );
    };

    try {
        await act(async () => root.render(createElement(Harness)));

        const cancel = findButton("Cancel");
        assert.ok(cancel);
        await act(async () => cancel.click());
        assert.equal(document.querySelector('[role="alertdialog"]'), null);

        const open = findButton("Open");
        assert.ok(open);
        await act(async () => open.click());

        const firstConfirm = findButton("Delete");
        assert.ok(firstConfirm);
        await act(async () => firstConfirm.click());
        assert.equal(document.querySelector('[role="alertdialog"]'), null);

        await act(async () => open.click());
        const secondConfirm = findButton("Delete");
        assert.ok(secondConfirm);
        await act(async () => secondConfirm.click());
        assert.equal(document.querySelector('[role="alertdialog"]'), null);
        assert.equal(onConfirm.mock.calls.length, 2);
    } finally {
        await act(async () => root.unmount());
        host.remove();
    }
});

test("an asynchronous confirmation cannot be submitted or dismissed twice", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    let complete: (() => void) | undefined;
    const onConfirm = vi.fn(
        async () =>
            new Promise<void>((resolve) => {
                complete = resolve;
            }),
    );
    const onOpenChange = vi.fn();
    try {
        await act(async () =>
            root.render(
                createElement(ConfirmDialog, {
                    confirmLabel: "Restore as new version",
                    onConfirm,
                    onOpenChange,
                    open: true,
                    title: "Restore instructions?",
                }),
            ),
        );

        const confirm = findButton("Restore as new version");
        const cancel = findButton("Cancel");
        assert.ok(confirm);
        assert.ok(cancel);

        await act(async () => {
            confirm.click();
            confirm.click();
        });
        assert.equal(onConfirm.mock.calls.length, 1);
        assert.equal(confirm.disabled, true);
        assert.equal(cancel.disabled, true);
        assert.equal(confirm.getAttribute("aria-busy"), "true");
        assert.equal(onOpenChange.mock.calls.length, 0);

        await act(async () =>
            document.dispatchEvent(
                new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
            ),
        );
        assert.equal(onOpenChange.mock.calls.length, 0);

        await act(async () => complete?.());
        assert.deepEqual(onOpenChange.mock.calls, [[false]]);
    } finally {
        await act(async () => root.unmount());
        host.remove();
    }
});
