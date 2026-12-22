export const parsePositiveSafeInteger = (
    value: unknown,
): number | undefined => {
    const parsed =
        typeof value === "number"
            ? value
            : typeof value === "string" && value.trim() !== ""
              ? Number(value)
              : Number.NaN;
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
};
