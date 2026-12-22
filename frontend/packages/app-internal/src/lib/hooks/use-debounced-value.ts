import { useEffect, useState } from "react";

export const useDebouncedValue = <T>(value: T, delayMs: number): T => {
    const [debounced, setDebounced] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebounced(value);
        }, delayMs);
        return (): void => {
            clearTimeout(timer);
        };
    }, [value, delayMs]);

    return debounced;
};
