# SPARTA Architecture — Agent Guide

> **Audience:** AI coding agents working in this repository.
> **Purpose:** Understand the SPARTA test architecture so you generate code that fits the
> layering rules — which are **enforced by unit tests** in `tests/framework-unit-tests/`.
> A change that violates a layer rule will fail CI even if the end-to-end tests pass.

**SPARTA** = **S**imply **P**owerful **A**utomated **R**egression **T**est **A**rchitecture.
It is a Playwright test framework built on a **Page Object Model** split into single-responsibility
roles, wired together with **Factory** + **Facade** + **Command** patterns so that test files read
as plain business language.

This project tests **Urenportaal** in two ways:

- **UI tests** (`tests/end2end/`) drive the browser through `urenportaalUi`.
- **API tests** (`tests/api/`) call the REST API without a browser through `urenportaalApi`.

---

## 1. The roles

### UI layer — `sparta/ui/urenportaal/`

| Role           | Folder / suffix                 | Responsibility                                                                    | May import                     |
| -------------- | ------------------------------- | --------------------------------------------------------------------------------- | ------------------------------ |
| **DomHandler** | `dom-handlers/*-dom-handler.ts` | Holds Playwright `Locator` definitions. The single source of truth for selectors. | **Nothing** from SPARTA layers |
| **Invoker**    | `invokers/*-invoker.ts`         | Performs **actions** (click, fill, navigate).                                     | DomHandlers only               |
| **Asserter**   | `asserters/*-asserter.ts`       | Performs **verifications** (`expect(...)`).                                       | DomHandlers only               |
| **Enum**       | `enums/*.ts`                    | Pure type-safe data (project names, error messages). No logic.                    | (data only)                    |

### API layer — `sparta/api/urenportaal/`

| Role          | Folder / suffix           | Responsibility                                                             | May import         |
| ------------- | ------------------------- | -------------------------------------------------------------------------- | ------------------ |
| **Service**   | `services/*-service.ts`   | Raw HTTP calls on one resource and its path. The only place for endpoints. | Models only        |
| **Invoker**   | `invokers/*-invoker.ts`   | **Actions** in business language; calls services.                          | Services, Models   |
| **Asserter**  | `asserters/*-asserter.ts` | **Verifications** on an `APIResponse`: status code and body.               | Models only        |
| **Model**     | `models/*.ts`             | TypeScript types for request and response. No logic.                       | Nothing            |
| **Test data** | `test-data/*.ts`          | Ready-made request objects (enums cannot hold objects).                    | Models (and enums) |
| **Enum**      | `enums/*.ts`              | Fixed values, such as project codes and error messages.                    | (data only)        |

### The dependency rules (hard constraints)

```
UI:   Invoker ─┐                      API:  Invoker ──► Service ──► Model
               ├──► DomHandler ──► ∅        Asserter ─────────────► Model
      Asserter ┘                            Test data ────────────► Model
```

- Selectors live **only** in DomHandlers; endpoint paths and HTTP calls live **only** in Services.
- Invokers and asserters never import each other.
- The UI layer and the API layer never import each other.
- Enums are data only and may be used anywhere.

---

## 2. Directory layout

```
urenportaal-e2e-tests/
├── .auth/test-user-provider.ts        # Roles and test users (ui/ and api/ state files are generated)
├── configuration/env-vars.ts          # Reads and validates .env
├── sparta/
│   ├── fixtures/
│   │   ├── urenportaal-ui-fixture.ts          # uiTest(role)  → urenportaalUi
│   │   ├── urenportaal-dom-handler-factory.ts
│   │   ├── urenportaal-ui-invoker-factory.ts
│   │   ├── urenportaal-ui-asserter-factory.ts
│   │   ├── urenportaal-api-fixture.ts         # apiTest(role) → urenportaalApi
│   │   ├── urenportaal-service-factory.ts
│   │   ├── urenportaal-api-invoker-factory.ts
│   │   └── urenportaal-api-asserter-factory.ts
│   ├── ui/urenportaal/   dom-handlers/ invokers/ asserters/ enums/
│   └── api/urenportaal/  services/ invokers/ asserters/ models/ test-data/ enums/
├── tests/
│   ├── end2end/                       # UI tests  (*.spec.ts)
│   ├── api/                           # API tests (*.spec.ts)
│   ├── setup/                         # auth-ui-setup.ts, auth-api-setup.ts
│   └── framework-unit-tests/          # The guard rails
├── tsconfig.json
└── playwright.config.ts
```

### Path aliases (from `tsconfig.json`)

Always use these; never write deep relative imports (`../../`).

| Alias                | Resolves to                      |
| -------------------- | -------------------------------- |
| `@fixtures/*`        | `./sparta/fixtures/*`            |
| `@urenportaal-ui/*`  | `./sparta/ui/urenportaal/*`      |
| `@urenportaal-api/*` | `./sparta/api/urenportaal/*`     |
| `@configuration/*`   | `./configuration/*`              |
| `@auth/*`            | `./.auth/*`                      |
| `@framework/*`       | `./tests/framework-unit-tests/*` |

