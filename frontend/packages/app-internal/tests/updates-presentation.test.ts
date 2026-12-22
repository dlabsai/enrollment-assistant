import assert from "node:assert/strict";

import { test } from "vitest";

import {
    formatUnreadCount,
    formatUpdateDate,
} from "../src/updates/lib/presentation";

test("unread counter caps at 9+", () => {
    assert.equal(formatUnreadCount(1), "1");
    assert.equal(formatUnreadCount(9), "9");
    assert.equal(formatUnreadCount(10), "9+");
});

test("publish dates render as calendar days", () => {
    assert.match(formatUpdateDate("2026-09-22"), /Sep 22, 2026|22 Sep 2026/u);
});
