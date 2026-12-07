import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { getAllFilesInTestFolder, getAllFunctionalTestFiles, getAllTestTypescriptFiles, testDir } from "./get-files";

for (const npm of ["@playwright/test"]) {
	test.describe(`test files should not use ${npm}, but SPARTA architecture`, () => {
		const testFiles = getAllFunctionalTestFiles();
		for (const testFile of testFiles) {
			test(path.relative(testDir, testFile), () => {
				const content = fs.readFileSync(testFile, "utf-8");
				expect(content).not.toMatch(new RegExp(`from\\s+["']${npm}["']`));
			});
		}
	});
}

test("test.ts files should not be present", () => {
	const files = getAllFilesInTestFolder();
	const fileNames = files.map(file => path.basename(file));
	const testFiles = fileNames.filter(file => file.endsWith(".test.ts")).map(file => path.relative(testDir, file));
	expect(testFiles).toEqual([]);
});

test("All filenames must be kebab-case", () => {
	const violations: string[] = [];

	const allFiles = getAllTestTypescriptFiles();

	for (const filePath of allFiles) {
		const fileName = path.basename(filePath);
		const kebabCasePattern = /^[a-z0-9]+(-[a-z0-9]+)*\.((setup|spec)\.ts|[a-z0-9]+)$/;
		if (!kebabCasePattern.test(fileName)) {
			violations.push(path.relative(testDir, filePath));
		}
	}

	expect(violations).toEqual([]);
});
