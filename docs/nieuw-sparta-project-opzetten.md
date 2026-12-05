# 🏗 Een nieuw SPARTA-testproject opzetten

Deze handleiding beschrijft hoe je voor een **andere webapplicatie** een e2e-testproject opzet volgens de **SPARTA**-architectuur, in een nieuwe, lege projectmap. Je neemt de guard rails (architectuurtests, lint, typecheck) over uit deze repository, zodat het project vanaf de eerste dag dezelfde regels bewaakt. AI is daarvoor niet nodig: alles in de hoofdstukken 1 t/m 6 doe je met de hand. Hoofdstuk 7 beschrijft hoe Claude later kan meehelpen.

Als voorbeeld gebruiken we een **fictieve applicatie: "Urenportaal"**, een portaal waarin medewerkers hun gewerkte uren registreren. We bouwen twee soorten tests:

- een **UI-test**: uren invoeren via het scherm en ze terugzien in het weekoverzicht;
- een **API-test zonder UI**: uren registreren via de REST-API en ze terugvinden via een GET.

> **Let op:** Urenportaal bestaat niet. URL's, selectors (`[data-test="..."]`), endpoints en foutmeldingen in de voorbeelden zijn verzonnen om de werkwijze te laten zien. In je eigen project haal je ze altijd uit de echte applicatie. De code zelf is wel getest: met de bestanden uit dit document slagen `npm run compile`, `npm run lint` en `npm run test:framework`.

**Voor wie:** testautomatiseerders met basiskennis van TypeScript en Playwright.

**Meer achtergrond in deze repository:**

- [`tests-bouwen-met-sparta.md`](tests-bouwen-met-sparta.md): uitgebreide outside-in uitwerking op saucedemo
- [`FRAMEWORK.md`](../FRAMEWORK.md) en [`AGENTS.md`](../AGENTS.md): de architectuur
- [`SETUP.md`](SETUP.md): Node.js en VS Code installeren

---

## 🗺 Inhoud

