import { Avatar, AvatarFallback } from "@va/shared/components/ui/avatar";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@va/shared/components/ui/collapsible";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@va/shared/components/ui/dropdown-menu";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    SidebarSeparator,
    useSidebar,
} from "@va/shared/components/ui/sidebar";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@va/shared/components/ui/tooltip";
import { UNIVERSITY_NAME } from "@va/shared/config";
import { cn } from "@va/shared/lib/utils";
import {
    ChevronDown,
    ChevronsUpDown,
    CircleHelp,
    Clock3,
    GraduationCap,
    LogOut,
    type LucideIcon,
    Megaphone,
    Monitor,
    Moon,
    Palette,
    PanelLeftIcon,
    Sun,
    UserRoundPen,
} from "lucide-react";
import {
    type JSX,
    type MouseEvent,
    type PointerEvent,
    useEffect,
    useState,
} from "react";

import type { UserProfile } from "../../auth/types";
import { type Theme, useTheme } from "../../lib/theme-context";
import {
    getAppFormatMode,
    isAppFormatMode,
    setAppFormatMode,
} from "../../lib/time-zone";
import { useUpdates } from "../../updates/contexts/updates-context";
import { formatUnreadCount } from "../../updates/lib/presentation";
import { UserSettingsDialog } from "../../user-settings/components/user-settings-dialog";
import type { AppView } from "../feature-flags";
import { NAV_GROUPS } from "../nav-groups";
import { loadOpenNavGroups, saveOpenNavGroups } from "../sidebar-nav-groups";
import { canAccessView } from "../view-access";

interface AppSidebarProps {
    activeView: AppView;
    onViewChange: (view: AppView) => void;
    onLogout: () => Promise<void>;
    user: UserProfile;
}

// Keep low-frequency admin views out of sidebar navigation while direct route
// access still resolves through normal permission checks.
const HIDDEN_SIDEBAR_VIEWS = new Set<AppView>(["chat-insights", "settings"]);
const HELP_URL = String(import.meta.env.VITE_HELP_URL ?? "");
const OPEN_SIDEBAR_LABEL = "Open sidebar";
const CLOSE_SIDEBAR_LABEL = "Close sidebar";
const NAV_GROUPING_THRESHOLD = 5;
const THEME_OPTIONS = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
] satisfies { value: Theme; label: string; icon: LucideIcon }[];
const isTheme = (value: unknown): value is Theme =>
    THEME_OPTIONS.some((option) => option.value === value);

