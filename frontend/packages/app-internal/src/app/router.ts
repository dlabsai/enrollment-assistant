import {
    createHashHistory,
    createRootRoute,
    createRoute,
    createRouter,
    lazyRouteComponent,
    redirect,
} from "@tanstack/react-router";

import { InvestigatePage } from "../chat/components/chat-page";
import { validateChatsSearch } from "../chats/lib/search-state";
import { validateComplianceSearch } from "../compliance/lib/presentation";
import { LoadingState } from "../components/page-state";
import { validateEvalCasesSearch } from "../evals/lib/case-search-state";
import { validateEvalReportsSearch } from "../evals/lib/reports-search-state";
import { validateFeedbackSearch } from "../feedback/lib/search-state";
import { validateMessagesSearch } from "../messages/lib/search-state";
import { validateResourceDiagnosticSearch } from "../resources/lib/diagnostic-search-state";
import { validateResourcesSearch } from "../resources/lib/search-state";
import { ChatRoute } from "./chat-route";
import { App } from "./components/app";
import type { AppView } from "./feature-flags";

const AdoptionPage = lazyRouteComponent(
    async () => import("../adoption/components/adoption-page"),
    "AdoptionPage",
);
const AnalyticsPage = lazyRouteComponent(
    async () => import("../chat-analytics/components/analytics-page"),
    "AnalyticsPage",
);
const ChatInsightsPage = lazyRouteComponent(
    async () => import("../chat-insights/components/chat-insights-page"),
    "ChatInsightsPage",
);
const ChatDetailPage = lazyRouteComponent(
    async () => import("../chats/components/chats-page"),
    "ChatDetailPage",
);
const ChatsPage = lazyRouteComponent(
    async () => import("../chats/components/chats-page"),
    "ChatsPage",
);
const InvestigationDetailPage = lazyRouteComponent(
    async () => import("../chats/components/chats-page"),
    "InvestigationDetailPage",
);
const InvestigationsPage = lazyRouteComponent(
    async () => import("../chats/components/chats-page"),
    "InvestigationsPage",
);
const ComplianceFlagPage = lazyRouteComponent(
    async () => import("../compliance/components/compliance-page"),
    "ComplianceFlagPage",
);
const ComplianceHomePage = lazyRouteComponent(
    async () => import("../compliance/components/compliance-page"),
    "ComplianceHomePage",
);
const ComplianceInstructionsPage = lazyRouteComponent(
    async () => import("../compliance/components/compliance-page"),
    "ComplianceInstructionsPage",
);
const CompliancePage = lazyRouteComponent(
    async () => import("../compliance/components/compliance-page"),
    "CompliancePage",
);
const ComplianceScreeningPage = lazyRouteComponent(
    async () => import("../compliance/components/compliance-page"),
    "ComplianceScreeningPage",
);
const EvalCasesPage = lazyRouteComponent(
    async () => import("../evals/components/eval-cases-page"),
    "EvalCasesPage",
);
const EvalsPage = lazyRouteComponent(
    async () => import("../evals/components/evals-page"),
    "EvalsPage",
);
const EvalsReportsPage = lazyRouteComponent(
    async () => import("../evals/components/evals-reports-page"),
    "EvalsReportsPage",
);
const FeedbackPage = lazyRouteComponent(
    async () => import("../feedback/components/feedback-page"),
    "FeedbackPage",
);
const InstructionsPage = lazyRouteComponent(
    async () => import("../instructions/components/instructions-page"),
    "InstructionsPage",
);
const MessagesPage = lazyRouteComponent(
    async () => import("../messages/components/messages-page"),
    "MessagesPage",
);
const PublicAnalyticsPage = lazyRouteComponent(
    async () => import("../public-analytics/components/public-analytics-page"),
    "PublicAnalyticsPage",
);
const QualityPage = lazyRouteComponent(
    async () => import("../quality/components/quality-page"),
    "QualityPage",
);
const RagPage = lazyRouteComponent(
    async () => import("../rag/components/rag-page"),
    "RagPage",
);
const RbacPage = lazyRouteComponent(
    async () => import("../rbac/components/rbac-page"),
    "RbacPage",
);
const ResourcesPage = lazyRouteComponent(
    async () => import("../resources/components/resources-page"),
    "ResourcesPage",
);
const SettingsPage = lazyRouteComponent(
    async () => import("../settings/components/settings-page"),
    "SettingsPage",
);
const EvalTracesPage = lazyRouteComponent(
    async () => import("../traces/components/eval-traces-page"),
    "EvalTracesPage",
);
const EvalTraceDetailPage = lazyRouteComponent(
    async () => import("../traces/components/trace-detail-page"),
    "EvalTraceDetailPage",
);
const TraceDetailPage = lazyRouteComponent(
    async () => import("../traces/components/trace-detail-page"),
    "TraceDetailPage",
);
const TracesPage = lazyRouteComponent(
    async () => import("../traces/components/traces-page"),
    "TracesPage",
);
const UpdatesPage = lazyRouteComponent(
    async () => import("../updates/components/updates-page"),
    "UpdatesPage",
);
const UsagePage = lazyRouteComponent(
    async () => import("../usage/components/usage-page"),
    "UsagePage",
);

