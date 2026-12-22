export type UpdateType =
    "new_feature" | "improvement" | "bug_fix" | "maintenance";

export interface UpdateMedia {
    url: string;
    alt: string;
    kind: "image" | "gif" | "video";
}

export interface UpdateEntry {
    id: string;
    published_at: string;
    type: UpdateType;
    title: string;
    summary: string;
    goal: string;
    how_it_works: {
        steps: string[];
        examples: string[];
        media: UpdateMedia | null;
    };
    location: string;
    read: boolean;
}

export interface UpdateList {
    items: UpdateEntry[];
    total: number;
}

export interface UpdateSummary {
    unread_count: number;
    latest_unread_id: string | null;
    latest_update_id: string | null;
}
