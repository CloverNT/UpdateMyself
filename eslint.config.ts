import antfu from "@antfu/eslint-config";

// The README payload example is a single JavaScript fragment; markdown code blocks do not
// need to be parsed as TypeScript.
const markdownCodeBlocks: Record<string, "off"> = {
    "markdown/code-blocks": "off",
};

export default antfu(
    {
        formatters: {
            markdown: "prettier",
        },

        stylistic: {
            indent: 4,
            quotes: "double",
            semi: true,
            braceStyle: "stroustrup",
        },

        markdown: {
            overrides: markdownCodeBlocks,
        },

        typescript: {
            tsconfigPath: "tsconfig.json",
        },

        ignores: [
            "dist/",
            "node_modules/",
            "pnpm-lock.yaml",
        ],
    },

    {
        files: ["test/**/*.ts"],
        rules: {
            // Tests use node:test directly, so no test-runner dependency is needed.
            "test/no-import-node-test": "off",
            // node:test registers cases through the returned promise; awaiting is not required.
            "ts/no-floating-promises": "off",
        },
    },
);
