// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import { SensitiveInputNotice } from "../src/chat/components/sensitive-input-notice";
import type { SensitiveInputReview } from "../src/chat/lib/store";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let host: HTMLDivElement;
let root: Root;

const createReview = (
    detectedCategories: string[],
    redactionCount: number,
): SensitiveInputReview => ({
    message: "Approved warning paragraph.",
    detectedCategories,
    redactionCount,
    options: {},
});

const renderNotice = async (
    review: SensitiveInputReview,
): Promise<HTMLElement> => {
    await act(async () =>
        root.render(
            createElement(SensitiveInputNotice, {
                review,
                onDismiss: vi.fn(),
            }),
        ),
    );
    const notice = host.querySelector<HTMLElement>(
        '[data-testid="sensitive-input-notice"]',
    );
    assert.ok(notice);
    return notice;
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

describe("sensitive input notice", () => {
    it("renders one category and reveals the approved warning", async () => {
        const notice = await renderNotice(createReview(["student_id"], 1));

        assert.match(
            notice.textContent ?? "",
            /Student ID removed — your message was not sent/u,
        );
        assert.match(
            notice.textContent ?? "",
            /We replaced the student ID with \[REDACTED_STUDENT_ID\]/u,
        );
        assert.doesNotMatch(
            notice.textContent ?? "",
            /Approved warning paragraph/u,
        );

        const policyButton = notice.querySelector<HTMLButtonElement>(
            "button[aria-expanded]",
        );
        assert.ok(policyButton);
        await act(async () => policyButton.click());

        assert.equal(policyButton.getAttribute("aria-expanded"), "true");
        assert.match(notice.textContent ?? "", /Approved warning paragraph/u);
    });

    it("pluralizes repeated values in one category", async () => {
        const notice = await renderNotice(createReview(["ssn"], 2));

        assert.match(
            notice.textContent ?? "",
            /2 Social Security numbers removed — your message was not sent/u,
        );
        assert.match(
            notice.textContent ?? "",
            /We replaced the Social Security numbers with \[REDACTED_SSN\]/u,
        );
    });

    it("renders a date of birth category", async () => {
        const notice = await renderNotice(createReview(["date_of_birth"], 1));
        const text = notice.textContent ?? "";

        assert.match(
            text,
            /Date of birth removed — your message was not sent/u,
        );
        assert.match(
            text,
            /We replaced the date of birth with \[REDACTED_DATE_OF_BIRTH\]/u,
        );
    });

    it("renders generic copy and every placeholder for mixed categories", async () => {
        const notice = await renderNotice(
            createReview(
                [
                    "payment_card",
                    "itin",
                    "ssn",
                    "bank_routing_number",
                    "student_id",
                    "date_of_birth",
                ],
                6,
            ),
        );
        const text = notice.textContent ?? "";

        assert.match(text, /6 sensitive values removed/u);
        for (const placeholder of [
            "[REDACTED_PAYMENT_CARD]",
            "[REDACTED_ITIN]",
            "[REDACTED_SSN]",
            "[REDACTED_BANK_ROUTING_NUMBER]",
            "[REDACTED_STUDENT_ID]",
            "[REDACTED_DATE_OF_BIRTH]",
        ]) {
            assert.ok(text.includes(placeholder));
        }
    });

    it("does not invent a placeholder for an unknown category", async () => {
        const notice = await renderNotice(createReview(["future_category"], 1));
        const text = notice.textContent ?? "";

        assert.match(text, /Sensitive information removed/u);
        assert.match(text, /redaction placeholders/u);
        assert.doesNotMatch(text, /FUTURE_CATEGORY/u);
    });
});
