import type {
    ColumnVisibilityState,
    OnChangeFn,
    RowData,
} from "@tanstack/react-table";
import { Button } from "@va/shared/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuTrigger,
} from "@va/shared/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import type { JSX } from "react";

import type { DataTableColumnDef } from "./data-table";

interface DataTableColumnVisibilityProps<TData extends RowData> {
    columns: DataTableColumnDef<TData>[];
    columnVisibility: ColumnVisibilityState;
    onColumnVisibilityChange: OnChangeFn<ColumnVisibilityState>;
}

export const DataTableColumnVisibility = <TData extends RowData>({
    columns,
    columnVisibility,
    onColumnVisibilityChange,
}: DataTableColumnVisibilityProps<TData>): JSX.Element => (
    <DropdownMenu>
        <DropdownMenuTrigger
            render={
                <Button variant="outline">
                    Columns
                    <ChevronDown data-icon="inline-end" />
                </Button>
            }
        />
        <DropdownMenuContent
            align="end"
            className="w-48"
        >
            <DropdownMenuGroup>
                {columns.map((column) => {
                    const { enableHiding, header, id } = column;
                    if (
                        id === undefined ||
                        enableHiding === false ||
                        typeof header !== "string"
                    ) {
                        return null;
                    }

                    return (
                        <DropdownMenuCheckboxItem
                            checked={columnVisibility[id] ?? true}
                            key={id}
                            onCheckedChange={(checked) => {
                                onColumnVisibilityChange((current) => ({
                                    ...current,
                                    [id]: checked,
                                }));
                            }}
                        >
                            {header}
                        </DropdownMenuCheckboxItem>
                    );
                })}
            </DropdownMenuGroup>
        </DropdownMenuContent>
    </DropdownMenu>
);
