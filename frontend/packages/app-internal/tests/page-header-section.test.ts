// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { test } from "vitest";

import { getNavSectionLabel } from "../src/app/nav-groups";
import { NavSectionContext } from "../src/components/nav-section-context";
import { PageHeader } from "../src/components/page-header";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const headingFor = async (section: string | undefined): Promise<string> => {
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () =>
        root.render(
            createElement(
                NavSectionContext,
                { value: section },
                createElement(PageHeader, { title: "Overview" }),
            ),
        ),
    );
    const text = host.querySelector("h2")?.textContent ?? "";
    await act(async () => root.unmount());
    return text;
};

test("page headers are prefixed with their sidebar section", async () => {
    assert.equal(await headingFor("Dashboards"), "Dashboards > Overview");
    assert.equal(await headingFor(undefined), "Overview");
});

test("views resolve to the section that lists them, hidden items included", () => {
    assert.equal(getNavSectionLabel("usage"), "Dashboards");
    assert.equal(getNavSectionLabel("public-analytics"), "Dashboards");
    assert.equal(getNavSectionLabel("investigations"), "Review");
    assert.equal(getNavSectionLabel("updates"), undefined);
});
