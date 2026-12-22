const STORAGE_KEY = "internal-sidebar-open-groups";

// Sections start collapsed; remembered ids include user choices and active-page expansion.
export const loadOpenNavGroups = (): ReadonlySet<string> => {
    try {
        const parsed: unknown = JSON.parse(
            window.localStorage.getItem(STORAGE_KEY) ?? "[]",
        );
        return new Set(
            Array.isArray(parsed)
                ? parsed.filter((id): id is string => typeof id === "string")
                : [],
        );
    } catch {
        return new Set();
    }
};

export const saveOpenNavGroups = (groups: ReadonlySet<string>): void => {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...groups]));
    } catch {
        // Storage can be unavailable (private mode, blocked site data); keep in-memory state only.
    }
};
