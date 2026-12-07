#!/usr/bin/env node
// Zet de SPARTA-basis neer in een (bij voorkeur lege) projectmap.
//
// Gebruik: node init-sparta.mjs <doelmap> <app-naam> [--ui-only]
//   <app-naam>  kebab-case, bijv. "nordicwonen" of "uren-portaal". Wordt gebruikt voor
//               mappen (sparta/ui/<app>), aliassen (@<app>-ui/*), Playwright-projecten
//               (<app>-ui) en klassenamen (PascalCase) / fixture-namen (camelCase).
//   --ui-only   Geen API-laag: geen API-fixture/factories, geen setup-api/<app>-api
//               projecten en geen API_BASE_URL.
//
// Het script overschrijft nooit iets. Bestaat een doelbestand al, dan stopt het zonder
// iets te schrijven. Alleen package.json wordt samengevoegd: ontbrekende scripts worden
// toegevoegd, bestaande scripts blijven ongemoeid.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const starterDir = path.resolve(here, "../assets/starter");

const args = process.argv.slice(2);
const uiOnly = args.includes("--ui-only");
const [targetArg, app] = args.filter(a => !a.startsWith("--"));

if (!targetArg || !app) {
	fail("Gebruik: node init-sparta.mjs <doelmap> <app-naam> [--ui-only]");
}
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(app)) {
	fail(`App-naam "${app}" moet kebab-case zijn (kleine letters, cijfers en '-'), bijv. "nordicwonen".`);
}

const target = path.resolve(targetArg);
const words = app.split("-");
const vars = {
	app,
	App: words.map(w => w[0].toUpperCase() + w.slice(1)).join(""),
	appCamel:
		words[0] +
		words
			.slice(1)
			.map(w => w[0].toUpperCase() + w.slice(1))
			.join(""),
};

// 1. Alle uitvoer eerst in het geheugen opbouwen.
const outputs = new Map();
for (const file of walk(starterDir)) {
	const rel = path.relative(starterDir, file);
	const destRel = fill(
		rel
			.split(path.sep)
			.map(seg => (seg.startsWith("dot-") ? "." + seg.slice(4) : seg))
			.join(path.sep)
			.replace(/\.tmpl$/, "")
	);
	const content = fill(applyApiBlocks(fs.readFileSync(file, "utf-8")));
	if (content.trim() === "") continue; // bestand bestaat alleen voor de API-laag
	outputs.set(destRel, content);
}
outputs.set("tsconfig.json", JSON.stringify(buildTsconfig(), null, "\t") + "\n");

// 2. Conflicten controleren voordat er iets geschreven wordt.
const conflicts = [...outputs.keys()].filter(rel => fs.existsSync(path.join(target, rel)));
if (conflicts.length > 0) {
	fail(
		"Deze bestanden bestaan al; er is niets geschreven:\n" +
			conflicts.map(c => `  - ${c}`).join("\n") +
			"\nVerwijder of hernoem ze, of neem de inhoud met de hand over uit assets/starter."
	);
}

// 3. Schrijven.
for (const [rel, content] of outputs) {
	const dest = path.join(target, rel);
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.writeFileSync(dest, content);
}

// Testmappen alvast aanmaken: Playwright (en "Record new" in VS Code) heeft een bestaande
// testDir nodig. Een .gitkeep mag in tests/, maar NIET onder sparta/ (sparta-files.spec.ts).
const testDirs = ["tests/end2end", "tests/setup", ...(uiOnly ? [] : ["tests/api"])];
for (const dir of testDirs) {
	fs.mkdirSync(path.join(target, dir), { recursive: true });
	const keep = path.join(target, dir, ".gitkeep");
	if (!fs.existsSync(keep)) fs.writeFileSync(keep, "");
}

const scriptReport = mergePackageJson();

console.log(`SPARTA-basis voor "${app}" neergezet in ${target}${uiOnly ? " (alleen UI)" : ""}.`);
console.log(`  ${outputs.size} bestanden geschreven, testmappen: ${testDirs.join(", ")}`);
console.log(`  package.json: ${scriptReport}`);
console.log(`
Volgende stappen:
  cd ${targetArg}
  npm install --save-dev @playwright/test @types/node typescript dotenv envalid ts-morph oxlint oxlint-tsgolint oxfmt
  npx playwright install chromium
  cp .env.example .env          # en echte waarden invullen
  npm run format                # zet tabellen/JSON in de projectstijl (hangt af van de app-naam)
  npm run compile && npm run lint && npm run test:framework

Verwacht: compile 0 fouten, lint alleen waarschuwingen over ongebruikte invokerFactory/
asserterFactory (verdwijnen bij de eerste registratie), test:framework helemaal groen.
Daarna: loginpagina + tests/setup/auth-ui-setup.ts bouwen (references/project-opzetten.md).`);

