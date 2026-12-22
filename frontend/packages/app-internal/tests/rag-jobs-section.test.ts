// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

import { RagJobsSection } from "../src/rag-jobs/components/rag-jobs-section";
import type { RagBuildJobDetail } from "../src/rag-jobs/types";

const api = vi.hoisted(() => ({
    fetchRagBuildJob: vi.fn(),
    fetchRagBuildJobs: vi.fn(),
}));
vi.mock("../src/auth/hooks/use-authenticated-api", () => {
    const stableApi = {};
    return { useAuthenticatedApi: () => stableApi };
});
vi.mock("../src/rag-jobs/lib/api", () => api);
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const detail: RagBuildJobDetail = {
    id: "job-1",
    jobName: "rag",
    trigger: "manual",
    status: "running",
    forceRebuild: false,
    startedAt: "2026-01-01T00:00:00Z",
    totalNew: 0,
    totalChanged: 0,
    totalDeleted: 0,
    totalUnchanged: 0,
    totalSourceDocuments: 0,
    totalExistingDocuments: 0,
    steps: [{ stepKey: "fetch", label: "Fetch sources", status: "running" }],
    sourceStats: [],
    documentChanges: [],
};

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
    vi.clearAllMocks();
});

const render = async (refreshToken: number): Promise<void> => {
    await act(async () =>
        root?.render(createElement(RagJobsSection, { refreshToken })),
    );
};

test("a refresh token reloads the job detail without replacing it by a skeleton", async () => {
    api.fetchRagBuildJobs.mockResolvedValue({ items: [detail], total: 1 });
    api.fetchRagBuildJob.mockResolvedValueOnce(detail);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await render(0);
    assert.match(host.textContent ?? "", /Fetch sources/u);

    api.fetchRagBuildJob.mockReturnValueOnce(new Promise(() => undefined));
    await render(1);

    assert.equal(api.fetchRagBuildJob.mock.calls.length, 2);
    assert.match(host.textContent ?? "", /Fetch sources/u);
});
