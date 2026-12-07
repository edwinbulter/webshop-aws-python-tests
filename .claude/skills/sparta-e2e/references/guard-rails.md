# Guard rails, verifiëren en reviewen

De guard rails staan in `tests/framework-unit-tests/` en draaien met `npm run test:framework` (het project `sparta-framework-tests`). **Pas ze nooit aan om groen te worden.** Herstel de code.

## Wat elke guard rail controleert

| Bestand                    | Controleert                                                                                                                                                                                                                    | Rood? Zo herstel je het                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `ui-architecture.spec.ts`  | Met ts-morph (echte imports, ook via aliassen): invokers en asserters importeren alleen DomHandlers, DomHandlers geen SPARTA-laag. UI-apps importeren elkaar niet.                                                             | Verplaats de gedeelde code. Een invoker die een asserter nodig heeft? Dan hoort die stap in de spec.   |
| `api-architecture.spec.ts` | Services → models; invokers → services + models; asserters → models; models → niets; test data → models. `sparta/ui` en `sparta/api` importeren elkaar niet.                                                                   | Zet types in `models/`. Een asserter krijgt de response als parameter en heeft geen service nodig.     |
| `layer-content.spec.ts`    | Tekstcontrole: geen `.locator(`/`.getBy*(` in UI-invokers en -asserters, geen `expect(` in invokers, geen `.click/fill/check/selectOption/press/goto(` in UI-asserters, geen `APIRequestContext` in API-invokers en -asserters | Locator naar de DomHandler, controle naar een asserter, actie naar een invoker, HTTP naar een service. |
| `sparta-files.spec.ts`     | Kebab-case bestandsnamen in `sparta/`, alleen `.ts`/`.json`, rol-suffixen (`-dom-handler.ts`, `-invoker.ts`, `-asserter.ts`, `-service.ts`)                                                                                    | Hernoem het bestand. Geen `.gitkeep` of `README.md` onder `sparta/`.                                   |
| `test-files.spec.ts`       | Geen `from "@playwright/test"` (of met enkele aanhalingstekens) in specs, geen `*.test.ts`, kebab-case in `tests/` (`*.spec.ts`, `*.setup.ts` toegestaan)                                                                      | Verplaats de Playwright-code naar de lagen. Een opgenomen testbestand verwijderen.                     |

De app-naam staat in de enum `SpartaUiApp` in `ui-architecture.spec.ts`. Komt er een tweede UI-app bij, zet die er dan bij. **Dat is de enige toegestane wijziging aan een guard rail.**

## Wat de guard rails níet vangen

Draai deze controles zelf. Ze moeten **niets** opleveren (vervang `<app>`):

```bash
# selectors buiten DomHandlers (ook via een andere naam dan page)
grep -rnE "\.locator\(|getBy[A-Z]" sparta/ui/<app>/invokers sparta/ui/<app>/asserters
# controles in invokers
grep -rn "expect" sparta/ui/<app>/invokers sparta/api/<app>/invokers 2>/dev/null
# acties in UI-asserters
grep -rnE "\.(click|fill|check|press|selectOption|goto|hover|dblclick|type)\(" sparta/ui/<app>/asserters
# Playwright of selectors in specs
grep -rnE "@playwright/test|page\.|getBy" tests/end2end tests/api 2>/dev/null
# hardgecodeerde URL's of e-mailadressen in code
grep -rnE "https?://|[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}" sparta tests/end2end tests/api tests/setup 2>/dev/null
# bestanden met een verkeerde naam vallen buiten de architectuurtest
ls sparta/ui/<app>/*/ sparta/api/<app>/*/ 2>/dev/null
```

Andere gaten die alleen een review vangt:

- een **tweede DomHandler** voor een pagina die al bestaat;
- **niet-web-first** controles (`expect(await x.isVisible()).toBe(true)`, of `textContent()` uitlezen en dan vergelijken);
- `waitForTimeout` of vaste sleeps;
- een DomHandler die een enum gebruikt om een selector te bouwen (mag, maar houd het simpel);
- specs zonder Arrange/Act/Assert, testnamen zonder `should`, of controles die niets testen (bijv. alleen `toBeVisible` op de body);
- API-tests die geen data opruimen en ook geen unieke data gebruiken;
- verwachtingen die zijn aangepast om een test groen te krijgen, terwijl de app zich echt anders gedraagt.

## Volledige verificatie

```bash
npm run format          # opmaak; past bestanden aan
npm run compile         # 0 fouten (Playwright zelf doet geen typecheck)
npm run lint            # 0 fouten
npm run test:framework  # alle guard rails groen
npm run test:ui         # of: npx playwright test --project=<app>-ui <spec>; de setup draait mee
npm run test:api        # als er een API-laag is
```

Rapporteer per stap het resultaat met de exacte aantallen. Een rode stap meld je met de foutmelding.

## Review-checklist (voor een diff)

- [ ] Elke nieuwe klasse staat op de juiste plek, met het juiste suffix, en is op alle vier plekken geregistreerd
- [ ] Bestaande pagina's of resources zijn uitgebreid, niet gedupliceerd
- [ ] Selectors komen van de echte pagina; ze zijn stabiel (test-id/rol/label) en niet afgekapt
- [ ] Teksten zijn exact en staan in enums; samengestelde data staat in `test-data/`
- [ ] Wachtmomenten bij asynchrone acties zijn web-first, zonder sleeps
- [ ] De spec leest als bedrijfstaal: Arrange/Act/Assert en `should ...`
- [ ] Geen credentials of URL's in code; `.env.example` is bijgewerkt bij nieuwe variabelen
- [ ] De grep-controles hierboven zijn leeg, en de volledige verificatie is groen
