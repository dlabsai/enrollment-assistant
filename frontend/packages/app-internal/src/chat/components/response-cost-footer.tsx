import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@va/shared/components/ui/tooltip";
import { CircleDollarSign } from "lucide-react";
import type { JSX } from "react";

import { formatLocaleNumber, formatUsdCost } from "../../lib/number-format";
import type { Message } from "../types";

const formatTokenCount = (value: number | undefined): string =>
    value === undefined ? "-" : formatLocaleNumber(value);

const responseCostRows = (
    message: Message,
): { label: string; value: string }[] => [
    {
        label: "Uncached input",
        value: `${formatTokenCount(message.responseUsage?.uncachedInputTokens)} · ${formatUsdCost(message.responseCostBreakdown?.inputCost)}`,
    },
    {
        label: "Cached input",
        value: `${formatTokenCount(message.responseUsage?.cacheReadInputTokens)} · ${formatUsdCost(message.responseCostBreakdown?.cacheReadInputCost)}`,
    },
    {
        label: "Output",
        value: `${formatTokenCount(message.responseUsage?.outputTokens)} · ${formatUsdCost(message.responseCostBreakdown?.outputCost)}`,
    },
];

export const renderResponseCostFooter = (
    message: Message | undefined,
    canShowCost: boolean,
): JSX.Element | undefined => {
    if (
        !canShowCost ||
        message?.role !== "assistant" ||
        message.responseCost === undefined
    ) {
        return undefined;
    }

    const content = (
        <span className="inline-flex items-center gap-1">
            <CircleDollarSign className="size-3" />
            {formatUsdCost(message.responseCost)}
        </span>
    );

    return message.responseUsage === undefined &&
        message.responseCostBreakdown === undefined ? (
        content
    ) : (
        <TooltipProvider delay={0}>
            <Tooltip>
                <TooltipTrigger
                    render={
                        <span className="inline-flex cursor-help items-center">
                            {content}
                        </span>
                    }
                />
                <TooltipContent side="top">
                    <div className="flex flex-col gap-1 text-xs">
                        {responseCostRows(message).map((row) => (
                            <div key={row.label}>
                                {row.label}: {row.value}
                            </div>
                        ))}
                    </div>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
};