const RootRoute = createRootRoute({
    component: App,
});

const redirectToView = (view: AppView): ReturnType<typeof redirect> => {
    switch (view) {
        case "chat": {
            return redirect({
                to: "/chat",
                search: {
                    chat: undefined,
                    platform: undefined,
                    userId: undefined,
                    userEmail: undefined,
                },
            });
        }
        case "chats": {
            return redirect({
                to: "/chats",
                search: {
                    chat: undefined,
                },
            });
        }
        case "messages": {
            return redirect({
                to: "/messages",
            });
        }
        case "compliance": {
            return redirect({ to: "/compliance" });
        }
        case "feedback": {
            return redirect({
                to: "/feedback",
                search: {
                    chat: undefined,
                    message: undefined,
                },
            });
        }
        case "investigate": {
            return redirect({
                to: "/investigate",
                search: {
                    chat: undefined,
                },
            });
        }
        case "investigations": {
            return redirect({
                to: "/investigations",
                search: {
                    chat: undefined,
                },
            });
        }
        case "usage": {
            return redirect({
                to: "/usage",
            });
        }
        case "updates": {
            return redirect({ to: "/updates" });
        }
        case "traces": {
            return redirect({
                to: "/traces",
                search: {
                    trace: undefined,
                    span: undefined,
                },
            });
        }
        case "analytics": {
            return redirect({
                to: "/analytics",
            });
        }
        case "chat-insights": {
            return redirect({
                to: "/chat-insights",
            });
        }
        case "quality": {
            return redirect({
                to: "/quality",
            });
        }
        case "adoption": {
            return redirect({
                to: "/adoption",
            });
        }
        case "public-analytics": {
            return redirect({
                to: "/public-analytics",
            });
        }
        case "evals": {
            return redirect({
                to: "/evals",
            });
        }
        case "eval-cases": {
            return redirect({
                to: "/eval-cases",
            });
        }
        case "eval-reports": {
            return redirect({
                to: "/eval-reports",
                search: {
                    report: undefined,
                },
            });
        }
        case "eval-traces": {
            return redirect({
                to: "/eval-traces",
                search: {
                    trace: undefined,
                    span: undefined,
                },
            });
        }
        case "instructions": {
            return redirect({
                to: "/instructions",
                search: {
                    tab: undefined,
                },
            });
        }
        case "rag": {
            return redirect({
                to: "/rag",
            });
        }
        case "resources": {
            return redirect({
                to: "/resources",
            });
        }
        case "rbac": {
            return redirect({
                to: "/rbac",
            });
        }
        case "settings": {
            return redirect({
                to: "/settings",
            });
        }
        default: {
            const exhaustiveCheck: never = view;
            return exhaustiveCheck;
        }
    }
};

const redirectToDefaultView = (): ReturnType<typeof redirect> =>
    redirectToView("chat");

const IndexRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/",
    beforeLoad: () => redirectToDefaultView(),
});

const ChatRouteEntry = createRoute({
    getParentRoute: () => RootRoute,
    path: "/chat",
    validateSearch: (search) => ({
        chat: typeof search.chat === "string" ? search.chat : undefined,
        platform:
            search.platform === "my" ||
            search.platform === "internal" ||
            search.platform === "public"
                ? search.platform
                : undefined,
        userId: typeof search.userId === "string" ? search.userId : undefined,
        userEmail:
            typeof search.userEmail === "string" ? search.userEmail : undefined,
    }),
    component: ChatRoute,
});

const ChatsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/chats",
    validateSearch: validateChatsSearch,
    component: ChatsPage,
});

const ChatDetailRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/chats/$chatId",
    validateSearch: (search) => ({
        message:
            typeof search.message === "string" ? search.message : undefined,
    }),
    component: ChatDetailPage,
});

const MessagesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/messages",
    validateSearch: validateMessagesSearch,
    component: MessagesPage,
});

const ComplianceRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/compliance",
    validateSearch: () => ({}),
    component: CompliancePage,
});

const ComplianceHomeRoute = createRoute({
    getParentRoute: () => ComplianceRoute,
    path: "/",
    component: ComplianceHomePage,
});

const ComplianceInstructionsRoute = createRoute({
    getParentRoute: () => ComplianceRoute,
    path: "/instructions",
    component: ComplianceInstructionsPage,
});

const ComplianceScreeningRoute = createRoute({
    getParentRoute: () => ComplianceRoute,
    path: "/screenings/$screeningId",
    validateSearch: validateComplianceSearch,
    component: ComplianceScreeningPage,
});

const ComplianceFlagRoute = createRoute({
    getParentRoute: () => ComplianceRoute,
    path: "/screenings/$screeningId/flags/$flagId",
    validateSearch: validateComplianceSearch,
    component: ComplianceFlagPage,
});

