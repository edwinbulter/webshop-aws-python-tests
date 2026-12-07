# SPARTA-architectuur

In dit document staat `<app>` voor de app-naam in kebab-case (de mapnaam onder `sparta/ui/`), `<App>` voor die naam in PascalCase (klassen) en `<appCamel>` voor die naam in camelCase (fixture-namen). Voorbeeld: `nordicwonen` / `NordicWonen` / `nordicwonen` → `nordicwonenUi`.

## Rollen

### UI-laag: `sparta/ui/<app>/`

| Rol            | Map / suffix                    | Verantwoordelijkheid                                                  | Mag importeren                 |
| -------------- | ------------------------------- | --------------------------------------------------------------------- | ------------------------------ |
| **DomHandler** | `dom-handlers/*-dom-handler.ts` | `Locator`s van één pagina of paginadeel; de enige plek voor selectors | Geen SPARTA-laag (enums mogen) |
| **Invoker**    | `invokers/*-invoker.ts`         | **Acties** (klikken, invullen, navigeren) in bedrijfstaal             | Alleen DomHandlers (+ enums)   |
| **Asserter**   | `asserters/*-asserter.ts`       | **Verificaties** met web-first `expect(locator)...`                   | Alleen DomHandlers (+ enums)   |
| **Enum**       | `enums/*.ts`                    | Vaste waarden: productnamen, meldingen, knopteksten. Geen logica.     | –                              |

### API-laag: `sparta/api/<app>/`

| Rol           | Map / suffix              | Verantwoordelijkheid                                                      | Mag importeren    |
| ------------- | ------------------------- | ------------------------------------------------------------------------- | ----------------- |
| **Service**   | `services/*-service.ts`   | Ruwe HTTP-calls op één resource; de enige plek voor paden en methodes     | Models            |
| **Invoker**   | `invokers/*-invoker.ts`   | Acties in bedrijfstaal; roept services aan en **geeft de response terug** | Services, Models  |
| **Asserter**  | `asserters/*-asserter.ts` | Verificaties op een `APIResponse` die hij als parameter krijgt            | Models            |
| **Model**     | `models/*.ts`             | `type`s voor request en response. Geen logica.                            | niets             |
| **Test data** | `test-data/*.ts`          | Kant-en-klare, getypeerde request-objecten                                | Models (en enums) |
| **Enum**      | `enums/*.ts`              | Vaste waarden (codes, foutmeldingen)                                      | –                 |

```
UI:   Invoker ─┐                      API:  Invoker ──► Service ──► Model
               ├──► DomHandler ──► ∅        Asserter ─────────────► Model
      Asserter ┘                            Test data ────────────► Model
```

Wie `@playwright/test` mag importeren: fixtures, factories, DomHandlers (`Locator`, `Page`), invokers (alleen het type `Page`, om te navigeren), UI-asserters (`expect`), services (`APIRequestContext`), API-invokers en -asserters (type `APIResponse`), setup-bestanden en de guard rails. **Specs nooit.**

## Mappen

```
<project>/
├── .auth/test-user-provider.ts      # Role-enum + testgebruikers; ui/ en api/ (sessies/tokens) worden gegenereerd
├── configuration/env-vars.ts        # .env inlezen en valideren met envalid → urls, credentials
├── sparta/
│   ├── fixtures/                    # <app>-ui-fixture.ts, <app>-dom-handler-factory.ts,
│   │                                # <app>-ui-invoker-factory.ts, <app>-ui-asserter-factory.ts,
│   │                                # <app>-api-fixture.ts, <app>-service-factory.ts,
│   │                                # <app>-api-invoker-factory.ts, <app>-api-asserter-factory.ts
│   ├── ui/<app>/    dom-handlers/ invokers/ asserters/ enums/
│   └── api/<app>/   services/ invokers/ asserters/ models/ test-data/ enums/
├── tests/
│   ├── end2end/                     # UI-specs  (*.spec.ts), project <app>-ui
│   ├── api/                         # API-specs (*.spec.ts), project <app>-api
│   ├── setup/                       # auth-ui-setup.ts, auth-api-setup.ts
│   └── framework-unit-tests/        # guard rails, project sparta-framework-tests
├── AGENTS.md, playwright.config.ts, tsconfig.json, .env(.example), .oxlintrc.json, .oxfmtrc.json
```

Meerdere front-ends of API's? Dan krijgt elk een eigen `sparta/ui/<app2>/` met een eigen alias, fixture en factories, en een extra waarde in de enum `SpartaUiApp` in `ui-architecture.spec.ts`.

## Hoe het in elkaar grijpt

1. De spec importeert `uiTest` uit `@fixtures/<app>-ui-fixture` (of `apiTest` uit `@fixtures/<app>-api-fixture`).
2. `uiTest(role)` kiest via `TestUserProvider` de gebruiker en de bijbehorende sessie (`storageState` uit `.auth/ui/user-<rol>.json`) en zet `baseURL`. `Role.Anonymous` heeft geen sessie. `apiTest(role)` maakt een `APIRequestContext` met `baseURL` en een `Authorization`-header uit `.auth/api/user-<rol>.json`.
3. De fixture geeft één facade-object: `<appCamel>Ui.invoke.<pagina>` en `<appCamel>Ui.assert.<pagina>`.
4. De factories maken elk object **lazy en eenmalig** aan (`this._x ??= new X(...)`) en geven de gedeelde DomHandler of Service mee. Daardoor delen de invoker en de asserter van één pagina dezelfde DomHandler.

```typescript
// sparta/fixtures/<app>-dom-handler-factory.ts
get cartDomHandler(): CartDomHandler {
	return (this._cartDomHandler ??= new CartDomHandler(this._page));
}

// sparta/fixtures/<app>-ui-invoker-factory.ts: constructor(_page: Page, _domHandlerFactory)
get cartInvoker(): CartInvoker {
	return (this._cartInvoker ??= new CartInvoker(this._domHandlerFactory.cartDomHandler));
}

// sparta/fixtures/<app>-ui-asserter-factory.ts: constructor(_domHandlerFactory), GEEN Page
get cartAsserter(): CartAsserter {
	return (this._cartAsserter ??= new CartAsserter(this._domHandlerFactory.cartDomHandler));
}
```

## Een nieuwe klasse registreren (4 plekken)

Een klasse is pas vanuit een spec bereikbaar als hij op al deze plekken staat:

1. **DomHandler-factory** (of Service-factory): een lazy getter. Alleen bij een nieuwe pagina of resource.
2. **Invoker- of asserter-factory**: een lazy getter die de DomHandler of Service injecteert.
3. **Het fixture-type** in `<app>-ui-fixture.ts`, onder `invoke` en/of `assert`.
4. **Het object in `use({...})`** in hetzelfde bestand. De naam moet gelijk zijn aan die in het type.

De naam onder `invoke`/`assert` is wat de spec typt. Gebruik onder `invoke` en `assert` dezelfde naam voor dezelfde pagina (`invoke.cart`, `assert.cart`).

## Rollen en testgebruikers

- `Role` in `.auth/test-user-provider.ts`: `User` (standaard), `Anonymous`, en wat de app nog meer kent (bijv. `Admin`). Een nieuwe rol is een enumwaarde, een `case` in `getTestUser`, variabelen in `env-vars.ts` en `.env.example`, en een login in de auth-setup.
- De setup-projecten (`setup-ui`, `setup-api`) loggen één keer in en slaan de sessie of het token op. Testprojecten hebben ze als `dependencies`.
