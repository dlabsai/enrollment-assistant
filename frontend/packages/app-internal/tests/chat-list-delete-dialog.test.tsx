// @vitest-environment happy-dom
import assert from "node:assert/strict";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, test, vi } from "vitest";

import { ChatList } from "../src/chat/components/chat-list";
import type { Chat } from "../src/chat/types";

const testState = vi.hoisted<{
    store: {
        chats: Map<string, Chat>;
        chatsError: string | undefined;
        chatsLoaded: boolean;
        currentChatId: string | undefined;
    };
    deleteChat: (chatId: string) => Promise<void>;
}>(() => ({
    store: {
        chats: new Map<string, Chat>(),
        chatsError: undefined,
        chatsLoaded: true,
        currentChatId: undefined,
    },
    deleteChat: async () => undefined,
}));

vi.mock("../src/auth/hooks/use-authenticated-api", () => ({
    useAuthenticatedApi: () => ({}),
}));
vi.mock("../src/chat/contexts/chat-store-context", () => ({
    useChatStore: (selector: (state: typeof testState.store) => unknown) =>
        selector(testState.store),
    useChatActions: () => ({
        clearCurrentChat: () => undefined,
        deleteChat: testState.deleteChat,
        loadChats: async () => undefined,
        regenerateChatTitle: async () => undefined,
        renameChatTitle: async () => undefined,
        selectChat: async () => undefined,
    }),
}));
vi.mock("../src/chat/components/chat-item", async () => {
    const { createElement } = await import("react");
    return {
        ChatItem: ({
            chat,
            onDelete,
        }: {
            chat: { id: string };
            onDelete: (chatId: string) => void;
        }) =>
            createElement(
                "button",
                {
                    onClick: () => {
                        onDelete(chat.id);
                    },
                    type: "button",
                },
                `Request delete ${chat.id}`,
            ),
    };
});
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const mountChatList = async (collectionKind: "chat" | "investigation") => {
    testState.store.chats = new Map([
        [
            "chat-1",
            {
                id: "chat-1",
                title: "Example",
                updatedAt: 1,
                isPublic: false,
                messages: [],
                isLoading: false,
                hasUnread: false,
            },
        ],
    ]);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
        root?.render(createElement(ChatList, { collectionKind }));
    });
};

const findButton = (label: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === label,
    );

afterEach(async () => {
    await act(async () => root?.unmount());
    host?.remove();
    root = undefined;
    host = undefined;
    document.body.replaceChildren();
});

test.each(["chat", "investigation"] as const)(
    "%s deletion closes its confirmation dialog before the request finishes",
    async (collectionKind) => {
        let complete: (() => void) | undefined;
        const deleteChat = vi.fn(
            async () =>
                new Promise<void>((resolve) => {
                    complete = resolve;
                }),
        );
        testState.deleteChat = deleteChat;

        await mountChatList(collectionKind);

        const requestDelete = findButton("Request delete chat-1");
        assert.ok(requestDelete);
        await act(async () => requestDelete.click());

        assert.notEqual(document.querySelector('[role="alertdialog"]'), null);

        const confirm = findButton("Delete");
        assert.ok(confirm);
        await act(async () => confirm.click());

        assert.deepEqual(deleteChat.mock.calls, [["chat-1"]]);
        assert.equal(document.querySelector('[role="alertdialog"]'), null);

        if (complete === undefined) {
            assert.fail("Deletion request did not start");
        }
        const completeDelete = complete;
        await act(async () => completeDelete());
    },
);