1. [De opbouw van tests en framework](#1-de-opbouw-van-tests-en-framework)
2. [Het project opzetten in een lege map](#2-het-project-opzetten-in-een-lege-map)
3. [De guard rails overnemen en verbeteren](#3-de-guard-rails-overnemen-en-verbeteren)
4. [Het fundament: configuratie, fixtures en login](#4-het-fundament-configuratie-fixtures-en-login)
5. [Stap voor stap: een UI-test](#5-stap-voor-stap-een-ui-test)
6. [Stap voor stap: een API-test zonder UI](#6-stap-voor-stap-een-api-test-zonder-ui)
7. [Hoe Claude kan assisteren](#7-hoe-claude-kan-assisteren)
8. [Samenvattende checklist](#8-samenvattende-checklist)

---

## 1. De opbouw van tests en framework

### 1.1 Het idee

**SPARTA** (_Simply Powerful Automated Regression Test Architecture_) is geen library die je installeert, maar een **architectuur met conventies en guard rails** bovenop Playwright. Het doel: een test leest als bedrijfstaal, en alle technische details (selectors, HTTP-calls, `expect`) zitten in kleine klassen met één verantwoordelijkheid.

```typescript
// Zo leest een SPARTA-test: geen selectors, geen Playwright-API
await urenportaalUi.invoke.timeEntry.selectProject(Projects.CustomerPortal);
await urenportaalUi.invoke.timeEntry.save();
await urenportaalUi.assert.weekOverview.expectTimeEntry(Projects.CustomerPortal, TimeEntryData.Hours);
```

### 1.2 De rollen in de UI-laag

Elke pagina van de applicatie wordt gemodelleerd met maximaal vier soorten bestanden. Je maakt alleen aan wat je nodig hebt.

| Rol            | Map             | Verantwoordelijkheid                                       | Mag importeren     |
| -------------- | --------------- | ---------------------------------------------------------- | ------------------ |
| **DomHandler** | `dom-handlers/` | De `Locator`s van één pagina: de enige plek voor selectors | geen SPARTA-laag   |
| **Invoker**    | `invokers/`     | **Acties**: klikken, invullen, navigeren                   | alleen DomHandlers |
| **Asserter**   | `asserters/`    | **Verificaties** met `expect(...)`                         | alleen DomHandlers |
| **Enum**       | `enums/`        | Vaste testdata, zoals projectnamen en foutmeldingen        | niets, alleen data |

### 1.3 De rollen in de API-laag

Voor API-tests zonder browser gebruik je dezelfde principes. De **Service** is de API-tegenhanger van de DomHandler: alleen daar staan endpoint-paden en HTTP-calls.

| Rol           | Map          | Verantwoordelijkheid                                                     | Mag importeren     |
| ------------- | ------------ | ------------------------------------------------------------------------ | ------------------ |
| **Service**   | `services/`  | De rauwe HTTP-calls op één resource (`post`, `get`, `delete`) en het pad | alleen Models      |
| **Invoker**   | `invokers/`  | **Acties** in bedrijfstaal (`registerHours`), roept services aan         | Services, Models   |
| **Asserter**  | `asserters/` | **Verificaties** op een `APIResponse`: statuscode en body                | alleen Models      |
| **Model**     | `models/`    | TypeScript-types van request en response, geen logica                    | niets              |
| **Test data** | `test-data/` | Kant-en-klare request-objecten (enums kunnen geen objecten bevatten)     | Models (en enums)  |
| **Enum**      | `enums/`     | Vaste waarden, zoals projectcodes en foutmeldingen                       | niets, alleen data |

> In deze trainingsrepository bestaat nog geen API-laag; alleen de guard rails verwijzen er al naar (de map `api/` en het suffix `-service.ts` in `sparta-files.spec.ts`, en `authFileApi` in `test-user-provider.ts`). De API-laag in dit document is een uitwerking van die aanzet.

### 1.4 Hoe het in elkaar grijpt

```
 tests/end2end/*.spec.ts                tests/api/*.spec.ts
   │ uiTest(role)  → urenportaalUi        │ apiTest(role)  → urenportaalApi
   ▼                                      ▼
 sparta/fixtures/urenportaal-ui-fixture   sparta/fixtures/urenportaal-api-fixture
   │ DomHandler-, Invoker-, Asserter-       │ Service-, Invoker-, Asserter-
   │ factory (lazy ??=)                     │ factory (lazy ??=)
   ▼                                      ▼
 Invoker      Asserter                    Invoker       Asserter
   └────┬────────┘                          │              │
        ▼                                   ▼              ▼
   DomHandler (Locators)                  Service ──►   Model
        │                                 (HTTP)
        ▼
     Page (browser)                       APIRequestContext (geen browser)
```

De ontwerppatronen:

- **Facade**: een test kent maar één object, `urenportaalUi` of `urenportaalApi`, met `invoke.<pagina>` en `assert.<pagina>`.
- **Factory**: factories maken objecten pas aan als een test ze gebruikt (`this._x ??= new X(...)`) en geven de gedeelde DomHandler of Service door. Invoker en asserter van één pagina delen zo dezelfde DomHandler.
- **Command**: invokers bundelen acties onder een bedrijfsnaam.
- **Fixture-functie** `uiTest(role)` / `apiTest(role)`: kiest de testgebruiker en laadt diens opgeslagen login (browser-sessie of API-token), zodat de test al ingelogd start.

### 1.5 De guard rails

De regels zijn zo eenvoudig dat tests ze kunnen bewaken. Die tests staan in `tests/framework-unit-tests/` en draaien met `npm run test:framework`. Ze werken als vangrail voor jezelf, je collega's en later voor AI-tools.

| Guard rail                         | Bewaakt                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `ui-architecture.spec.ts`          | Imports tussen DomHandlers, Invokers en Asserters; geen imports tussen verschillende UI-apps |
| `api-architecture.spec.ts` (nieuw) | Imports tussen Services, Invokers, Asserters, Models en Test data; UI en API gescheiden      |
| `layer-content.spec.ts` (nieuw)    | Wat er _in_ een laag staat: geen selectors in invokers, geen `expect` in invokers, enz.      |
| `sparta-files.spec.ts`             | Kebab-case bestandsnamen, alleen `.ts`/`.json` in `sparta/`, de juiste suffixen              |
| `test-files.spec.ts`               | Specs importeren nooit `@playwright/test`, geen `*.test.ts`, kebab-case namen                |

Bestanden met _(nieuw)_ bestaan nog niet in de trainingsrepo; je maakt ze aan in hoofdstuk 3 ([3.4](#34-nieuw-api-architecturespects) en [3.5](#35-nieuw-layer-contentspects)).

Daarnaast vangen `npm run compile` (TypeScript), `npm run lint` (oxlint) en `npm run format:check` (oxfmt) typefouten en stijlafwijkingen.

---

## 2. Het project opzetten in een lege map

### 2.1 Installeren

```bash
mkdir urenportaal-e2e-tests && cd urenportaal-e2e-tests
git init
npm init -y
npm install --save-dev @playwright/test @types/node typescript dotenv envalid ts-morph oxlint oxlint-tsgolint oxfmt
npx playwright install chromium
```

| Package                     | Waarvoor                                                             |
| --------------------------- | -------------------------------------------------------------------- |
| `@playwright/test`          | Testrunner, browser-automatisering en `APIRequestContext` voor API's |
| `typescript`, `@types/node` | Typecheck (`npm run compile`)                                        |
| `dotenv`, `envalid`         | `.env` inlezen en valideren                                          |
| `ts-morph`                  | Imports analyseren in de architectuur-guard-rails                    |
| `oxlint`, `oxlint-tsgolint` | Linter (type-aware)                                                  |
| `oxfmt`                     | Formatter                                                            |

Optioneel: `knip` (ongebruikte code en exports opsporen) en `npm-check-updates`, zoals in deze repo.

### 2.2 De mapstructuur

```
urenportaal-e2e-tests/
├── .auth/
│   └── test-user-provider.ts           # Rollen en testgebruikers (ui/ en api/ worden gegenereerd)
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── configuration/
│   └── env-vars.ts                     # .env inlezen en valideren
├── sparta/
│   ├── fixtures/
│   │   ├── urenportaal-ui-fixture.ts         # uiTest(role)  → urenportaalUi
│   │   ├── urenportaal-dom-handler-factory.ts
│   │   ├── urenportaal-ui-invoker-factory.ts
│   │   ├── urenportaal-ui-asserter-factory.ts
│   │   ├── urenportaal-api-fixture.ts        # apiTest(role) → urenportaalApi
│   │   ├── urenportaal-service-factory.ts
│   │   ├── urenportaal-api-invoker-factory.ts
│   │   └── urenportaal-api-asserter-factory.ts
│   ├── ui/
│   │   └── urenportaal/
│   │       ├── dom-handlers/   *-dom-handler.ts
│   │       ├── invokers/       *-invoker.ts
│   │       ├── asserters/      *-asserter.ts
│   │       └── enums/          *.ts
│   └── api/
│       └── urenportaal/
│           ├── services/       *-service.ts
│           ├── invokers/       *-invoker.ts
│           ├── asserters/      *-asserter.ts
│           ├── models/         *.ts
│           ├── test-data/      *.ts
│           └── enums/          *.ts
├── tests/
│   ├── end2end/                        # UI-tests      (*.spec.ts)
│   ├── api/                            # API-tests     (*.spec.ts)
│   ├── setup/                          # auth-ui-setup.ts, auth-api-setup.ts
│   └── framework-unit-tests/           # De guard rails
├── .env.example
├── .gitignore
├── .oxfmtrc.json
├── .oxlintrc.json
├── package.json
├── playwright.config.ts
└── tsconfig.json
```

> **Valkuil:** zet geen `.gitkeep` in een lege map onder `sparta/`. `sparta-files.spec.ts` staat alleen `.ts`- en `.json`-bestanden toe en faalt dan. Maak een map pas aan als het eerste bestand erin komt.

Heeft de applicatie meerdere front-ends of API's, dan krijgt elk een eigen map onder `sparta/ui/<app>/` of `sparta/api/<app>/`, met een eigen alias, fixture en factories.

### 2.3 Welke bestanden neem je over uit deze repository?

| Bestand                                                                                                        | Actie                     | Toelichting                                                                                 |
| -------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| `.oxlintrc.json`, `.oxfmtrc.json`                                                                              | **Letterlijk kopiëren**   | Lint- en formatregels                                                                       |
| `.vscode/settings.json`, `.vscode/extensions.json`                                                             | **Letterlijk kopiëren**   | Format-on-save, alias-imports, aanbevolen extensies                                         |
| `.gitignore`                                                                                                   | **Letterlijk kopiëren**   | Negeert o.a. `.env`, `.auth/**/*.json`, rapporten                                           |
| `tests/framework-unit-tests/get-files.ts`                                                                      | **Letterlijk kopiëren**   | Hulpfuncties voor de guard rails                                                            |
| `tests/framework-unit-tests/ui-architecture.spec.ts`                                                           | **Kopiëren en aanpassen** | App-naam, zie [3.1](#31-ui-architecturespects-de-app-naam)                                  |
| `tests/framework-unit-tests/sparta-files.spec.ts`                                                              | **Kopiëren en aanpassen** | Suffixcheck repareren, zie [3.2](#32-sparta-filesspects-de-suffixcheck)                     |
| `tests/framework-unit-tests/test-files.spec.ts`                                                                | **Kopiëren en aanpassen** | Ook enkele aanhalingstekens, zie [3.3](#33-test-filesspects-beide-soorten-aanhalingstekens) |
| `package.json`                                                                                                 | **Scripts overnemen**     | Zie [4.1](#41-packagejson-tsconfigjson-en-playwrightconfigts)                               |
| `tsconfig.json`, `playwright.config.ts`                                                                        | **Kopiëren en aanpassen** | Eigen aliassen en Playwright-projecten                                                      |
| `configuration/env-vars.ts`, `.env.example`                                                                    | **Kopiëren en aanpassen** | Eigen variabelen                                                                            |
| `.auth/test-user-provider.ts`                                                                                  | **Kopiëren en aanpassen** | Eigen rollen                                                                                |
| `AGENTS.md`                                                                                                    | **Kopiëren en aanpassen** | Pas namen en aliassen aan; nuttig voor collega's en later voor AI (hoofdstuk 7)             |
| `sparta/fixtures/hello-world-*.ts`, `tests/setup/auth-ui-setup.ts`                                             | **Als sjabloon**          | Het patroon overnemen, de inhoud schrijf je opnieuw                                         |
| `knip.config.ts`                                                                                               | Optioneel                 | Alleen als je knip gebruikt                                                                 |
| `docs/opdracht-*`, `xpath/`, `tests/module-4-*`, `playwright.opdracht-4.config.ts`, `sparta/ui/hello-world/**` | **Niet overnemen**        | Trainingsmateriaal en saucedemo-specifieke code                                             |

---

## 3. De guard rails overnemen en verbeteren

De guard rails in deze repository hebben een paar gaten (zie ["Wat de guard rails níet vangen"](tests-bouwen-met-sparta.md#-wat-de-guard-rails-níet-vangen)). In een nieuw project repareer je die direct, en je voegt regels toe voor de API-laag.

### 3.1 `ui-architecture.spec.ts`: de app-naam

De cross-app-check controleert een app die in dit project niet bestaat. Zet de naam van je eigen app(s) in de enum:

```typescript
enum SpartaUiApp {
	Urenportaal = "urenportaal",
}
```

### 3.2 `sparta-files.spec.ts`: de suffixcheck

De suffixcheck kijkt alleen in een map `api/` en mist zo alle UI-bestanden. Vervang de lijst `folders` door:

```typescript
const folders = [
	{ name: "UI DomHandlers", folderRegex: /\/ui\/.*\/dom-handlers\/.*\.ts$/, endsWith: "-dom-handler.ts" },
	{ name: "UI Invokers", folderRegex: /\/ui\/.*\/invokers\/.*\.ts$/, endsWith: "-invoker.ts" },
	{ name: "UI Asserters", folderRegex: /\/ui\/.*\/asserters\/.*\.ts$/, endsWith: "-asserter.ts" },
	{ name: "API Services", folderRegex: /\/api\/.*\/services\/.*\.ts$/, endsWith: "-service.ts" },
	{ name: "API Invokers", folderRegex: /\/api\/.*\/invokers\/.*\.ts$/, endsWith: "-invoker.ts" },
	{ name: "API Asserters", folderRegex: /\/api\/.*\/asserters\/.*\.ts$/, endsWith: "-asserter.ts" },
];
```

Dit is extra belangrijk omdat de architectuurtests op bestandsnaam selecteren (`*-invoker.ts`): een verkeerd genoemd bestand zou anders buiten élke controle vallen.

### 3.3 `test-files.spec.ts`: beide soorten aanhalingstekens

De check zocht letterlijk `from "@playwright/test"`. Met enkele aanhalingstekens glipte een import erdoor. Vervang de `expect`-regel door:

```typescript
expect(content).not.toMatch(new RegExp(`from\\s+["']${npm}["']`));
```

### 3.4 Nieuw: `api-architecture.spec.ts`

Dezelfde aanpak als `ui-architecture.spec.ts` (ts-morph lost de imports echt op, inclusief aliassen), nu met de regels uit [1.3](#13-de-rollen-in-de-api-laag). Daarnaast een check dat de UI- en API-laag elkaar niet importeren.

📁 `tests/framework-unit-tests/api-architecture.spec.ts`

```typescript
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
```

Enums staan bewust niet in een groep: ze bevatten alleen data en mogen overal gebruikt worden.

### 3.5 Nieuw: `layer-content.spec.ts`

De architectuurtests kijken alleen naar **imports**. Een `page.locator(...)` in een invoker, of een `expect` in een invoker, komt daar niet in voor, omdat `@playwright/test` geen SPARTA-laag is. Deze guard rail controleert daarom de **inhoud** van de bestanden:

📁 `tests/framework-unit-tests/layer-content.spec.ts`

```typescript
import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { getAllSpartaTypescriptFiles, spartaDir } from "./get-files";

// The architecture tests check imports. These rules check what is *inside* a layer.
const rules = [
	{
		description: "UI invokers and asserters must not define selectors (use the DomHandler)",
		folderRegex: /\/ui\/.*\/(invokers|asserters)\//,
		forbidden: /\.locator\(|\.getBy[A-Z]\w*\(/,
	},
	{
		description: "Invokers must not verify (use an asserter)",
		folderRegex: /\/(ui|api)\/.*\/invokers\//,
		forbidden: /\bexpect\(/,
	},
	{
		description: "UI asserters must not perform actions (use an invoker)",
		folderRegex: /\/ui\/.*\/asserters\//,
		forbidden: /\.(click|fill|check|selectOption|press|goto)\(/,
	},
	{
		description: "API invokers and asserters must not call HTTP directly (use a service)",
		folderRegex: /\/api\/.*\/(invokers|asserters)\//,
		forbidden: /APIRequestContext/,
	},
];

for (const rule of rules) {
	test(rule.description, () => {
		const violations = getAllSpartaTypescriptFiles()
			.filter(file => rule.folderRegex.test(file))
			.filter(file => rule.forbidden.test(fs.readFileSync(file, "utf-8")))
			.map(file => path.relative(spartaDir, file));

		expect(violations).toEqual([]);
	});
}
```

Dit is een tekstcontrole: grof, maar effectief. Voeg zelf regels toe als je team een nieuwe afspraak maakt.

> **Getest:** met opzettelijk ingebouwde overtredingen (een `locator()` in een invoker, een asserter die een service importeert, een model dat een UI-bestand importeert, een spec met `from '@playwright/test'`, een bestand `TimeEntry.ts` in `services/`) falen de guard rails zoals bedoeld.

---

## 4. Het fundament: configuratie, fixtures en login

### 4.1 `package.json`, `tsconfig.json` en `playwright.config.ts`

📁 `package.json` (alleen de scripts; de devDependencies komen uit [2.1](#21-installeren))

```json
"scripts": {
	"compile": "tsc --noEmit",
	"format": "oxfmt",
	"format:check": "oxfmt --check",
	"lint": "oxlint --type-aware",
	"lint:fix": "oxlint --type-aware --fix",
	"report": "playwright show-report",
	"test": "playwright test --project=urenportaal-ui --project=urenportaal-api",
	"test:api": "playwright test --project=urenportaal-api",
	"test:framework": "playwright test --project=sparta-framework-tests",
	"test:headed": "playwright test --project=urenportaal-ui --headed",
	"test:ui": "playwright test --project=urenportaal-ui"
}
```

📁 `tsconfig.json`: één alias per laag per app. Gebruik in code altijd de alias, nooit `../../`.

```json
{
	"compilerOptions": {
		"target": "ES2019",
		"module": "commonjs",
		"resolveJsonModule": true,
		"noEmit": true,
		"esModuleInterop": true,
		"forceConsistentCasingInFileNames": true,
		"strict": true,
		"skipLibCheck": true,
		"strictPropertyInitialization": false,
		"paths": {
			"@auth/*": ["./.auth/*"],
			"@configuration/*": ["./configuration/*"],
			"@fixtures/*": ["./sparta/fixtures/*"],
			"@urenportaal-ui/*": ["./sparta/ui/urenportaal/*"],
			"@urenportaal-api/*": ["./sparta/api/urenportaal/*"],
			"@framework/*": ["./tests/framework-unit-tests/*"]
		}
	},
	"include": [
		"./sparta/**/*.ts",
		"./tests/**/*.ts",
		"./.auth/**/*.ts",
		"./configuration/**/*.ts",
		"playwright.config.ts"
	]
}
```

📁 `playwright.config.ts`: twee setup-projecten (UI-login en API-token), twee testprojecten en het guard-rail-project.

```typescript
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
			name: "urenportaal-ui",
			use: { ...devices["Desktop Chrome"] },
			dependencies: ["setup-ui"],
			testDir: "./tests/end2end",
		},
		{
			name: "urenportaal-api",
			dependencies: ["setup-api"],
			testDir: "./tests/api",
		},
		{
			name: "sparta-framework-tests",
			testDir: "./tests/framework-unit-tests",
		},
	],
});
```

De API-projecten hebben geen `devices`-instelling: er wordt geen browser gestart.

### 4.2 Configuratie en testgebruikers

📁 `.env.example` (kopieer naar `.env` en vul echte waarden in; `.env` staat in `.gitignore`)

```
BASE_URL="https://urenportaal.test.example.com"
API_BASE_URL="https://urenportaal.test.example.com"
STANDARD_USERNAME="medewerker@example.com"
STANDARD_PASSWORD="vul-hier-het-wachtwoord-in"
```

📁 `configuration/env-vars.ts`: envalid stopt de testrun direct met een duidelijke melding als een variabele ontbreekt.

```typescript
import * as path from "path";

import dotenv from "dotenv";
import { cleanEnv, str, url } from "envalid";

dotenv.config({ quiet: true, path: path.resolve(__dirname, "../.env") });

const envVars = cleanEnv(process.env, {
	BASE_URL: url(),
	API_BASE_URL: url(),
	STANDARD_USERNAME: str(),
	STANDARD_PASSWORD: str(),
});

export const urls = {
	BASE_URL: envVars.BASE_URL,
	API_BASE_URL: envVars.API_BASE_URL,
};

export const credentials = {
	STANDARD_USERNAME: envVars.STANDARD_USERNAME,
	STANDARD_PASSWORD: envVars.STANDARD_PASSWORD,
};
```

📁 `.auth/test-user-provider.ts`: per rol een gebruiker, plus het pad waar de UI-sessie en het API-token worden opgeslagen. Voeg rollen toe die je applicatie kent (bijvoorbeeld `Manager`).

```typescript
import path from "path";

import { credentials } from "@configuration/env-vars";

export interface TestUser {
	username?: string;
	password?: string;
	authFileUi?: string;
	authFileApi?: string;
	role: string;
}

export enum Role {
	User = "user",
	Anonymous = "anonymous",
}

export abstract class TestUserProvider {
	static getTestUser(role: Role): TestUser {
		switch (role) {
			case Role.User:
				return {
					username: credentials.STANDARD_USERNAME,
					password: credentials.STANDARD_PASSWORD,
					role: Role.User,
					authFileApi: this.getAuthFileApi(role),
					authFileUi: this.getAuthFileUi(role),
				};
			case Role.Anonymous:
				return {
					role: Role.Anonymous,
				};
			default:
				throw new Error(`Role ${String(role)} not supported`);
		}
	}

	private static getAuthFileUi(role: Role): string {
		return path.join(__dirname, `./ui/user-${role}.json`);
	}

	private static getAuthFileApi(role: Role): string {
		return path.join(__dirname, `./api/user-${role}.json`);
	}
}
```

### 4.3 De UI-fixture en factories (skelet)

Begin met lege factories en een fixture met lege facades. Elke nieuwe pagina voeg je er later aan toe.

📁 `sparta/fixtures/urenportaal-ui-fixture.ts`

```typescript
import { Role, TestUserProvider } from "@auth/test-user-provider";
import { urls } from "@configuration/env-vars";
import { UrenportaalDomHandlerFactory } from "@fixtures/urenportaal-dom-handler-factory";
import { UrenportaalUiAsserterFactory } from "@fixtures/urenportaal-ui-asserter-factory";
import { UrenportaalUiInvokerFactory } from "@fixtures/urenportaal-ui-invoker-factory";
import { test as base } from "@playwright/test";

type UrenportaalUiFixtures = {
	urenportaalUi: {
		invoke: {};
		assert: {};
	};
};

export function uiTest(user: Role = Role.User) {
	const testUser = TestUserProvider.getTestUser(user);
	return setupUiTestFixture(testUser.authFileUi);
}

function setupUiTestFixture(stateFile?: string) {
	return base.extend<UrenportaalUiFixtures>({
		contextOptions: async ({ contextOptions }, use) => {
			contextOptions.storageState = stateFile;
			contextOptions.baseURL = urls.BASE_URL;
			await use(contextOptions);
		},
		urenportaalUi: async ({ page }, use) => {
			const domHandlerFactory = new UrenportaalDomHandlerFactory(page);
			const invokerFactory = new UrenportaalUiInvokerFactory(page, domHandlerFactory);
			const asserterFactory = new UrenportaalUiAsserterFactory(domHandlerFactory);

			await use({
				invoke: {},
				assert: {},
			});
		},
	});
}
```

📁 `sparta/fixtures/urenportaal-dom-handler-factory.ts`

```typescript
import { Page } from "@playwright/test";

export class UrenportaalDomHandlerFactory {
	constructor(private readonly _page: Page) {}
}
```

📁 `sparta/fixtures/urenportaal-ui-invoker-factory.ts` en `urenportaal-ui-asserter-factory.ts` volgen hetzelfde patroon; de invoker-factory krijgt `(page, domHandlerFactory)`, de asserter-factory alleen `(domHandlerFactory)`. De volledige versies zie je in [5.5](#55-de-eerste-stap-volledig-uitgewerkt).

> Verschil met de trainingsrepo: `hello-world-fixture.ts` doet in een `page`-fixture altijd eerst `page.goto("")`. Hier laten we navigeren over aan de invoker (`openTimeEntryPage()`), zodat elke test expliciet laat zien waar hij begint.

### 4.4 Login en de UI-auth-setup

De meeste tests starten al ingelogd. Het project `setup-ui` logt één keer in via het scherm en bewaart de browser-sessie in `.auth/ui/user-user.json`. Daarvoor heb je de eerste pagina nodig: login.

📁 `sparta/ui/urenportaal/dom-handlers/login-dom-handler.ts`

```typescript
import { Locator, Page } from "@playwright/test";

export class LoginDomHandler {
	readonly inputUsername: Locator;
	readonly inputPassword: Locator;
	readonly btnLogin: Locator;

	constructor(private readonly _page: Page) {
		this.inputUsername = this._page.locator('[data-test="username"]');
		this.inputPassword = this._page.locator('[data-test="password"]');
		this.btnLogin = this._page.locator('[data-test="login-button"]');
	}
}
```

📁 `sparta/ui/urenportaal/invokers/login-invoker.ts`: deze invoker navigeert zelf, dus hij krijgt naast de DomHandler ook de `Page`.

```typescript
import { Page } from "@playwright/test";
import { LoginDomHandler } from "@urenportaal-ui/dom-handlers/login-dom-handler";

export class LoginInvoker {
	constructor(
		private readonly _page: Page,
		private readonly _loginDomHandler: LoginDomHandler
	) {}

	async navigateToLogin(): Promise<void> {
		await this._page.goto("/login");
	}

	async login(username: string, password: string): Promise<void> {
		await this.navigateToLogin();
		await this._loginDomHandler.inputUsername.fill(username);
		await this._loginDomHandler.inputPassword.fill(password);
		await this._loginDomHandler.btnLogin.click();
	}
}
```

📁 `tests/setup/auth-ui-setup.ts`

```typescript
import { Role, TestUser, TestUserProvider } from "@auth/test-user-provider";
import { uiTest as setup } from "@fixtures/urenportaal-ui-fixture";
import { Browser, BrowserContextOptions } from "@playwright/test";
import { LoginDomHandler } from "@urenportaal-ui/dom-handlers/login-dom-handler";
import { LoginInvoker } from "@urenportaal-ui/invokers/login-invoker";

setup(Role.Anonymous)("authenticate and store ui user state", async ({ browser, contextOptions }) => {
	await loginAndSaveStorageState(browser, contextOptions, TestUserProvider.getTestUser(Role.User));
});

async function loginAndSaveStorageState(browser: Browser, contextOptions: BrowserContextOptions, testUser: TestUser) {
	const context = await browser.newContext(contextOptions);
	const page = await context.newPage();

	const loginInvoker = new LoginInvoker(page, new LoginDomHandler(page));
	await loginInvoker.login(testUser.username!, testUser.password!);

	await context.storageState({ path: testUser.authFileUi });
	await context.close();
}
```

Het setup-bestand is geen spec (`*.spec.ts`), dus het mag `@playwright/test` importeren en klassen direct aanmaken. Registreer de `LoginDomHandler` en `LoginInvoker` ook in de factories en de fixture (`invoke.login`), zodat je later loginpagina-tests kunt schrijven met `uiTest(Role.Anonymous)`.

> Werkt je applicatie met SSO, MFA of een externe identity provider? Dan is de setup vaak het lastigste stuk. Vraag het ontwikkelteam om een testaccount zonder MFA of een test-endpoint dat een sessie aanmaakt.

### 4.5 Nulmeting

Voordat je de eerste echte test schrijft, moeten de basiscontroles groen zijn:

```bash
npm run compile        # 0 fouten
npm run lint           # 0 fouten
npm run test:framework # alle guard rails groen
```

Zolang de facades nog leeg zijn, geeft `lint` twee waarschuwingen: `invokerFactory` en `asserterFactory` worden nog niet gebruikt in de fixture. Die verdwijnen vanzelf zodra je de eerste invoker en asserter registreert.

Begin je met rode controles, dan weet je later niet of jij iets kapot hebt gemaakt.

---

## 5. Stap voor stap: een UI-test

We werken **van buiten naar binnen (outside-in)**: eerst de test zoals je hem wilt lezen, daarna alleen implementeren wat die test mist. De test vertelt je welke klassen en methodes je nodig hebt. Dit is dezelfde werkwijze als in [`tests-bouwen-met-sparta.md`](tests-bouwen-met-sparta.md); daar vind je ook meer achtergrond per stap.

### 5.1 Scenario uitschrijven

Schrijf eerst in gewone taal op wat de test doet, verdeeld over **Arrange / Act / Assert**. Eén test per scenario.

**Test 1, happy path:**

- _Arrange:_ ingelogd als medewerker, naar de pagina "Uren invoeren".
- _Act:_ project "Klantportaal" kiezen, datum en 8 uur invullen, opslaan.
- _Assert:_ het weekoverzicht verschijnt en toont een regel voor Klantportaal met 8 uur.

**Test 2, ontbrekend aantal uren:**

- _Arrange:_ ingelogd, naar "Uren invoeren".
- _Act:_ project en datum invullen, uren leeg laten, opslaan.
- _Assert:_ de foutmelding "Vul het aantal uren in" verschijnt en je staat nog op "Uren invoeren".

**Rol:** beide tests starten ingelogd, dus `uiTest()` (standaard `Role.User`).

### 5.2 De spec schrijven zoals je hem wilt lezen

Zet het scenario om in een spec, **ook al bestaat nog geen enkele methode**. De namen die je hier kiest, zijn de namen die je straks implementeert.

📁 `tests/end2end/register-hours.spec.ts`

```typescript
import { uiTest } from "@fixtures/urenportaal-ui-fixture";
import { Projects } from "@urenportaal-ui/enums/projects";
import { TimeEntryData } from "@urenportaal-ui/enums/time-entry-data";
import { TimeEntryErrorMessages } from "@urenportaal-ui/enums/time-entry-error-messages";

uiTest().describe("Uren registreren", () => {
	uiTest()("should show registered hours in the week overview", async ({ urenportaalUi }) => {
		// Arrange
		await urenportaalUi.invoke.timeEntry.openTimeEntryPage();

		// Act
		await urenportaalUi.invoke.timeEntry.selectProject(Projects.CustomerPortal);
		await urenportaalUi.invoke.timeEntry.fillDate(TimeEntryData.Date);
		await urenportaalUi.invoke.timeEntry.fillHours(TimeEntryData.Hours);
		await urenportaalUi.invoke.timeEntry.save();

		// Assert
		await urenportaalUi.assert.weekOverview.expectToBeOnWeekOverview();
		await urenportaalUi.assert.weekOverview.expectTimeEntry(Projects.CustomerPortal, TimeEntryData.Hours);
	});

	uiTest()("should show a validation message when the hours are missing", async ({ urenportaalUi }) => {
		// Arrange
		await urenportaalUi.invoke.timeEntry.openTimeEntryPage();

		// Act
		await urenportaalUi.invoke.timeEntry.selectProject(Projects.CustomerPortal);
		await urenportaalUi.invoke.timeEntry.fillDate(TimeEntryData.Date);
		await urenportaalUi.invoke.timeEntry.save();

		// Assert
		await urenportaalUi.assert.timeEntry.expectErrorMessage(TimeEntryErrorMessages.HoursRequired);
		await urenportaalUi.assert.timeEntry.expectToBeOnTimeEntryPage();
	});
});
```

**Regels voor de spec:**

- Kebab-case bestandsnaam, eindigend op `.spec.ts`.
- Importeer alleen de fixture, `Role` (uit `@auth/test-user-provider`) en enums. **Nooit `@playwright/test`.**
- `uiTest(role).describe(...)` en `uiTest(role)("should ...", ...)`, met dezelfde rol op beide plekken.
- Commentaarregels `// Arrange`, `// Act`, `// Assert`. Alleen aanroepen van `urenportaalUi.invoke.*` en `urenportaalUi.assert.*`.
- Testnamen beginnen met `should ...`. Paginanamen (`timeEntry`, `weekOverview`) herken je in de applicatie; methodenamen beschrijven een handeling of een verwachting (`expect...`).

### 5.3 Eerst de enums, zodat de spec laadt

Een ontbrekende _methode_ faalt pas op die regel, maar een ontbrekend _bestand_ in een import laat de hele spec niet laden (`No tests found`). Maak daarom de geïmporteerde enums meteen aan. De waarden haal je van de echte pagina.

📁 `sparta/ui/urenportaal/enums/projects.ts`

```typescript
export enum Projects {
	CustomerPortal = "Klantportaal",
	Internal = "Interne uren",
}
```

📁 `sparta/ui/urenportaal/enums/time-entry-data.ts`

```typescript
export enum TimeEntryData {
	Date = "01-12-2026",
	Hours = "8",
}
```

📁 `sparta/ui/urenportaal/enums/time-entry-error-messages.ts`

```typescript
export enum TimeEntryErrorMessages {
	HoursRequired = "Vul het aantal uren in",
}
```

### 5.4 Draaien en de eerste ontbrekende stap vinden

Je hebt twee hulpmiddelen die vertellen wat er ontbreekt:

1. **De compiler geeft de volledige to-do-lijst.** `npm run compile` (of de rode kronkels in VS Code) meldt elke aanroep die nog niet bestaat, bijvoorbeeld `Property 'timeEntry' does not exist on type '{}'`.
2. **De testrun wijst de eerstvolgende stap aan.** Playwright doet geen typecheck: de test draait en faalt op de eerste regel die nog niet bestaat.

```bash
npx playwright test --project=urenportaal-ui tests/end2end/register-hours.spec.ts
```

| Foutmelding                                                         | Betekenis                               | Wat je implementeert                        |
| ------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------- |
| `Cannot read properties of undefined (reading 'openTimeEntryPage')` | De pagina bestaat nog niet in de facade | Fixture-entry, factory-getter en de klasse  |
| `urenportaalUi.invoke.timeEntry.fillDate is not a function`         | De pagina bestaat, de methode niet      | Alleen de methode (en eventueel de locator) |
| `Cannot find module '@urenportaal-ui/enums/projects'`               | Een geïmporteerd bestand ontbreekt      | Eerst dat bestand aanmaken                  |

De werkcyclus:

```
1. Spec geschreven
         │
         ▼
2. Draai de test ─────────► groen? → 5.7 verifiëren
         │ rood bij de eerste ontbrekende stap
         ▼
3. Implementeer die ene stap, van buiten naar binnen:
     a. fixture:     entry in het type + in use({...})
     b. factory:     lazy getter in de invoker- of asserter-factory
     c. klasse:      de invoker- of asserter-methode
     d. DomHandler:  de locator (+ getter in de DomHandler-factory bij een nieuwe pagina)
     e. selector:    nu pas opzoeken op de live pagina, alleen voor dit element
         │
         └──────► terug naar 2
```

### 5.5 De eerste stap volledig uitgewerkt

De eerste rode run faalt op:

```typescript
await urenportaalUi.invoke.timeEntry.openTimeEntryPage();
```

**Hergebruik of nieuw?** De pagina "Uren invoeren" bestaat nog niet in het project, dus hij krijgt een eigen set bestanden. Eén pagina is één DomHandler.

**a. Fixture.** Voeg de entry toe aan het type **en** aan het object in `use({...})`.

```typescript
type UrenportaalUiFixtures = {
	urenportaalUi: {
		invoke: {
			login: LoginInvoker;
			timeEntry: TimeEntryInvoker;
		};
		assert: {};
	};
};
```

```typescript
await use({
	invoke: {
		login: invokerFactory.loginInvoker,
		timeEntry: invokerFactory.timeEntryInvoker,
	},
	assert: {},
});
```

**b. Invoker-factory.** Lazy aanmaken en de DomHandler uit de DomHandler-factory injecteren.

📁 `sparta/fixtures/urenportaal-ui-invoker-factory.ts`

```typescript
import { UrenportaalDomHandlerFactory } from "@fixtures/urenportaal-dom-handler-factory";
import { Page } from "@playwright/test";
import { LoginInvoker } from "@urenportaal-ui/invokers/login-invoker";
import { TimeEntryInvoker } from "@urenportaal-ui/invokers/time-entry-invoker";

export class UrenportaalUiInvokerFactory {
	private _loginInvoker?: LoginInvoker;
	private _timeEntryInvoker?: TimeEntryInvoker;

	constructor(
		private readonly _page: Page,
		private readonly _domHandlerFactory: UrenportaalDomHandlerFactory
	) {}

	get loginInvoker(): LoginInvoker {
		return (this._loginInvoker ??= new LoginInvoker(this._page, this._domHandlerFactory.loginDomHandler));
	}

	get timeEntryInvoker(): TimeEntryInvoker {
		return (this._timeEntryInvoker ??= new TimeEntryInvoker(this._page, this._domHandlerFactory.timeEntryDomHandler));
	}
}
```

`??=` betekent: maak het object alleen aan als het nog niet bestaat.

**c. Invoker.** Implementeer wat de test vraagt. Omdat je toch op deze pagina bent, kun je de andere methodes die de spec al gebruikt (`selectProject`, `fillDate`, `fillHours`, `save`) direct meenemen; ze staan allemaal in de spec.

📁 `sparta/ui/urenportaal/invokers/time-entry-invoker.ts`

```typescript
import { Page } from "@playwright/test";
import { TimeEntryDomHandler } from "@urenportaal-ui/dom-handlers/time-entry-dom-handler";

export class TimeEntryInvoker {
	constructor(
		private readonly _page: Page,
		private readonly _timeEntryDomHandler: TimeEntryDomHandler
	) {}

	async openTimeEntryPage(): Promise<void> {
		await this._page.goto("/uren/invoeren");
	}

	async selectProject(projectName: string): Promise<void> {
		await this._timeEntryDomHandler.selectProject.selectOption({ label: projectName });
	}

	async fillDate(date: string): Promise<void> {
		await this._timeEntryDomHandler.inputDate.fill(date);
	}

	async fillHours(hours: string): Promise<void> {
		await this._timeEntryDomHandler.inputHours.fill(hours);
	}

	async save(): Promise<void> {
		await this._timeEntryDomHandler.btnSave.click();
	}
}
```

Regels: alleen **acties**, geen `expect` en geen `page.locator(...)`. Een `Page` alleen als de invoker zelf navigeert.

**d. DomHandler-factory en DomHandler.**

📁 `sparta/fixtures/urenportaal-dom-handler-factory.ts`

```typescript
import { Page } from "@playwright/test";
import { LoginDomHandler } from "@urenportaal-ui/dom-handlers/login-dom-handler";
import { TimeEntryDomHandler } from "@urenportaal-ui/dom-handlers/time-entry-dom-handler";

export class UrenportaalDomHandlerFactory {
	private _loginDomHandler?: LoginDomHandler;
	private _timeEntryDomHandler?: TimeEntryDomHandler;

	constructor(private readonly _page: Page) {}

	get loginDomHandler(): LoginDomHandler {
		return (this._loginDomHandler ??= new LoginDomHandler(this._page));
	}

	get timeEntryDomHandler(): TimeEntryDomHandler {
		return (this._timeEntryDomHandler ??= new TimeEntryDomHandler(this._page));
	}
}
```

📁 `sparta/ui/urenportaal/dom-handlers/time-entry-dom-handler.ts`

```typescript
import { Locator, Page } from "@playwright/test";

export class TimeEntryDomHandler {
	readonly txtTitle: Locator;
	readonly selectProject: Locator;
	readonly inputDate: Locator;
	readonly inputHours: Locator;
	readonly btnSave: Locator;
	readonly txtErrorMessage: Locator;

	constructor(private readonly _page: Page) {
		this.txtTitle = this._page.locator('[data-test="page-title"]');
		this.selectProject = this._page.locator('[data-test="project-select"]');
		this.inputDate = this._page.locator('[data-test="date-input"]');
		this.inputHours = this._page.locator('[data-test="hours-input"]');
		this.btnSave = this._page.locator('[data-test="save-button"]');
		this.txtErrorMessage = this._page.locator('[data-test="error-message"]');
	}
}
```

(`txtTitle` en `txtErrorMessage` komen er pas bij als de negatieve test erom vraagt; ze staan hier al zodat je de eindversie ziet.)

Regels voor DomHandlers: `readonly` Locators, toegewezen in de constructor; naamprefixen `btn`, `input`, `select`, `txt`, `row`, `div`; heb je een selector met een parameter nodig, maak dan een methode die een `Locator` teruggeeft (zie `getTimeEntryRowLocator` in 5.6). Een DomHandler importeert geen invokers, asserters of andere DomHandlers.

**e. Selectors opzoeken, pas nu.** Je weet precies welke elementen je nodig hebt. Verzin nooit selectors:

1. **Playwright Codegen** neemt je klikken op en toont selectors: `npx playwright codegen https://urenportaal.test.example.com`.
2. **Browser DevTools**: rechtsklik → _Inspecteren_ → zoek een `data-test`-, `data-testid`- of `id`-attribuut.
3. **Geen stabiele attributen?** Gebruik rol-gebaseerde locators (`this._page.getByRole("button", { name: "Opslaan" })`) in de DomHandler, of vraag het ontwikkelteam om `data-test`-attributen toe te voegen. Dat is de beste investering in stabiele tests.

Noteer bij controles ook de **exacte zichtbare tekst**.

**Terug naar de testrun.** Draai opnieuw; de test komt verder en faalt op de volgende ontbrekende stap: `Cannot read properties of undefined (reading 'expectToBeOnWeekOverview')`.

### 5.6 Herhalen tot groen: de asserters

**Weekoverzicht** (nieuwe pagina, alleen een asserter nodig). Dezelfde volgorde: fixture (`assert.weekOverview`), asserter-factory, asserter, DomHandler-factory, DomHandler, selectors.

📁 `sparta/ui/urenportaal/asserters/week-overview-asserter.ts`

```typescript
import { expect } from "@playwright/test";
import { WeekOverviewDomHandler } from "@urenportaal-ui/dom-handlers/week-overview-dom-handler";

export class WeekOverviewAsserter {
	constructor(private readonly _weekOverviewDomHandler: WeekOverviewDomHandler) {}

	async expectToBeOnWeekOverview(): Promise<void> {
		await expect(this._weekOverviewDomHandler.txtTitle).toHaveText("Weekoverzicht");
	}

	async expectTimeEntry(projectName: string, hours: string): Promise<void> {
		const row = this._weekOverviewDomHandler.getTimeEntryRowLocator(projectName);
		await expect(row).toBeVisible();
		await expect(row).toContainText(`${hours} uur`);
	}
}
```

📁 `sparta/ui/urenportaal/dom-handlers/week-overview-dom-handler.ts`

```typescript
import { Locator, Page } from "@playwright/test";

export class WeekOverviewDomHandler {
	readonly txtTitle: Locator;
	readonly rowTimeEntry: Locator;
	readonly txtTotalHours: Locator;

	constructor(private readonly _page: Page) {
		this.txtTitle = this._page.locator('[data-test="page-title"]');
		this.rowTimeEntry = this._page.locator('[data-test="time-entry-row"]');
		this.txtTotalHours = this._page.locator('[data-test="total-hours"]');
	}

	getTimeEntryRowLocator(projectName: string): Locator {
		return this.rowTimeEntry.filter({ hasText: projectName });
	}
}
```

**Uren invoeren, asserter** (de pagina bestaat al; er komt alleen een asserter bij die dezelfde `TimeEntryDomHandler` deelt).

📁 `sparta/ui/urenportaal/asserters/time-entry-asserter.ts`

```typescript
import { expect } from "@playwright/test";
import { TimeEntryDomHandler } from "@urenportaal-ui/dom-handlers/time-entry-dom-handler";

export class TimeEntryAsserter {
	constructor(private readonly _timeEntryDomHandler: TimeEntryDomHandler) {}

	async expectToBeOnTimeEntryPage(): Promise<void> {
		await expect(this._timeEntryDomHandler.txtTitle).toHaveText("Uren invoeren");
	}

	async expectErrorMessage(message: string): Promise<void> {
		await expect(this._timeEntryDomHandler.txtErrorMessage).toHaveText(message);
	}
}
```

📁 `sparta/fixtures/urenportaal-ui-asserter-factory.ts`

```typescript
import { UrenportaalDomHandlerFactory } from "@fixtures/urenportaal-dom-handler-factory";
import { TimeEntryAsserter } from "@urenportaal-ui/asserters/time-entry-asserter";
import { WeekOverviewAsserter } from "@urenportaal-ui/asserters/week-overview-asserter";

export class UrenportaalUiAsserterFactory {
	private _timeEntryAsserter?: TimeEntryAsserter;
	private _weekOverviewAsserter?: WeekOverviewAsserter;

	constructor(private readonly _domHandlerFactory: UrenportaalDomHandlerFactory) {}

	get timeEntryAsserter(): TimeEntryAsserter {
		return (this._timeEntryAsserter ??= new TimeEntryAsserter(this._domHandlerFactory.timeEntryDomHandler));
	}

	get weekOverviewAsserter(): WeekOverviewAsserter {
		return (this._weekOverviewAsserter ??= new WeekOverviewAsserter(this._domHandlerFactory.weekOverviewDomHandler));
	}
}
```

Vergeet de getter `weekOverviewDomHandler` in de DomHandler-factory en de entries `timeEntry: asserterFactory.timeEntryAsserter` en `weekOverview: asserterFactory.weekOverviewAsserter` in het type én in `use({...})` van de fixture niet.

**Regels voor asserters:** alleen **verificaties** (geen `click`/`fill`), methodenamen beginnen met `expect...`, en gebruik **web-first assertions** (`await expect(locator).toHaveText(...)`, `.toHaveCount(...)`, `.toBeVisible()`). Die blijven een paar seconden opnieuw proberen tot de pagina klaar is. Lees nooit eerst een waarde uit om die daarna te vergelijken.

**Volgorde bij "je komt niet verder".** Controleer in de negatieve test eerst iets waar je op moet wachten (de foutmelding), en pas daarna dat je nog op dezelfde pagina staat. Andersom slaagt de titelcontrole al direct na de klik.

**Checklist per nieuwe klasse.** Een klasse is pas bereikbaar vanuit een test als hij op vier plekken staat:

- [ ] het fixture-type, onder `invoke` en/of `assert`
- [ ] het object in `use({...})`
- [ ] de invoker- en/of asserter-factory (lazy getter die de DomHandler injecteert)
- [ ] de DomHandler-factory (alleen bij een nieuwe pagina)

### 5.7 Verifiëren

Zijn beide tests groen, draai dan de volledige keten. Herstel fouten en draai opnieuw tot alles groen is.

```bash
npm run format          # opmaak (oxfmt)
npm run compile         # nu mogen er géén typefouten meer zijn
npm run lint            # oxlint
npm run test:framework  # de SPARTA guard rails
npm run test:ui         # alle UI-tests
```

`npm run compile` is essentieel: tijdens het outside-in werken mocht de compiler fouten geven, maar groene tests bewijzen geen typecorrecte code, omdat Playwright geen typecheck doet.

---

## 6. Stap voor stap: een API-test zonder UI

API-tests zijn snel en stabiel en geschikt om bedrijfsregels en validaties breed af te dekken. De UI-tests richt je dan op de belangrijkste gebruikersstromen. De werkwijze is hetzelfde: outside-in, één stap per rode testrun.

### 6.1 Scenario uitschrijven

**Fictieve API** (haal de echte uit de OpenAPI/Swagger-documentatie van je applicatie):

| Methode  | Pad                               | Resultaat                                         |
| -------- | --------------------------------- | ------------------------------------------------- |
| `POST`   | `/api/auth/login`                 | `200` met `{ "token": "..." }`                    |
| `POST`   | `/api/time-entries`               | `201` met de registratie inclusief `id`, of `400` |
| `GET`    | `/api/time-entries?week=2026-W49` | `200` met een lijst registraties                  |
| `DELETE` | `/api/time-entries/{id}`          | `204`                                             |

**Test 1, happy path:**

- _Arrange:_ een geldige registratie (project KP-001, 1 december 2026, 8 uur).
- _Act:_ de registratie aanmaken.
- _Assert:_ status `201`, de body bevat dezelfde gegevens en een `id`, en de registratie staat in de lijst van week 49.

**Test 2, te veel uren:**

- _Arrange:_ dezelfde registratie met 25 uur.
- _Act:_ de registratie aanmaken.
- _Assert:_ status `400` met de melding "hours must be between 0.5 and 24".

**Rol:** `apiTest()` gebruikt standaard `Role.User`: het setup-project `setup-api` haalt vooraf een token op.

### 6.2 De spec schrijven zoals je hem wilt lezen

📁 `tests/api/time-entries-api.spec.ts`

```typescript
import { apiTest } from "@fixtures/urenportaal-api-fixture";
import { ApiErrorMessages } from "@urenportaal-api/enums/api-error-messages";
import { testWeek, timeEntryWithTooManyHours, validTimeEntry } from "@urenportaal-api/test-data/time-entries";

apiTest().describe("Time entries API", () => {
	apiTest()("should register hours and return them in the week list", async ({ urenportaalApi }) => {
		// Arrange
		const timeEntry = validTimeEntry;

		// Act
		const createResponse = await urenportaalApi.invoke.timeEntry.registerHours(timeEntry);

		// Assert
		await urenportaalApi.assert.timeEntry.expectCreated(createResponse, timeEntry);
		const listResponse = await urenportaalApi.invoke.timeEntry.getTimeEntriesForWeek(testWeek);
		await urenportaalApi.assert.timeEntry.expectTimeEntryInList(listResponse, timeEntry);
	});

	apiTest()("should reject a time entry with more than 24 hours", async ({ urenportaalApi }) => {
		// Arrange
		const timeEntry = timeEntryWithTooManyHours;

		// Act
		const response = await urenportaalApi.invoke.timeEntry.registerHours(timeEntry);

		// Assert
		await urenportaalApi.assert.timeEntry.expectBadRequest(response, ApiErrorMessages.InvalidHours);
	});
});
```

Verschil met de UI-test: een invoker **geeft de response terug**, en de test geeft die door aan de asserter. Zo blijft er geen verborgen toestand in de klassen achter. De test hoeft het type `APIResponse` niet te importeren: TypeScript leidt het zelf af, dus de regel "geen `@playwright/test` in specs" blijft overeind.

### 6.3 Eerst models, test data en enums

Dezelfde reden als in 5.3: geïmporteerde bestanden moeten bestaan, anders laadt de spec niet.

📁 `sparta/api/urenportaal/models/time-entry.ts`

```typescript
export type TimeEntryRequest = {
	projectCode: string;
	date: string;
	hours: number;
};

export type TimeEntryResponse = TimeEntryRequest & {
	id: string;
};
```

> Gebruik `type` in plaats van `interface` voor models. Playwright's `toMatchObject` en `expect.objectContaining` verwachten een `Record<string, unknown>`, en een `interface` past daar niet op (compileerfout TS2345).

📁 `sparta/api/urenportaal/models/api-error.ts`

```typescript
export type ApiError = {
	message: string;
};
```

📁 `sparta/api/urenportaal/models/login.ts`

```typescript
export type LoginRequest = {
	username: string;
	password: string;
};

export type LoginResponse = {
	token: string;
};
```

📁 `sparta/api/urenportaal/enums/project-codes.ts`

```typescript
export enum ProjectCodes {
	CustomerPortal = "KP-001",
	Internal = "INT-000",
}
```

📁 `sparta/api/urenportaal/enums/api-error-messages.ts`

```typescript
export enum ApiErrorMessages {
	InvalidHours = "hours must be between 0.5 and 24",
}
```

📁 `sparta/api/urenportaal/test-data/time-entries.ts`: een enum kan geen object bevatten, dus samengestelde testdata staat in `test-data/`, getypeerd met het model.

```typescript
import { ProjectCodes } from "@urenportaal-api/enums/project-codes";
import { TimeEntryRequest } from "@urenportaal-api/models/time-entry";

export const testWeek = "2026-W49";

export const validTimeEntry: TimeEntryRequest = {
	projectCode: ProjectCodes.CustomerPortal,
	date: "2026-12-01",
	hours: 8,
};

export const timeEntryWithTooManyHours: TimeEntryRequest = {
	...validTimeEntry,
	hours: 25,
};
```

### 6.4 De API-auth-setup

Veel API's werken met een bearer-token in plaats van een cookie. Het setup-project haalt één keer een token op en bewaart het in `.auth/api/user-user.json`; de fixture zet het daarna in elke request.

📁 `sparta/api/urenportaal/services/auth-service.ts`

```typescript
import { APIRequestContext, APIResponse } from "@playwright/test";
import { LoginRequest } from "@urenportaal-api/models/login";

export class AuthService {
	private readonly _path = "/api/auth/login";

	constructor(private readonly _request: APIRequestContext) {}

	async login(body: LoginRequest): Promise<APIResponse> {
		return this._request.post(this._path, { data: body });
	}
}
```

📁 `tests/setup/auth-api-setup.ts`

```typescript
import fs from "node:fs";
import path from "node:path";

import { Role, TestUserProvider } from "@auth/test-user-provider";
import { urls } from "@configuration/env-vars";
import { UrenportaalServiceFactory } from "@fixtures/urenportaal-service-factory";
import { expect, test as setup } from "@playwright/test";
import { LoginResponse } from "@urenportaal-api/models/login";

setup("authenticate and store api token", async ({ playwright }) => {
	const testUser = TestUserProvider.getTestUser(Role.User);
	const request = await playwright.request.newContext({ baseURL: urls.API_BASE_URL });
	const authService = new UrenportaalServiceFactory(request).authService;

	const response = await authService.login({ username: testUser.username!, password: testUser.password! });
	expect(response.status()).toBe(200);
	const body = (await response.json()) as LoginResponse;

	fs.mkdirSync(path.dirname(testUser.authFileApi!), { recursive: true });
	fs.writeFileSync(testUser.authFileApi!, JSON.stringify({ token: body.token }));
	await request.dispose();
});
```

Gebruikt je API cookies in plaats van een token, dan kun je ook de UI-sessie (`authFileUi`) als `storageState` aan `playwright.request.newContext(...)` meegeven.

### 6.5 De eerste stap volledig uitgewerkt

De eerste rode run faalt op `urenportaalApi.invoke.timeEntry.registerHours(...)`: de API-fixture bestaat nog niet. Van buiten naar binnen:

**a. Fixture.** Een eigen fixture-functie `apiTest(role)`, met een `APIRequestContext` in plaats van een `Page`. Er wordt geen browser gestart.

📁 `sparta/fixtures/urenportaal-api-fixture.ts`

```typescript
import fs from "node:fs";

import { Role, TestUserProvider } from "@auth/test-user-provider";
import { urls } from "@configuration/env-vars";
import { UrenportaalApiAsserterFactory } from "@fixtures/urenportaal-api-asserter-factory";
import { UrenportaalApiInvokerFactory } from "@fixtures/urenportaal-api-invoker-factory";
import { UrenportaalServiceFactory } from "@fixtures/urenportaal-service-factory";
import { test as base } from "@playwright/test";
import { TimeEntryAsserter } from "@urenportaal-api/asserters/time-entry-asserter";
import { TimeEntryInvoker } from "@urenportaal-api/invokers/time-entry-invoker";
import { LoginResponse } from "@urenportaal-api/models/login";

type UrenportaalApiFixtures = {
	urenportaalApi: {
		invoke: {
			timeEntry: TimeEntryInvoker;
		};
		assert: {
			timeEntry: TimeEntryAsserter;
		};
	};
};

export function apiTest(user: Role = Role.User) {
	const testUser = TestUserProvider.getTestUser(user);
	return setupApiTestFixture(testUser.authFileApi);
}

function setupApiTestFixture(tokenFile?: string) {
	return base.extend<UrenportaalApiFixtures>({
		urenportaalApi: async ({ playwright }, use) => {
			const request = await playwright.request.newContext({
				baseURL: urls.API_BASE_URL,
				extraHTTPHeaders: getAuthorizationHeader(tokenFile),
			});
			const serviceFactory = new UrenportaalServiceFactory(request);
			const invokerFactory = new UrenportaalApiInvokerFactory(serviceFactory);
			const asserterFactory = new UrenportaalApiAsserterFactory();

			await use({
				invoke: {
					timeEntry: invokerFactory.timeEntryInvoker,
				},
				assert: {
					timeEntry: asserterFactory.timeEntryAsserter,
				},
			});

			await request.dispose();
		},
	});
}

function getAuthorizationHeader(tokenFile?: string): Record<string, string> {
	if (!tokenFile) return {};
	const { token } = JSON.parse(fs.readFileSync(tokenFile, "utf-8")) as LoginResponse;
	return { Authorization: `Bearer ${token}` };
}
```

`apiTest(Role.Anonymous)` heeft geen tokenbestand en stuurt dus geen `Authorization`-header mee: handig om te testen dat een endpoint zonder login `401` geeft.

**b. Factories.** Precies hetzelfde patroon als bij de UI; de Service-factory speelt de rol van de DomHandler-factory.

📁 `sparta/fixtures/urenportaal-api-invoker-factory.ts`

```typescript
import { UrenportaalServiceFactory } from "@fixtures/urenportaal-service-factory";
import { TimeEntryInvoker } from "@urenportaal-api/invokers/time-entry-invoker";

export class UrenportaalApiInvokerFactory {
	private _timeEntryInvoker?: TimeEntryInvoker;

	constructor(private readonly _serviceFactory: UrenportaalServiceFactory) {}

	get timeEntryInvoker(): TimeEntryInvoker {
		return (this._timeEntryInvoker ??= new TimeEntryInvoker(this._serviceFactory.timeEntryService));
	}
}
```

📁 `sparta/fixtures/urenportaal-service-factory.ts`

```typescript
import { APIRequestContext } from "@playwright/test";
import { AuthService } from "@urenportaal-api/services/auth-service";
import { TimeEntryService } from "@urenportaal-api/services/time-entry-service";

export class UrenportaalServiceFactory {
	private _authService?: AuthService;
	private _timeEntryService?: TimeEntryService;

	constructor(private readonly _request: APIRequestContext) {}

	get authService(): AuthService {
		return (this._authService ??= new AuthService(this._request));
	}

	get timeEntryService(): TimeEntryService {
		return (this._timeEntryService ??= new TimeEntryService(this._request));
	}
}
```

**c. Invoker.** Acties in bedrijfstaal; geeft de response terug.

📁 `sparta/api/urenportaal/invokers/time-entry-invoker.ts`

```typescript
import { APIResponse } from "@playwright/test";
import { TimeEntryRequest } from "@urenportaal-api/models/time-entry";
import { TimeEntryService } from "@urenportaal-api/services/time-entry-service";

export class TimeEntryInvoker {
	constructor(private readonly _timeEntryService: TimeEntryService) {}

	async registerHours(timeEntry: TimeEntryRequest): Promise<APIResponse> {
		return this._timeEntryService.post(timeEntry);
	}

	async getTimeEntriesForWeek(week: string): Promise<APIResponse> {
		return this._timeEntryService.getByWeek(week);
	}
}
```

**d. Service.** Alleen hier staan het pad en de HTTP-methodes, net zoals selectors alleen in de DomHandler staan.

📁 `sparta/api/urenportaal/services/time-entry-service.ts`

```typescript
import { APIRequestContext, APIResponse } from "@playwright/test";
import { TimeEntryRequest } from "@urenportaal-api/models/time-entry";

export class TimeEntryService {
	private readonly _path = "/api/time-entries";

	constructor(private readonly _request: APIRequestContext) {}

	async post(body: TimeEntryRequest): Promise<APIResponse> {
		return this._request.post(this._path, { data: body });
	}

	async getByWeek(week: string): Promise<APIResponse> {
		return this._request.get(this._path, { params: { week } });
	}

	async delete(id: string): Promise<APIResponse> {
		return this._request.delete(`${this._path}/${id}`);
	}
}
```

**e. Endpoint opzoeken, pas nu.** Verzin nooit paden of veldnamen. Bronnen: de **OpenAPI/Swagger-documentatie**, het **Network-tabblad** in DevTools terwijl je de actie in de UI uitvoert (daar zie je pad, methode, request-body en response), of een bestaande Postman-collectie van het team.

### 6.6 De asserter

📁 `sparta/api/urenportaal/asserters/time-entry-asserter.ts`

```typescript
import { APIResponse, expect } from "@playwright/test";
import { ApiError } from "@urenportaal-api/models/api-error";
import { TimeEntryRequest, TimeEntryResponse } from "@urenportaal-api/models/time-entry";

export class TimeEntryAsserter {
	async expectCreated(response: APIResponse, expected: TimeEntryRequest): Promise<void> {
		expect(response.status()).toBe(201);
		const body = (await response.json()) as TimeEntryResponse;
		expect(body).toMatchObject(expected);
		expect(body.id).toBeTruthy();
	}

	async expectTimeEntryInList(response: APIResponse, expected: TimeEntryRequest): Promise<void> {
		expect(response.status()).toBe(200);
		const body = (await response.json()) as TimeEntryResponse[];
		expect(body).toContainEqual(expect.objectContaining(expected));
	}

	async expectBadRequest(response: APIResponse, message: string): Promise<void> {
		expect(response.status()).toBe(400);
		const body = (await response.json()) as ApiError;
		expect(body.message).toBe(message);
	}
}
```

📁 `sparta/fixtures/urenportaal-api-asserter-factory.ts`

```typescript
import { TimeEntryAsserter } from "@urenportaal-api/asserters/time-entry-asserter";

export class UrenportaalApiAsserterFactory {
	private _timeEntryAsserter?: TimeEntryAsserter;

	get timeEntryAsserter(): TimeEntryAsserter {
		return (this._timeEntryAsserter ??= new TimeEntryAsserter());
	}
}
```

Een API-asserter heeft geen Service nodig: hij krijgt de response als parameter. Hij mag alleen models importeren, en dat bewaakt `api-architecture.spec.ts`.

### 6.7 Waar API-tests anders zijn dan UI-tests

| Onderwerp        | UI-test                                  | API-test                                                                                              |
| ---------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Wachten          | Web-first assertions wachten automatisch | Een response is direct compleet; gewone `expect` volstaat                                             |
| Toestand         | De pagina is de toestand                 | Invoker geeft de response terug; de test geeft hem door aan de asserter                               |
| Testdata         | Enums met losse waarden                  | Getypeerde objecten in `test-data/`                                                                   |
| Opruimen         | Vaak niet nodig                          | Data blijft bestaan. Ruim op via `DELETE` (zie `TimeEntryService.delete`), of maak data uniek per run |
| Parallel draaien | Elke test eigen browsercontext           | Tests delen de backend; vermijd afhankelijkheid van "de lijst is leeg" of van vaste ID's              |
| Foutmeldingen    | Zichtbare tekst                          | Statuscode én body (`message`, foutcodes) controleren                                                 |

### 6.8 Verifiëren

```bash
npm run format
npm run compile
npm run lint
npm run test:framework
npm run test:api        # alle API-tests (met setup-api)
npm test                # UI- én API-tests
```

---

## 7. Hoe Claude kan assisteren

De guard rails die je in hoofdstuk 3 hebt opgezet zijn precies wat AI-ondersteuning betrouwbaar maakt: Claude kan code genereren, en de guard rails vertellen objectief of die code in de architectuur past. Zodra je AI wilt inzetten, maak je de onderstaande bestanden aan. Ze zijn allemaal tekst in je repository, dus het hele team gebruikt dezelfde instructies.

### 7.1 Overzicht

| Bestand                          | Doel                                                             | Wanneer actief                                    |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------- |
| `AGENTS.md`                      | De architectuurregels, geschreven voor AI-agents                 | Gelezen door Claude Code en andere AI-tools       |
| `CLAUDE.md`                      | Projectinstructies voor Claude Code; importeert `AGENTS.md`      | Automatisch bij elke sessie                       |
| `.claude/skills/<naam>/SKILL.md` | Herbruikbare werkwijzen (recepten) voor terugkerende taken       | Op aanvraag (`/naam`) of automatisch als hij past |
| `.claude/agents/<naam>.md`       | Gespecialiseerde subagent, bijvoorbeeld een reviewer             | Als je erom vraagt                                |
| `.claude/settings.json`          | Permissies en hooks (automatische controles)                     | Altijd                                            |
| `.mcp.json`                      | MCP-servers, zoals Playwright MCP om de echte pagina te bekijken | Als Claude de tool nodig heeft                    |

### 7.2 `AGENTS.md` en `CLAUDE.md`

Neem `AGENTS.md` uit deze repository over en pas aan: app-naam (`urenportaal`), aliassen (`@urenportaal-ui/*`, `@urenportaal-api/*`), fixture-namen (`urenportaalUi`, `urenportaalApi`), de API-laag uit [1.3](#13-de-rollen-in-de-api-laag) en de guard rails uit hoofdstuk 3.

Maak daarnaast een korte `CLAUDE.md` die `AGENTS.md` importeert en de werkafspraken vastlegt:

📁 `CLAUDE.md`

```markdown
@AGENTS.md

## Werkafspraken

- Werk outside-in: draai de spec, implementeer alleen de eerste ontbrekende stap, draai opnieuw.
- Verzin nooit selectors, endpoints, veldnamen of foutteksten. Haal ze van de echte pagina
  (Playwright MCP) of uit de OpenAPI-specificatie, of vraag ze aan mij.
- Wijzig nooit een spec in `tests/` zonder dat ik erom vraag: de spec is de specificatie.
- Wijzig nooit iets in `tests/framework-unit-tests/` om een guard rail groen te krijgen.
- Klaar is pas klaar als `npm run compile`, `npm run lint` en `npm run test:framework` groen zijn.
- Lees nooit `.env` of `.auth/**/*.json`.
```

### 7.3 Skills

Een skill is een map in `.claude/skills/` met een `SKILL.md`. De frontmatter (`name`, `description`) bepaalt wanneer Claude hem gebruikt; de inhoud is het recept. Je roept een skill aan met `/<name>`, eventueel met argumenten, of Claude kiest hem zelf als je vraag bij de `description` past. Met `disable-model-invocation: true` kan alleen jij hem starten.

Aanbevolen skills voor een SPARTA-project:

| Skill                   | Doet                                                                                     | Gebruik                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `sparta-volgende-stap`  | Draait een spec, leest de eerste fout en implementeert precies die ene stap, outside-in  | `/sparta-volgende-stap tests/end2end/register-hours.spec.ts` |
| `sparta-nieuwe-pagina`  | Maakt DomHandler/Invoker/Asserter voor een pagina en registreert ze op alle vier plekken | `/sparta-nieuwe-pagina week-overview alleen asserter`        |
| `sparta-nieuw-endpoint` | Maakt Model/Service/Invoker/Asserter voor een API-resource en registreert ze             | `/sparta-nieuw-endpoint time-entries zie openapi.yaml`       |
| `sparta-verifieer`      | Draait format, compile, lint, test:framework en de specs, en rapporteert                 | `/sparta-verifieer`                                          |
| `sparta-review`         | Beoordeelt de huidige wijzigingen op SPARTA-regels, ook wat de guard rails niet vangen   | `/sparta-review`                                             |

Voorbeeld van de belangrijkste:

📁 `.claude/skills/sparta-volgende-stap/SKILL.md`

```markdown
---
name: sparta-volgende-stap
description: Implementeer de eerstvolgende ontbrekende stap van een SPARTA-spec, outside-in. Gebruik dit als een spec in tests/end2end of tests/api rood is omdat een invoker, asserter, service of locator nog niet bestaat.
---

# Volgende SPARTA-stap implementeren

Argument: het pad naar de spec (bijv. `tests/end2end/register-hours.spec.ts`).

1. Lees AGENTS.md als je dat in deze sessie nog niet hebt gedaan.
2. Draai `npx playwright test <spec>` met het juiste project
   (`urenportaal-ui` voor tests/end2end, `urenportaal-api` voor tests/api).
3. Lees de EERSTE fout:
   - `Cannot find module` → maak alleen dat enum/model/test-data-bestand aan.
   - `Cannot read properties of undefined (reading 'x')` → pagina/resource ontbreekt in de facade:
     fixture-type + `use({...})` → factory-getter → klasse → DomHandler/Service (+ factory-getter).
   - `x is not a function` → alleen de methode (en eventueel locator/servicemethode).
4. Implementeer alleen die ene stap. Hergebruik bestaande klassen; maak nooit een tweede
   DomHandler voor een bestaande pagina.
5. Selectors en endpoints: zoek ze op met Playwright MCP of in de OpenAPI-spec.
   Kun je ze niet vinden, STOP en vraag het de gebruiker. Verzin niets.
6. Draai de spec opnieuw en meld: welke stap is nu groen, wat is de volgende fout.
7. Wijzig de spec en de framework-unit-tests nooit.
```

📁 `.claude/skills/sparta-verifieer/SKILL.md`

```markdown
---
name: sparta-verifieer
description: Controleer of het SPARTA-project helemaal in orde is (format, typecheck, lint, guard rails, tests). Gebruik dit voordat werk als klaar wordt gemeld.
---

Draai in deze volgorde en stop bij de eerste fout om die te herstellen:

1. `npm run format`
2. `npm run compile`
3. `npm run lint`
4. `npm run test:framework`
5. `npm test` (of alleen de gewijzigde spec, als de gebruiker dat vraagt)

Rapporteer per stap het resultaat met de exacte aantallen (passed/failed, errors/warnings).
Meld een rode stap eerlijk met de foutmelding; pas nooit een guard rail aan om groen te worden.
```

De skills `sparta-nieuwe-pagina` en `sparta-nieuw-endpoint` beschrijven het recept uit [5.5](#55-de-eerste-stap-volledig-uitgewerkt) en [6.5](#65-de-eerste-stap-volledig-uitgewerkt): welke bestanden, welke naamgeving, de vier registratieplekken. Zet er een kort codevoorbeeld van elk bestandstype in; Claude volgt dan exact jullie stijl.

> **Tip:** Laat Claude een skill niet vanuit het niets schrijven. Doe eerst zelf (zoals in dit document) een pagina en een endpoint met de hand, en laat Claude daarna de skill afleiden uit jouw code: "Maak een skill `sparta-nieuwe-pagina` op basis van hoe `week-overview` is gebouwd." De `skill-creator`-skill kan daarbij helpen.

### 7.4 Een review-subagent

Een subagent werkt in een eigen, schone context. Dat maakt hem geschikt als onafhankelijke reviewer.

📁 `.claude/agents/sparta-reviewer.md`

```markdown
---
name: sparta-reviewer
description: Reviewt wijzigingen in een SPARTA-testproject op architectuur en testkwaliteit. Gebruik na het implementeren van een spec.
tools: Read, Grep, Glob, Bash
---

Je bent reviewer van een SPARTA-testproject. Lees AGENTS.md. Bekijk `git diff` en controleer:

- Selectors alleen in DomHandlers, endpoint-paden alleen in Services.
- Geen `expect` in invokers, geen acties in asserters, web-first assertions in UI-asserters.
- Geen dubbele DomHandler voor een bestaande pagina; hergebruik bestaande methodes.
- Specs: Arrange/Act/Assert, `should ...`-namen, alleen facade-aanroepen, testdata uit enums/test-data.
- API-tests: ruimen ze hun data op, of is de data uniek per run?

Rapporteer bevindingen met bestand:regel en een concreet voorstel. Wijzig zelf niets.
```

Gebruik: "Laat de sparta-reviewer mijn wijzigingen beoordelen."

### 7.5 Hooks: de guard rails automatisch laten draaien

Met hooks voert Claude Code zelf een commando uit op vaste momenten. Zo hoef je niet te vertrouwen op "vergeet niet te testen": de guard rails draaien gewoon.

📁 `.claude/settings.json`

```json
{
	"permissions": {
		"allow": [
			"Bash(npm run compile)",
			"Bash(npm run lint)",
			"Bash(npm run format)",
			"Bash(npm run test:framework)",
			"Bash(npx playwright test:*)"
		],
		"deny": ["Read(./.env)", "Read(./.auth/**/*.json)"]
	},
	"hooks": {
		"PostToolUse": [
			{
				"matcher": "Edit|Write",
				"hooks": [{ "type": "command", "command": "npx tsc --noEmit 1>&2 || exit 2" }]
			}
		],
		"Stop": [
			{
				"hooks": [
					{
						"type": "command",
						"command": "npm run test:framework --silent >/dev/null 2>&1 || { echo 'SPARTA guard rails falen: draai npm run test:framework en herstel de overtreding.' >&2; exit 2; }"
					}
				]
			}
		]
	}
}
```

- **`PostToolUse`** na elke bestandswijziging: de typecheck draait; bij fouten (exit code 2) krijgt Claude de foutmelding direct terug en herstelt hij die.
- **`Stop`** als Claude wil afronden: zijn de guard rails rood, dan kan hij niet stoppen en krijgt hij de opdracht het te herstellen.
- **`permissions`**: veilige commando's zonder telkens toestemming te vragen; geheimen zijn afgeschermd.

Begin eenvoudig. Een typecheck na elke wijziging kan bij een groot project traag worden; dan kun je hem beperken tot de `Stop`-hook. Met `/hooks` in Claude Code zie je welke hooks actief zijn.

### 7.6 Playwright MCP: selectors van de echte pagina

De grootste valkuil bij AI-gegenereerde tests is **verzonnen selectors**. Met de Playwright MCP-server kan Claude zelf een browser openen, door de applicatie navigeren en de echte attributen en teksten uitlezen.

```bash
claude mcp add --scope project playwright -- npx @playwright/mcp@latest
```

Met `--scope project` komt de configuratie in `.mcp.json` en heeft het hele team hem. Vraag daarna bijvoorbeeld: "Open de pagina Uren invoeren met Playwright MCP en zoek de selectors voor het projectveld, het urenveld en de opslaan-knop."

Voor API's werkt een **OpenAPI-specificatie in de repo** (bijv. `docs/openapi.yaml`) het best: verwijs ernaar in `CLAUDE.md`, dan haalt Claude paden en veldnamen daaruit.

### 7.7 Aanbevolen werkwijze met Claude

1. **Jij schrijft het scenario en de spec** (hoofdstuk 5.1–5.2 en 6.1–6.2). Dat is het eigenlijke testontwerp, en dat blijft mensenwerk.
2. **Claude implementeert de lagen**, stap voor stap: `/sparta-volgende-stap tests/end2end/register-hours.spec.ts`. Herhaal tot groen.
3. **Hooks en guard rails bewaken de architectuur** tijdens het werk.
4. **`/sparta-verifieer`** voor de volledige keten, daarna **`sparta-reviewer`** voor een inhoudelijke review.
5. **Jij reviewt de diff** voordat je commit. Let vooral op selectors en verwachte teksten: die bepalen of de test echt iets controleert.

---

## 8. Samenvattende checklist

**Eenmalig, projectopzet:**

- [ ] Lege map, `git init`, `npm init -y`, devDependencies geïnstalleerd, `npx playwright install chromium`
- [ ] Mapstructuur aangemaakt (geen `.gitkeep` onder `sparta/`)
- [ ] Config overgenomen: `.oxlintrc.json`, `.oxfmtrc.json`, `.vscode/`, `.gitignore`
- [ ] `package.json`-scripts, `tsconfig.json` (aliassen), `playwright.config.ts` (setup-, test- en guard-rail-projecten)
- [ ] `.env.example` + `.env`, `configuration/env-vars.ts`, `.auth/test-user-provider.ts`
- [ ] Guard rails overgenomen en gerepareerd (app-naam, suffixcheck, aanhalingstekens)
- [ ] Nieuwe guard rails: `api-architecture.spec.ts`, `layer-content.spec.ts`
- [ ] Fixtures en factories (UI en API), login + `auth-ui-setup.ts` / `auth-api-setup.ts`
- [ ] Nulmeting: `compile`, `lint`, `test:framework` groen
- [ ] `AGENTS.md` aangepast aan de nieuwe app

**Per test:**

- [ ] Scenario in Arrange / Act / Assert, rol gekozen
- [ ] Spec geschreven zoals je hem wilt lezen, bestaande methodes hergebruikt
- [ ] Geïmporteerde enums, models en test data bestaan, zodat de spec laadt
- [ ] Per rode testrun één stap, van buiten naar binnen (fixture → factory → klasse → DomHandler/Service → selector/endpoint)
- [ ] Selectors, endpoints en teksten van de echte applicatie gehaald, niets verzonnen
- [ ] API-tests ruimen hun data op of gebruiken unieke data
- [ ] `format`, `compile`, `lint`, `test:framework` en de tests zijn groen
