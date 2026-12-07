# Valkuilen (in de praktijk tegengekomen)

Elk punt hieronder is in een echt SPARTA-project opgetreden en opgelost. Per punt: het symptoom, de oorzaak en de oplossing.

## Configuratie en tooling

**`npm run lint` → `Rule 'no-empty-pattern' not found in plugin 'oxc'`**

- Oorzaak: een `.oxlintrc.json` met `"oxc/no-empty-pattern": "off"`. Die regel bestaat niet in recente oxlint-versies. oxlint leest ook **geneste** configbestanden, dus een kopie van een starter in `docs/` breekt de lint van de hele repo.
- Oplossing: verwijder die regel en laat `"no-empty-pattern": "off"` staan. Zet geen configbestanden met een punt in submappen. De starter van deze skill slaat ze daarom op als `dot-*.tmpl`.

**Geen enkele test laadt, met een envalid-fout over een ontbrekende variabele (bijv. `API_BASE_URL`)**

- Oorzaak: `configuration/env-vars.ts` valideert alle variabelen zodra een fixture het bestand importeert, ook variabelen die de UI-tests niet gebruiken.
- Oplossing: vul `.env` aan, en houd `.env.example` gelijk aan `env-vars.ts`. Heeft het project geen API-laag, haal de variabele dan ook uit `env-vars.ts` weg (`init-sparta.mjs --ui-only` doet dat al).

**`package.json` heeft geen scripts, terwijl de werkwijze `npm run compile` enz. verwacht**

- Oplossing: `init-sparta.mjs` voegt ze toe. Met de hand: zie `mergePackageJson()` in het script.

**`npm run format:check` meldt AGENTS.md, tsconfig.json en package.json na het opzetten**

- Oorzaak: de breedte van tabellen en de JSON-inspringing hangen af van de app-naam.
- Oplossing: draai één keer `npm run format`.

**De asserter-factory geeft een typefout in de fixture**

- Oorzaak: een oud skelet waarin de asserter-factory een `Page` krijgt, terwijl de fixture er een DomHandler-factory aan meegeeft.
- Oplossing: `constructor(private readonly _domHandlerFactory: <App>DomHandlerFactory) {}`. Een asserter-factory krijgt nooit een `Page`.

**Lint-waarschuwing `invokerFactory`/`asserterFactory is declared but never used`**

- Dit is normaal zolang de facades leeg zijn. De waarschuwing verdwijnt bij de eerste registratie.

**`.gitkeep` onder `sparta/` → `sparta-files.spec.ts` faalt**

- Alleen `.ts`/`.json` zijn toegestaan onder `sparta/`. Maak een map pas aan als het eerste bestand erin komt. Onder `tests/` mag een `.gitkeep` wel.

## Login en sessies

**De setup draait niet of staat op de verkeerde plek**

- `setup-ui` zoekt `tests/setup/auth-ui-setup.ts`. Een bestand in `tests/` zelf, of met een andere naam, wordt niet uitgevoerd. Dan ontbreekt de sessie, of er wordt een oude gebruikt.

**Tests gebruiken nog de oude gebruiker nadat `.env` is gewijzigd**

- Oorzaak: de opgeslagen sessie `.auth/ui/user-user.json` is niet ververst. In de VS Code-extensie draaide `setup-ui` niet mee toen dat project onder _Playwright → Projects_ niet was aangevinkt. De test hergebruikte daardoor stilletjes de oude sessie. Controleer dat aan de wijzigingstijd van het sessiebestand, niet aan de inhoud.
- Oplossing: vink `setup-ui` aan in VS Code, of draai `npm run test:ui` / `npx playwright test --project=setup-ui` in de terminal. Controleer daarna wie er ingelogd is, bijvoorbeeld met `scripts/verken-pagina.mjs <url> --state .auth/ui/user-user.json`.

**Alle tests falen vreemd na een mislukte login**

- Oorzaak: de setup sloeg `storageState` op zonder te controleren of het inloggen gelukt was.
- Oplossing: zet `expectLoggedIn()` (een web-first controle op een melding of het accountmenu) vóór `context.storageState(...)`.

## Recorder en VS Code

**"Record new" opent geen browser**

- Oorzaak: de `testDir` van het geselecteerde project bestaat niet (bijv. `tests/end2end/`), dus de extensie kan het nieuwe testbestand niet aanmaken. In de Test Explorer staan de projecten dan als "disabled", met "No tests found".
- Oplossing: maak de map aan (het init-script doet dat) en klik op _Refresh_ in het Testing-paneel.

**Opgenomen code komt in een ander bestand terecht**

- Oorzaak: de recorder schrijft in de **actieve editor**. Klik je tijdens het opnemen op een ander bestand, dan komt de code daar.
- Oplossing: blijf in het testbestand. Herstel met Cmd/Ctrl+Z, of via de _Timeline_ (lokale geschiedenis) bij bestanden die nog niet in git staan.

**De opname bevat `getByText("Welkome2e-test")` of afgekapte teksten ("TUNDRIS Bureaulamp,")**

- `<br>` levert geen spatie op in de tekstinhoud, en de recorder kapt lange teksten af. Zie de selectortabel in [opname-omzetten.md](opname-omzetten.md).

## Specs en testruns

**`No tests found` voor een spec die er duidelijk staat**

- Oorzaak: een geïmporteerd bestand (enum, model of test data) bestaat nog niet, waardoor de hele spec niet laadt. Of het project heeft geen bestanden in zijn `testDir`.
- Oplossing: maak de geïmporteerde bestanden eerst aan. Controleer met `npx playwright test --list --project=<app>-ui`.

**Een test is af en toe rood na "In winkelwagen" of een andere knop**

- Oorzaak: de knop doet een asynchroon request (htmx/fetch), en de volgende stap gaat te vroeg verder.
- Oplossing: voeg een web-first controle op het resultaat toe ("Toegevoegd ✓"), nooit `waitForTimeout`.

**Groene testrun, toch fout**

- Playwright doet geen typecheck. Draai altijd `npm run compile`.

## Testen tegen een gedeelde of live omgeving

- Demo- of testaccounts zijn vaak gedeeld. Anderen kunnen tegelijk de winkelwagen, het profiel of de voorraad wijzigen. Controleer wat **jij** hebt toegevoegd, niet totalen, en ruim je eigen toestand op.
- Geplaatste bestellingen en andere data blijven staan. Beperk tests die blijvende data maken.
- Geen destructieve flows (account verwijderen, wachtwoord wijzigen) op gedeelde accounts.
- Registratie met een echte e-mailverificatie is niet volledig te automatiseren zonder een test-mailbox. Gebruik bestaande testaccounts.
- Asynchrone verwerking aan de serverkant (queues, events): wacht met web-first assertions (`toHaveText` met een ruimere `timeout`), nooit met vaste sleeps.
