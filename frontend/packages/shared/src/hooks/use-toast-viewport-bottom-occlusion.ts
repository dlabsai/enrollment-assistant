import { useCallback, useEffect, useRef } from "react";

const TOAST_VIEWPORT_BOTTOM_OCCLUSION = "--toast-viewport-bottom-occlusion";
const toastViewportBottomOcclusions = new Map<symbol, number>();

interface ToastViewportBottomOcclusion {
    occluder: Element;
    pixels: number;
}

const syncToastViewportBottomOcclusion = (): void => {
    if (typeof document === "undefined") {
        return;
    }

    let largestOcclusion = 0;
    for (const occlusion of toastViewportBottomOcclusions.values()) {
        largestOcclusion = Math.max(largestOcclusion, occlusion);
    }

    if (largestOcclusion === 0) {
        document.documentElement.style.removeProperty(
            TOAST_VIEWPORT_BOTTOM_OCCLUSION,
        );
        return;
    }

    document.documentElement.style.setProperty(
        TOAST_VIEWPORT_BOTTOM_OCCLUSION,
        `${largestOcclusion}px`,
    );
};

const intersectsToastViewportHorizontally = (occluder: Element): boolean => {
    if (typeof document === "undefined") {
        return true;
    }

    const toastViewport = document.querySelector<HTMLElement>(
        '[data-slot="toast-viewport"]',
    );
    if (toastViewport === null) {
        return true;
    }

    const occluderBounds = occluder.getBoundingClientRect();
    const toastBounds = toastViewport.getBoundingClientRect();
    if (toastBounds.width === 0) {
        return true;
    }

    return (
        occluderBounds.left < toastBounds.right &&
        occluderBounds.right > toastBounds.left
    );
};

export const useToastViewportBottomOcclusion = (): ((
    occlusion: ToastViewportBottomOcclusion | undefined,
) => void) => {
    const sourceRef = useRef(Symbol("toast-viewport-bottom-occlusion"));

    const setOcclusion = useCallback(
        (occlusion: ToastViewportBottomOcclusion | undefined): void => {
            const pixels =
                occlusion !== undefined && Number.isFinite(occlusion.pixels)
                    ? Math.max(0, Math.ceil(occlusion.pixels))
                    : 0;
            if (
                pixels === 0 ||
                occlusion === undefined ||
                !intersectsToastViewportHorizontally(occlusion.occluder)
            ) {
                toastViewportBottomOcclusions.delete(sourceRef.current);
            } else {
                toastViewportBottomOcclusions.set(sourceRef.current, pixels);
            }
            syncToastViewportBottomOcclusion();
        },
        [],
    );

    useEffect((): (() => void) => {
        const source = sourceRef.current;
        return (): void => {
            toastViewportBottomOcclusions.delete(source);
            syncToastViewportBottomOcclusion();
        };
    }, []);

    return setOcclusion;
};
