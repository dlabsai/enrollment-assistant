import { getAppFormatSettings } from "../../lib/time-zone";

export const formatUnreadCount = (count: number): string =>
    count > 9 ? "9+" : String(count);

// Publish dates are calendar days, so format them in UTC to avoid zone shifts.
export const formatUpdateDate = (publishedAt: string): string =>
    new Intl.DateTimeFormat(getAppFormatSettings().locale, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        year: "numeric",
    }).format(new Date(`${publishedAt}T00:00:00Z`));
