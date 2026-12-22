import { Badge } from "@va/shared/components/ui/badge";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@va/shared/components/ui/collapsible";
import { cn } from "@va/shared/lib/utils";
import { ChevronDown } from "lucide-react";
import { type JSX, useId } from "react";

import { formatUpdateDate } from "../lib/presentation";
import type { UpdateEntry, UpdateMedia } from "../types";
import { UpdateTypeChip } from "./update-type-chip";

interface UpdateRowProps {
    update: UpdateEntry;
    isNew: boolean;
    open: boolean;
    onToggle: () => void;
}

const SectionHeading = ({ children }: { children: string }): JSX.Element => (
    <h3 className="text-muted-foreground mb-2.5 text-xs font-semibold tracking-[0.08em] uppercase">
        {children}
    </h3>
);

const UpdateMediaView = ({ media }: { media: UpdateMedia }): JSX.Element =>
    media.kind === "video" ? (
        <video
            aria-label={media.alt}
            className="w-full rounded-lg"
            controls
            src={media.url}
        />
    ) : (
        <img
            alt={media.alt}
            className="w-full rounded-lg"
            src={media.url}
        />
    );

export const UpdateRow = ({
    update,
    isNew,
    open,
    onToggle,
}: UpdateRowProps): JSX.Element => {
    const titleId = useId();
    const {
        goal,
        how_it_works: howItWorks,
        location,
        published_at: publishedAt,
        summary,
        title,
        type,
    } = update;
    return (
        <li className="border-b last:border-b-0">
            <Collapsible
                className={cn(open && "bg-muted/40")}
                onOpenChange={onToggle}
                open={open}
            >
                <CollapsibleTrigger className="group/row focus-visible:ring-ring/50 flex min-h-22 w-full items-center gap-6 px-6 py-5 text-left outline-none focus-visible:ring-3 focus-visible:ring-inset">
                    <span className="flex w-28 shrink-0 flex-col items-start gap-1.5">
                        <span className="text-muted-foreground font-mono text-[13px]">
                            {formatUpdateDate(publishedAt)}
                        </span>
                        {isNew && (
                            <Badge
                                aria-hidden="true"
                                className="h-auto px-2 py-0.5 text-[11px] font-semibold tracking-[0.04em]"
                            >
                                NEW
                            </Badge>
                        )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span
                                className="text-[17px] font-semibold"
                                id={titleId}
                            >
                                {title}
                            </span>
                            <UpdateTypeChip type={type} />
                            {isNew && <span className="sr-only">, new</span>}
                        </span>
                        <span className="text-muted-foreground text-[15px] leading-[1.45]">
                            {summary}
                        </span>
                    </span>
                    <ChevronDown
                        aria-hidden="true"
                        className="text-muted-foreground size-5 shrink-0 transition-transform duration-150 group-data-[panel-open]/row:rotate-180"
                    />
                </CollapsibleTrigger>
                <CollapsibleContent
                    aria-labelledby={titleId}
                    className="px-6 pt-1 pb-8 md:pl-40"
                    role="region"
                >
                    <div className="flex max-w-[880px] flex-col gap-7">
                        <section>
                            <SectionHeading>Goal</SectionHeading>
                            <p className="text-[15px]">{goal}</p>
                        </section>
                        <section>
                            <SectionHeading>How it works</SectionHeading>
                            <ol className="grid list-decimal gap-1.5 pl-5 text-[15px]">
                                {howItWorks.steps.map((step) => (
                                    <li key={step}>{step}</li>
                                ))}
                            </ol>
                            <h4 className="text-muted-foreground mt-4 mb-2 text-[13px] font-semibold">
                                Examples
                            </h4>
                            <ul className="text-muted-foreground grid list-disc gap-1 pl-5 text-sm">
                                {howItWorks.examples.map((example) => (
                                    <li key={example}>{example}</li>
                                ))}
                            </ul>
                            {howItWorks.media !== null && (
                                <div className="mt-4">
                                    <UpdateMediaView media={howItWorks.media} />
                                </div>
                            )}
                        </section>
                        <section>
                            <SectionHeading>Where to find it</SectionHeading>
                            <p className="text-[15px] font-medium">
                                {location}
                            </p>
                        </section>
                    </div>
                </CollapsibleContent>
            </Collapsible>
        </li>
    );
};
