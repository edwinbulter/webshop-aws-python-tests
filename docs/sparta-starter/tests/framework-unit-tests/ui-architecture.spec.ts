import path from "node:path";

import { expect, test } from "@playwright/test";
import { Project } from "ts-morph";

const project = new Project({
	tsConfigFilePath: path.resolve(__dirname, "../../tsconfig.json"),
});

enum SpartaUiFileGroup {
	Asserters = "Asserters",
	DomHandlers = "Dom Handlers",
	Invokers = "Invokers",
}

const allowedDependencies = [
	{
		from: SpartaUiFileGroup.Asserters,
		to: [SpartaUiFileGroup.DomHandlers],
	},
	{
		from: SpartaUiFileGroup.DomHandlers,
		to: [],
	},
	{
		from: SpartaUiFileGroup.Invokers,
		to: [SpartaUiFileGroup.DomHandlers],
	},
];

test.describe("Allowed dependencies", () => {
	test("All file groups must have allowed dependencies defined", () => {
		const allGroups = getSpartaUiSourceFiles().map(g => g.group);
		const groupsWithRules = allowedDependencies.map(d => d.from);
		const missing = allGroups.filter(g => !groupsWithRules.includes(g));
		expect(missing).toEqual([]);
	});

	for (const dep of allowedDependencies) {
		const label = dep.to.length > 0 ? dep.to.join(", ") : "no framework files";
		test(`${dep.from} should only depend on ${label}`, () => {
			const spartaUiFiles = getSpartaUiSourceFiles();
			const fromFileGroup = spartaUiFiles.find(x => x.group === dep.from);
			if (!fromFileGroup) throw new Error(`No ${dep.from} found`);

			const allFrameworkFiles = spartaUiFiles.flatMap(g => g.files);
			const allowedFiles = spartaUiFiles.filter(g => dep.to.includes(g.group)).flatMap(g => g.files);
			const failures: string[] = [];

			for (const spartaFile of fromFileGroup.files) {
				for (const imp of spartaFile.getImportDeclarations()) {
					const importedFile = imp.getModuleSpecifierSourceFile();
					if (
						importedFile &&
						allFrameworkFiles.some(sf => sf.getFilePath() === importedFile.getFilePath()) &&
						!allowedFiles.some(sf => sf.getFilePath() === importedFile.getFilePath())
					) {
						const rootDir = path.resolve(__dirname, "../../");
						const fileRelPath = path.relative(rootDir, spartaFile.getFilePath());
						const importedRelPath = path.relative(rootDir, importedFile.getFilePath());
						failures.push(`${fileRelPath} imports unallowed framework file: ${importedRelPath}`);
					}
				}
			}

			expect(failures).toEqual([]);
		});
	}
});

enum SpartaUiApp {
	Urenportaal = "urenportaal",
}

test.describe("No unallowed cross-UI-app dependencies", () => {
	for (const app of Object.values(SpartaUiApp)) {
		test(`UI app '${app}' should not depend on other UI apps`, () => {
			const spartaUiFiles = getSpartaUiSourceFiles();
			const failures: string[] = [];

			const appFiles = spartaUiFiles.flatMap(g => g.files).filter(f => f.getFilePath().includes(`/ui/${app}/`));

			const otherAppFiles = spartaUiFiles.flatMap(g => g.files).filter(f => !f.getFilePath().includes(`/ui/${app}/`));

			for (const appFile of appFiles) {
				for (const imp of appFile.getImportDeclarations()) {
					const importedFile = imp.getModuleSpecifierSourceFile();
					if (importedFile && otherAppFiles.some(sf => sf.getFilePath() === importedFile.getFilePath())) {
						const rootDir = path.resolve(__dirname, "../../");
						const appRelPath = path.relative(rootDir, appFile.getFilePath());
						const importedRelPath = path.relative(rootDir, importedFile.getFilePath());
						failures.push(`${appRelPath} imports other UI app file: ${importedRelPath}`);
					}
				}
			}

			expect(failures).toEqual([]);
		});
	}
});

function getSpartaUiSourceFiles() {
	return [
		{
			group: SpartaUiFileGroup.Asserters,
			files: project.getSourceFiles("sparta/ui/**/asserters/*-asserter.ts"),
		},
		{
			group: SpartaUiFileGroup.DomHandlers,
			files: project.getSourceFiles("sparta/ui/**/dom-handlers/*-dom-handler.ts"),
		},
		{
			group: SpartaUiFileGroup.Invokers,
			files: project.getSourceFiles("sparta/ui/**/invokers/*-invoker.ts"),
		},
	];
}
