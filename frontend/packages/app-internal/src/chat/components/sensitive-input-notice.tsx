import {
    Alert,
    AlertAction,
    AlertDescription,
    AlertTitle,
} from "@va/shared/components/ui/alert";
import { Button } from "@va/shared/components/ui/button";
import { ChevronDown, ShieldAlert, X } from "lucide-react";
import { Fragment, type JSX, useId, useState } from "react";

import { describeSensitiveInputNotice } from "../lib/sensitive-input-notice";
import type { SensitiveInputReview } from "../lib/store";

interface SensitiveInputNoticeProps {
    review: SensitiveInputReview;
    onDismiss: () => void;
}

const describeSendIntent = (review: SensitiveInputReview): string => {
    if (review.options.isRegeneration === true) {
        return "Review the text below, then press Send to regenerate the response.";
    }
    if (
        review.options.trimToMessageId !== undefined &&
        review.options.trimToMessageId !== null
    ) {
        return "Review the text below, then press Send to save your edit.";
    }
    return "Review the text below, then press Send again.";
};

export const SensitiveInputNotice = ({
    review,
    onDismiss,
}: SensitiveInputNoticeProps): JSX.Element => {
    const [policyOpen, setPolicyOpen] = useState(false);
    const policyId = useId();
    const { message } = review;
    const notice = describeSensitiveInputNotice(review);

    return (
        <Alert
            className="mb-2"
            data-testid="sensitive-input-notice"
            variant="warning"
        >
            <ShieldAlert />
            <AlertTitle>{notice.title} — your message was not sent</AlertTitle>
            <AlertDescription>
                <p>
                    We replaced {notice.replacementSubject} with{" "}
                    {notice.placeholders.length === 0 ? (
                        "redaction placeholders"
                    ) : (
                        <>
                            {notice.placeholders.map((placeholder, index) => (
                                <Fragment key={placeholder}>
                                    {index > 0 && " and "}
                                    <code className="bg-warning/15 rounded px-1 font-mono text-xs">
                                        {placeholder}
                                    </code>
                                </Fragment>
                            ))}
                        </>
                    )}
                    . {describeSendIntent(review)}
                </p>
                <Button
                    aria-controls={policyId}
                    aria-expanded={policyOpen}
                    className="hover:bg-warning/10 -ml-2 text-current"
                    onClick={() => {
                        setPolicyOpen((open) => !open);
                    }}
                    size="xs"
                    type="button"
                    variant="ghost"
                >
                    Why was this blocked?
                    <ChevronDown
                        className={policyOpen ? "rotate-180" : undefined}
                        data-icon="inline-end"
                    />
                </Button>
                {policyOpen && (
                    <div
                        className="mt-1 flex flex-col gap-2"
                        id={policyId}
                    >
                        {message.split("\n").map((paragraph) => (
                            <p key={paragraph}>{paragraph}</p>
                        ))}
                    </div>
                )}
            </AlertDescription>
            <AlertAction>
                <Button
                    aria-label="Dismiss sensitive information notice"
                    className="hover:bg-warning/10 text-current"
                    onClick={onDismiss}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                >
                    <X />
                </Button>
            </AlertAction>
        </Alert>
    );
};
