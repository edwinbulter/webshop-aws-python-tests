# 🎥 Een opgenomen Playwright-test omzetten naar SPARTA

Met de Playwright-recorder (_Record new_ in VS Code of `npx playwright codegen`) heb je in een paar minuten een werkende test. Maar zo'n opname past niet in SPARTA: selectors, acties en controles staan allemaal door elkaar in één testbestand. Deze handleiding laat stap voor stap zien hoe je een opname omzet naar een test die aan de SPARTA-regels voldoet.

Het voorbeeld is een echte opname tegen de **Nordic Wonen-webshop**: inloggen, een bureaulamp in de winkelwagen leggen en de winkelwagen weer legen. Alle code in dit document komt letterlijk uit de werkende bestanden in deze repository.

**Voor wie:** testautomatiseerders die de recorder gebruiken en de basis van SPARTA kennen.

**Meer achtergrond:**

- [`AGENTS.md`](../AGENTS.md): de lagen en regels van SPARTA
- [`tests-bouwen-met-sparta.md`](tests-bouwen-met-sparta.md): een test vanaf nul opbouwen (outside-in)
- [`nieuw-sparta-project-opzetten.md`](nieuw-sparta-project-opzetten.md): fixtures, factories en de auth-setup opzetten

---

## 🗺 Inhoud

