// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { test } from "vitest";

import { router } from "../src/app/router";
import { canAccessView } from "../src/app/view-access";
import type { UserProfile } from "../src/auth/types";
import {
    getDefaultResourcesSearch,
    validateResourcesSearch,
} from "../src/resources/lib/search-state";

const userWithPermissions = (
    permissions: Partial<UserProfile["permissions"]>,
): UserProfile =>
    ({
        group: { slug: "user" },
        permissions,
    }) as UserProfile;

test("Resources defaults to the nontechnical document browser", () => {
    const search = getDefaultResourcesSearch();

    assert.equal(search.view, "documents");
    assert.equal(search.diagnosticTool, "retrieval");
    assert.equal(search.exclusion, "all");
    assert.equal(search.sortBy, "title");
    assert.equal(search.desc, false);
});

test("deployed Resources view aliases normalize to the current views", () => {
    assert.equal(validateResourcesSearch({ view: "list" }).view, "documents");
    assert.equal(validateResourcesSearch({ view: "browse" }).view, "folders");
});

test("diagnostic search state normalizes supported query values", () => {
    const search = validateResourcesSearch({
        desc: "false",
        exclusion: "excluded",
        fileExtension: ".PDF",
        page: "3",
        pageSize: "50",
        query: "financial aid",
        searchMode: "similarity",
        sortBy: "source_type",
        source: "website_program",
        view: "diagnostics",
    });

    assert.equal(search.view, "diagnostics");
    assert.equal(search.diagnosticTool, "retrieval");
    assert.equal(search.exclusion, "excluded");
    assert.equal(search.fileExtension, "pdf");
    assert.equal(search.page, 3);
    assert.equal(search.pageSize, 50);
    assert.equal(search.query, "financial aid");
    assert.equal(search.searchMode, "similarity");
    assert.equal(search.sortBy, "source_type");
    assert.equal(search.source, "website_program");
    assert.equal(search.desc, false);
});

test("diagnostic search rejects malformed pagination values", () => {
    const search = validateResourcesSearch({
        page: "3junk",
        pageSize: "50.5",
        view: "diagnostics",
    });

    assert.equal(search.page, 1);
    assert.equal(search.pageSize, 25);
});

test("Chunks reject document-only sorts from route state", () => {
    const search = validateResourcesSearch({
        diagnosticTool: "chunks",
        sortBy: "url",
        view: "diagnostics",
    });

    assert.equal(search.sortBy, "character_count");
});

test("History uses the active view's sorting contract", () => {
    const search = validateResourcesSearch({
        desc: "false",
        sortBy: "actor",
        view: "history",
    });

    assert.equal(search.sortBy, "actor");
    assert.equal(search.desc, false);
});

test("Viewer-only permission overrides can access Resources", () => {
    assert.equal(
        canAccessView(
            "resources",
            userWithPermissions({
                access_rag_viewer: true,
                access_resources: false,
            }),
        ),
        true,
    );
});

test("the production legacy Viewer route redirects with diagnostic query state", async () => {
    await router.navigate({
        search: {
            desc: false,
            document: undefined,
            exclusion: "excluded",
            fileExtension: ".PDF",
            page: 3,
            pageSize: 50,
            query: "financial aid",
            searchMode: "similarity",
            sortBy: "source_type",
            source: "website_program",
        },
        to: "/rag-viewer",
    });

    assert.equal(router.state.location.pathname, "/resources");
    assert.deepEqual(
        { ...router.state.location.search },
        {
            desc: false,
            diagnosticTool: "retrieval",
            exclusion: "excluded",
            fileExtension: "pdf",
            page: 3,
            pageSize: 50,
            query: "financial aid",
            searchMode: "similarity",
            sortBy: "source_type",
            source: "website_program",
            view: "diagnostics",
        },
    );
});
