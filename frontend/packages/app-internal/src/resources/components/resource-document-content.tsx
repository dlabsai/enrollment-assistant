import { Streamdown } from "@va/shared/components/streamdown";
import { Badge } from "@va/shared/components/ui/badge";
import { Button } from "@va/shared/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@va/shared/components/ui/collapsible";
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@va/shared/components/ui/resizable";
import { Switch } from "@va/shared/components/ui/switch";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@va/shared/components/ui/toggle-group";
import { ChevronDown } from "lucide-react";
import type { JSX } from "react";

import { formatNumber, type MarkdownViewMode } from "../lib/resource-utils";
import type { RagDocumentDetailData } from "../types";

interface DocumentMarkdownProps {
    content: string;
    diagnostic: boolean;
    markdownViewMode: MarkdownViewMode;
    onApproveLargeDocumentRender: () => void;
    shouldGuardRender: boolean;
}

export const DocumentMarkdown = ({
    content,
    diagnostic,
    markdownViewMode,
    onApproveLargeDocumentRender,
    shouldGuardRender,
}: DocumentMarkdownProps): JSX.Element => {
    if (shouldGuardRender) {
        return (
            <div className="flex flex-col gap-4">
                <div className="bg-muted/40 rounded-md border px-4 py-3 text-sm">
                    <div className="font-medium">Large document</div>
                    <p className="text-muted-foreground mt-1">
                        Formatting this preview may take a moment.
                    </p>
                    <Button
                        className="mt-3"
                        onClick={onApproveLargeDocumentRender}
                        size="sm"
                        type="button"
                    >
                        Show formatted preview
                    </Button>
                </div>
                <pre className="text-foreground text-xs leading-relaxed break-words whitespace-pre-wrap">
                    {content}
                </pre>
            </div>
        );
    }

    if (diagnostic && markdownViewMode === "source") {
        return (
            <pre className="text-foreground text-xs leading-relaxed break-words whitespace-pre-wrap">
                {content}
            </pre>
        );
    }

    return (
        <Streamdown className="max-w-none break-words">{content}</Streamdown>
    );
};

interface DiagnosticDocumentContentProps {
    detail: RagDocumentDetailData;
    expandAllChunks: boolean;
    expandedChunkIds: Set<string>;
    markdownViewMode: MarkdownViewMode;
    onAllChunksExpandedChange: (checked: boolean) => void;
    onApproveLargeDocumentRender: () => void;
    onChunkOpenChange: (chunkId: string, open: boolean) => void;
    onShowChunksPaneChange: (show: boolean) => void;
    onViewModeChange: (mode: MarkdownViewMode) => void;
    shouldGuardRender: boolean;
    showChunksPane: boolean;
}

export const DiagnosticDocumentContent = ({
    detail,
    expandAllChunks,
    expandedChunkIds,
    markdownViewMode,
    onAllChunksExpandedChange,
    onApproveLargeDocumentRender,
    onChunkOpenChange,
    onShowChunksPaneChange,
    onViewModeChange,
    shouldGuardRender,
    showChunksPane,
}: DiagnosticDocumentContentProps): JSX.Element => (
    <ResizablePanelGroup
        className="min-h-0 flex-1"
        id="resource-document-detail"
        orientation="vertical"
    >
        <ResizablePanel
            className="min-h-0"
            defaultSize={showChunksPane ? "55%" : "100%"}
            id="resource-document-content"
            maxSize={showChunksPane ? "80%" : "100%"}
            minSize={showChunksPane ? "25%" : "100%"}
        >
            <section className="flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-x-hidden">
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <ToggleGroup
                        onValueChange={(value) => {
                            const [nextValue] = value;
                            if (
                                nextValue === "rendered" ||
                                nextValue === "source"
                            ) {
                                onViewModeChange(nextValue);
                            }
                        }}
                        size="sm"
                        value={[markdownViewMode]}
                        variant="outline"
                    >
                        <ToggleGroupItem value="rendered">
                            Formatted
                        </ToggleGroupItem>
                        <ToggleGroupItem value="source">Plain</ToggleGroupItem>
                    </ToggleGroup>
                    <label className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground">Chunks</span>
                        <Switch
                            checked={showChunksPane}
                            onCheckedChange={onShowChunksPaneChange}
                        />
                    </label>
                </div>
                <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto rounded-md border p-4">
                    <DocumentMarkdown
                        content={detail.markdown_content}
                        diagnostic
                        markdownViewMode={markdownViewMode}
                        onApproveLargeDocumentRender={
                            onApproveLargeDocumentRender
                        }
                        shouldGuardRender={shouldGuardRender}
                    />
                </div>
            </section>
        </ResizablePanel>

        {showChunksPane && (
            <ResizableHandle
                className="mx-2 aria-[orientation=horizontal]:mx-0 aria-[orientation=horizontal]:my-2"
                withHandle
            />
        )}

        {showChunksPane && (
            <ResizablePanel
                className="min-h-0"
                id="resource-document-chunks"
                minSize="20%"
            >
                <section className="flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-x-hidden">
                    {detail.chunks.length > 0 && (
                        <div className="flex justify-end">
                            <label className="flex items-center gap-2 text-xs">
                                <span className="text-muted-foreground">
                                    Expand all
                                </span>
                                <Switch
                                    checked={expandAllChunks}
                                    onCheckedChange={onAllChunksExpandedChange}
                                />
                            </label>
                        </div>
                    )}
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto">
                        {detail.chunks.length === 0 ? (
                            <div className="text-muted-foreground text-sm">
                                No chunks available for this document.
                            </div>
                        ) : (
                            detail.chunks.map((chunk) => (
                                <Collapsible
                                    className="group rounded-md border"
                                    key={chunk.id}
                                    onOpenChange={(open) => {
                                        onChunkOpenChange(chunk.id, open);
                                    }}
                                    open={
                                        expandAllChunks ||
                                        expandedChunkIds.has(chunk.id)
                                    }
                                >
                                    <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-medium">
                                                Chunk #{chunk.sequence_number}
                                            </span>
                                            <Badge variant="outline">
                                                Tokens{" "}
                                                {formatNumber(
                                                    chunk.token_count,
                                                )}
                                            </Badge>
                                            <Badge variant="outline">
                                                Chars{" "}
                                                {formatNumber(
                                                    chunk.character_count,
                                                )}
                                            </Badge>
                                        </div>
                                        <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-[state=open]:rotate-180" />
                                    </CollapsibleTrigger>
                                    <CollapsibleContent className="border-t px-3 py-3">
                                        {markdownViewMode === "rendered" ? (
                                            <Streamdown className="max-w-none text-sm break-words">
                                                {chunk.content}
                                            </Streamdown>
                                        ) : (
                                            <pre className="text-foreground text-xs leading-relaxed break-words whitespace-pre-wrap">
                                                {chunk.content}
                                            </pre>
                                        )}
                                    </CollapsibleContent>
                                </Collapsible>
                            ))
                        )}
                    </div>
                </section>
            </ResizablePanel>
        )}
    </ResizablePanelGroup>
);
