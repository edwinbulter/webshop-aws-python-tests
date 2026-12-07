---
name: sparta-e2e
description: Bouw en onderhoud Playwright end-to-end tests (UI en API, TypeScript) volgens de SPARTA-architectuur (Simply Powerful Automated Regression Test Architecture) met DomHandlers, Invokers, Asserters, Services, Models, factories en een fixture-facade (invoke/assert). Gebruik deze skill als de gebruiker een nieuw SPARTA- of Playwright-testproject wil opzetten, een UI-test of API-test wil toevoegen, een spec outside-in groen wil krijgen, een met de Playwright-recorder (codegen / Record new) opgenomen test wil omzetten, of als guard rails in tests/framework-unit-tests falen, ook als het woord SPARTA niet valt maar de repo sparta/, uiTest()/apiTest() of *-dom-handler.ts bevat.
---

# SPARTA e2e-tests (UI en API)

SPARTA is een architectuur, geen library. Het is een Playwright-project waarin elke rol een eigen bestand en laag heeft. Specs lezen als bedrijfstaal. **Guard rails** (`tests/framework-unit-tests/`) controleren de laagregels als gewone Playwright-tests.

## Harde regels (gelden altijd)

1. **Selectors alleen in DomHandlers, endpoints en HTTP-calls alleen in Services.**
2. **Invokers voeren acties uit, asserters verifiëren.** Geen `expect` in een invoker, geen `click`/`fill`/`goto` in een UI-asserter.
3. **Specs (`*.spec.ts` in `tests/`) importeren nooit `@playwright/test`.** Ze bevatten alleen `<app>Ui.invoke.*` / `<app>Ui.assert.*` (of `<app>Api.*`), Arrange / Act / Assert-commentaar en testnamen `should ...`.
4. **De UI-laag en de API-laag importeren elkaar niet.** Invokers en asserters importeren elkaar niet.
5. **`@`-aliassen** (`@fixtures/*`, `@<app>-ui/*`, `@<app>-api/*`, `@auth/*`, `@configuration/*`), nooit `../../`. Bestandsnamen in kebab-case met het rol-suffix (`-dom-handler.ts`, `-invoker.ts`, `-asserter.ts`, `-service.ts`).
6. **Verzin nooit selectors, endpoints, veldnamen of teksten.** Haal ze van de echte applicatie (Playwright MCP, een kort verkenningsscript, DevTools, de OpenAPI-spec). Lukt dat niet, stop dan en vraag het.
7. **Pas nooit een guard rail aan** om groen te worden, en pas een spec van de gebruiker niet aan zonder te vragen.
8. **Lees nooit `.env` of `.auth/**/*.json`**, en zet nooit credentials of URL's in code. Die komen uit `.env` via `configuration/env-vars.ts` en `.auth/test-user-provider.ts`.

## Eerst: het project verkennen

Voordat je iets schrijft:

- Lees `AGENTS.md`, `tsconfig.json` (aliassen) en `playwright.config.ts` (projectnamen).
- Bekijk de mappen `sparta/fixtures/` en `sparta/ui/<app>/` (en eventueel `sparta/api/<app>/`). Noteer de app-naam, de fixture-namen (`<appCamel>Ui`, `<appCamel>Api`) en welke pagina's en resources al bestaan. **Breid bestaande klassen uit, maak nooit een tweede klasse voor dezelfde pagina.**
- Bestaat er nog geen SPARTA-structuur, volg dan _Nieuw project_.

## Werkwijze per taak

| Taak                                                                     | Lees                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Hoe de lagen en de wiring werken (fixture → factory → klasse)            | [references/architectuur.md](references/architectuur.md)                 |
| **Nieuw project** opzetten (starter, login, auth-setup, nulmeting)       | [references/project-opzetten.md](references/project-opzetten.md)         |
| **UI-test** toevoegen of een rode UI-spec groen maken                    | [references/ui-test-bouwen.md](references/ui-test-bouwen.md)             |
| **API-test** toevoegen (models, services, test data, token)              | [references/api-test-bouwen.md](references/api-test-bouwen.md)           |
| **Opname** van de Playwright-recorder omzetten naar SPARTA               | [references/opname-omzetten.md](references/opname-omzetten.md)           |
| Guard rails begrijpen, een rode guard rail herstellen, **reviewen**      | [references/guard-rails.md](references/guard-rails.md)                   |
| Iets gaat raar (lint-config, `.env`, VS Code, sessies, recorder)         | [references/valkuilen.md](references/valkuilen.md)                       |
| CLAUDE.md, hooks, reviewer-agent of Playwright MCP in een project zetten | [references/claude-ondersteuning.md](references/claude-ondersteuning.md) |

Lees alleen de referentie die bij de taak hoort, plus `valkuilen.md` als iets onverwacht faalt.

## De outside-in-lus (kern van elke test)

1. **Scenario** in Arrange / Act / Assert, en de rol kiezen (`uiTest()` = ingelogde standaardgebruiker, `uiTest(Role.Anonymous)` = niet ingelogd).
2. **Spec schrijven zoals je hem wilt lezen**, ook met methodes die nog niet bestaan. Hergebruik wat al bestaat.
3. **Geïmporteerde enums, models en test data meteen aanmaken.** Een ontbrekende import geeft "No tests found" voor de hele spec.
4. **Draaien** met `npx playwright test --project=<app>-ui <spec>` en de **eerste** fout lezen.
5. **Precies die ene stap implementeren**, van buiten naar binnen: fixture-type en `use({...})` → factory-getter → invoker/asserter-methode → DomHandler-locator of Service-methode → de selector of het endpoint van de echte applicatie.
6. Terug naar 4 tot de spec groen is.

## Klaar is pas klaar als

```bash
npm run format && npm run compile && npm run lint && npm run test:framework
npx playwright test --project=<app>-ui <spec>    # of <app>-api; de setup draait mee
```

- `compile` geeft 0 fouten, `lint` 0 fouten, en `test:framework` en de spec zijn groen.
- De grep-controles uit [guard-rails.md](references/guard-rails.md#wat-de-guard-rails-niet-vangen) leveren niets op.
- Draai een nieuwe UI-test bij voorkeur ook met `--repeat-each=3` om flakiness te vangen.
- Rapporteer met de **echte aantallen** (passed/failed, fouten/waarschuwingen). Meld een rode stap met de foutmelding, en meld nooit "klaar" op basis van alleen een groene testrun: Playwright doet geen typecheck.

## Taal en stijl

- Code, testnamen (`should ...`) en methodenamen in het Engels. `describe`-namen en enumwaarden volgen de taal van de applicatie (bijv. Nederlandse knopteksten).
- Uitleg, documentatie en rapportage in de taal van de gebruiker.
- Opmaak: tabs, dubbele aanhalingstekens, printWidth 120 (oxfmt regelt dit met `npm run format`).
