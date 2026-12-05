# 🧱 Tests vanaf nul opbouwen met SPARTA

Deze handleiding laat stap voor stap zien hoe je een nieuwe end-to-end test bouwt die de architectuur van het Cerios **SPARTA**-framework volgt. Je begint bij een scenario en eindigt met een groene testrun.

We werken **van buiten naar binnen (outside-in)**: je schrijft eerst de test zoals je hem wilt lezen, en implementeert daarna alleen wat die test mist, stap voor stap. Zo hoef je niet vooraf te raden welke klassen en methodes je nodig hebt. De test vertelt het je.

Als voorbeeld werken we de **checkout-flow** van [saucedemo.com](https://www.saucedemo.com) volledig uit: een happy path en een test die een ontbrekende postcode controleert. Alle codevoorbeelden komen letterlijk uit de werkende bestanden in deze repository.

**Voor wie:** testautomatiseerders met basiskennis van TypeScript en Playwright.

**Meer achtergrond:**

- [`FRAMEWORK.md`](../FRAMEWORK.md): de architectuur en mappenstructuur
- [`AGENTS.md`](../AGENTS.md): dezelfde regels, geschreven voor AI-agents
- [`SETUP.md`](SETUP.md): de omgeving installeren

---

## 🗺 Inhoud

1. [Overzicht: de lagen van SPARTA](#-overzicht-de-lagen-van-sparta)
2. [Stap 0: Voorbereiding](#stap-0-voorbereiding)
3. [Stap 1: Scenario uitschrijven](#stap-1-scenario-uitschrijven)
4. [Stap 2: De spec schrijven zoals je hem wilt lezen](#stap-2-de-spec-schrijven-zoals-je-hem-wilt-lezen)
5. [Stap 3: Draaien en de eerste ontbrekende stap vinden](#stap-3-draaien-en-de-eerste-ontbrekende-stap-vinden)
6. [Stap 4: Eén stap implementeren, van buiten naar binnen](#stap-4-eén-stap-implementeren-van-buiten-naar-binnen)
7. [Stap 5: Herhalen tot groen](#stap-5-herhalen-tot-groen)
8. [Stap 6: Verifiëren](#stap-6-verifiëren)
9. [Wat de guard rails níet vangen](#-wat-de-guard-rails-níet-vangen)
10. [Veelgemaakte fouten en tips](#-veelgemaakte-fouten-en-tips)
11. [Samenvattende checklist](#-samenvattende-checklist)

---

## 🏗 Overzicht: de lagen van SPARTA

### De rollen en lagen

Elke pagina of component van de applicatie wordt gemodelleerd met maximaal vier soorten bestanden. Je maakt alleen aan wat je nodig hebt.

| Rol            | Map             | Verantwoordelijkheid                                       | Mag afhangen van                                |
| -------------- | --------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| **DomHandler** | `dom-handlers/` | De `Locator`s van één pagina: de enige plek voor selectors | niets uit andere SPARTA-lagen (enums mogen wel) |
| **Invoker**    | `invokers/`     | **Acties**: klikken, invullen, navigeren                   | alleen DomHandlers                              |
| **Asserter**   | `asserters/`    | **Verificaties** met `expect(...)`                         | alleen DomHandlers                              |
| **Enum**       | `enums/`        | Vaste testdata, zoals productnamen en foutmeldingen        | niets, alleen data                              |

Invoker en Asserter zijn twee rollen op dezelfde laag, boven de DomHandler. Enum is data en geen laag.

Daarboven zitten nog twee lagen:

```
            tests/end2end/*.spec.ts
                      │  importeert alleen uiTest, Role en enums
                      ▼
      sparta/fixtures/   (fixture + factories)
            │  kent alle lagen en zet ze in elkaar
   ┌────────┴────────┐
   ▼                 ▼
Invoker           Asserter        ✗ importeren elkaar nooit
   └───────┬─────────┘
           ▼
      DomHandler  ──►  (geen andere SPARTA-laag)
           │
           ▼
         Enum   (mag overal gebruikt worden)
```

Bij outside-in loop je dit schema **van boven naar beneden** af: spec → fixture → factory → invoker/asserter → DomHandler → selector.

### Voordelen van de lagenopbouw

| Voordeel                                | Wat het betekent                                                                                                                                                       | Voorbeeld uit deze repo                                                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Onderhoudbaarheid**                   | Een selector staat op precies één plek. Verandert de applicatie, dan pas je alleen de DomHandler aan.                                                                  | Verandert `[data-test="checkout"]`, dan wijzig je alleen `cart-contents-dom-handler.ts`. Alle invokers, asserters en tests werken daarna weer. |
| **Leesbaarheid**                        | Een test leest als bedrijfstaal, zonder selectors of Playwright-API. Ook niet-programmeurs kunnen hem volgen.                                                          | `await helloWorldUi.invoke.cart.checkout();`                                                                                                   |
| **Herbruikbaarheid**                    | Een actie of controle schrijf je één keer en gebruik je in veel tests.                                                                                                 | `invoke.product.selectProduct(...)` wordt gebruikt in zowel `cart.spec.ts` als `checkout.spec.ts`.                                             |
| **Scheiding van verantwoordelijkheden** | Acties en controles zitten nooit in dezelfde klasse. Klassen blijven klein en voorspelbaar, en bij een falende test zie je direct of een actie of een controle faalde. | `CheckoutInformationInvoker` vult en klikt alleen. `CheckoutInformationAsserter` controleert alleen.                                           |
| **Gedeelde, lazy instanties**           | Factories maken een object pas aan als een test het gebruikt, en invoker en asserter van één pagina delen dezelfde DomHandler.                                         | `this._checkoutInformationInvoker ??= new CheckoutInformationInvoker(...)`                                                                     |
| **Afdwingbaar**                         | De regels zijn zo eenvoudig dat tests ze kunnen bewaken. Dat werkt als vangrail voor collega's én voor AI-tools.                                                       | `tests/framework-unit-tests/` faalt als een DomHandler een invoker importeert.                                                                 |

### Wat is "SPARTA zelf" en wat is specifiek voor deze training?

In deze repository is **geen aparte, herbruikbare SPARTA-library** opgenomen: er is geen npm-package, en de alias `@common/*` in `tsconfig.json` wijst naar een map `sparta/common/` die niet bestaat. SPARTA is hier vooral **een architectuur met conventies en guard rails**. De code die je ziet is grotendeels de uitwerking daarvan voor één applicatie: `hello-world` (saucedemo).

| Onderdeel                        | Waar                                                                                                                               | Soort               | Wat het doet                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Architectuurregels en conventies | [`AGENTS.md`](../AGENTS.md), [`FRAMEWORK.md`](../FRAMEWORK.md)                                                                     | **Generiek SPARTA** | Vier rollen, afhankelijkheidsregel, mapnamen, kebab-case en suffixen, één set mappen per UI-app onder `sparta/ui/<app>/`.      |
| Ontwerppatronen                  | toegepast in `sparta/fixtures/` en `sparta/ui/`                                                                                    | **Generiek SPARTA** | Factory (lazy `??=`), Facade (`<app>Ui.invoke` / `<app>Ui.assert`), Command (invokers), fixture-functie `uiTest(role)`.        |
| Guard rails                      | [`tests/framework-unit-tests/`](../tests/framework-unit-tests/)                                                                    | **Generiek SPARTA** | Controleren lagen, naamgeving en imports. Ze zijn app-onafhankelijk (`sparta/ui/**/…`).                                        |
| Fixture en factories             | `sparta/fixtures/hello-world-*.ts`                                                                                                 | App-specifiek       | De uitwerking van het fixture/factory-patroon voor `hello-world`. Een andere app krijgt eigen `<app>-fixture.ts` en factories. |
| Pagina-objecten                  | `sparta/ui/hello-world/**`                                                                                                         | App-specifiek       | DomHandlers, invokers, asserters en enums voor saucedemo.                                                                      |
| Alias en Playwright-project      | `@hello-world-ui/*` in `tsconfig.json`, project `hello-world` in `playwright.config.ts`                                            | App-specifiek       | Korte importpaden en de testrun voor deze app.                                                                                 |
| Testgebruikers en login-state    | [`.auth/test-user-provider.ts`](../.auth/test-user-provider.ts), [`tests/setup/auth-ui-setup.ts`](../tests/setup/auth-ui-setup.ts) | Ondersteunend       | `Role` en `TestUserProvider` kiezen een testgebruiker. De setup logt één keer in en bewaart de sessie in `.auth/ui/`.          |
| Configuratie                     | [`configuration/env-vars.ts`](../configuration/env-vars.ts)                                                                        | Ondersteunend       | Leest `BASE_URL` en de inloggegevens uit `.env` en valideert ze met envalid.                                                   |

> De guard rails zijn waarschijnlijk overgenomen uit een ander SPARTA-project. De cross-app-check noemt de app `bics-centraal`, en de suffixcheck kijkt naar een map `api/`. Geen van beide bestaat in deze repo. Zie [Wat de guard rails níet vangen](#-wat-de-guard-rails-níet-vangen).

**Wat je als testschrijver zelf toevoegt** bij een nieuwe pagina:

- de spec in `tests/end2end/`
- registratie in `hello-world-fixture.ts` en in de drie factories
- DomHandler, Invoker, Asserter en/of Enum in `sparta/ui/hello-world/`

**Wat je normaal niet aanraakt:** de fixture-mechaniek (`uiTest`, `setupUiTestFixture`), de auth-setup, de configuratie en de guard rails.

---

## Stap 0: Voorbereiding

Zorg dat de omgeving werkt voordat je iets toevoegt (zie [`SETUP.md`](SETUP.md)):

```bash
npm install
npx playwright install
cp .env.example .env
npm test               # e2e-tests: moeten groen zijn
npm run test:framework # guard rails: moeten groen zijn
```

Begin je met rode tests, dan weet je later niet of jij iets kapot hebt gemaakt.

---

## Stap 1: Scenario uitschrijven

Schrijf eerst in gewone taal op wat de test doet, verdeeld over **Arrange / Act / Assert**. Maak één test per scenario.

**Test 1, happy path:**

- _Arrange:_ naar de webshop, Backpack en Bike Light in de winkelwagen, winkelwagen openen en de artikelen controleren.
- _Act:_ op Checkout klikken, voornaam, achternaam en postcode invullen, op Continue klikken, het overzicht controleren en op Finish klikken.
- _Assert:_ de bedankpagina verschijnt.

**Test 2, ontbrekende postcode:**

- _Arrange:_ een product in de winkelwagen en naar de checkout.
- _Act:_ voornaam en achternaam invullen, de postcode leeg laten en op Continue klikken.
- _Assert:_ de foutmelding verschijnt en je staat nog op dezelfde pagina.

**Kies de rol:**

- `uiTest()` gebruikt standaard `Role.User`. De test start al ingelogd, omdat het project `setup-ui` vooraf inlogt en de sessie opslaat. Dit is de keuze voor de checkout.
- `uiTest(Role.Anonymous)` start zonder sessie. Gebruik dit voor tests van de loginpagina zelf, zoals in [`login.spec.ts`](../tests/end2end/login.spec.ts).

---

## Stap 2: De spec schrijven zoals je hem wilt lezen

Zet het scenario om in een spec, **ook als de methodes die je aanroept nog niet bestaan**. Schrijf de aanroepen zoals je ze als lezer van de test wilt zien. Dat zijn de namen die je straks implementeert.

📁 `tests/end2end/checkout.spec.ts`

```typescript
import { uiTest } from "@fixtures/hello-world-fixture";
import { CheckoutErrorMessages } from "@hello-world-ui/enums/checkout-error-messages";
import { CustomerData } from "@hello-world-ui/enums/customer-data";
import { Products } from "@hello-world-ui/enums/products";

uiTest().describe("Checkout", () => {
	uiTest()("should place an order and show the thank you page", async ({ helloWorldUi }) => {
		// Arrange
		await helloWorldUi.invoke.login.navigateToSauceDemo();
		await helloWorldUi.invoke.product.selectProduct(Products.Backpack);
		await helloWorldUi.invoke.product.selectProduct(Products.BikeLight);
		await helloWorldUi.invoke.product.openShoppingCart();
		await helloWorldUi.assert.cart.expectNumberOfProductsInCartToBe(2);
		await helloWorldUi.assert.cart.expectProductToBeInCart(Products.Backpack);
		await helloWorldUi.assert.cart.expectProductToBeInCart(Products.BikeLight);

		// Act
		await helloWorldUi.invoke.cart.checkout();
		await helloWorldUi.invoke.checkoutInformation.fillFirstName(CustomerData.FirstName);
		await helloWorldUi.invoke.checkoutInformation.fillLastName(CustomerData.LastName);
		await helloWorldUi.invoke.checkoutInformation.fillPostalCode(CustomerData.PostalCode);
		await helloWorldUi.invoke.checkoutInformation.continue();
		await helloWorldUi.assert.checkoutOverview.expectToBeOnOverviewPage();
		await helloWorldUi.assert.checkoutOverview.expectNumberOfProductsToBe(2);
		await helloWorldUi.assert.checkoutOverview.expectProductToBeInOverview(Products.Backpack);
		await helloWorldUi.assert.checkoutOverview.expectProductToBeInOverview(Products.BikeLight);
		await helloWorldUi.assert.checkoutOverview.expectItemTotalToBe("$39.98");
		await helloWorldUi.invoke.checkoutOverview.finish();

		// Assert
		await helloWorldUi.assert.checkoutComplete.expectThankYouPage();
	});

	uiTest()(
		"should not continue and show a validation message when the postal code is missing",
		async ({ helloWorldUi }) => {
			// Arrange
			await helloWorldUi.invoke.login.navigateToSauceDemo();
			await helloWorldUi.invoke.product.selectProduct(Products.Backpack);
			await helloWorldUi.invoke.product.openShoppingCart();
			await helloWorldUi.invoke.cart.checkout();

			// Act
			await helloWorldUi.invoke.checkoutInformation.fillFirstName(CustomerData.FirstName);
			await helloWorldUi.invoke.checkoutInformation.fillLastName(CustomerData.LastName);
			await helloWorldUi.invoke.checkoutInformation.continue();

			// Assert
			await helloWorldUi.assert.checkoutInformation.expectErrorMessage(CheckoutErrorMessages.PostalCodeRequired);
			await helloWorldUi.assert.checkoutInformation.expectToBeOnInformationPage();
		}
	);
});
```

**Hergebruik terwijl je schrijft.** Typ `helloWorldUi.invoke.` of `helloWorldUi.assert.` en kijk wat de autocomplete aanbiedt. Bestaat er al een methode die doet wat je bedoelt, gebruik die dan. In dit voorbeeld bestond al:

| Stap                                    | Bestaat al                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Naar de webshop                         | `invoke.login.navigateToSauceDemo()`                                          |
| Producten toevoegen, winkelwagen openen | `invoke.product.selectProduct()`, `openShoppingCart()`                        |
| Winkelwagen controleren                 | `assert.cart.expectNumberOfProductsInCartToBe()`, `expectProductToBeInCart()` |

Alles vanaf `invoke.cart.checkout()` bestond nog niet.

**Regels voor de spec:**

- Bestandsnaam in kebab-case, eindigend op `.spec.ts`, in `tests/end2end/`. Past je test bij een bestaande feature, breid dan die spec uit.
- Importeer alleen `@fixtures/hello-world-fixture`, `@auth/test-user-provider` (voor `Role`) en enums. **Nooit `@playwright/test`.**
- Gebruik `uiTest(role).describe(...)` en `uiTest(role)("should ...", async ({ helloWorldUi }) => { ... })`, met dezelfde rol op beide plekken.
- Zet de commentaarregels `// Arrange`, `// Act` en `// Assert` erin. De test bevat alleen aanroepen van `helloWorldUi.invoke.*` en `helloWorldUi.assert.*`.
- Testnamen beginnen met `should ...` en beschrijven het verwachte gedrag.
- Kies namen per pagina die je in de applicatie herkent (`checkoutInformation` voor "Checkout: Your Information"), en methodenamen die een handeling (`checkout()`, `continue()`) of een verwachting (`expect...`) beschrijven.

> In de happy path staan ook controles in de Arrange- en Act-blokken (de winkelwagen en het overzicht). Dat is een bewuste keuze, omdat het scenario die tussenstappen expliciet vraagt. Wil je strikter Arrange/Act/Assert, dan splits je ze in aparte tests.

---

## Stap 3: Draaien en de eerste ontbrekende stap vinden

Je hebt nu twee hulpmiddelen die vertellen wat er ontbreekt.

**1. De compiler geeft de volledige to-do-lijst.** `npm run compile` (of de rode kronkels in VS Code) meldt elke aanroep die nog niet bestaat:

```
error TS2339: Property 'cart' does not exist on type '{ login: LoginInvoker; product: ProductInvoker; }'.
```

**2. De testrun wijst de eerstvolgende stap aan.** Playwright zet TypeScript om zonder typecheck. De test draait dus gewoon, voert alle bestaande stappen uit, en faalt op de eerste regel die nog niet bestaat:

```bash
npx playwright test --project=hello-world tests/end2end/checkout.spec.ts
```

| Foutmelding                                                           | Betekenis                                                                                      | Wat je implementeert                        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `TypeError: Cannot read properties of undefined (reading 'checkout')` | De pagina bestaat niet in de facade: `helloWorldUi.invoke.cart` is `undefined`.                | Fixture-entry, factory-getter en de klasse  |
| `TypeError: helloWorldUi.invoke.cart.checkout is not a function`      | De pagina bestaat wel, maar de methode niet.                                                   | Alleen de methode (en eventueel de locator) |
| `Error: Cannot find module '@hello-world-ui/enums/customer-data'`     | Een geïmporteerd bestand bestaat niet. Het hele specbestand laadt dan niet (`No tests found`). | Eerst dat bestand aanmaken                  |

> **Let op bij imports.** Een ontbrekende _methode_ faalt pas op die regel, maar een ontbrekend _bestand_ in een import laat de hele spec niet laden. Maak daarom de enum-bestanden die je importeert meteen aan, eventueel nog met één waarde. In dit voorbeeld zijn dat `customer-data.ts` en `checkout-error-messages.ts` (zie [stap 5](#stap-5-herhalen-tot-groen)).

De werkcyclus is daarmee:

```
1. Spec geschreven (stap 2)
         │
         ▼
2. Draai de test ─────────► groen? → ga naar stap 6: verifiëren
         │ rood bij de eerste ontbrekende stap
         ▼
3. Implementeer die ene stap, van buiten naar binnen (stap 4):
     a. fixture:     entry in het HelloWorldFixtures-type + in use({...})
     b. factory:     lazy getter in de invoker- of asserter-factory
     c. klasse:      de invoker- of asserter-methode
     d. DomHandler:  de locator (+ getter in de DomHandler-factory bij een nieuwe pagina)
     e. selector:    nu pas opzoeken op de live pagina, alleen voor dit element
         │
         └──────► terug naar 2
```

---

## Stap 4: Eén stap implementeren, van buiten naar binnen

We nemen de eerste ontbrekende stap als voorbeeld:

```typescript
await helloWorldUi.invoke.cart.checkout();
```

De testrun faalt met `Cannot read properties of undefined (reading 'checkout')`: er is nog geen `invoke.cart`.

**Eerst de vraag: hergebruik of nieuw?** Bestaat deze pagina al? Ja: de winkelwagen heeft al een `CartContentsDomHandler` en een `CartContentsAsserter` (die onder `assert.cart` hangt). Er ontbreekt alleen een invoker. We maken dus **geen** tweede cart-DomHandler aan, maar breiden de bestaande uit.

### 4a. Fixture: de naam die de test gebruikt

📁 `sparta/fixtures/hello-world-fixture.ts`. Voeg de entry toe aan het type **en** aan het object in `use({...})`. Die twee moeten overeenkomen.

```typescript
type HelloWorldFixtures = {
	helloWorldUi: {
		invoke: {
			// ...
			cart: CartContentsInvoker;
		};
		// ...
	};
};
```

```typescript
await use({
	invoke: {
		// ...
		cart: invokerFactory.cartContentsInvoker,
	},
	// ...
});
```

De naam onder `invoke`/`assert` is wat je in de test typt. `cart` bestond al onder `assert`, dus de invoker heet onder `invoke` ook `cart`.

### 4b. Factory: de klasse aanmaken en de DomHandler injecteren

📁 `sparta/fixtures/hello-world-invoker-factory.ts`

```typescript
private _cartContentsInvoker?: CartContentsInvoker;

get cartContentsInvoker(): CartContentsInvoker {
	return (this._cartContentsInvoker ??= new CartContentsInvoker(this._domHandlerFactory.cartContentsDomHandler));
}
```

`??=` betekent: maak het object alleen aan als het nog niet bestaat, en geef anders het bestaande terug. Doordat de invoker zijn DomHandler uit de DomHandler-factory haalt, delen invoker en asserter van een pagina dezelfde DomHandler. De asserter-factory werkt precies hetzelfde.

### 4c. Invoker: de methode

📁 `sparta/ui/hello-world/invokers/cart-contents-invoker.ts`

```typescript
import { CartContentsDomHandler } from "@hello-world-ui/dom-handlers/cart-contents-dom-handler";

export class CartContentsInvoker {
	constructor(private readonly _cartContentsDomHandler: CartContentsDomHandler) {}

	async checkout(): Promise<void> {
		await this._cartContentsDomHandler.btnCheckout.click();
	}
}
```

Hier schrijf je `btnCheckout` op de manier waarop je hem wilt gebruiken, ook al bestaat die locator nog niet. Dat is de volgende stap naar binnen.

**Regels voor invokers:**

- Alleen **acties**: geen `expect`, en geen `page.locator(...)`. Een invoker leest zijn Locators altijd van de geïnjecteerde DomHandler.
- De constructor krijgt de DomHandler. Een `Page` geef je alleen mee als de invoker zelf navigeert met `page.goto`, zoals `login-invoker.ts`.
- Bestandsnaam in kebab-case, eindigend op `-invoker.ts`. Importeer via de alias `@hello-world-ui/*`, niet via `../`.

### 4d. DomHandler: de locator

📁 `sparta/ui/hello-world/dom-handlers/cart-contents-dom-handler.ts`. Deze DomHandler bestond al. Er komt één locator bij:

```typescript
this.btnCheckout = this._page.locator('[data-test="checkout"]');
```

Omdat de DomHandler al bestond, staat hij ook al in de DomHandler-factory. Bij een nieuwe pagina voeg je daar ook een getter toe (zie [5.1](#51-checkout-your-information-een-nieuwe-pagina)).

### 4e. Selector: pas nu opzoeken

Pas nu weet je precies welk element je nodig hebt. Zoek alleen dat element op, en verzin nooit selectors:

1. **Playwright Codegen** neemt je klikken op en toont de selectors:
   ```bash
   npx playwright codegen https://www.saucedemo.com
   ```
   Log in met `standard_user` / `secret_sauce`.
2. **Browser DevTools**: rechtsklik op een element → _Inspecteren_ → zoek het `data-test`-attribuut.
3. **Een AI-tool met Playwright MCP** kan de pagina zelf doorlopen en de `data-test`-attributen uitlezen.

Deze repo gebruikt **`[data-test="..."]`**-selectors. Die zijn er speciaal voor tests en veranderen niet als de opmaak wijzigt. Gaat het om een controle, noteer dan ook de **exacte zichtbare tekst**.

### Terug naar de testrun

Draai de test opnieuw. Hij komt nu een stap verder en faalt op de volgende ontbrekende stap:

```
TypeError: Cannot read properties of undefined (reading 'fillFirstName')
```

Daarmee weet je wat er nu aan de beurt is.

**Checklist per nieuwe klasse.** Een klasse is pas bereikbaar vanuit een test als hij op vier plekken is geregistreerd:

- [ ] **Het type `HelloWorldFixtures`** in `hello-world-fixture.ts`, onder `invoke` en/of `assert`
- [ ] **Het object in `use({...})`** in hetzelfde bestand
- [ ] **Invoker- en/of Asserter-factory**: een lazy getter die de DomHandler injecteert
- [ ] **DomHandler-factory**: een lazy getter, alleen bij een nieuwe pagina

---

## Stap 5: Herhalen tot groen

Elke volgende rode testrun leidt naar het volgende stukje. Hieronder staat per pagina wat er in het checkout-voorbeeld bij kwam, in de volgorde waarin de test erom vroeg.

### 5.1 "Checkout: Your Information": een nieuwe pagina

**Falende stap:** `invoke.checkoutInformation.fillFirstName(...)`.

Deze pagina bestond nog niet, dus hij krijgt een eigen set bestanden. Eén pagina is één DomHandler. Van buiten naar binnen:

1. **Fixture**: `checkoutInformation: CheckoutInformationInvoker` in het type en `checkoutInformation: invokerFactory.checkoutInformationInvoker` in `use({...})`.
2. **Invoker-factory**:

   ```typescript
   private _checkoutInformationInvoker?: CheckoutInformationInvoker;

   get checkoutInformationInvoker(): CheckoutInformationInvoker {
   	return (this._checkoutInformationInvoker ??= new CheckoutInformationInvoker(
   		this._domHandlerFactory.checkoutInformationDomHandler
   	));
   }
   ```

3. **Invoker**. De test vroeg om `fillFirstName`, `fillLastName`, `fillPostalCode` en `continue`:

   📁 `sparta/ui/hello-world/invokers/checkout-information-invoker.ts`

   ```typescript
   import { CheckoutInformationDomHandler } from "@hello-world-ui/dom-handlers/checkout-information-dom-handler";

   export class CheckoutInformationInvoker {
   	constructor(private readonly _checkoutInformationDomHandler: CheckoutInformationDomHandler) {}

   	async fillFirstName(firstName: string): Promise<void> {
   		await this._checkoutInformationDomHandler.inputFirstName.fill(firstName);
   	}

   	async fillLastName(lastName: string): Promise<void> {
   		await this._checkoutInformationDomHandler.inputLastName.fill(lastName);
   	}

   	async fillPostalCode(postalCode: string): Promise<void> {
   		await this._checkoutInformationDomHandler.inputPostalCode.fill(postalCode);
   	}

   	async continue(): Promise<void> {
   		await this._checkoutInformationDomHandler.btnContinue.click();
   	}
   }
   ```

4. **DomHandler-factory**. Bij een nieuwe pagina is ook deze getter nodig:

   ```typescript
   private _checkoutInformationDomHandler?: CheckoutInformationDomHandler;

   get checkoutInformationDomHandler(): CheckoutInformationDomHandler {
   	return (this._checkoutInformationDomHandler ??= new CheckoutInformationDomHandler(this._page));
   }
   ```

5. **DomHandler** met de locators die de invoker gebruikt. `txtTitle` en `txtErrorMessage` kwamen er later bij, toen de negatieve test erom vroeg (zie [5.4](#54-de-negatieve-test-foutmelding-op-dezelfde-pagina)):

   📁 `sparta/ui/hello-world/dom-handlers/checkout-information-dom-handler.ts`

   ```typescript
   import { Locator, Page } from "@playwright/test";

   export class CheckoutInformationDomHandler {
   	readonly txtTitle: Locator;
   	readonly inputFirstName: Locator;
   	readonly inputLastName: Locator;
   	readonly inputPostalCode: Locator;
   	readonly btnContinue: Locator;
   	readonly txtErrorMessage: Locator;

   	constructor(private readonly _page: Page) {
   		this.txtTitle = this._page.locator('[data-test="title"]');
   		this.inputFirstName = this._page.locator('[data-test="firstName"]');
   		this.inputLastName = this._page.locator('[data-test="lastName"]');
   		this.inputPostalCode = this._page.locator('[data-test="postalCode"]');
   		this.btnContinue = this._page.locator('[data-test="continue"]');
   		this.txtErrorMessage = this._page.locator('[data-test="error"]');
   	}
   }
   ```

6. **Selectors** opgezocht op `checkout-step-one.html`: `firstName`, `lastName`, `postalCode`, `continue`.

**Regels voor DomHandlers:**

- Bestandsnaam in kebab-case, eindigend op `-dom-handler.ts`.
- Alle Locators zijn `readonly` en worden in de constructor toegewezen vanuit de `Page`.
- Gebruik de naamprefixen van de repo: `btn` (knop), `input` (invoerveld), `txt` (tekst), `div` (blok).
- Heb je een selector met een parameter nodig, maak dan een methode die een `Locator` teruggeeft. Zie `getProductTitleLocator()` in `product-dom-handler.ts`.
- Een DomHandler importeert **geen** invokers, asserters of andere DomHandlers. Meerdere pagina's met dezelfde selector (zoals `[data-test="title"]`) definiëren die elk in hun eigen DomHandler.

**Testdata.** De test gebruikt `CustomerData.FirstName` enzovoort. Vaste testdata zet je in een enum, niet als losse strings in je test. Enums bevatten alleen data, geen logica.

📁 `sparta/ui/hello-world/enums/customer-data.ts`

```typescript
export enum CustomerData {
	FirstName = "Jan",
	LastName = "Jansen",
	PostalCode = "1234AB",
}
```

Wil je een uitgebreidere set positieve en negatieve testdata, dan is dat het onderwerp van [opdracht 2](opdracht-2-test-data-generation.md).

### 5.2 "Checkout: Overview": controles en Finish

**Falende stap:** `assert.checkoutOverview.expectToBeOnOverviewPage()`, en daarna de andere overzichtscontroles en `invoke.checkoutOverview.finish()`.

Dit is de eerste **asserter**. De volgorde is dezelfde: fixture (`assert.checkoutOverview`), asserter-factory, asserter, DomHandler (`checkout-overview-dom-handler.ts` met `txtTitle`, `divCartItem`, `txtSubtotal`, `btnFinish`), DomHandler-factory en selectors.

📁 `sparta/ui/hello-world/asserters/checkout-overview-asserter.ts`

```typescript
import { CheckoutOverviewDomHandler } from "@hello-world-ui/dom-handlers/checkout-overview-dom-handler";
import { expect } from "@playwright/test";

export class CheckoutOverviewAsserter {
	constructor(private readonly _checkoutOverviewDomHandler: CheckoutOverviewDomHandler) {}

	async expectToBeOnOverviewPage(): Promise<void> {
		await expect(this._checkoutOverviewDomHandler.txtTitle).toHaveText("Checkout: Overview");
	}

	async expectNumberOfProductsToBe(expectedCount: number): Promise<void> {
		await expect(this._checkoutOverviewDomHandler.divCartItem).toHaveCount(expectedCount);
	}

	async expectProductToBeInOverview(productName: string): Promise<void> {
		await expect(this._checkoutOverviewDomHandler.divCartItem.filter({ hasText: productName })).toBeVisible();
	}

	async expectItemTotalToBe(itemTotal: string): Promise<void> {
		await expect(this._checkoutOverviewDomHandler.txtSubtotal).toHaveText(`Item total: ${itemTotal}`);
	}
}
```

`finish()` komt in een eigen `checkout-overview-invoker.ts`, net zo klein als `cart-contents-invoker.ts`. Invoker en asserter van deze pagina delen dezelfde `CheckoutOverviewDomHandler`.

**Regels voor asserters:**

- Alleen **verificaties**: geen `click()` of `fill()`.
- Methodenamen beginnen met `expect...`.
- Gebruik **web-first assertions**: `await expect(locator).toHaveText(...)`, `.toHaveCount(...)` of `.toBeVisible()`.

**Waarom web-first?** Een `click()` wacht niet tot de volgende pagina geladen is. Web-first assertions blijven het een paar seconden opnieuw proberen tot de verwachting klopt. Lees je een waarde eerst uit en vergelijk je daarna, dan meet je misschien nog de vorige pagina:

```typescript
// ✗ Riskant: count() telt meteen, mogelijk nog op de productpagina
const actualCount = await this._cartContentsDomHandler.divCartItem.count();
expect(actualCount).toBe(expectedCount);

// ✓ Wacht tot het aantal klopt
await expect(this._cartContentsDomHandler.divCartItem).toHaveCount(expectedCount);
```

Bij saucedemo is dit echt een valkuil: `[data-test="inventory-item"]` bestaat op de productpagina, de winkelwagen én het overzicht. Daarom is `cart-contents-asserter.ts` aangepast naar `toHaveCount`.

### 5.3 "Checkout: Complete!": de bedankpagina

**Falende stap:** `assert.checkoutComplete.expectThankYouPage()`.

Deze pagina heeft alleen een asserter nodig, geen invoker. Je maakt alleen aan wat de test vraagt.

📁 `sparta/ui/hello-world/asserters/checkout-complete-asserter.ts`

```typescript
import { CheckoutCompleteDomHandler } from "@hello-world-ui/dom-handlers/checkout-complete-dom-handler";
import { expect } from "@playwright/test";

export class CheckoutCompleteAsserter {
	constructor(private readonly _checkoutCompleteDomHandler: CheckoutCompleteDomHandler) {}

	async expectThankYouPage(): Promise<void> {
		await expect(this._checkoutCompleteDomHandler.txtTitle).toHaveText("Checkout: Complete!");
		await expect(this._checkoutCompleteDomHandler.txtCompleteHeader).toHaveText("Thank you for your order!");
	}
}
```

Na deze stap is de happy path groen.

### 5.4 De negatieve test: foutmelding op dezelfde pagina

**Falende stap:** `assert.checkoutInformation.expectErrorMessage(...)`.

De pagina bestaat al (5.1), maar er was nog geen asserter. Er komen bij: `assert.checkoutInformation` in de fixture, een getter in de asserter-factory, de asserter zelf, en de locators `txtTitle` en `txtErrorMessage` in de bestaande `CheckoutInformationDomHandler`.

📁 `sparta/ui/hello-world/asserters/checkout-information-asserter.ts`

```typescript
import { CheckoutInformationDomHandler } from "@hello-world-ui/dom-handlers/checkout-information-dom-handler";
import { expect } from "@playwright/test";

export class CheckoutInformationAsserter {
	constructor(private readonly _checkoutInformationDomHandler: CheckoutInformationDomHandler) {}

	async expectToBeOnInformationPage(): Promise<void> {
		await expect(this._checkoutInformationDomHandler.txtTitle).toHaveText("Checkout: Your Information");
	}

	async expectErrorMessage(message: string): Promise<void> {
		await expect(this._checkoutInformationDomHandler.txtErrorMessage).toHaveText(message);
	}
}
```

📁 `sparta/ui/hello-world/enums/checkout-error-messages.ts`

```typescript
export enum CheckoutErrorMessages {
	PostalCodeRequired = "Error: Postal Code is required",
}
```

Zoek de exacte tekst van de melding op de live pagina op. Probeer daarbij ook de andere foutsituaties: zonder voornaam krijg je "Error: First Name is required", zonder achternaam "Error: Last Name is required". De velden worden in die volgorde gecontroleerd.

**Let op de volgorde bij "je komt niet verder".** Controleer eerst iets waar je op moet wachten (de foutmelding), en pas daarna dat je nog op dezelfde pagina staat (de titel). Andersom slaagt de titelcontrole al direct na de klik, voordat een eventuele navigatie had kunnen plaatsvinden.

### Overzicht: alle selectors die onderweg zijn opgezocht

| Pagina                            | Element       | Selector                        | Zichtbare tekst                |
| --------------------------------- | ------------- | ------------------------------- | ------------------------------ |
| Winkelwagen (`cart.html`)         | Checkout-knop | `[data-test="checkout"]`        | Checkout                       |
| Stap 1 (`checkout-step-one.html`) | Titel         | `[data-test="title"]`           | Checkout: Your Information     |
|                                   | Voornaam      | `[data-test="firstName"]`       |                                |
|                                   | Achternaam    | `[data-test="lastName"]`        |                                |
|                                   | Postcode      | `[data-test="postalCode"]`      |                                |
|                                   | Continue-knop | `[data-test="continue"]`        | Continue                       |
|                                   | Foutmelding   | `[data-test="error"]`           | Error: Postal Code is required |
| Stap 2 (`checkout-step-two.html`) | Titel         | `[data-test="title"]`           | Checkout: Overview             |
|                                   | Productregel  | `[data-test="inventory-item"]`  |                                |
|                                   | Subtotaal     | `[data-test="subtotal-label"]`  | Item total: $39.98             |
|                                   | Finish-knop   | `[data-test="finish"]`          | Finish                         |
| Klaar (`checkout-complete.html`)  | Titel         | `[data-test="title"]`           | Checkout: Complete!            |
|                                   | Bedanktekst   | `[data-test="complete-header"]` | Thank you for your order!      |

---

## Stap 6: Verifiëren

Zijn beide tests groen, draai dan de volledige controles in deze volgorde. Herstel een fout en draai opnieuw tot alles groen is.

```bash
npm run format          # opmaak (oxfmt)
npm run compile         # TypeScript-typecheck: nu mogen er geen fouten meer zijn
npm run lint            # oxlint
npm run test:framework  # de SPARTA guard rails
npx playwright test --project=hello-world tests/end2end/checkout.spec.ts
npm test                # alle e2e-tests, om te zien dat niets anders kapot is
```

`npm run compile` is hier belangrijk. Tijdens het outside-in werken mocht de compiler nog fouten geven. Nu moet hij schoon zijn, omdat de testrun zelf geen typefouten controleert.

Verwacht resultaat voor de checkout:

- `compile` geeft 0 fouten.
- `lint` geeft 0 waarschuwingen en 0 fouten.
- `test:framework` geeft 16 passed (dit getal groeit met het aantal specs, zie hieronder).
- De checkout-spec geeft 3 passed: de setup plus 2 tests.
- `npm test` geeft 7 passed.

**Wat de guard rails controleren:**

| Bestand                                                                            | Controleert                                                                                                                            | Hoe                                                                     |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`ui-architecture.spec.ts`](../tests/framework-unit-tests/ui-architecture.spec.ts) | Asserters importeren alleen DomHandlers, Invokers alleen DomHandlers, DomHandlers geen van beide. Er zijn geen imports tussen UI-apps. | Met **ts-morph** worden alle imports echt opgelost, inclusief aliassen. |
| [`sparta-files.spec.ts`](../tests/framework-unit-tests/sparta-files.spec.ts)       | Bestandsnamen in `sparta/` zijn kebab-case, er staan alleen `.ts`/`.json`-bestanden, en suffixen kloppen.                              | Bestandsnamen vergelijken met regex.                                    |
| [`test-files.spec.ts`](../tests/framework-unit-tests/test-files.spec.ts)           | Geen `from "@playwright/test"` in specs (één test per specbestand), geen `*.test.ts`, en kebab-case namen in `tests/`.                 | Tekst en bestandsnamen doorzoeken.                                      |

---

## 🚧 Wat de guard rails níet vangen

De guard rails hebben gaten. Groen betekent dus niet automatisch dat je code de regels volgt. Controleer deze punten zelf:

| Regel                                   | Waarom niet gevangen                                                                                                                              | Zelf controleren                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Geen selectors buiten DomHandlers       | De architectuurtest kijkt naar imports, niet naar aanroepen als `page.locator(...)`.                                                              | `grep -rnE "\.locator\(\|getBy" sparta/ui/hello-world/invokers sparta/ui/hello-world/asserters` |
| Geen `expect` in invokers               | Idem: `expect` komt uit `@playwright/test`, en dat is geen SPARTA-laag.                                                                           | `grep -rn "expect" sparta/ui/hello-world/invokers`                                              |
| Geen acties in asserters                | Idem.                                                                                                                                             | `grep -rnE "\.(click\|fill)\(" sparta/ui/hello-world/asserters`                                 |
| Geen imports tussen UI-apps             | De cross-app-check staat ingesteld op de app `bics-centraal`, niet op `hello-world`.                                                              | `grep -rnE "@hello-world-ui\|sparta/ui/" sparta/ui/<andere-app>`                                |
| Suffixen `-invoker.ts` / `-asserter.ts` | De suffixcheck kijkt alleen in een map `api/`. Een verkeerd genoemd bestand in `invokers/` valt bovendien buiten de glob van de architectuurtest. | `ls sparta/ui/hello-world/invokers sparta/ui/hello-world/asserters`                             |
| Geen `@playwright/test` in specs        | De check zoekt letterlijk `from "@playwright/test"` met dubbele aanhalingstekens.                                                                 | `grep -rn "@playwright/test" tests/end2end`                                                     |

Geven deze commando's geen resultaat, dan is het goed.

---

## 💡 Veelgemaakte fouten en tips

- **Te veel tegelijk implementeren.** Implementeer per rode testrun alleen de stap waarop de test faalt. Zo bouw je niets wat de test niet gebruikt.
- **`No tests found` na het schrijven van de spec.** Een geïmporteerd bestand bestaat nog niet, waardoor de hele spec niet laadt. Maak eerst de enum-bestanden aan die je importeert ([stap 3](#stap-3-draaien-en-de-eerste-ontbrekende-stap-vinden)).
- **Klaar zonder `npm run compile`.** Groene tests garanderen geen typecorrecte code, omdat Playwright geen typecheck doet. Draai altijd [stap 6](#stap-6-verifiëren).
- **`import { expect } from "@playwright/test"` in een spec.** Niet doen: zet de controle in een asserter. `test:framework` faalt hierop.
- **Een selector in een invoker** (`this._page.locator(...)`). Verplaats hem naar de DomHandler.
- **Een parallelle DomHandler voor een bestaande pagina.** Breid de bestaande uit, zoals bij `btnCheckout` in [stap 4](#stap-4-eén-stap-implementeren-van-buiten-naar-binnen).
- **Klasse gemaakt maar niet geregistreerd.** Doorloop de checklist aan het eind van [stap 4](#terug-naar-de-testrun).
- **Een count of tekst uitlezen en daarna vergelijken.** Gebruik web-first assertions ([5.2](#52-checkout-overview-controles-en-finish)).
- **Nieuwe spec verschijnt niet in de VS Code Test Explorer.** Klik op ↻ _Refresh Tests_ in het Testing-paneel en controleer onder _Playwright → Projects_ of `hello-world` is aangevinkt. Helpt dat niet, kies dan _Developer: Reload Window_.
- **`npm run format` past ook andere bestanden aan.** oxfmt formatteert de hele repo, inclusief Markdown en HTML. Wil je alleen je eigen bestanden formatteren, gebruik dan `npx oxfmt <bestand>`. Bij opslaan in VS Code gebeurt dit al automatisch.
- **`product-asserter.ts` bevat een bewuste fout** voor [opdracht 4](opdracht-4-error-debugging.md). Repareer die niet als bijzaak.
- **Diepe relatieve imports** (`../../dom-handlers/...`). Gebruik de aliassen `@hello-world-ui/*`, `@fixtures/*`, `@configuration/*` en `@auth/*`.

---

## ✅ Samenvattende checklist

- [ ] Omgeving werkt: `npm test` en `npm run test:framework` zijn groen
- [ ] Scenario uitgeschreven in Arrange / Act / Assert, rol gekozen
- [ ] Spec geschreven zoals je hem wilt lezen, bestaande methodes hergebruikt via autocomplete
- [ ] Geïmporteerde enum-bestanden bestaan, zodat de spec laadt
- [ ] Per rode testrun één ontbrekende stap geïmplementeerd, van buiten naar binnen:
  - [ ] fixture: type + `use({...})`
  - [ ] factory: lazy getter in invoker- of asserter-factory (en DomHandler-factory bij een nieuwe pagina)
  - [ ] invoker (alleen acties) of asserter (alleen web-first `expect`)
  - [ ] DomHandler: `readonly` Locator, bestaande pagina uitbreiden in plaats van dupliceren
  - [ ] selector en exacte tekst van de echte pagina gehaald (`data-test`)
- [ ] Beide tests groen
- [ ] `format`, `compile`, `lint`, `test:framework`, de spec en `npm test` zijn groen
- [ ] De controles uit [Wat de guard rails níet vangen](#-wat-de-guard-rails-níet-vangen) zijn gedaan
