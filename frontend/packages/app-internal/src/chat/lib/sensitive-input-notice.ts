import type { SensitiveInputReview } from "./store";

interface SensitiveInputCategoryDisplay {
    singular: string;
    plural: string;
    placeholder: string;
}

const CATEGORY_DISPLAY: Record<string, SensitiveInputCategoryDisplay> = {
    student_id: {
        singular: "student ID",
        plural: "student IDs",
        placeholder: "[REDACTED_STUDENT_ID]",
    },
    ssn: {
        singular: "Social Security number",
        plural: "Social Security numbers",
        placeholder: "[REDACTED_SSN]",
    },
    itin: {
        singular: "ITIN",
        plural: "ITINs",
        placeholder: "[REDACTED_ITIN]",
    },
    payment_card: {
        singular: "payment card number",
        plural: "payment card numbers",
        placeholder: "[REDACTED_PAYMENT_CARD]",
    },
    bank_routing_number: {
        singular: "bank routing number",
        plural: "bank routing numbers",
        placeholder: "[REDACTED_BANK_ROUTING_NUMBER]",
    },
    date_of_birth: {
        singular: "date of birth",
        plural: "dates of birth",
        placeholder: "[REDACTED_DATE_OF_BIRTH]",
    },
};

interface SensitiveInputNoticeContent {
    title: string;
    replacementSubject: string;
    placeholders: string[];
}

const capitalizeFirst = (value: string): string =>
    `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

export const describeSensitiveInputNotice = (
    review: SensitiveInputReview,
): SensitiveInputNoticeContent => {
    const categoryDisplays = review.detectedCategories
        .map((category) => CATEGORY_DISPLAY[category])
        .filter(
            (display): display is SensitiveInputCategoryDisplay =>
                display !== undefined,
        );
    const allCategoriesKnown =
        categoryDisplays.length === review.detectedCategories.length;
    const hasOneKnownCategory =
        allCategoriesKnown && categoryDisplays.length === 1;
    if (hasOneKnownCategory) {
        const [display] = categoryDisplays;
        return {
            title:
                review.redactionCount === 1
                    ? `${capitalizeFirst(display.singular)} removed`
                    : `${review.redactionCount} ${display.plural} removed`,
            replacementSubject:
                review.redactionCount === 1
                    ? `the ${display.singular}`
                    : `the ${display.plural}`,
            placeholders: [display.placeholder],
        };
    }

    return {
        title:
            review.redactionCount === 1
                ? "Sensitive information removed"
                : `${review.redactionCount} sensitive values removed`,
        replacementSubject: "sensitive values",
        placeholders: allCategoriesKnown
            ? categoryDisplays.map((display) => display.placeholder)
            : [],
    };
};
