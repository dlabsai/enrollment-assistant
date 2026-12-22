import { createContext, use } from "react";

export interface UpdatesContextValue {
    unreadCount: number;
    /** IDs read during this session, so lists can drop NEW badges immediately. */
    sessionReadIds: ReadonlySet<string>;
    markRead: (updateId: string) => void;
    /** True when unread updates exist and this browser has not seen the latest published update. */
    hasUnseenUpdate: boolean;
    markUpdatesSeen: () => void;
}

export const UpdatesContext = createContext<UpdatesContextValue | undefined>(
    undefined,
);

export const useUpdates = (): UpdatesContextValue => {
    const value = use(UpdatesContext);
    if (value === undefined) {
        throw new Error("useUpdates must be used within an UpdatesProvider");
    }
    return value;
};
