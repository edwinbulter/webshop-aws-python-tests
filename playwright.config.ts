import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 2 : undefined,
	reporter: [["line"], ["junit", { outputFile: "junit.xml" }], ["html", { outputFolder: "playwright-report" }]],
	use: {
		video: "retain-on-failure",
		trace: "retain-on-failure",
		locale: "nl-NL",
	},
	projects: [
		{
			name: "setup-ui",
			use: { ...devices["Desktop Chrome"] },
			testDir: "./tests/setup",
			testMatch: /auth-ui-setup.ts$/,
		},
		{
			name: "setup-api",
			testDir: "./tests/setup",
			testMatch: /auth-api-setup.ts$/,
		},
		{
			name: "nordicwonen-ui",
			use: { ...devices["Desktop Chrome"] },
			dependencies: ["setup-ui"],
			testDir: "./tests/end2end",
		},
		{
			name: "nordicwonen-api",
			dependencies: ["setup-api"],
			testDir: "./tests/api",
		},
		{
			name: "sparta-framework-tests",
			testDir: "./tests/framework-unit-tests",
		},
	],
});
