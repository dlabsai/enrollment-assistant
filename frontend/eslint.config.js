import { fixupConfigRules } from "@eslint/compat";
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import { importX } from "eslint-plugin-import-x";
import react from "eslint-plugin-react";
import reactDom from "eslint-plugin-react-dom";
import reactHooks from "eslint-plugin-react-hooks";
import reactNamingConvention from "eslint-plugin-react-naming-convention";
import reactRefresh from "eslint-plugin-react-refresh";
import reactX from "eslint-plugin-react-x";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import eslintPluginUnicorn from "eslint-plugin-unicorn";
import globals from "globals";
import tseslint from "typescript-eslint";

const sourceFiles = [
    "packages/*/src/**/*.{ts,tsx}",
    "packages/*/vite.config.ts",
];
const testFiles = [
    "packages/app-internal/tests/**/*.{ts,tsx}",
    "packages/app-internal/vitest.config.ts",
];
const lintedFiles = [...sourceFiles, ...testFiles];

const sharedSettings = {
    react: {
        version: "detect",
    },
    "import-x/resolver": {
        typescript: {
            alwaysTryTypes: true,
            project: "./tsconfig.imports.json",
        },
    },
};

const prettierConfig = {
    ...eslintConfigPrettier,
    rules: {
        ...eslintConfigPrettier.rules,
        // These semantic safeguards are compatible with the current Prettier
        // configuration and remain part of the lint contract.
        curly: ["error", "all"],
        "no-unexpected-multiline": "error",
    },
};

const reactCompatConfigs = fixupConfigRules(react.configs.flat.all).map(
    (config) => ({
        ...config,
        files: sourceFiles,
    }),
);

const reactHooksCompatConfigs = fixupConfigRules(
    reactHooks.configs.flat["recommended-latest"],
).map((config) => ({
    ...config,
    files: lintedFiles,
}));

