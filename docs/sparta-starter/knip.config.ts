import type { KnipConfig } from "knip";

const config: KnipConfig = {
	playwright: {
		config: ["playwright.config.ts"],
		entry: ["**/*@(setup|spec).ts"],
	},
};

export default config;
