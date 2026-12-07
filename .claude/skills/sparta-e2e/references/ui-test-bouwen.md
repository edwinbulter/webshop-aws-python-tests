# Een UI-test bouwen (outside-in)

## 1. Spec schrijven zoals je hem wilt lezen

📁 `tests/end2end/<feature>.spec.ts` (kebab-case, één bestand per feature; breid een bestaand bestand uit als de feature al bestaat)

```typescript
import { uiTest } from "@fixtures/<app>-ui-fixture";
import { Products } from "@<app>-ui/enums/products";

uiTest().describe("Winkelwagen", () => {
	uiTest()("should remove all products when the cart is emptied", async ({ <appCamel>Ui }) => {
		// Arrange
		await <appCamel>Ui.invoke.productList.openHomePage();
		await <appCamel>Ui.invoke.productList.addProductToCart(Products.TundrisBureaulamp);
		await <appCamel>Ui.assert.productList.expectAddedToCart(Products.TundrisBureaulamp);
		await <appCamel>Ui.invoke.header.openCart();
		await <appCamel>Ui.assert.cart.expectProductInCart(Products.TundrisBureaulamp);

		// Act
		await <appCamel>Ui.invoke.cart.emptyCart();

		// Assert
		await <appCamel>Ui.assert.cart.expectCartToBeEmpty();
	});
});
```

Regels:

- Importeer alleen de fixture, `Role` uit `@auth/test-user-provider` en enums. **Nooit `@playwright/test`.**
- Gebruik dezelfde rol in `uiTest(role).describe(...)` en in `uiTest(role)(...)`.
- Gebruik de testnaam `should <verwacht gedrag>`, met `// Arrange`, `// Act` en `// Assert`. Controles in Arrange (zoals "het product staat in de winkelwagen") zijn prima als het scenario ervan afhangt.
- Kies paginanamen die je in de app herkent (`productList`, `cart`, `header`) en methodenamen die een handeling beschrijven (`emptyCart()`) of een verwachting (`expect...`).
- Typ `<appCamel>Ui.invoke.` en `<appCamel>Ui.assert.`, en **hergebruik** wat de autocomplete al aanbiedt.

## 2. Draaien en de eerste fout lezen

```bash
npx playwright test --project=<app>-ui tests/end2end/<feature>.spec.ts
npm run compile    # geeft de volledige lijst van wat nog ontbreekt
```

| Foutmelding                                                          | Betekenis                                        | Implementeer                                                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `Error: Cannot find module '@<app>-ui/enums/...'` / `No tests found` | Een geïmporteerd bestand bestaat niet            | Eerst dat bestand (enum) aanmaken                                                                                             |
| `Cannot read properties of undefined (reading 'emptyCart')`          | De pagina ontbreekt in de facade (`invoke.cart`) | Fixture-type + `use({...})` → factory-getter → klasse → DomHandler (+ getter)                                                 |
| `<appCamel>Ui.invoke.cart.emptyCart is not a function`               | De pagina bestaat, de methode niet               | Alleen de methode (+ eventueel de locator)                                                                                    |
| `TimeoutError: locator.click ... waiting for getBy...`               | De locator vindt niets                           | Selector controleren op de echte pagina, of ontbrekend wachten                                                                |
| `expect(locator).toBeVisible() failed`                               | Een controle faalt                               | Tekst of selector klopt niet, of de app gedraagt zich echt anders: **melden, niet "fixen" door de verwachting aan te passen** |

Playwright doet geen typecheck. De test draait dus tot de eerste ontbrekende stap, en `compile` moet aan het eind alsnog schoon zijn.

## 3. Per laag: templates

### DomHandler: alleen Locators

```typescript
// sparta/ui/<app>/dom-handlers/cart-dom-handler.ts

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

- Gebruik `readonly`-velden voor vaste elementen, en **methodes die een `Locator` teruggeven** voor elementen die van een parameter afhangen.
- Geef velden een prefix voor het soort element: `btn`, `lnk`, `input`, `select`, `chk`. Geef lijsten een meervoudsnaam (`cartItems`).
- Een DomHandler mag ook een paginadeel zijn dat overal terugkomt (header, navigatie).

Een element in een herhalende kaart of rij vind je door eerst de kaart te kiezen op een uniek kenmerk, en dan daarbinnen te zoeken:

```typescript
// sparta/ui/<app>/dom-handlers/product-list-dom-handler.ts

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

`filter({ has })` zoekt de binnenste locator **binnen elke kaart**, ook al begint hij met `this._page`. Met `exact: true` raakt een gedeeltelijke naam niet per ongeluk een andere kaart. `hasText` matcht op een deel van de tekst, zonder te letten op hoofdletters, en kijkt naar de hele kaart (prijs, beoordeling, enz.). Gebruik het alleen als dat geen kwaad kan.

### Invoker: alleen acties

```typescript
// sparta/ui/<app>/invokers/product-list-invoker.ts

import { ProductListDomHandler } from "@<app>-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@<app>-ui/enums/products";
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

- Geef een `Page` alleen mee als de invoker zelf `goto` doet, en gebruik dan relatieve paden (de fixture zet `baseURL`).
- Geen `expect`, geen `page.locator`/`getBy*` (guard rail `layer-content.spec.ts`).
- Laat overbodige stappen weg: `fill()` focust zelf al, en een klik op de knop is duidelijker dan `press("Enter")`.

### Asserter: alleen web-first verificaties

```typescript
// sparta/ui/<app>/asserters/cart-asserter.ts

