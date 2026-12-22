import {
    BarChart3,
    Bot,
    CircleDollarSign,
    ClipboardCheck,
    ClipboardList,
    Database,
    Feather,
    FileText,
    FlaskConical,
    History,
    KeyRound,
    LibraryBig,
    ListTree,
    type LucideIcon,
    MessageSquareText,
    Microscope,
    SearchCheck,
    Settings,
    ShieldAlert,
    Tags,
    ThumbsUp,
    UserRoundCheck,
} from "lucide-react";

import type { AppView } from "./feature-flags";

interface NavItem {
    id: AppView;
    icon: LucideIcon;
    label: string;
}

interface NavGroup {
    id: string;
    // Header-less groups are always open and carry no section prefix.
    label?: string;
    items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
    {
        id: "chat",
        items: [
            {
                id: "chat",
                icon: Bot,
                label: "Chat",
            },
            {
                id: "settings",
                icon: Settings,
                label: "Settings",
            },
        ],
    },
    {
        id: "conversations",
        label: "Review",
        items: [
            {
                id: "chats",
                icon: History,
                label: "All chats",
            },
            {
                id: "feedback",
                icon: ThumbsUp,
                label: "Feedback",
            },
            {
                id: "messages",
                icon: MessageSquareText,
                label: "Messages",
            },
            {
                id: "investigate",
                icon: Microscope,
                label: "Investigation chat",
            },
            {
                id: "investigations",
                icon: SearchCheck,
                label: "All investigations",
            },
        ],
    },
    {
        id: "analytics",
        label: "Dashboards",
        items: [
            {
                id: "analytics",
                icon: BarChart3,
                label: "Overview",
            },
            {
                id: "adoption",
                icon: UserRoundCheck,
                label: "Users",
            },
            {
                id: "quality",
                icon: ShieldAlert,
                label: "Quality",
            },
            {
                id: "usage",
                icon: CircleDollarSign,
                label: "Cost",
            },
            {
                id: "chat-insights",
                icon: Tags,
                label: "Topics",
            },
            {
                id: "public-analytics",
                icon: BarChart3,
                label: "Public Analytics",
            },
        ],
    },
    {
        id: "knowledge-base",
        label: "Knowledge Base",
        items: [
            {
                id: "resources",
                icon: LibraryBig,
                label: "Resources",
            },
            {
                id: "rag",
                icon: Database,
                label: "Builder",
            },
        ],
    },
    {
        id: "llm",
        label: "LLM",
        items: [
            {
                id: "instructions",
                icon: Feather,
                label: "Instructions",
            },
            {
                id: "eval-cases",
                icon: ClipboardList,
                label: "Eval Cases",
            },
            {
                id: "evals",
                icon: ClipboardCheck,
                label: "Eval Runner",
            },
            {
                id: "eval-reports",
                icon: FileText,
                label: "Eval Reports",
            },
        ],
    },
    {
        id: "observability",
        label: "Observability",
        items: [
            {
                id: "traces",
                icon: ListTree,
                label: "Main Traces",
            },
            {
                id: "eval-traces",
                icon: FlaskConical,
                label: "Eval Traces",
            },
        ],
    },
    {
        id: "administration",
        label: "Administration",
        items: [
            {
                id: "compliance",
                icon: ClipboardCheck,
                label: "Screenings",
            },
            {
                id: "rbac",
                icon: KeyRound,
                label: "Access Controls",
            },
        ],
    },
];

export const getNavSectionLabel = (view: AppView): string | undefined =>
    NAV_GROUPS.find((group) => group.items.some((item) => item.id === view))
        ?.label;
