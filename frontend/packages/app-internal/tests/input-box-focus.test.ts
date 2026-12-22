// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { InputBox } from "@va/shared/components/input-box";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let host: HTMLDivElement;
let root: Root;

const renderInput = async (
    focusRequest: number | undefined,
    disabled = false,
): Promise<void> => {
    await act(async () =>
        root.render(
            createElement(InputBox, {
                disabled,
                focusRequest,
                isLoading: false,
                isRecording: false,
                onSend: vi.fn(),
                showSTTButton: false,
                value: "",
            }),
        ),
    );
};

beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
});

test("the composer focuses only once for each explicit focus request", async () => {
    await renderInput(undefined);
    const textarea = host.querySelector("textarea");
    assert.ok(textarea);
    assert.notEqual(document.activeElement, textarea);

    await renderInput(1);
    assert.equal(document.activeElement, textarea);

    const outsideButton = document.createElement("button");
    document.body.append(outsideButton);
    outsideButton.focus();
    await renderInput(1, true);
    await renderInput(1);
    assert.equal(document.activeElement, outsideButton);

    await renderInput(2);
    assert.equal(document.activeElement, textarea);
    outsideButton.remove();
});