import { CartDomHandler } from "@<app>-ui/dom-handlers/cart-dom-handler";
import { Products } from "@<app>-ui/enums/products";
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

- Gebruik **web-first assertions**: `await expect(locator).toBeVisible() / toHaveText() / toHaveCount() / toContainText()`. Die blijven het opnieuw proberen tot de timeout.
- **Niet doen:** `expect(await locator.isVisible()).toBe(true)`, of `textContent()`/`count()` eerst uitlezen en dan vergelijken. Dat wacht niet en faalt af en toe.
- Geen acties (`click`, `fill`, `check`, `selectOption`, `press`, `goto`).
- Een asserter-factory krijgt alleen de DomHandler-factory, geen `Page`.

### De overige klassen uit het voorbeeld

```typescript
// sparta/ui/<app>/invokers/header-invoker.ts

import { HeaderDomHandler } from "@<app>-ui/dom-handlers/header-dom-handler";

export class HeaderInvoker {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async openCart(): Promise<void> {
		await this._headerDomHandler.lnkCart.click();
	}
}

// sparta/ui/<app>/invokers/cart-invoker.ts

import { CartDomHandler } from "@<app>-ui/dom-handlers/cart-dom-handler";

export class CartInvoker {
	constructor(private readonly _cartDomHandler: CartDomHandler) {}

	async emptyCart(): Promise<void> {
		await this._cartDomHandler.btnEmptyCart.click();
	}
}

// sparta/ui/<app>/asserters/product-list-asserter.ts

import { ProductListDomHandler } from "@<app>-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@<app>-ui/enums/products";
import { expect } from "@playwright/test";

export class ProductListAsserter {
	constructor(private readonly _productListDomHandler: ProductListDomHandler) {}

	async expectAddedToCart(product: Products): Promise<void> {
		await expect(this._productListDomHandler.addToCartStatus(product)).toHaveText("Toegevoegd aan winkelwagen ✓");
	}
}
```

De `HeaderDomHandler` staat in [project-opzetten.md](project-opzetten.md#4-de-eerste-pagina-login--auth-setup).

### Enum: vaste waarden

```typescript
// sparta/ui/<app>/enums/products.ts
export enum Products {
	TundrisBureaulamp = "TUNDRIS Bureaulamp, donkergrijs/wit",
}
```

Gebruik altijd de **volledige, exacte tekst** zoals die op de pagina staat. Samengestelde testdata (objecten) kan niet in een enum. Gebruik daarvoor bij de UI losse enumwaarden, of bij de API `test-data/` (zie [api-test-bouwen.md](api-test-bouwen.md)).

## 4. Selectors kiezen

Voorkeursvolgorde:

1. `getByTestId("...")`: stabiel en bedoeld voor tests. Controleer welk attribuut de app gebruikt, en zet `testIdAttribute` in `playwright.config.ts` als dat niet `data-testid` is.
2. `getByRole(role, { name })` / `getByLabel("...")`: leesbaar en toegankelijk. Prima voor formulieren zonder test-id.
3. `getByText("...")`: alleen binnen een al afgebakend element (`card.getByText(...)`), nooit los op de hele pagina.
4. CSS of XPath: alleen als het niet anders kan, en dan met een stabiel attribuut.

Ophalen van de **echte** pagina, nooit verzinnen:

- `node <skill-map>/scripts/verken-pagina.mjs <url> [--state .auth/ui/user-user.json]`
- Playwright MCP (Claude navigeert zelf), _Pick locator_ in VS Code, `npx playwright codegen <url>`, DevTools.
- Noteer bij controles ook de **exacte zichtbare tekst**, inclusief leestekens en symbolen (bijv. `"Toegevoegd aan winkelwagen ✓"`).

## 5. Wachten op wat de app op de achtergrond doet

Een `click()` wacht tot het element klikbaar is, maar niet tot de server klaar is. Bij acties die asynchroon iets veranderen (htmx, fetch, een toast) voeg je **een web-first controle op het resultaat** toe voordat je verdergaat:

```typescript
(await < appCamel) > Ui.invoke.productList.addProductToCart(Products.TundrisBureaulamp);
(await < appCamel) > Ui.assert.productList.expectAddedToCart(Products.TundrisBureaulamp); // wacht op "Toegevoegd ✓"
(await < appCamel) > Ui.invoke.header.openCart();
```

Gebruik nooit `waitForTimeout`.

## 6. Registreren

Volg de vier plekken uit [architectuur.md](architectuur.md#een-nieuwe-klasse-registreren-4-plekken). Een checklist per nieuwe pagina:

- [ ] `<app>-dom-handler-factory.ts`: getter `xDomHandler` (alleen bij een nieuwe pagina)
- [ ] `<app>-ui-invoker-factory.ts` en/of `<app>-ui-asserter-factory.ts`: getter
- [ ] `<app>-ui-fixture.ts`: het type `invoke`/`assert` en `use({...})`

## 7. Afronden

Zie _Klaar is pas klaar_ in SKILL.md, en draai de grep-controles uit [guard-rails.md](guard-rails.md). Draai de nieuwe test een paar keer: `--repeat-each=3`.

Bij testen tegen een gedeelde omgeving: laat de toestand achter zoals je hem aantrof. Het voorbeeld leegt de winkelwagen aan het eind. Controleer wat jij hebt toegevoegd, niet een totaal dat anderen ook beïnvloeden.