1. [De opname](#de-opname)
2. [Stap 1: De opname ontleden](#stap-1-de-opname-ontleden)
3. [Stap 2: Recorder-selectors beoordelen](#stap-2-recorder-selectors-beoordelen)
4. [Stap 3: De spec schrijven zoals je hem wilt lezen](#stap-3-de-spec-schrijven-zoals-je-hem-wilt-lezen)
5. [Stap 4: Inloggen verhuist naar de auth-setup](#stap-4-inloggen-verhuist-naar-de-auth-setup)
6. [Stap 5: De lagen invullen](#stap-5-de-lagen-invullen)
7. [Stap 6: Registreren in factories en fixture](#stap-6-registreren-in-factories-en-fixture)
8. [Stap 7: Verifiëren](#stap-7-verifiëren)
9. [Tips bij het opnemen](#-tips-bij-het-opnemen)
10. [Checklist: van opname naar SPARTA](#-checklist-van-opname-naar-sparta)

---

## De opname

📁 `tests/end2end/test-1.spec.ts`, zoals de recorder hem maakte:

```typescript
import { test, expect } from "@playwright/test";

test("test", async ({ page }) => {
	await page.goto("https://webshop-aws-python.kabulter.click/");
	await page.getByTestId("nav-login").click();
	await page.getByRole("textbox", { name: "E-mailadres" }).click();
	await page.getByRole("textbox", { name: "E-mailadres" }).fill("e2e-test@demo.nl");
	await page.getByRole("textbox", { name: "E-mailadres" }).press("Tab");
	await page.getByRole("textbox", { name: "Wachtwoord" }).fill("********");
	await page.getByRole("textbox", { name: "Wachtwoord" }).press("Enter");
	await expect(page.getByTestId("flash-success")).toBeVisible();
	await expect(page.getByText("Welkome2e-test")).toBeVisible();
	await page.getByRole("article").filter({ hasText: "TUNDRIS Bureaulamp," }).getByRole("button").click();
	await page.getByRole("link", { name: "Winkelwagen" }).click();
	await expect(page.getByText("TUNDRIS Bureaulamp,")).toBeVisible();
	await page.getByRole("button", { name: "Winkelwagen legen" }).click();
	await expect(page.getByTestId("cart-empty")).toBeVisible();
	await expect(page.getByTestId("cart-empty")).toBeVisible();
});
```

Wat er niet aan klopt volgens SPARTA:

- De spec importeert `@playwright/test`. De guard rail `test-files.spec.ts` laat dat falen.
- Selectors (`page.getBy...`) staan in de test in plaats van in een DomHandler.
- Controles (`expect`) staan in de test in plaats van in een asserter.
- De URL, het e-mailadres en het wachtwoord staan hard in de code in plaats van in `.env`.
- Elke test zou opnieuw via het scherm inloggen, terwijl SPARTA één keer inlogt in de auth-setup.
- De naam `"test"` zegt niets. Testnamen beginnen met `should ...`.

---

## Stap 1: De opname ontleden

Loop de opname regel voor regel door. Bepaal per regel **op welke pagina** hij speelt en **welke rol** hij krijgt: een locator in een DomHandler, een actie in een invoker, een controle in een asserter, verplaatsen naar de auth-setup, of weglaten.

| #   | Opgenomen regel                                      | Pagina       | Wordt                                                                                       |
| --- | ---------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------- |
| 1   | `page.goto("https://webshop…")`                      | Productlijst | `invoke.productList.openHomePage()`, met `goto("/")` en `baseURL` uit `.env`                |
| 2   | `getByTestId("nav-login").click()`                   | Header       | **Auth-setup.** De setup gaat direct naar `/login`.                                         |
| 3   | `E-mailadres .click()`                               | Login        | **Weglaten.** `fill()` zet de focus zelf al.                                                |
| 4   | `E-mailadres .fill("e2e-test@demo.nl")`              | Login        | **Auth-setup**, met `STANDARD_USERNAME` uit `.env`                                          |
| 5   | `E-mailadres .press("Tab")`                          | Login        | **Weglaten.** Dit is alleen navigatie met het toetsenbord.                                  |
| 6   | `Wachtwoord .fill("********")`                       | Login        | **Auth-setup**, met `STANDARD_PASSWORD` uit `.env`                                          |
| 7   | `Wachtwoord .press("Enter")`                         | Login        | **Auth-setup.** Klik op de knop _Inloggen_; dat is explicieter dan Enter.                   |
| 8   | `expect(flash-success).toBeVisible()`                | Header       | **Auth-setup**: `HeaderAsserter.expectLoggedIn()`                                           |
| 9   | `expect(getByText("Welkome2e-test"))`                | Header       | **Vervangen** door `expectLoggedIn()` (zie [stap 2](#stap-2-recorder-selectors-beoordelen)) |
| 10  | `article … "TUNDRIS Bureaulamp," … button .click()`  | Productlijst | `invoke.productList.addProductToCart(Products.TundrisBureaulamp)`                           |
| –   | _(ontbreekt in de opname)_                           | Productlijst | `assert.productList.expectAddedToCart(...)`: wachten op de bevestiging                      |
| 11  | `getByRole("link", { name: "Winkelwagen" }).click()` | Header       | `invoke.header.openCart()`                                                                  |
| 12  | `expect(getByText("TUNDRIS Bureaulamp,"))`           | Winkelwagen  | `assert.cart.expectProductInCart(Products.TundrisBureaulamp)`                               |
| 13  | `"Winkelwagen legen" .click()`                       | Winkelwagen  | `invoke.cart.emptyCart()`                                                                   |
| 14  | `expect(cart-empty).toBeVisible()`                   | Winkelwagen  | `assert.cart.expectCartToBeEmpty()`                                                         |
| 15  | `expect(cart-empty).toBeVisible()` (nogmaals)        | Winkelwagen  | **Weglaten.** De recorder nam de controle dubbel op.                                        |

Uit deze tabel volgen de pagina's en klassen die je nodig hebt:

| Pagina       | DomHandler              | Invoker              | Asserter              |
| ------------ | ----------------------- | -------------------- | --------------------- |
| Login        | `LoginDomHandler`       | `LoginInvoker`       | –                     |
| Header       | `HeaderDomHandler`      | `HeaderInvoker`      | `HeaderAsserter`      |
| Productlijst | `ProductListDomHandler` | `ProductListInvoker` | `ProductListAsserter` |
| Winkelwagen  | `CartDomHandler`        | `CartInvoker`        | `CartAsserter`        |

> **Waarom een extra controle na "In winkelwagen"?** De knop stuurt een htmx-request op de achtergrond. De opname klikt direct daarna op _Winkelwagen_. Is de server nog niet klaar, dan open je een lege winkelwagen en faalt de test af en toe. Door eerst te wachten op de tekst "Toegevoegd aan winkelwagen ✓" weet je zeker dat het product erin zit. Een opname legt vast wat jij deed, niet waar de applicatie op wacht. Zulke wachtmomenten moet je er zelf bij bedenken.

---

## Stap 2: Recorder-selectors beoordelen

De recorder kiest een selector die _op dat moment_ werkt. Neem hem niet blind over. Kijk per selector of hij stabiel is en of hij echt het element raakt dat je bedoelt.

| Opgenomen selector                                                | Probleem                                                                                                                                                                                   | In de DomHandler                                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `getByText("Welkome2e-test")`                                     | De HTML is `Welkom<br><strong>e2e-test</strong>`. De recorder plakt de teksten aan elkaar. De selector hangt ook af van de ingelogde gebruiker: met een ander account in `.env` faalt hij. | `getByTestId("account-menu")` en `getByTestId("flash-success")`, gecontroleerd op "Ingelogd." |
| `getByRole("article").filter({ hasText: "TUNDRIS Bureaulamp," })` | `article` is algemeen, en de tekst is afgekapt. `hasText` zoekt op een deel van de tekst, dus "TUNDRIS Bureaulamp," kan meer kaarten raken zodra er een variant bijkomt.                   | `getByTestId("product-card")`, gefilterd op een kop met de **volledige** naam (`exact: true`) |
| `.getByRole("button")`                                            | Pakt "een knop" in de kaart. Komt er een tweede knop bij (bijv. _Favoriet_), dan wordt dit dubbelzinnig.                                                                                   | `getByRole("button", { name: "In winkelwagen" })`                                             |
| `getByText("TUNDRIS Bureaulamp,")` op de winkelwagenpagina        | Zoekt overal op de pagina, niet specifiek in de winkelwagen.                                                                                                                               | `getByTestId("cart-item").filter({ hasText: productName })`                                   |
| `getByRole("textbox", { name: "E-mailadres" })`                   | Prima. De loginpagina heeft geen `data-testid`, en een label is stabiel en leesbaar.                                                                                                       | `getByLabel("E-mailadres")`                                                                   |
| `getByTestId("nav-login")`, `getByTestId("cart-empty")`           | Prima. Deze attributen zijn er speciaal voor tests.                                                                                                                                        | Overgenomen                                                                                   |

**Voorkeursvolgorde voor selectors in deze webshop:**

1. `getByTestId(...)`: de webshop gebruikt `data-testid`, en dat is ook het standaardattribuut van Playwright.
2. `getByRole(..., { name })` of `getByLabel(...)`: voor elementen zonder test-id, zoals de loginvelden.
3. `getByText(...)`: alleen binnen een al afgebakend element, nooit los op de hele pagina.

Twijfel je over een selector? Open de pagina, rechtsklik → _Inspecteren_, of gebruik _Pick locator_ in het Playwright-paneel van VS Code. Verzin nooit een selector of tekst. Haal hem altijd van de echte pagina.

**Teksten en testdata:** de afgekapte productnaam uit de opname wordt een enum met de volledige naam zoals hij op de pagina staat.

📁 `sparta/ui/nordicwonen/enums/products.ts`

```typescript
export enum Products {
	TundrisBureaulamp = "TUNDRIS Bureaulamp, donkergrijs/wit",
}
```

---

## Stap 3: De spec schrijven zoals je hem wilt lezen

Schrijf nu de test in bedrijfstaal, met Arrange / Act / Assert. Wat je test is **het legen van de winkelwagen**. Alles daarvoor is voorbereiding.

📁 `tests/end2end/winkelwagen.spec.ts` (vervangt `test-1.spec.ts`)

```typescript
import { uiTest } from "@fixtures/nordicwonen-ui-fixture";
import { Products } from "@nordicwonen-ui/enums/products";

uiTest().describe("Winkelwagen", () => {
	uiTest()("should remove all products when the cart is emptied", async ({ nordicwonenUi }) => {
		// Arrange
		await nordicwonenUi.invoke.productList.openHomePage();
		await nordicwonenUi.invoke.productList.addProductToCart(Products.TundrisBureaulamp);
		await nordicwonenUi.assert.productList.expectAddedToCart(Products.TundrisBureaulamp);
		await nordicwonenUi.invoke.header.openCart();
		await nordicwonenUi.assert.cart.expectProductInCart(Products.TundrisBureaulamp);

		// Act
		await nordicwonenUi.invoke.cart.emptyCart();

		// Assert
		await nordicwonenUi.assert.cart.expectCartToBeEmpty();
	});
});
```

Wat er veranderd is ten opzichte van de opname:

- **Geen `@playwright/test`**: de test importeert alleen de fixture en enums.
- **Geen inloggen**: `uiTest()` gebruikt standaard `Role.User` en start al ingelogd (zie [stap 4](#stap-4-inloggen-verhuist-naar-de-auth-setup)).
- **Geen URL**: `openHomePage()` gebruikt `goto("/")`, en de fixture zet `baseURL` uit `.env`.
- **Een naam die het gedrag beschrijft**: `should remove all products when the cart is emptied`.
- **Bestandsnaam per feature** in kebab-case: `winkelwagen.spec.ts`. Komen er later meer winkelwagentests, dan horen ze in dit bestand.

Verwijder `test-1.spec.ts` als de nieuwe spec groen is. Laat je het staan, dan faalt `npm run test:framework` erop.

---

## Stap 4: Inloggen verhuist naar de auth-setup

In de opname logt de test zelf in. In SPARTA gebeurt dat **één keer**, in het setup-project `setup-ui`. Die setup bewaart de browsersessie in `.auth/ui/user-user.json`, en elke test met `uiTest()` start met die sessie. Dat scheelt tijd per test, en een fout in het inloggen faalt op één duidelijke plek.

📁 `tests/setup/auth-ui-setup.ts`

```typescript
import { Role, TestUser, TestUserProvider } from "@auth/test-user-provider";
import { uiTest as setup } from "@fixtures/nordicwonen-ui-fixture";
import { HeaderAsserter } from "@nordicwonen-ui/asserters/header-asserter";
import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";
import { LoginDomHandler } from "@nordicwonen-ui/dom-handlers/login-dom-handler";
import { LoginInvoker } from "@nordicwonen-ui/invokers/login-invoker";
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

- Het setup-bestand is geen `*.spec.ts`. Daarom mag het `@playwright/test` importeren en klassen direct aanmaken.
- De controles uit de opname (regel 8 en 9) zitten in `expectLoggedIn()`. De sessie wordt pas opgeslagen als het inloggen echt gelukt is. Anders bewaar je een sessie zonder login-cookie, en falen alle tests met een onduidelijke fout.
- Het bestand moet in **`tests/setup/`** staan, want daar zoekt het project `setup-ui` in [`playwright.config.ts`](../playwright.config.ts).

**Credentials horen in `.env`, niet in code.** De opname gebruikte `e2e-test@demo.nl`. De setup gebruikt `STANDARD_USERNAME` en `STANDARD_PASSWORD` uit `.env` (via [`test-user-provider.ts`](../.auth/test-user-provider.ts)). Wil je met het account uit de opname testen, pas dan `.env` aan, niet de code.

> **Wil je het inloggen zelf testen?** Schrijf dan een aparte spec met `uiTest(Role.Anonymous)`, die start zonder sessie, en gebruik `invoke.login.login(...)` en `assert.header.expectLoggedIn()`.

---

## Stap 5: De lagen invullen

Werk per regel uit de tabel van [stap 1](#stap-1-de-opname-ontleden). De opgenomen selectors verhuizen naar de DomHandler, verbeterd volgens [stap 2](#stap-2-recorder-selectors-beoordelen). De acties gaan naar de invoker en de `expect`'s naar de asserter.

### DomHandlers: alle selectors

📁 `sparta/ui/nordicwonen/dom-handlers/login-dom-handler.ts`

```typescript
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

📁 `sparta/ui/nordicwonen/dom-handlers/header-dom-handler.ts`

```typescript
import { Locator, Page } from "@playwright/test";

export class HeaderDomHandler {
	readonly lnkLogin: Locator;
	readonly lnkCart: Locator;
	readonly accountMenu: Locator;
	readonly flashSuccess: Locator;

	constructor(private readonly _page: Page) {
		this.lnkLogin = this._page.getByTestId("nav-login");
		this.lnkCart = this._page.getByRole("link", { name: "Winkelwagen" });
		this.accountMenu = this._page.getByTestId("account-menu");
		this.flashSuccess = this._page.getByTestId("flash-success");
	}
}
```

📁 `sparta/ui/nordicwonen/dom-handlers/product-list-dom-handler.ts`. Hier hangt de locator af van het product. Daarom zijn het **methodes** die een `Locator` teruggeven, in plaats van `readonly`-velden.

```typescript
import { Locator, Page } from "@playwright/test";

export class ProductListDomHandler {
	readonly productCards: Locator;

	constructor(private readonly _page: Page) {
		this.productCards = this._page.getByTestId("product-card");
	}

	productCard(productName: string): Locator {
		return this.productCards.filter({ has: this._page.getByRole("heading", { name: productName, exact: true }) });
	}

	btnAddToCart(productName: string): Locator {
		return this.productCard(productName).getByRole("button", { name: "In winkelwagen" });
	}

	addToCartStatus(productName: string): Locator {
		return this.productCard(productName).getByTestId("add-to-cart-status");
	}
}
```

📁 `sparta/ui/nordicwonen/dom-handlers/cart-dom-handler.ts`

```typescript
import { Locator, Page } from "@playwright/test";

export class CartDomHandler {
	readonly cartItems: Locator;
	readonly btnEmptyCart: Locator;
	readonly cartEmpty: Locator;

	constructor(private readonly _page: Page) {
		this.cartItems = this._page.getByTestId("cart-item");
		this.btnEmptyCart = this._page.getByRole("button", { name: "Winkelwagen legen" });
		this.cartEmpty = this._page.getByTestId("cart-empty");
	}

	cartItem(productName: string): Locator {
		return this.cartItems.filter({ hasText: productName });
	}
}
```

### Invokers: alle acties

Een invoker krijgt alleen een `Page` als hij zelf navigeert (`goto`). Alle andere acties lopen via de Locators van de DomHandler.

📁 `sparta/ui/nordicwonen/invokers/login-invoker.ts`

```typescript
import { LoginDomHandler } from "@nordicwonen-ui/dom-handlers/login-dom-handler";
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

📁 `sparta/ui/nordicwonen/invokers/product-list-invoker.ts`

```typescript
import { ProductListDomHandler } from "@nordicwonen-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
import { Page } from "@playwright/test";

export class ProductListInvoker {
	constructor(
		private readonly _page: Page,
		private readonly _productListDomHandler: ProductListDomHandler
	) {}

	async openHomePage(): Promise<void> {
		await this._page.goto("/");
	}

	async addProductToCart(product: Products): Promise<void> {
		await this._productListDomHandler.btnAddToCart(product).click();
	}
}
```

📁 `sparta/ui/nordicwonen/invokers/header-invoker.ts`

```typescript
import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";

export class HeaderInvoker {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async openCart(): Promise<void> {
		await this._headerDomHandler.lnkCart.click();
	}
}
```

📁 `sparta/ui/nordicwonen/invokers/cart-invoker.ts`

```typescript
import { CartDomHandler } from "@nordicwonen-ui/dom-handlers/cart-dom-handler";

export class CartInvoker {
	constructor(private readonly _cartDomHandler: CartDomHandler) {}

	async emptyCart(): Promise<void> {
		await this._cartDomHandler.btnEmptyCart.click();
	}
}
```

### Asserters: alle controles

Gebruik web-first assertions (`toBeVisible`, `toHaveText`, `toHaveCount`). Die wachten zelf tot de pagina klaar is. De recorder maakt dit soort assertions al, dus de `expect`'s uit de opname kun je in die vorm overnemen. Let er vooral op bij controles die je zelf toevoegt: een waarde eerst uitlezen en daarna vergelijken, zoals `expect(await locator.isVisible()).toBe(true)`, wacht niet en faalt daardoor af en toe.

📁 `sparta/ui/nordicwonen/asserters/header-asserter.ts`

```typescript
import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";
import { expect } from "@playwright/test";

export class HeaderAsserter {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async expectLoggedIn(): Promise<void> {
		await expect(this._headerDomHandler.flashSuccess).toHaveText("Ingelogd.");
		await expect(this._headerDomHandler.accountMenu).toBeVisible();
	}
}
```

📁 `sparta/ui/nordicwonen/asserters/product-list-asserter.ts`

```typescript
import { ProductListDomHandler } from "@nordicwonen-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
import { expect } from "@playwright/test";

export class ProductListAsserter {
	constructor(private readonly _productListDomHandler: ProductListDomHandler) {}

	async expectAddedToCart(product: Products): Promise<void> {
		await expect(this._productListDomHandler.addToCartStatus(product)).toHaveText("Toegevoegd aan winkelwagen ✓");
	}
}
```

📁 `sparta/ui/nordicwonen/asserters/cart-asserter.ts`. `expectCartToBeEmpty()` controleert meer dan de opname. Naast de melding "leeg" controleert het ook dat er geen productregels meer staan.

```typescript
import { CartDomHandler } from "@nordicwonen-ui/dom-handlers/cart-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
import { expect } from "@playwright/test";

export class CartAsserter {
	constructor(private readonly _cartDomHandler: CartDomHandler) {}

	async expectProductInCart(product: Products): Promise<void> {
		await expect(this._cartDomHandler.cartItem(product)).toBeVisible();
	}

	async expectCartToBeEmpty(): Promise<void> {
		await expect(this._cartDomHandler.cartEmpty).toBeVisible();
		await expect(this._cartDomHandler.cartItems).toHaveCount(0);
	}
}
```

---

## Stap 6: Registreren in factories en fixture

Een klasse is pas bereikbaar vanuit de test als hij op vier plekken is geregistreerd. Het patroon is overal hetzelfde: een lazy getter met `??=`, zodat de invoker en de asserter van één pagina dezelfde DomHandler delen.

📁 `sparta/fixtures/nordicwonen-dom-handler-factory.ts` (fragment)

```typescript
get cartDomHandler(): CartDomHandler {
	return (this._cartDomHandler ??= new CartDomHandler(this._page));
}
```

📁 `sparta/fixtures/nordicwonen-ui-invoker-factory.ts` (fragment)

```typescript
get cartInvoker(): CartInvoker {
	return (this._cartInvoker ??= new CartInvoker(this._domHandlerFactory.cartDomHandler));
}
```

📁 `sparta/fixtures/nordicwonen-ui-asserter-factory.ts` (fragment). De asserter-factory krijgt de DomHandler-factory mee, niet de `Page`. Asserters navigeren nooit.

```typescript
constructor(private readonly _domHandlerFactory: NordicWonenDomHandlerFactory) {}

get cartAsserter(): CartAsserter {
	return (this._cartAsserter ??= new CartAsserter(this._domHandlerFactory.cartDomHandler));
}
```

📁 `sparta/fixtures/nordicwonen-ui-fixture.ts`. Voeg de klasse toe aan het type **en** aan `use({...})`. De naam onder `invoke` of `assert` is wat je in de test typt.

```typescript
type NordicWonenUiFixtures = {
	nordicwonenUi: {
		invoke: {
			cart: CartInvoker;
			header: HeaderInvoker;
			login: LoginInvoker;
			productList: ProductListInvoker;
		};
		assert: {
			cart: CartAsserter;
			header: HeaderAsserter;
			productList: ProductListAsserter;
		};
	};
};
```

```typescript
await use({
	invoke: {
		cart: invokerFactory.cartInvoker,
		header: invokerFactory.headerInvoker,
		login: invokerFactory.loginInvoker,
		productList: invokerFactory.productListInvoker,
	},
	assert: {
		cart: asserterFactory.cartAsserter,
		header: asserterFactory.headerAsserter,
		productList: asserterFactory.productListAsserter,
	},
});
```

> **Outside-in werken.** Hier staat alles in één keer, maar in de praktijk werk je zoals in [`tests-bouwen-met-sparta.md`](tests-bouwen-met-sparta.md). Je schrijft eerst de spec (stap 3) en draait hem. Daarna implementeer je steeds alleen de stap waarop hij faalt: fixture → factory → invoker/asserter → DomHandler. De opname is dan je spiekbriefje voor de selectors.

---

## Stap 7: Verifiëren

```bash
npm run format          # opmaak (oxfmt)
npm run compile         # TypeScript-typecheck
npm run lint            # oxlint
npm run test:framework  # de SPARTA guard rails
npm run test:ui         # setup-ui + de UI-tests
```

Verwacht resultaat:

- `compile` en `lint` geven geen fouten.
- `test:framework` geeft 26 passed. Dit getal groeit met het aantal specs, want er is één controle per specbestand.
- `test:ui` geeft 2 passed: de setup plus de winkelwagentest.

Controleer daarna zelf wat de guard rails niet vangen. Deze commando's moeten **niets** opleveren:

```bash
grep -rnE "\.locator\(|getBy" sparta/ui/nordicwonen/invokers sparta/ui/nordicwonen/asserters   # selectors buiten DomHandlers
grep -rn "expect" sparta/ui/nordicwonen/invokers                                                 # controles in invokers
grep -rnE "\.(click|fill|press)\(" sparta/ui/nordicwonen/asserters                               # acties in asserters
grep -rn "@playwright/test" tests/end2end                                                        # Playwright in specs
grep -rnE "demo\.nl|https?://" tests/end2end sparta                                              # hardgecodeerde accounts of URL's
```

Draai de test ook een paar keer achter elkaar om te zien of hij stabiel is:

```bash
npx playwright test --project=nordicwonen-ui --repeat-each=3
```

---

## 💡 Tips bij het opnemen

- **Blijf in het testbestand tijdens het opnemen.** De VS Code-extensie schrijft de opgenomen regels in de editor die op dat moment actief is. Klik je tijdens de opname op een ander bestand, dan komt de code daar terecht.
- **Gebruik "Assert visibility" en "Assert text"** in de recorder-toolbar om controles op te nemen. Dan zie je in de opname al waar de asserts moeten komen.
- **Neem één scenario per opname op.** Een lange opname met meerdere doelen splits je anders achteraf in meerdere tests.
- **Een opname is een spiekbriefje, geen eindproduct.** Gooi het opgenomen bestand weg zodra de SPARTA-versie groen is.
- **Bestaat de pagina al?** Breid dan de bestaande DomHandler, invoker en asserter uit, in plaats van een tweede klasse voor dezelfde pagina te maken. Typ `nordicwonenUi.invoke.` en kijk wat de autocomplete al aanbiedt.
- **Weet waar de applicatie op wacht.** Bij acties die op de achtergrond gebeuren, zoals hier de htmx-request bij _In winkelwagen_, voeg je een controle toe op het resultaat voordat je verdergaat.

---

## ✅ Checklist: van opname naar SPARTA

- [ ] Elke opgenomen regel ingedeeld: DomHandler / invoker / asserter / auth-setup / weglaten
- [ ] Overbodige recorder-stappen weggelaten (`.click()` vóór `fill`, `press("Tab")`, dubbele asserts)
- [ ] Wachtmomenten toegevoegd waar de applicatie op de achtergrond werkt
- [ ] Selectors beoordeeld: `data-testid` > rol/label > tekst binnen een afgebakend element; geen afgekapte teksten
- [ ] Teksten en testdata in enums, credentials en URL's in `.env`
- [ ] Inloggen in `tests/setup/auth-ui-setup.ts`; de test start ingelogd via `uiTest()`
- [ ] Spec in `tests/end2end/<feature>.spec.ts`, naam `should ...`, Arrange / Act / Assert, zonder `@playwright/test`
- [ ] Nieuwe klassen geregistreerd: DomHandler-factory, invoker- of asserter-factory, het fixture-type en `use({...})`
- [ ] `format`, `compile`, `lint`, `test:framework` en `test:ui` zijn groen
- [ ] De grep-controles uit [stap 7](#stap-7-verifiëren) leveren niets op
- [ ] Het opgenomen bestand (`test-1.spec.ts`) is verwijderd