export default defineConfig([
    globalIgnores([
        "packages/shared/src/components/ui",
        "packages/shared/src/components/ai-elements",
        "packages/app-internal/src/components/ui",
    ]),
    ...reactCompatConfigs,
    ...reactHooksCompatConfigs,
    {
        files: sourceFiles,
        extends: [
            js.configs.all,
            tseslint.configs.all,
            reactX.configs["strict-type-checked"],
            reactDom.configs.strict,
            reactRefresh.configs.vite,
            reactNamingConvention.configs.recommended,
            importX.configs["flat/recommended"],
            importX.configs["flat/react"],
            eslintPluginUnicorn.configs.recommended,
        ],
        languageOptions: {
            ecmaVersion: 2022,
            globals: globals.browser,
            parserOptions: {
                project: [
                    "./packages/app-public/tsconfig.node.json",
                    "./packages/app-public/tsconfig.app.json",
                    "./packages/app-internal/tsconfig.node.json",
                    "./packages/app-internal/tsconfig.app.json",
                    "./packages/shared/tsconfig.json",
                ],
                tsconfigRootDir: import.meta.dirname,
            },
        },
        settings: sharedSettings,
        plugins: {
            "simple-import-sort": simpleImportSort,
        },
        rules: {
            "@typescript-eslint/switch-exhaustiveness-check": "off",
            "react-naming-convention/context-name": "error",
            "react-naming-convention/id-name": "error",
            "react-naming-convention/ref-name": "error",
            // js.configs.all
            camelcase: "off",
            "capitalized-comments": "off",
            complexity: "off",
            "max-depth": "off",
            "max-lines": "off",
            "max-lines-per-function": "off",
            "max-params": "off",
            "max-statements": "off",
            "no-eq-null": "off", // `eqeqeq` already rejects loose null comparisons.
            "no-magic-numbers": "off",
            "no-shadow": "off",
            "no-ternary": "off",
            "no-undefined": "off",
            "no-underscore-dangle": "off",
            "no-void": "off",
            "no-warning-comments": "off",
            "one-var": "off",
            "sort-imports": "off",
            "sort-keys": "off",
            "sort-vars": "off", // Declaration dependencies outrank alphabetic ordering.
            // tseslint.configs.all
            "@typescript-eslint/consistent-type-imports": [
                "error",
                { fixStyle: "inline-type-imports" },
            ],
            "@typescript-eslint/max-params": "off",
            "@typescript-eslint/naming-convention": "off",
            // One blanket rule owns the non-null assertion policy.
            "@typescript-eslint/no-confusing-non-null-assertion": "off",
            "@typescript-eslint/no-extra-non-null-assertion": "off",
            "@typescript-eslint/no-magic-numbers": "off",
            "@typescript-eslint/no-non-null-asserted-nullish-coalescing": "off",
            "@typescript-eslint/no-non-null-asserted-optional-chain": "off",
            "@typescript-eslint/non-nullable-type-assertion-style": "off",
            "@typescript-eslint/no-shadow": "off",
            "@typescript-eslint/no-unnecessary-condition": "off",
            "@typescript-eslint/prefer-readonly-parameter-types": "off",
            // react.configs.flat.all,
            "react/forbid-component-props": "off",
            "react/function-component-definition": "off",
            "react/jsx-filename-extension": "off",
            "react/jsx-max-depth": "off",
            "react/jsx-no-bind": "off",
            "react/jsx-no-leaked-render": "off",
            "react/jsx-no-literals": "off",
            "react/jsx-props-no-spreading": "off",
            "react/no-multi-comp": "off",
            "react/no-unescaped-entities": "off",
            "react/prefer-read-only-props": "off",
            "react/react-in-jsx-scope": "off",
            "react/require-default-props": "off",
            // React DOM owns these mapped DOM checks at error severity.
            "react-dom/no-dangerously-set-innerhtml": "error",
            "react-dom/no-dangerously-set-innerhtml-with-children": "error",
            "react-dom/no-find-dom-node": "error",
            "react-dom/no-missing-button-type": "error",
            "react-dom/no-missing-iframe-sandbox": "error",
            "react-dom/no-render-return-value": "error",
            "react-dom/no-script-url": "error",
            "react-dom/no-unsafe-target-blank": "error",
            "react-dom/no-void-elements-with-children": "error",
            "react/button-has-type": "off",
            "react/iframe-missing-sandbox": "off",
            "react/jsx-no-script-url": "off",
            "react/jsx-no-target-blank": "off",
            "react/no-danger": "off",
            "react/no-danger-with-children": "off",
            "react/no-find-dom-node": "off",
            "react/no-render-return-value": "off",
            "react/void-dom-elements-no-children": "off",
            // React Hooks owns checks that overlap with React-X. React-X
            // retains its independent, non-overlapping coverage.
            "react-x/error-boundaries": "off",
            "react-x/exhaustive-deps": "off",
            "react-x/purity": "off",
            "react-x/rules-of-hooks": "off",
            "react-x/set-state-in-effect": "off",
            "react-x/set-state-in-render": "off",
            "react-x/static-components": "off",
            "react-x/unsupported-syntax": "off",
            "react-x/use-memo": "off",
            // importX.configs["flat/recommended"]
            // Core reports one diagnostic per duplicated source and remains
            // compatible with the inline type-import convention.
            "import-x/no-duplicates": "off",
            // simple-import-sort
            "simple-import-sort/imports": "error",
            "simple-import-sort/exports": "error",
            // eslintPluginUnicorn.configs.recommended,
            // Preserve non-deprecated checks from the previous `all` preset
            // that are not part of the current recommended preset.
            "unicorn/consistent-destructuring": "error",
            "unicorn/custom-error-definition": "error",
            "unicorn/no-unused-properties": "error",
            "unicorn/prefer-import-meta-properties": "error",
            "unicorn/require-post-message-target-origin": "error",
            "unicorn/string-content": "error",
            // Core and type-aware rules own these duplicate checks.
            "unicorn/consistent-class-member-order": "off",
            "unicorn/no-useless-concat": "off",
            "unicorn/operator-assignment": "off",
            "unicorn/require-array-sort-compare": "off",
            // Preserve established project conventions instead of accepting
            // major-version stylistic rewrites across the existing codebase.
            "unicorn/consistent-boolean-name": "off",
            "unicorn/consistent-conditional-object-spread": "off",
            "unicorn/name-replacements": "off",
            "unicorn/no-asterisk-prefix-in-documentation-comments": "off",
            "unicorn/no-break-in-nested-loop": "off",
            "unicorn/no-declarations-before-early-exit": "off",
            "unicorn/no-keyword-prefix": "off",
            "unicorn/no-negated-array-predicate": "off",
            "unicorn/no-negated-condition": "off",
            "unicorn/no-non-function-verb-prefix": "off",
            "unicorn/no-null": "off", // Allow null where library callback types use it.
            "unicorn/no-unnecessary-array-flat-map": "off",
            "unicorn/no-unreadable-for-of-expression": "off",
            "unicorn/no-useless-undefined": "off",
            "unicorn/prefer-await": "off",
            "unicorn/prefer-combined-guards": "off",
            "unicorn/prefer-continue": "off",
            "unicorn/prefer-default-parameters": "off",
            "unicorn/prefer-early-return": "off",
            "unicorn/prefer-global-number-constants": "off",
            "unicorn/prefer-global-this": "off",
            "unicorn/prefer-group-by": "off",
            "unicorn/prefer-includes-over-repeated-comparisons": "off",
            "unicorn/prefer-iterator-helpers": "off",
            "unicorn/prefer-iterator-to-array": "off",
            "unicorn/prefer-logical-operator-over-ternary": "off",
            "unicorn/prefer-minimal-ternary": "off",
            "unicorn/prefer-number-coercion": "off",
            "unicorn/prefer-set-methods": "off",
            "unicorn/prefer-short-escape-sequences": "off",
            "unicorn/prefer-simple-condition-first": "off",
            "unicorn/prefer-ternary": "off",
            "unicorn/prefer-then-catch": "off",
            "unicorn/single-line-block-comment-style": "off",
        },
    },
    {
        files: testFiles,
        extends: [
            js.configs.recommended,
            tseslint.configs.recommendedTypeChecked,
            importX.configs["flat/recommended"],
            importX.configs["flat/react"],
        ],
        languageOptions: {
            ecmaVersion: 2022,
            globals: {
                ...globals.browser,
                ...globals.node,
            },
            parserOptions: {
                project: ["./packages/app-internal/tsconfig.test.json"],
                tsconfigRootDir: import.meta.dirname,
            },
        },
        settings: sharedSettings,
        plugins: {
            "simple-import-sort": simpleImportSort,
        },
        rules: {
            "@typescript-eslint/consistent-type-imports": [
                "error",
                {
                    disallowTypeAnnotations: false,
                    fixStyle: "inline-type-imports",
                },
            ],
            "@typescript-eslint/no-non-null-assertion": "error",
            // Test harness callbacks and Promise-returning fakes may retain
            // async signatures when their fixture work completes synchronously.
            "@typescript-eslint/require-await": "off",
            "import-x/no-duplicates": "off",
            "no-duplicate-imports": "error",
            "simple-import-sort/imports": "error",
            "simple-import-sort/exports": "error",
        },
    },
    // Keep formatting ownership last so it can disable conflicting rules.
    prettierConfig,
]);
