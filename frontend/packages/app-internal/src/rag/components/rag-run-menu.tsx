import { Button } from "@va/shared/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@va/shared/components/ui/dropdown-menu";
import { ChevronDown, Copy, Play, RefreshCw } from "lucide-react";
import type { JSX } from "react";

interface RagRunMenuProps {
    disabled: boolean;
    onRun: (forceRebuild: boolean) => void;
    onSyncEvalKb: () => void;
}

export const RagRunMenu = ({
    disabled,
    onRun,
    onSyncEvalKb,
}: RagRunMenuProps): JSX.Element => (
    <DropdownMenu>
        <DropdownMenuTrigger
            render={
                <Button
                    disabled={disabled}
                    type="button"
                />
            }
        >
            <Play data-icon="inline-start" />
            Run
            <ChevronDown data-icon="inline-end" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
            <DropdownMenuGroup>
                <DropdownMenuItem
                    onClick={() => {
                        onRun(false);
                    }}
                    title="Apply new, changed, and deleted source documents."
                >
                    <Play />
                    Update KB
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={() => {
                        onRun(true);
                    }}
                    title="Rebuild all documents, chunks, and embeddings."
                >
                    <RefreshCw />
                    Rebuild KB
                </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
                <DropdownMenuItem onClick={onSyncEvalKb}>
                    <Copy />
                    Sync Eval KB
                </DropdownMenuItem>
            </DropdownMenuGroup>
        </DropdownMenuContent>
    </DropdownMenu>
);
