const arcConfig = require("@architect/eslint-config");

module.exports = [
    {
        files: ["**/*.mjs"],
        plugins: {
            "@architect/eslint-config": arcConfig
        },
        rules: {
            "indent": [
                "error",
                4
            ],
            "semi": [
                "error",
                "always"
            ],
            "brace-style": [
                "error",
                "1tbs"
            ],
            "no-extra-semi": "off"
        }
    }
];
