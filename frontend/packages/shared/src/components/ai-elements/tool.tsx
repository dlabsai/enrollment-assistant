"use client";

import { Badge } from "@va/shared/components/ui/badge";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@va/shared/components/ui/collapsible";
import { cn } from "@va/shared/lib/utils";
import type { DynamicToolUIPart, ToolUIPart } from "ai";
import {
    CheckCircleIcon,
    ChevronDownIcon,
    CircleIcon,
    ClockIcon,
    WrenchIcon,
    XCircleIcon,
    type LucideIcon,
} from "lucide-react";
import type { ComponentProps, JSX, ReactNode } from "react";
import { isValidElement } from "react";

import { CodeBlock } from "./code-block";

export type ToolProps = ComponentProps<typeof Collapsible>;

export const Tool = ({ className, ...props }: ToolProps) => (
    <Collapsible
        className={cn(
            "group not-prose mb-4 w-full rounded-md border",
            className,
        )}
        {...props}
    />
);

export type ToolPart = ToolUIPart | DynamicToolUIPart;

export type ToolHeaderProps = {
    title?: string;
    className?: string;
} & (
    | { type: ToolUIPart["type"]; state: ToolUIPart["state"]; toolName?: never }
    | {
          type: DynamicToolUIPart["type"];
          state: DynamicToolUIPart["state"];
          toolName: string;
      }
);

interface ToolStatusPresentation {
    icon: LucideIcon;
    iconClassName?: string;
    label: string;
    variant: "destructive" | "secondary" | "success" | "warning";
}

const statusPresentation: Record<ToolPart["state"], ToolStatusPresentation> = {
    "approval-requested": {
        icon: ClockIcon,
        label: "Awaiting Approval",
        variant: "warning",
    },
    "approval-responded": {
        icon: CheckCircleIcon,
        label: "Responded",
        variant: "secondary",
    },
    "input-available": {
        icon: ClockIcon,
        iconClassName: "animate-pulse",
        label: "Running",
        variant: "secondary",
    },
    "input-streaming": {
        icon: CircleIcon,
        label: "Pending",
        variant: "secondary",
    },
    "output-available": {
        icon: CheckCircleIcon,
        label: "Completed",
        variant: "success",
    },
    "output-denied": {
        icon: XCircleIcon,
        label: "Denied",
        variant: "warning",
    },
    "output-error": {
        icon: XCircleIcon,
        label: "Error",
        variant: "destructive",
    },
};

export const getStatusBadge = (status: ToolPart["state"]): JSX.Element => {
    const {
        icon: Icon,
        iconClassName,
        label,
        variant,
    } = statusPresentation[status];
    return (
        <Badge
            className="rounded-full"
            variant={variant}
        >
            <Icon
                className={iconClassName}
                data-icon="inline-start"
            />
            {label}
        </Badge>
    );
};

export const ToolHeader = ({
    className,
    title,
    type,
    state,
    toolName,
    ...props
}: ToolHeaderProps) => {
    const derivedName =
        type === "dynamic-tool" ? toolName : type.split("-").slice(1).join("-");

    return (
        <CollapsibleTrigger
            className={cn(
                "flex w-full items-center justify-between gap-4 p-3",
                className,
            )}
            {...props}
        >
            <div className="flex items-center gap-2">
                <WrenchIcon className="text-muted-foreground size-4" />
                <span className="text-sm font-medium">
                    {title ?? derivedName}
                </span>
                {getStatusBadge(state)}
            </div>
            <ChevronDownIcon className="text-muted-foreground size-4 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
    );
};

export type ToolContentProps = ComponentProps<typeof CollapsibleContent>;

export const ToolContent = ({ className, ...props }: ToolContentProps) => (
    <CollapsibleContent
        className={cn(
            "data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2 text-popover-foreground data-[state=closed]:animate-out data-[state=open]:animate-in flex flex-col gap-4 p-4 outline-none",
            className,
        )}
        {...props}
    />
);

export type ToolInputProps = ComponentProps<"div"> & {
    input: ToolPart["input"];
};

export const ToolInput = ({ className, input, ...props }: ToolInputProps) => (
    <div
        className={cn("flex flex-col gap-2 overflow-hidden", className)}
        {...props}
    >
        <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Parameters
        </h4>
        <div className="bg-muted/50 rounded-md">
            <CodeBlock
                code={JSON.stringify(input, null, 2)}
                language="json"
            />
        </div>
    </div>
);

export type ToolOutputProps = ComponentProps<"div"> & {
    output: ToolPart["output"];
    errorText: ToolPart["errorText"];
};

export const ToolOutput = ({
    className,
    output,
    errorText,
    ...props
}: ToolOutputProps) => {
    if (!(output || errorText)) {
        return null;
    }

    let Output = <div>{output as ReactNode}</div>;

    if (typeof output === "object" && !isValidElement(output)) {
        Output = (
            <CodeBlock
                code={JSON.stringify(output, null, 2)}
                language="json"
            />
        );
    } else if (typeof output === "string") {
        Output = (
            <CodeBlock
                code={output}
                language="json"
            />
        );
    }

    return (
        <div
            className={cn("flex flex-col gap-2", className)}
            {...props}
        >
            <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {errorText ? "Error" : "Result"}
            </h4>
            <div
                className={cn(
                    "overflow-x-auto rounded-md text-xs [&_table]:w-full",
                    errorText
                        ? "bg-destructive/10 text-destructive"
                        : "bg-muted/50 text-foreground",
                )}
            >
                {errorText && <div>{errorText}</div>}
                {Output}
            </div>
        </div>
    );
};