// ---------------------------------------------------------------------------------------

function walk(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const full = path.join(dir, entry.name);
		return entry.isDirectory() ? walk(full) : [full];
	});
}

function fill(text) {
	return text.replace(/\{\{(app|App|appCamel)\}\}/g, (_, key) => vars[key]);
}

// Regels tussen "// {{#api}}" en "// {{/api}}" (of met #) horen alleen bij de API-laag.
function applyApiBlocks(text) {
	const open = /^\s*(\/\/|#)\s*\{\{#api\}\}\s*$/;
	const close = /^\s*(\/\/|#)\s*\{\{\/api\}\}\s*$/;
	const result = [];
	let inApi = false;
	for (const line of text.split("\n")) {
		if (open.test(line)) {
			inApi = true;
			continue;
		}
		if (close.test(line)) {
			inApi = false;
			continue;
		}
		if (inApi && uiOnly) continue;
		result.push(line);
	}
	return result.join("\n");
}

function buildTsconfig() {
	const paths = {
		"@auth/*": ["./.auth/*"],
		"@configuration/*": ["./configuration/*"],
		"@fixtures/*": ["./sparta/fixtures/*"],
		[`@${app}-ui/*`]: [`./sparta/ui/${app}/*`],
		...(uiOnly ? {} : { [`@${app}-api/*`]: [`./sparta/api/${app}/*`] }),
		"@framework/*": ["./tests/framework-unit-tests/*"],
	};
	return {
		compilerOptions: {
			target: "ES2019",
			module: "commonjs",
			resolveJsonModule: true,
			noEmit: true,
			esModuleInterop: true,
			forceConsistentCasingInFileNames: true,
			strict: true,
			skipLibCheck: true,
			strictPropertyInitialization: false,
			paths,
		},
		include: [
			"./sparta/**/*.ts",
			"./tests/**/*.ts",
			"./.auth/**/*.ts",
			"./configuration/**/*.ts",
			"playwright.config.ts",
		],
	};
}

function mergePackageJson() {
	const file = path.join(target, "package.json");
	const scripts = {
		compile: "tsc --noEmit",
		format: "oxfmt",
		"format:check": "oxfmt --check",
		lint: "oxlint --type-aware",
		"lint:fix": "oxlint --type-aware --fix",
		report: "playwright show-report",
		test: uiOnly ? `playwright test --project=${app}-ui` : `playwright test --project=${app}-ui --project=${app}-api`,
		...(uiOnly ? {} : { "test:api": `playwright test --project=${app}-api` }),
		"test:framework": "playwright test --project=sparta-framework-tests",
		"test:headed": `playwright test --project=${app}-ui --headed`,
		"test:ui": `playwright test --project=${app}-ui`,
	};
	const pkg = fs.existsSync(file)
		? JSON.parse(fs.readFileSync(file, "utf-8"))
		: { name: `${app}-e2e-tests`, version: "1.0.0", private: true };
	pkg.scripts ??= {};
	const added = [];
	const kept = [];
	for (const [name, cmd] of Object.entries(scripts)) {
		if (pkg.scripts[name] === undefined || isNpmInitPlaceholder(name, pkg.scripts[name])) {
			pkg.scripts[name] = cmd;
			added.push(name);
		} else if (pkg.scripts[name] !== cmd) {
			kept.push(name);
		}
	}
	fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
	return (
		`${added.length} scripts toegevoegd` +
		(kept.length ? `; bestaande scripts NIET overschreven (controleer ze): ${kept.join(", ")}` : "")
	);
}

// `npm init -y` zet een "test"-script dat alleen een foutmelding geeft; dat mag vervangen worden.
function isNpmInitPlaceholder(name, cmd) {
	return name === "test" && /no test specified/.test(cmd);
}

function fail(message) {
	console.error(message);
	process.exit(1);
}
