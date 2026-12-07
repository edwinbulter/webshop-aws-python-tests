# Een nieuw SPARTA-project opzetten

Het doel is een project waarin `compile`, `lint` en `test:framework` groen zijn, er een werkende login-setup is, en de eerste spec outside-in gebouwd kan worden.

## 1. Vooraf vragen of uitzoeken

- **App-naam** in kebab-case (de mapnaam onder `sparta/ui/`), bijv. `nordicwonen`. Deze komt terug in de aliassen, de Playwright-projecten en de klassenamen.
- **UI en API, of alleen UI?** Heeft de app geen JSON-API (bijv. server-side HTML of HTMX), kies dan alleen UI (`--ui-only`).
- **Omgeving**: de basis-URL en of het een gedeelde of live omgeving is (zie [valkuilen.md](valkuilen.md#testen-tegen-een-gedeelde-of-live-omgeving)).
- **Rollen en testaccounts** (standaardgebruiker, admin, ...). De gebruiker zet de credentials zelf in `.env`.
- **Het test-id-attribuut** van de app (`data-testid`, `data-test`, `data-cy` of geen).

## 2. Starter neerzetten

Vanuit de projectmap (eventueel na `git init` en `npm init -y`):

```bash
node <skill-map>/scripts/init-sparta.mjs . <app> [--ui-only]
npm install --save-dev @playwright/test @types/node typescript dotenv envalid ts-morph oxlint oxlint-tsgolint oxfmt
npx playwright install chromium
cp .env.example .env     # de gebruiker vult de echte waarden in
npm run format
```

Het script:

- schrijft de config (`tsconfig.json` met aliassen, `playwright.config.ts` met de projecten `setup-ui`, `<app>-ui`, `sparta-framework-tests`, en zonder `--ui-only` ook `setup-api` en `<app>-api`);
- schrijft `.oxlintrc.json`, `.oxfmtrc.json`, `.gitignore`, `.vscode/`, `.env.example`, `configuration/env-vars.ts`, `.auth/test-user-provider.ts`, `AGENTS.md`, de vijf guard rails en lege fixtures en factories;
- maakt `tests/end2end/`, `tests/setup/` (en `tests/api/`) aan;
- voegt de npm-scripts toe aan `package.json`.

Het overschrijft niets: bestaat een bestand al, dan stopt het met een lijst. Voeg die inhoud dan met de hand samen vanuit `assets/starter/`. Daar zijn bestanden opgeslagen als `*.tmpl`, met `dot-` in plaats van een punt aan het begin, en met de placeholders `{{app}}`, `{{App}}` en `{{appCamel}}`.

**Pas daarna aan wat bij de app hoort:**

- `playwright.config.ts`: `locale`. Gebruikt de app `data-test` of `data-cy`, zet dan `use: { testIdAttribute: "data-test" }`, zodat `getByTestId` werkt.
- `.auth/test-user-provider.ts`, `configuration/env-vars.ts` en `.env.example`: extra rollen (bijv. `Admin` met `ADMIN_USERNAME`/`ADMIN_PASSWORD`).
- `AGENTS.md`: controleer de namen. Gebruikt het project geen API-laag, haal dan de API-secties weg of markeer ze als niet van toepassing.

## 3. Nulmeting

```bash
npm run compile         # 0 fouten
npm run lint            # alleen waarschuwingen: invokerFactory/asserterFactory nog ongebruikt
npm run test:framework  # alles groen (ook zonder pagina's)
```

Begin nooit met rode basiscontroles, want dan weet je later niet wat jij kapot hebt gemaakt. Een fout in `envalid` ("Missing environment variable") betekent dat `.env` onvolledig is. Zie [valkuilen.md](valkuilen.md).

## 4. De eerste pagina: login + auth-setup

De meeste tests starten ingelogd. Het project `setup-ui` logt één keer in en bewaart de sessie. Daarvoor heb je eerst de loginpagina nodig.

**Selectors ophalen (nooit raden):**

```bash
node <skill-map>/scripts/verken-pagina.mjs <BASE_URL>/login
```

Of gebruik Playwright MCP, _Pick locator_ in VS Code, of `npx playwright codegen <url>`. Kijk ook naar wat er na het inloggen verschijnt (een melding, een accountmenu). Dat wordt de controle dat de login gelukt is.

**Bestanden** (voorbeeld uit een echt project, de Nordic Wonen-webshop):

```typescript
// sparta/ui/<app>/dom-handlers/login-dom-handler.ts

import { Locator, Page } from "@playwright/test";

export class LoginDomHandler {
	readonly inputEmail: Locator;
	readonly inputPassword: Locator;
	readonly btnLogin: Locator;

	constructor(private readonly _page: Page) {
		this.inputEmail = this._page.getByLabel("E-mailadres");
		this.inputPassword = this._page.getByLabel("Wachtwoord");
		this.btnLogin = this._page.getByRole("button", { name: "Inloggen" });
	}
}
```

```typescript
// sparta/ui/<app>/invokers/login-invoker.ts: navigeert zelf, dus krijgt ook de Page

import { LoginDomHandler } from "@<app>-ui/dom-handlers/login-dom-handler";
import { Page } from "@playwright/test";

export class LoginInvoker {
	constructor(
		private readonly _page: Page,
		private readonly _loginDomHandler: LoginDomHandler
	) {}

	async navigateToLogin(): Promise<void> {
		await this._page.goto("/login");
	}

	async login(email: string, password: string): Promise<void> {
		await this.navigateToLogin();
		await this._loginDomHandler.inputEmail.fill(email);
		await this._loginDomHandler.inputPassword.fill(password);
		await this._loginDomHandler.btnLogin.click();
	}
}
```

```typescript
// sparta/ui/<app>/dom-handlers/header-dom-handler.ts: paginadeel dat op elke pagina staat

import { Locator, Page } from "@playwright/test";

export class HeaderDomHandler {
	readonly lnkCart: Locator;
	readonly accountMenu: Locator;
	readonly flashSuccess: Locator;

	constructor(private readonly _page: Page) {
		this.lnkCart = this._page.getByRole("link", { name: "Winkelwagen" });
		this.accountMenu = this._page.getByTestId("account-menu");
		this.flashSuccess = this._page.getByTestId("flash-success");
	}
}
```

```typescript
// sparta/ui/<app>/asserters/header-asserter.ts

import { HeaderDomHandler } from "@<app>-ui/dom-handlers/header-dom-handler";
import { expect } from "@playwright/test";

export class HeaderAsserter {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async expectLoggedIn(): Promise<void> {
		await expect(this._headerDomHandler.flashSuccess).toHaveText("Ingelogd.");
		await expect(this._headerDomHandler.accountMenu).toBeVisible();
	}
}
```

```typescript
// tests/setup/auth-ui-setup.ts: geen spec, dus @playwright/test en directe klassen mogen hier

import { HeaderAsserter } from "@<app>-ui/asserters/header-asserter";
import { HeaderDomHandler } from "@<app>-ui/dom-handlers/header-dom-handler";
import { LoginDomHandler } from "@<app>-ui/dom-handlers/login-dom-handler";
import { LoginInvoker } from "@<app>-ui/invokers/login-invoker";
import { Role, TestUser, TestUserProvider } from "@auth/test-user-provider";
import { uiTest as setup } from "@fixtures/<app>-ui-fixture";
import { Browser, BrowserContextOptions } from "@playwright/test";

setup(Role.Anonymous)("authenticate and store ui user state", async ({ browser, contextOptions }) => {
	await loginAndSaveStorageState(browser, contextOptions, TestUserProvider.getTestUser(Role.User));
});

async function loginAndSaveStorageState(browser: Browser, contextOptions: BrowserContextOptions, testUser: TestUser) {
	const context = await browser.newContext(contextOptions);
	const page = await context.newPage();

	const loginInvoker = new LoginInvoker(page, new LoginDomHandler(page));
	await loginInvoker.login(testUser.username!, testUser.password!);
	await new HeaderAsserter(new HeaderDomHandler(page)).expectLoggedIn();

	await context.storageState({ path: testUser.authFileUi });
	await context.close();
}
```

- **Controleer altijd dat de login gelukt is vóór `storageState`.** Anders bewaar je een sessie zonder login en falen later alle tests met een onduidelijke fout.
- Het bestand moet in `tests/setup/` staan en `auth-ui-setup.ts` heten, want daar zoekt het project `setup-ui` op.
- Meerdere rollen? Roep `loginAndSaveStorageState` per rol aan, in een aparte `setup(...)`-test per rol.
- Registreer `LoginDomHandler`, `LoginInvoker`, `HeaderDomHandler` en `HeaderAsserter` ook in de factories en de fixture (`invoke.login`, `assert.header`). Dan kan een spec met `uiTest(Role.Anonymous)` het inloggen zelf testen.
- Bij SSO of MFA: vraag om een testaccount zonder MFA, of een test-endpoint. Ga niet om MFA heen werken.

Voor de API-login (`tests/setup/auth-api-setup.ts`, met het token in `.auth/api/`): zie [api-test-bouwen.md](api-test-bouwen.md#auth-setup-voor-de-api).

## 5. Controleren

```bash
npm run compile && npm run lint && npm run test:framework
npx playwright test --project=setup-ui     # moet slagen; maakt .auth/ui/user-user.json
```

Daarna de eerste spec bouwen volgens [ui-test-bouwen.md](ui-test-bouwen.md).

## Optioneel

- `knip` (ongebruikte exports opsporen): `npm i -D knip`, met de config `{ playwright: { config: ["playwright.config.ts"], entry: ["**/*@(setup|spec).ts"] } }`.
- Claude-ondersteuning in het project (CLAUDE.md, hooks, reviewer, Playwright MCP): [claude-ondersteuning.md](claude-ondersteuning.md).