---

## 3. How it wires together

1. A test imports `uiTest` from `@fixtures/urenportaal-ui-fixture` or `apiTest` from
   `@fixtures/urenportaal-api-fixture`.
2. The fixture exposes one facade object with `invoke.<page|resource>` and `assert.<page|resource>`.
3. Factories lazily construct and cache each object (`this._x ??= new X(...)`) and inject the shared
   DomHandler or Service, so an invoker and asserter of one page share the same DomHandler.
4. `uiTest(role)` / `apiTest(role)` select a test user via `TestUserProvider` and load the stored
   browser session or API token, so tests start already authenticated. `Role.Anonymous` yields an
   unauthenticated test; the default is `Role.User`.

### What a test looks like

Tests use **Arrange / Act / Assert**, are named `should ...`, and read as business language —
no Playwright API, no selectors, no endpoints:

```typescript
import { uiTest } from "@fixtures/urenportaal-ui-fixture";
import { Projects } from "@urenportaal-ui/enums/projects";
import { TimeEntryData } from "@urenportaal-ui/enums/time-entry-data";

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
		await urenportaalUi.assert.weekOverview.expectTimeEntry(Projects.CustomerPortal, TimeEntryData.Hours);
	});
});
```

---

## 4. Rules enforced by the guard rails (`tests/framework-unit-tests/`)

Treat these as a lint spec — generated code must satisfy all of them.

| Guard rail                 | Checks                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-architecture.spec.ts`  | Imports between DomHandlers, Invokers and Asserters; no imports between different UI apps                                                    |
| `api-architecture.spec.ts` | Imports between Services, Invokers, Asserters, Models and Test data; UI and API kept apart                                                   |
| `layer-content.spec.ts`    | No selectors in UI invokers/asserters, no `expect` in invokers, no actions in UI asserters, no `APIRequestContext` in API invokers/asserters |
| `sparta-files.spec.ts`     | Kebab-case filenames, only `.ts`/`.json` in `sparta/`, role suffixes (`-dom-handler.ts`, `-invoker.ts`, `-asserter.ts`, `-service.ts`)       |
| `test-files.spec.ts`       | Specs never import `@playwright/test`, no `*.test.ts`, kebab-case names                                                                      |

Only fixtures, factories, DomHandlers, Services, setup files and the framework-unit-tests may import
`@playwright/test`. Test cases never do.

---

## 5. Recipes

### New UI page (e.g. `week-overview`)

1. DomHandler `sparta/ui/urenportaal/dom-handlers/week-overview-dom-handler.ts` — `Locator`s from a `Page`.
2. Invoker and/or Asserter — constructor takes the DomHandler (an invoker also takes `Page` only if it navigates).
3. Enum in `enums/` if constants are needed.
4. Register: lazy getter in `urenportaal-dom-handler-factory.ts`, then in the UI invoker and/or asserter factory.
5. Expose in `urenportaal-ui-fixture.ts`: add to the fixture type and to `invoke` / `assert` in `use({...})`.

### New API resource (e.g. `time-entries`)

1. Models in `sparta/api/urenportaal/models/` for request and response.
2. Service `services/time-entry-service.ts` — the path and the raw HTTP calls on an `APIRequestContext`.
3. Invoker (business actions via the service) and/or Asserter (takes an `APIResponse` as parameter, imports only models).
4. Test data in `test-data/` if a test needs ready-made request objects.
5. Register in `urenportaal-service-factory.ts`, the API invoker/asserter factories and `urenportaal-api-fixture.ts`.

---

## 6. Do / don't

**Do**

- Work outside-in: run the spec, implement only the first missing step, run again.
- Put every selector in a DomHandler and every endpoint in a Service.
- Keep actions in invokers, verifications in asserters.
- Use the `@`-aliases; name files kebab-case with the correct role suffix.
- Take selectors, endpoints and texts from the real application or the OpenAPI spec — never invent them.

**Don't**

- Import `@playwright/test` in a `*.spec.ts` test case.
- Call `page.locator(...)` outside a DomHandler, or make HTTP calls outside a Service.
- Let the UI and API layers import each other.
- Change a guard rail in `tests/framework-unit-tests/` to make it pass.

---

## 7. Running

```bash
npm run compile        # tsc --noEmit type check
npm run lint           # oxlint (type-aware)
npm run format:check   # oxfmt
npm run test:framework # guard rails (project: sparta-framework-tests)
npm run test:ui        # UI tests  (with setup-ui)
npm run test:api       # API tests (with setup-api)
npm test               # UI and API tests
```

Whenever you generate or edit SPARTA code, `npm run compile`, `npm run lint` and
`npm run test:framework` must be green before the work is done.