const ComplianceRouteTree = ComplianceRoute.addChildren([
    ComplianceHomeRoute,
    ComplianceInstructionsRoute,
    ComplianceScreeningRoute,
    ComplianceFlagRoute,
]);

const FeedbackRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/feedback",
    validateSearch: validateFeedbackSearch,
    component: FeedbackPage,
});

const InvestigateRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/investigate",
    validateSearch: (search) => ({
        chat: typeof search.chat === "string" ? search.chat : undefined,
        message:
            typeof search.message === "string" ? search.message : undefined,
    }),
    component: InvestigatePage,
});

const InvestigationsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/investigations",
    validateSearch: (search) => ({
        chat: typeof search.chat === "string" ? search.chat : undefined,
    }),
    component: InvestigationsPage,
});

const InvestigationDetailRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/investigations/$chatId",
    validateSearch: (search) => ({
        message:
            typeof search.message === "string" ? search.message : undefined,
    }),
    component: InvestigationDetailPage,
});

const UsageRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/usage",
    component: UsagePage,
});

const UpdatesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/updates",
    component: UpdatesPage,
});

const TracesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/traces",
    validateSearch: (search) => ({
        trace: typeof search.trace === "string" ? search.trace : undefined,
        span: typeof search.span === "string" ? search.span : undefined,
    }),
    component: TracesPage,
});

const TraceDetailRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/traces/$traceId",
    validateSearch: (search) => ({
        span: typeof search.span === "string" ? search.span : undefined,
        view:
            search.view === "span" || search.view === "summary"
                ? search.view
                : undefined,
    }),
    component: TraceDetailPage,
});

const AnalyticsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/analytics",
    component: AnalyticsPage,
});

const ChatInsightsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/chat-insights",
    component: ChatInsightsPage,
});

const QualityRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/quality",
    component: QualityPage,
});

const AdoptionRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/adoption",
    component: AdoptionPage,
});

const PublicAnalyticsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/public-analytics",
    component: PublicAnalyticsPage,
});

const EvalsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/evals",
    component: EvalsPage,
});

const EvalCasesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/eval-cases",
    validateSearch: validateEvalCasesSearch,
    component: EvalCasesPage,
});

const EvalReportsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/eval-reports",
    validateSearch: validateEvalReportsSearch,
    component: EvalsReportsPage,
});

const EvalTracesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/eval-traces",
    validateSearch: (search) => ({
        trace: typeof search.trace === "string" ? search.trace : undefined,
        span: typeof search.span === "string" ? search.span : undefined,
    }),
    component: EvalTracesPage,
});

const EvalTraceDetailRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/eval-traces/$traceId",
    validateSearch: (search) => ({
        span: typeof search.span === "string" ? search.span : undefined,
        view:
            search.view === "span" || search.view === "summary"
                ? search.view
                : undefined,
    }),
    component: EvalTraceDetailPage,
});

const InstructionsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/instructions",
    validateSearch: (search) => ({
        tab:
            search.tab === "editor" || search.tab === "test-chat"
                ? search.tab
                : undefined,
    }),
    component: InstructionsPage,
});

const RagRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/rag",
    component: RagPage,
});

// Build jobs now live below the Builder; keep old links working.
const RagJobsRedirectRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/rag-jobs",
    beforeLoad: () => redirect({ to: "/rag" }),
});

const SettingsRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/settings",
    component: SettingsPage,
});

const RagViewerRedirectRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/rag-viewer",
    validateSearch: validateResourceDiagnosticSearch,
    beforeLoad: ({ search }) =>
        redirect({
            replace: true,
            search: {
                ...search,
                diagnosticTool: "retrieval",
                view: "diagnostics",
            },
            to: "/resources",
        }),
});

const ResourcesRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/resources",
    validateSearch: validateResourcesSearch,
    component: ResourcesPage,
});

const RbacRoute = createRoute({
    getParentRoute: () => RootRoute,
    path: "/rbac",
    component: RbacPage,
});

const routeTree = RootRoute.addChildren([
    IndexRoute,
    ChatRouteEntry,
    ChatsRoute,
    ChatDetailRoute,
    MessagesRoute,
    ComplianceRouteTree,
    FeedbackRoute,
    InvestigateRoute,
    InvestigationsRoute,
    InvestigationDetailRoute,
    UsageRoute,
    UpdatesRoute,
    TracesRoute,
    TraceDetailRoute,
    AnalyticsRoute,
    ChatInsightsRoute,
    QualityRoute,
    AdoptionRoute,
    PublicAnalyticsRoute,
    EvalsRoute,
    EvalCasesRoute,
    EvalReportsRoute,
    EvalTracesRoute,
    EvalTraceDetailRoute,
    InstructionsRoute,
    RagRoute,
    RagJobsRedirectRoute,
    RagViewerRedirectRoute,
    ResourcesRoute,
    RbacRoute,
    SettingsRoute,
]);

export const router = createRouter({
    routeTree,
    history: createHashHistory(),
    defaultPendingComponent: LoadingState,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
