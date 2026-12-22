import { createContext, use } from "react";

// Name of the sidebar section that owns the current page, shown before page titles.
export const NavSectionContext = createContext<string | undefined>(undefined);

export const useNavSection = (): string | undefined => use(NavSectionContext);
