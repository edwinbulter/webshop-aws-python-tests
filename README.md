# 🧪 Nordic Wonen — e2e-tests volgens SPARTA

Dit project bevat **end-to-end UI-tests voor de Nordic Wonen-webshop**. De applicatie zelf staat in een aparte repository:

- **Applicatie:** [github.com/edwinbulter/webshop-aws-python](https://github.com/edwinbulter/webshop-aws-python)
- **Live demo (testomgeving):** [webshop-aws-python.kabulter.click](https://webshop-aws-python.kabulter.click)

## 🎯 Doel

Het doel is om **achteraf** e2e-tests te schrijven voor een applicatie die al bestaat. De tests zijn dus niet samen met de applicatie ontwikkeld. Ze leggen het gedrag vast dat de webshop nu heeft.

Dit is een **oefenproject**: het belangrijkste doel is ervaring opdoen met het **SPARTA**-framework (_Simply Powerful Automated Regression Test Architecture_). SPARTA is geen library, maar een architectuur met conventies en guard rails bovenop Playwright (TypeScript). Een test leest als bedrijfstaal. De technische details, zoals selectors en `expect`, staan in kleine klassen met één verantwoordelijkheid.

Hoe je zo'n project opzet, staat in [`docs/nieuw-sparta-project-opzetten.md`](docs/nieuw-sparta-project-opzetten.md). Deze repository volgt die handleiding, met Nordic Wonen in plaats van het voorbeeld "Urenportaal".

De huidige SPARTA-tests zijn opgezet volgens [`docs/opgenomen-test-omzetten-naar-sparta.md`](docs/opgenomen-test-omzetten-naar-sparta.md). Eerst is met de Playwright-recorder een test opgenomen op de live webshop. Daarna is die opname stap voor stap omgezet naar de SPARTA-lagen: de auth-setup, de DomHandlers, invokers en asserters, en de spec [`tests/end2end/winkelwagen.spec.ts`](tests/end2end/winkelwagen.spec.ts). Het document gebruikt dezelfde code als deze repository.

## 📐 Scope en uitgangspunten

- **Alleen UI-tests.** De API-laag uit de handleiding (hoofdstuk 6: services, models en test data) wordt niet gebouwd. Nordic Wonen heeft ook geen JSON-REST-API: de server geeft HTML-fragmenten terug voor HTMX.
- **Alleen tegen de live AWS-omgeving.** De tests draaien tegen [webshop-aws-python.kabulter.click](https://webshop-aws-python.kabulter.click). De applicatie wordt niet lokaal of in een pipeline opgestart. Nordic Wonen is een proof of concept en de live demo is de enige omgeving, dus dat is hier acceptabel.

Testen tegen de live demo heeft wel gevolgen voor hoe je de tests schrijft:

- **Gedeelde demo-accounts.** De klant- en admin-accounts zijn openbaar. Andere bezoekers kunnen tegelijk de winkelwagen, het profiel of de voorraad wijzigen. Maak tests daarom zo onafhankelijk mogelijk van de bestaande toestand. Controleer bijvoorbeeld wat je zelf hebt toegevoegd, niet het totaal.
- **Data blijft staan.** Geplaatste bestellingen worden niet opgeruimd. Houd het aantal tests dat bestellingen plaatst beperkt.
- **Registreren vraagt een echte e-mailcode.** Cognito stuurt live een verificatiemail. Een volledig geautomatiseerde registratietest is daardoor niet mogelijk zonder een test-mailbox. Tests gebruiken daarom de bestaande demo-accounts.
- **Geen destructieve flows** zoals het verwijderen van een account (`/account/delete`) op de gedeelde demo-accounts.
- **Asynchrone verwerking.** Na het afrekenen gaat een order via EventBridge en SQS van "In afwachting van betaling" naar "In behandeling". Tests die op die status controleren, moeten erop wachten met de automatische retry van Playwright (`expect(...).toHaveText(...)`) en niet met een vaste `waitForTimeout`.

## 🛍 Wat wordt er getest?

Nordic Wonen is een serverless webshop voor bureaulampen. De functionaliteit om via de UI te testen:

- **Catalogus:** bladeren, sorteren op prijs, filteren op kleur
- **Winkelwagen en afrekenen:** als gast of als ingelogde klant
- **Klantomgeving:** inloggen, profiel en adressen beheren, bestellingen inzien, een bestelling annuleren of een retour melden
- **Admin-backoffice:** dashboard, orderbeheer en retourverwerking, product- en voorraadbeheer, klantenbeheer

## 🏛 Opzet volgens SPARTA

Het project gebruikt de mapstructuur uit hoofdstuk 2 van de handleiding, zonder de API-laag:

```
webshop-aws-python-tests/
├── .auth/                  # test-user-provider.ts: rollen (gast, klant, admin) en testgebruikers
├── configuration/          # env-vars.ts: .env inlezen en valideren
├── sparta/
│   ├── fixtures/           # uiTest(role) → nordicwonenUi, plus de DomHandler-, Invoker- en Asserter-factory
│   └── ui/nordicwonen/     # dom-handlers/, invokers/, asserters/, enums/
├── tests/
│   ├── end2end/            # UI-tests (*.spec.ts)
│   ├── setup/              # auth-ui-setup.ts: inloggen en de sessie opslaan per rol
│   └── framework-unit-tests/  # de guard rails
└── docs/                   # handleidingen over SPARTA
```

De verdeling in lagen:

| Laag           | Verantwoordelijkheid                                         |
| -------------- | ------------------------------------------------------------ |
| **DomHandler** | De `Locator`s van één pagina: de enige plek voor selectors   |
| **Invoker**    | Acties in bedrijfstaal, zoals klikken, invullen en bestellen |
| **Asserter**   | Verificaties met `expect(...)`                               |
| **Enum**       | Vaste testdata, zoals productnamen, kleuren en meldingen     |

**Guard rails** in `tests/framework-unit-tests/` controleren deze regels automatisch: welke laag welke andere laag mag importeren, wat er in een laag mag staan, en hoe bestanden heten. Daarnaast vangen `compile` (TypeScript), `lint` (oxlint) en `format:check` (oxfmt) fouten en stijlafwijkingen.

## ✍️ Werkwijze

Tests worden **outside-in** geschreven (hoofdstuk 5 van de handleiding):

1. Schrijf het scenario uit in Arrange / Act / Assert en kies een rol.
2. Schrijf de spec zoals je hem wilt lezen en hergebruik bestaande methodes.
3. Draai de test en implementeer per rode testrun één ontbrekende stap, van buiten naar binnen: fixture → factory → klasse → DomHandler → selector.
4. Haal selectors en teksten altijd uit de **live** Nordic Wonen-site. Verzin ze niet.
5. Een test is klaar als `format`, `compile`, `lint`, `test:framework` en de test zelf groen zijn.

Begin je liever met een opname? Neem het scenario op met de Playwright-recorder en zet het om volgens [`docs/opgenomen-test-omzetten-naar-sparta.md`](docs/opgenomen-test-omzetten-naar-sparta.md). Gebruik de opname dan als spiekbriefje voor selectors, niet als eindproduct.

## 🚀 Aan de slag

```bash
npm install
npx playwright install chromium
cp .env.example .env        # basis-URL van de live demo en de testgebruikers
npm run test:framework      # guard rails
npm run test:ui             # UI-tests tegen de live demo (met de login-setup)
```

De basis-URL en de inloggegevens van de testgebruikers komen uit `.env`. Dat bestand staat niet in git. De demo-accounts staan beschreven in de README van de [webshop-repository](https://github.com/edwinbulter/webshop-aws-python).

## 🤖 Claude-skill `sparta-e2e`

In [`.claude/skills/sparta-e2e/`](.claude/skills/sparta-e2e/SKILL.md) staat een herbruikbare skill voor Claude Code. Hij bundelt de kennis uit deze repository: de handleidingen, de werkende Nordic Wonen-code en de valkuilen die we onderweg tegenkwamen. Claude gebruikt hem vanzelf bij vragen over SPARTA-tests, of je roept hem aan met `/sparta-e2e`.

Wat de skill doet:

- **Een nieuw SPARTA-project opzetten**, voor UI en API of alleen UI. Het script `scripts/init-sparta.mjs <map> <app-naam> [--ui-only]` zet de config, de guard rails, de fixtures en de npm-scripts neer, en overschrijft nooit bestaande bestanden.
- **UI- en API-tests outside-in bouwen**, met kant-en-klare voorbeelden per laag.
- **Een opname van de Playwright-recorder omzetten** naar SPARTA.
- **Verifiëren en reviewen**: guard rails, grep-controles voor wat de guard rails niet vangen, en een review-checklist.
- **Selectors van de echte pagina ophalen** met `scripts/verken-pagina.mjs <url>`, zodat er niets verzonnen wordt.

Wil je de skill in een ander project gebruiken? Kopieer dan de hele map `.claude/skills/sparta-e2e/` naar dat project.

## 📚 Documentatie

- [`docs/nieuw-sparta-project-opzetten.md`](docs/nieuw-sparta-project-opzetten.md): een nieuw SPARTA-testproject opzetten (leidend voor dit project; hoofdstuk 6 over API-tests valt buiten de scope)
- [`docs/opgenomen-test-omzetten-naar-sparta.md`](docs/opgenomen-test-omzetten-naar-sparta.md): een test die met de Playwright-recorder is opgenomen, omzetten naar SPARTA. Dit document is de basis van de huidige tests.
- [`docs/tests-bouwen-met-sparta.md`](docs/tests-bouwen-met-sparta.md): uitgebreide outside-in uitwerking op saucedemo

> De handleidingen komen uit de SPARTA-trainingsrepository. Verwijzingen daarin naar bestanden als `FRAMEWORK.md`, `AGENTS.md` en `SETUP.md` gaan over die repository, niet over dit project.
