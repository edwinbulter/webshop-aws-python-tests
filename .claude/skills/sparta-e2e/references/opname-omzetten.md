# Een recorder-opname omzetten naar SPARTA

Een opname (VS Code _Record new_ of `npx playwright codegen`) is een **spiekbriefje voor selectors en volgorde**, geen eindproduct. Er staan `@playwright/test`, `page.getBy...`, `expect`, URL's en credentials in de spec, en dat breekt de guard rails.

## Recept

### 1. Elke opgenomen regel indelen

Bepaal per regel **de pagina** (of het paginadeel, zoals de header) en **de bestemming**:

| Bestemming                | Herkennen                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locator in een DomHandler | elke `page.getBy...` / `page.locator(...)`                                                                                                                    |
| Actie in een invoker      | `click`, `fill`, `selectOption`, `check`, `goto`                                                                                                              |
| Controle in een asserter  | `expect(...)`. De recorder maakt al web-first assertions, dus die vorm kun je overnemen                                                                       |
| **Naar de auth-setup**    | alles rond inloggen: naar `/login`, e-mailadres en wachtwoord invullen, de login-succesmelding                                                                |
| **Weglaten**              | `.click()` vlak vóór `.fill()` op hetzelfde veld, `press("Tab")`, dubbele asserts, overbodige navigatie                                                       |
| **Vervangen**             | `press("Enter")` om te verzenden → klik op de knop; een `goto` met een volledige URL → `goto("/pad")` met `baseURL`                                           |
| **Toevoegen** (ontbreekt) | wachten op een asynchroon resultaat voordat de volgende stap komt (zie [ui-test-bouwen.md](ui-test-bouwen.md#5-wachten-op-wat-de-app-op-de-achtergrond-doet)) |

Uit deze indeling volgt de lijst van klassen per pagina (DomHandler / Invoker / Asserter). Kijk eerst wat er al bestaat, en breid dat uit.

### 2. Elke selector beoordelen

Neem een opgenomen selector niet blind over. Veelvoorkomende problemen:

| Opgenomen                                                         | Probleem                                                                                     | Beter                                                                                      |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `getByText("Welkome2e-test")`                                     | Teksten rond een `<br>` worden aan elkaar geplakt, en de tekst hangt af van de testgebruiker | Het element erboven, met een test-id (`account-menu`), of een stabiele melding             |
| `getByRole("article").filter({ hasText: "TUNDRIS Bureaulamp," })` | `article` is algemeen, de tekst is afgekapt, `hasText` is een gedeeltelijke match            | `getByTestId("product-card").filter({ has: getByRole("heading", { name, exact: true }) })` |
| `.getByRole("button")` zonder naam                                | Raakt "een" knop; wordt dubbelzinnig zodra er een knop bijkomt                               | `getByRole("button", { name: "In winkelwagen" })`                                          |
| `getByText("...")` op de hele pagina                              | Kan elders op de pagina ook voorkomen                                                        | Eerst het gebied afbakenen (`cartItems.filter({ hasText })`)                               |
| `locator("div:nth-child(3) > span")`                              | Breekt bij elke wijziging in de opmaak                                                       | Test-id, rol of label                                                                      |

Verifieer twijfelgevallen op de echte pagina met `scripts/verken-pagina.mjs`, Playwright MCP of _Pick locator_. Afgekapte teksten worden een enum met de **volledige** tekst.

### 3. Spec schrijven in bedrijfstaal

- Wat test het scenario eigenlijk? Dat is de **Act**. De rest is Arrange (voorbereiding) of Assert.
- Kies een `should ...`-naam die het gedrag beschrijft, niet `"test"`.
- Geen inloggen in de spec: `uiTest()` start ingelogd. Test je het inloggen zelf, gebruik dan `uiTest(Role.Anonymous)`.
- Zet de spec in `tests/end2end/<feature>.spec.ts`, en niet in `test-1.spec.ts`.

### 4. Inloggen naar de auth-setup

Zie [project-opzetten.md](project-opzetten.md#4-de-eerste-pagina-login--auth-setup). De controle van de opname na het inloggen (bijv. `flash-success`) wordt `expectLoggedIn()` in de setup. **Credentials uit de opname horen in `.env`**, niet in code. Heeft de gebruiker met een ander account opgenomen dan in `.env` staat, meld dat dan.

### 5. De lagen invullen en registreren

Volg [ui-test-bouwen.md](ui-test-bouwen.md) §3 en §6. Werk outside-in: draai de nieuwe spec, en implementeer telkens de eerste ontbrekende stap. Neem daarbij de (verbeterde) selector uit de opname over.

### 6. Afronden

- Verwijder het opgenomen bestand. Blijft het staan, dan faalt `test-files.spec.ts` op de `@playwright/test`-import.
- Draai de keten uit SKILL.md (_Klaar is pas klaar_) en de grep-controles, ook `grep -rnE "https?://|@[a-z0-9.-]+\.[a-z]{2,}" tests/end2end sparta` voor achtergebleven URL's en e-mailadressen.
- Draai de test een paar keer (`--repeat-each=3`). Een opname mist vaak wachtmomenten.

## Tips voor de gebruiker bij het opnemen

- Blijf tijdens het opnemen in het testbestand. De VS Code-extensie schrijft in de **actieve editor**, ook als dat een ander bestand is.
- _Record new_ opent geen browser als de `testDir` van het geselecteerde project niet bestaat (bijv. `tests/end2end/`).
- Neem controles op met _Assert visibility_ of _Assert text_ in de recorder-toolbar.
- Neem één scenario per opname op.

Een uitgebreid uitgewerkt voorbeeld, als document voor mensen, staat in de repo waaruit deze skill komt (`webshop-aws-python-tests`, bestand `docs/opgenomen-test-omzetten-naar-sparta.md`, over de Nordic Wonen-webshop).
