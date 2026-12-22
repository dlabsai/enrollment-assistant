import { Badge } from "@va/shared/components/ui/badge";
import type { JSX } from "react";

import type { UpdateType } from "../types";

const UPDATE_TYPE_LABELS: Record<UpdateType, string> = {
    new_feature: "New feature",
    improvement: "Improvement",
    bug_fix: "Bug fix",
    maintenance: "Maintenance",
};

export const UpdateTypeChip = ({ type }: { type: UpdateType }): JSX.Element => (
    <Badge variant="secondary">{UPDATE_TYPE_LABELS[type]}</Badge>
);