export const AppSidebar = ({
    activeView,
    onViewChange,
    onLogout,
    user,
}: AppSidebarProps): JSX.Element => {
    const [suppressOpenSidebarTooltip, setSuppressOpenSidebarTooltip] =
        useState(false);
    const [userSettingsOpen, setUserSettingsOpen] = useState(false);
    const [openNavGroups, setOpenNavGroups] = useState(loadOpenNavGroups);
    const formatMode = getAppFormatMode();
    const { theme, setTheme } = useTheme();
    const { isMobile, state, toggleSidebar } = useSidebar();
    const { hasUnseenUpdate, unreadCount } = useUpdates();
    const initials = user.name
        .split(" ")
        .filter(Boolean)
        .map((part) => part[0].toUpperCase())
        .slice(0, 2)
        .join("");
    const fallbackInitial =
        initials ||
        user.name.charAt(0).toUpperCase() ||
        user.email.charAt(0).toUpperCase();
    const isCollapsed = state === "collapsed";
    const showDesktopTooltip = !isMobile;
    const showCollapsedTooltip = showDesktopTooltip && isCollapsed;
    const showOpenSidebarTooltip =
        showCollapsedTooltip && !suppressOpenSidebarTooltip;

    const openSidebar = (): void => {
        setSuppressOpenSidebarTooltip(false);
        toggleSidebar();
    };

    const closeSidebar = (event: MouseEvent<HTMLButtonElement>): void => {
        if (event.detail > 0) {
            setSuppressOpenSidebarTooltip(true);
        }
        toggleSidebar();
    };

    const resetOpenSidebarTooltipOnPointerLeave = (
        event: PointerEvent<HTMLButtonElement>,
    ): void => {
        const rect = event.currentTarget.getBoundingClientRect();
        const pointerIsInsideTrigger =
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom;

        if (!pointerIsInsideTrigger) {
            setSuppressOpenSidebarTooltip(false);
        }
    };

    const visibleNavGroups = NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter(
            (item) =>
                canAccessView(item.id, user) &&
                !HIDDEN_SIDEBAR_VIEWS.has(item.id),
        ),
    })).filter((group) => group.items.length > 0);
    const visibleNavItemCount = visibleNavGroups.reduce(
        (count, group) => count + group.items.length,
        0,
    );
    const renderedNavGroups =
        visibleNavItemCount > NAV_GROUPING_THRESHOLD
            ? visibleNavGroups
            : [
                  {
                      id: "navigation",
                      label: undefined,
                      items: visibleNavGroups.flatMap((group) => group.items),
                  },
              ];

    // Opening a page expands its section so the active item is visible; the user can collapse it again.
    const [expandedForView, setExpandedForView] = useState<AppView>();
    if (expandedForView !== activeView) {
        setExpandedForView(activeView);
        const activeGroupId = NAV_GROUPS.find(
            (group) =>
                group.label !== undefined &&
                group.items.some((item) => item.id === activeView),
        )?.id;
        if (activeGroupId !== undefined && !openNavGroups.has(activeGroupId)) {
            setOpenNavGroups(new Set(openNavGroups).add(activeGroupId));
        }
    }

    useEffect(() => {
        saveOpenNavGroups(openNavGroups);
    }, [openNavGroups]);

    return (
        <Sidebar collapsible="icon">
            <SidebarHeader>
                <div className="flex items-center justify-between gap-2 px-2 group-data-[collapsible=icon]:px-0">
                    <div className="flex items-center gap-2">
                        <div className="relative flex size-6 items-center justify-center group-data-[collapsible=icon]:size-8">
                            <Tooltip disabled={!showOpenSidebarTooltip}>
                                <TooltipTrigger
                                    delay={0}
                                    render={
                                        <button
                                            aria-hidden={!isCollapsed}
                                            className="text-foreground hover:bg-accent hover:text-accent-foreground pointer-events-none absolute inset-0 flex items-center justify-center rounded-md transition-colors group-data-[collapsible=icon]:pointer-events-auto"
                                            onClick={
                                                isCollapsed
                                                    ? openSidebar
                                                    : undefined
                                            }
                                            onPointerLeave={
                                                resetOpenSidebarTooltipOnPointerLeave
                                            }
                                            tabIndex={isCollapsed ? 0 : -1}
                                            type="button"
                                        >
                                            <GraduationCap
                                                aria-hidden="true"
                                                className="size-6 transition-opacity group-data-[collapsible=icon]:size-4 group-data-[collapsible=icon]:group-hover:opacity-0"
                                            />
                                            <PanelLeftIcon
                                                aria-hidden="true"
                                                className="absolute size-4 opacity-0 transition-opacity group-data-[collapsible=icon]:group-hover:opacity-100"
                                            />
                                            <span className="sr-only">
                                                {OPEN_SIDEBAR_LABEL}
                                            </span>
                                        </button>
                                    }
                                />
                                <TooltipContent
                                    align="center"
                                    hidden={!showOpenSidebarTooltip}
                                    side="right"
                                >
                                    {OPEN_SIDEBAR_LABEL}
                                </TooltipContent>
                            </Tooltip>
                        </div>
                        <div className="font-header text-sm leading-tight font-semibold group-data-[collapsible=icon]:hidden">
                            <div>{UNIVERSITY_NAME}</div>
                            <div className="text-xs font-normal">
                                Enrollment Assistant
                            </div>
                        </div>
                    </div>
                    {!isCollapsed && (
                        <Tooltip disabled={!showDesktopTooltip}>
                            <TooltipTrigger
                                delay={0}
                                render={
                                    <button
                                        className="text-foreground hover:bg-accent hover:text-accent-foreground flex size-7 items-center justify-center rounded-md transition-colors"
                                        onClick={closeSidebar}
                                        type="button"
                                    >
                                        <PanelLeftIcon className="size-4" />
                                        <span className="sr-only">
                                            {CLOSE_SIDEBAR_LABEL}
                                        </span>
                                    </button>
                                }
                            />
                            <TooltipContent
                                align="center"
                                hidden={!showDesktopTooltip}
                                side="right"
                            >
                                {CLOSE_SIDEBAR_LABEL}
                            </TooltipContent>
                        </Tooltip>
                    )}
                </div>
            </SidebarHeader>

            <SidebarContent>
                {renderedNavGroups.map((group) => (
                    <Collapsible
                        className="py-1"
                        key={group.id}
                        onOpenChange={(open) => {
                            const next = new Set(openNavGroups);
                            if (open) {
                                next.add(group.id);
                            } else {
                                next.delete(group.id);
                            }
                            setOpenNavGroups(next);
                        }}
                        // Header-less sections cannot be toggled, so they stay expanded.
                        open={
                            group.label === undefined ||
                            openNavGroups.has(group.id)
                        }
                        render={<SidebarGroup />}
                    >
                        {group.label !== undefined && showCollapsedTooltip && (
                            <Tooltip>
                                <TooltipTrigger
                                    delay={0}
                                    render={
                                        <CollapsibleTrigger className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground mx-auto flex size-8 cursor-pointer items-center justify-center rounded-md" />
                                    }
                                >
                                    <ChevronDown className="size-4 transition-transform not-in-[[data-panel-open]]:-rotate-90 in-[[data-panel-open]]:rotate-0" />
                                    <span className="sr-only">
                                        {group.label}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent
                                    align="center"
                                    side="right"
                                >
                                    {group.label}
                                </TooltipContent>
                            </Tooltip>
                        )}
                        {group.label !== undefined && !showCollapsedTooltip && (
                            <SidebarGroupLabel
                                className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground w-full cursor-pointer justify-between"
                                render={<CollapsibleTrigger />}
                            >
                                {group.label}
                                <ChevronDown className="transition-transform not-in-[[data-panel-open]]:-rotate-90 in-[[data-panel-open]]:rotate-0" />
                            </SidebarGroupLabel>
                        )}
                        <CollapsibleContent render={<SidebarGroupContent />}>
                            <SidebarMenu>
                                {group.items.map((item) => (
                                    <SidebarMenuItem key={item.id}>
                                        <SidebarMenuButton
                                            data-nav={item.id}
                                            isActive={activeView === item.id}
                                            onClick={() => {
                                                onViewChange(item.id);
                                            }}
                                            tooltip={
                                                group.label === undefined
                                                    ? item.label
                                                    : `${group.label} > ${item.label}`
                                            }
                                            type="button"
                                        >
                                            <item.icon />
                                            <span>{item.label}</span>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </CollapsibleContent>
                    </Collapsible>
                ))}
            </SidebarContent>
            <SidebarFooter>
                <SidebarSeparator className="mx-0" />
                <SidebarGroup className="p-0">
                    <SidebarGroupContent>
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    data-nav="updates"
                                    isActive={activeView === "updates"}
                                    onClick={() => {
                                        onViewChange("updates");
                                    }}
                                    tooltip="Updates"
                                    type="button"
                                >
                                    <Megaphone
                                        className={cn(
                                            hasUnseenUpdate &&
                                                "fill-update-unseen text-update-unseen",
                                        )}
                                    />
                                    <span>Updates</span>
                                </SidebarMenuButton>
                                {unreadCount > 0 && (
                                    <SidebarMenuBadge className="peer-hover/menu-button:text-primary-foreground peer-data-active/menu-button:text-primary-foreground bg-primary text-primary-foreground h-[22px] min-w-[22px] rounded-full px-1.5 text-xs font-semibold peer-data-[size=default]/menu-button:top-1">
                                        <span aria-hidden="true">
                                            {formatUnreadCount(unreadCount)}
                                        </span>
                                        <span className="sr-only">
                                            {unreadCount} unread
                                        </span>
                                    </SidebarMenuBadge>
                                )}
                            </SidebarMenuItem>
                            {HELP_URL && (
                                <SidebarMenuItem>
                                    <SidebarMenuButton
                                        render={
                                            <a
                                                href={HELP_URL}
                                                rel="noopener noreferrer"
                                                target="_blank"
                                            />
                                        }
                                        tooltip="Help"
                                    >
                                        <CircleHelp />
                                        <span>Help</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            )}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <DropdownMenu>
                            <DropdownMenuTrigger
                                render={
                                    <SidebarMenuButton
                                        className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                                        size="lg"
                                        tooltip={user.name}
                                        type="button"
                                    >
                                        <Avatar className="h-8 w-8 rounded-lg">
                                            <AvatarFallback className="rounded-lg text-xs font-semibold">
                                                {fallbackInitial}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="grid flex-1 text-left text-sm leading-tight">
                                            <span className="truncate font-medium">
                                                {user.name}
                                            </span>
                                            <span className="text-muted-foreground truncate text-xs">
                                                {user.email}
                                            </span>
                                        </div>
                                        <ChevronsUpDown className="text-muted-foreground ml-auto" />
                                    </SidebarMenuButton>
                                }
                            />
                            <DropdownMenuContent
                                align="end"
                                className="ring-foreground/20 min-w-56 rounded-lg shadow-xl ring-1"
                                side={isMobile ? "bottom" : "right"}
                                sideOffset={12}
                            >
                                <DropdownMenuGroup>
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setUserSettingsOpen(true);
                                        }}
                                    >
                                        <UserRoundPen />
                                        <span>Personal instructions</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger>
                                            <Palette />
                                            <span>Theme</span>
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent>
                                            <DropdownMenuRadioGroup
                                                onValueChange={(value) => {
                                                    if (isTheme(value)) {
                                                        setTheme(value);
                                                    }
                                                }}
                                                value={theme}
                                            >
                                                {THEME_OPTIONS.map((option) => (
                                                    <DropdownMenuRadioItem
                                                        key={option.value}
                                                        value={option.value}
                                                    >
                                                        <option.icon />
                                                        {option.label}
                                                    </DropdownMenuRadioItem>
                                                ))}
                                            </DropdownMenuRadioGroup>
                                        </DropdownMenuSubContent>
                                    </DropdownMenuSub>
                                    {user.group.slug === "dev" && (
                                        <DropdownMenuSub>
                                            <DropdownMenuSubTrigger>
                                                <Clock3 />
                                                <span>
                                                    Time zone &amp; format
                                                </span>
                                            </DropdownMenuSubTrigger>
                                            <DropdownMenuSubContent>
                                                <DropdownMenuRadioGroup
                                                    onValueChange={(value) => {
                                                        if (
                                                            !isAppFormatMode(
                                                                value,
                                                            )
                                                        ) {
                                                            return;
                                                        }
                                                        setAppFormatMode(value);
                                                        window.location.reload();
                                                    }}
                                                    value={formatMode}
                                                >
                                                    <DropdownMenuRadioItem value="browser">
                                                        Browser
                                                    </DropdownMenuRadioItem>
                                                    <DropdownMenuRadioItem value="eastern">
                                                        Eastern Time
                                                    </DropdownMenuRadioItem>
                                                </DropdownMenuRadioGroup>
                                            </DropdownMenuSubContent>
                                        </DropdownMenuSub>
                                    )}
                                </DropdownMenuGroup>
                                <DropdownMenuSeparator />
                                <DropdownMenuGroup>
                                    <DropdownMenuItem
                                        onClick={() => {
                                            void onLogout();
                                        }}
                                    >
                                        <LogOut />
                                        <span>Logout</span>
                                    </DropdownMenuItem>
                                </DropdownMenuGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
            {userSettingsOpen && (
                <UserSettingsDialog
                    key={user.id}
                    onClose={() => {
                        setUserSettingsOpen(false);
                    }}
                />
            )}
        </Sidebar>
    );
};
