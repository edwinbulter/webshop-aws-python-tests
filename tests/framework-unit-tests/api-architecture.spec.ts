import path from "node:path";

import { expect, test } from "@playwright/test";
import { Project, SourceFile } from "ts-morph";

const rootDir = path.resolve(__dirname, "../../");
const project = new Project({
	tsConfigFilePath: path.resolve(rootDir, "tsconfig.json"),
});

enum SpartaApiFileGroup {
	Asserters = "Asserters",
	Invokers = "Invokers",
	Models = "Models",
	Services = "Services",
	TestData = "Test data",
}

const allowedDependencies = [
	{ from: SpartaApiFileGroup.Services, to: [SpartaApiFileGroup.Models] },
	{ from: SpartaApiFileGroup.Invokers, to: [SpartaApiFileGroup.Services, SpartaApiFileGroup.Models] },
	{ from: SpartaApiFileGroup.Asserters, to: [SpartaApiFileGroup.Models] },
	{ from: SpartaApiFileGroup.Models, to: [] },
	{ from: SpartaApiFileGroup.TestData, to: [SpartaApiFileGroup.Models] },
];

test.describe("Allowed API dependencies", () => {
	for (const dep of allowedDependencies) {
		const label = dep.to.length > 0 ? dep.to.join(", ") : "no framework files";
		test(`${dep.from} should only depend on ${label}`, () => {
			const groups = getSpartaApiSourceFiles();
			const fromFiles = groups.find(g => g.group === dep.from)?.files ?? [];
			const allFrameworkFiles = groups.flatMap(g => g.files);
			const allowedFiles = groups.filter(g => dep.to.includes(g.group)).flatMap(g => g.files);
			const failures: string[] = [];

			for (const file of fromFiles) {
				for (const importedFile of getImportedFiles(file)) {
					if (allFrameworkFiles.includes(importedFile) && !allowedFiles.includes(importedFile)) {
						failures.push(`${relative(file)} imports unallowed framework file: ${relative(importedFile)}`);
					}
				}
			}

			expect(failures).toEqual([]);
		});
	}
});

test("UI layer and API layer must not import each other", () => {
	const failures: string[] = [];
	for (const file of project.getSourceFiles(["sparta/ui/**/*.ts", "sparta/api/**/*.ts"])) {
		const ownLayer = relative(file).startsWith("sparta/ui/") ? "sparta/ui/" : "sparta/api/";
		const otherLayer = ownLayer === "sparta/ui/" ? "sparta/api/" : "sparta/ui/";
		for (const importedFile of getImportedFiles(file)) {
			if (relative(importedFile).startsWith(otherLayer)) {
				failures.push(`${relative(file)} imports ${relative(importedFile)}`);
			}
		}
	}
	expect(failures).toEqual([]);
});

function getSpartaApiSourceFiles() {
	return [
		{ group: SpartaApiFileGroup.Services, files: project.getSourceFiles("sparta/api/**/services/*-service.ts") },
		{ group: SpartaApiFileGroup.Invokers, files: project.getSourceFiles("sparta/api/**/invokers/*-invoker.ts") },
		{ group: SpartaApiFileGroup.Asserters, files: project.getSourceFiles("sparta/api/**/asserters/*-asserter.ts") },
		{ group: SpartaApiFileGroup.Models, files: project.getSourceFiles("sparta/api/**/models/*.ts") },
		{ group: SpartaApiFileGroup.TestData, files: project.getSourceFiles("sparta/api/**/test-data/*.ts") },
	];
}

function getImportedFiles(file: SourceFile): SourceFile[] {
	return file
		.getImportDeclarations()
		.map(imp => imp.getModuleSpecifierSourceFile())
		.filter((f): f is SourceFile => f !== undefined);
}

function relative(file: SourceFile): string {
	return path.relative(rootDir, file.getFilePath()).replace(/\\/g, "/");
}
