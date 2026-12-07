# Een API-test bouwen (outside-in)

API-tests zijn snel en stabiel. Gebruik ze om bedrijfsregels en validaties breed af te dekken, en richt de UI-tests op de belangrijkste gebruikersstromen.

> **Heeft de app geen JSON-API?** (Bijv. server-side HTML of HTMX-fragmenten.) Bouw dan geen API-laag en zet het project op met `--ui-only`. Ga niet HTML-fragmenten via een Service testen.

## 1. Endpoints vaststellen (nooit verzinnen)

Bronnen, in volgorde van voorkeur:

- de **OpenAPI/Swagger-specificatie** (zet die bij voorkeur in de repo, bijv. `docs/openapi.yaml`);
- het **Network-tabblad** in DevTools, terwijl je de actie in de UI uitvoert: pad, methode, request-body en response;
- een Postman- of Bruno-collectie van het team.

Noteer per endpoint de methode, het pad, de request-body, de statuscodes en de response-velden.

## 2. Spec

📁 `tests/api/<resource>-api.spec.ts`

```typescript
import { apiTest } from "@fixtures/<app>-api-fixture";
import { ApiErrorMessages } from "@<app>-api/enums/api-error-messages";
import { testWeek, timeEntryWithTooManyHours, validTimeEntry } from "@<app>-api/test-data/time-entries";

apiTest().describe("Time entries API", () => {
	apiTest()("should register hours and return them in the week list", async ({ <appCamel>Api }) => {
		// Arrange
		const timeEntry = validTimeEntry;

		// Act
		const createResponse = await <appCamel>Api.invoke.timeEntry.registerHours(timeEntry);

		// Assert
		await <appCamel>Api.assert.timeEntry.expectCreated(createResponse, timeEntry);
		const listResponse = await <appCamel>Api.invoke.timeEntry.getTimeEntriesForWeek(testWeek);
		await <appCamel>Api.assert.timeEntry.expectTimeEntryInList(listResponse, timeEntry);
	});

	apiTest()("should reject a time entry with more than 24 hours", async ({ <appCamel>Api }) => {
		// Arrange
		const timeEntry = timeEntryWithTooManyHours;

		// Act
		const response = await <appCamel>Api.invoke.timeEntry.registerHours(timeEntry);

		// Assert
		await <appCamel>Api.assert.timeEntry.expectBadRequest(response, ApiErrorMessages.InvalidHours);
	});
});
```

Een invoker **geeft de response terug**, en de spec geeft die door aan de asserter. Zo blijft er geen verborgen toestand achter in de klassen. De spec hoeft `APIResponse` niet te importeren, want TypeScript leidt het type af. De regel "geen `@playwright/test` in specs" blijft dus gelden.

## 3. Eerst models, test data en enums (anders laadt de spec niet)

```typescript
// sparta/api/<app>/models/time-entry.ts: gebruik `type`, geen `interface`
export type TimeEntryRequest = {
	projectCode: string;
	date: string;
	hours: number;
};

export type TimeEntryResponse = TimeEntryRequest & {
	id: string;
};
```

> Gebruik `type` en geen `interface`. `toMatchObject` en `expect.objectContaining` verwachten een `Record<string, unknown>`, en een `interface` past daar niet op (compileerfout TS2345).

```typescript
// sparta/api/<app>/models/api-error.ts
export type ApiError = {
	message: string;
};
```

```typescript
// sparta/api/<app>/models/login.ts
export type LoginRequest = {
	username: string;
	password: string;
};

export type LoginResponse = {
	token: string;
};
```

```typescript
// sparta/api/<app>/enums/api-error-messages.ts
export enum ApiErrorMessages {
	InvalidHours = "hours must be between 0.5 and 24",
}

// sparta/api/<app>/enums/project-codes.ts
export enum ProjectCodes {
	CustomerPortal = "KP-001",
}
```

De paden, velden en waarden in dit voorbeeld komen van een fictieve uren-API. Haal ze in een echt project uit de bronnen van stap 1.

```typescript
// sparta/api/<app>/test-data/time-entries.ts: samengestelde data hoort hier, getypeerd met het model

import { ProjectCodes } from "@<app>-api/enums/project-codes";
import { TimeEntryRequest } from "@<app>-api/models/time-entry";

export const testWeek = "2026-W49";

export const validTimeEntry: TimeEntryRequest = {
	projectCode: ProjectCodes.CustomerPortal,
	date: "2026-12-01",
	hours: 8,
};

export const timeEntryWithTooManyHours: TimeEntryRequest = {
	...validTimeEntry,
	hours: 25,
};
```

## 4. Service: de enige plek voor paden en HTTP

```typescript
// sparta/api/<app>/services/time-entry-service.ts

import { TimeEntryRequest } from "@<app>-api/models/time-entry";
import { APIRequestContext, APIResponse } from "@playwright/test";

export class TimeEntryService {
	private readonly _path = "/api/time-entries";

	constructor(private readonly _request: APIRequestContext) {}

	async post(body: TimeEntryRequest): Promise<APIResponse> {
		return this._request.post(this._path, { data: body });
	}

	async getByWeek(week: string): Promise<APIResponse> {
		return this._request.get(this._path, { params: { week } });
	}

	async delete(id: string): Promise<APIResponse> {
		return this._request.delete(`${this._path}/${id}`);
	}
}
```

## 5. Invoker: acties in bedrijfstaal, geeft de response terug

```typescript
// sparta/api/<app>/invokers/time-entry-invoker.ts

import { TimeEntryRequest } from "@<app>-api/models/time-entry";
import { TimeEntryService } from "@<app>-api/services/time-entry-service";
import { APIResponse } from "@playwright/test";

export class TimeEntryInvoker {
	constructor(private readonly _timeEntryService: TimeEntryService) {}

	async registerHours(timeEntry: TimeEntryRequest): Promise<APIResponse> {
		return this._timeEntryService.post(timeEntry);
	}

	async getTimeEntriesForWeek(week: string): Promise<APIResponse> {
		return this._timeEntryService.getByWeek(week);
	}
}
```

Geen `APIRequestContext` en geen `expect` in een API-invoker (guard rail `layer-content.spec.ts`).

## 6. Asserter: status en body, krijgt de response als parameter

```typescript
// sparta/api/<app>/asserters/time-entry-asserter.ts: importeert alleen models

import { ApiError } from "@<app>-api/models/api-error";
import { TimeEntryRequest, TimeEntryResponse } from "@<app>-api/models/time-entry";
import { APIResponse, expect } from "@playwright/test";

export class TimeEntryAsserter {
	async expectCreated(response: APIResponse, expected: TimeEntryRequest): Promise<void> {
		expect(response.status()).toBe(201);
		const body = (await response.json()) as TimeEntryResponse;
		expect(body).toMatchObject(expected);
		expect(body.id).toBeTruthy();
	}

	async expectTimeEntryInList(response: APIResponse, expected: TimeEntryRequest): Promise<void> {
		expect(response.status()).toBe(200);
		const body = (await response.json()) as TimeEntryResponse[];
		expect(body).toContainEqual(expect.objectContaining(expected));
	}

	async expectBadRequest(response: APIResponse, message: string): Promise<void> {
		expect(response.status()).toBe(400);
		const body = (await response.json()) as ApiError;
		expect(body.message).toBe(message);
	}
}
```

Controleer altijd **de statuscode én de body**. Een response is direct compleet, dus een gewone `expect` volstaat; web-first is hier niet nodig.

## 7. Registreren in factories en fixture

```typescript
// sparta/fixtures/<app>-service-factory.ts: constructor(_request: APIRequestContext)
get timeEntryService(): TimeEntryService {
	return (this._timeEntryService ??= new TimeEntryService(this._request));
}

// sparta/fixtures/<app>-api-invoker-factory.ts: constructor(_serviceFactory)
get timeEntryInvoker(): TimeEntryInvoker {
	return (this._timeEntryInvoker ??= new TimeEntryInvoker(this._serviceFactory.timeEntryService));
}

// sparta/fixtures/<app>-api-asserter-factory.ts: geen constructor-parameters
get timeEntryAsserter(): TimeEntryAsserter {
	return (this._timeEntryAsserter ??= new TimeEntryAsserter());
}
```

En in `<app>-api-fixture.ts`: het type (`invoke: { timeEntry: TimeEntryInvoker }`, `assert: { timeEntry: TimeEntryAsserter }`) en `use({ invoke: { timeEntry: invokerFactory.timeEntryInvoker }, assert: { timeEntry: asserterFactory.timeEntryAsserter } })`.

## Auth-setup voor de API

Bij een bearer-token: het project `setup-api` haalt één keer een token op en bewaart dat in `.auth/api/user-<rol>.json`. De starter-fixture zet het daarna als `Authorization: Bearer <token>` in elke request. `apiTest(Role.Anonymous)` stuurt geen header mee, zodat je kunt testen dat een endpoint zonder login `401` geeft.

```typescript
// sparta/api/<app>/services/auth-service.ts

import { LoginRequest } from "@<app>-api/models/login";
import { APIRequestContext, APIResponse } from "@playwright/test";

export class AuthService {
	private readonly _path = "/api/auth/login";

	constructor(private readonly _request: APIRequestContext) {}

	async login(body: LoginRequest): Promise<APIResponse> {
		return this._request.post(this._path, { data: body });
	}
}
```

```typescript
// tests/setup/auth-api-setup.ts

import fs from "node:fs";
import path from "node:path";

import { Role, TestUserProvider } from "@auth/test-user-provider";
import { urls } from "@configuration/env-vars";
import { <App>ServiceFactory } from "@fixtures/<app>-service-factory";
import { expect, test as setup } from "@playwright/test";
import { LoginResponse } from "@<app>-api/models/login";

setup("authenticate and store api token", async ({ playwright }) => {
	const testUser = TestUserProvider.getTestUser(Role.User);
	const request = await playwright.request.newContext({ baseURL: urls.API_BASE_URL });
	const authService = new <App>ServiceFactory(request).authService;

	const response = await authService.login({ username: testUser.username!, password: testUser.password! });
	expect(response.status()).toBe(200);
	const body = (await response.json()) as LoginResponse;

	fs.mkdirSync(path.dirname(testUser.authFileApi!), { recursive: true });
	fs.writeFileSync(testUser.authFileApi!, JSON.stringify({ token: body.token }));
	await request.dispose();
});
```

Pas het pad, de veldnamen en de vorm van het token aan aan de echte API. Gebruikt de API cookies in plaats van een token? Geef dan de UI-sessie (`authFileUi`) als `storageState` mee aan `playwright.request.newContext(...)`, en laat de `Authorization`-header weg.

## Verschillen tussen UI- en API-tests

| Onderwerp        | UI-test                                  | API-test                                                                                         |
| ---------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Wachten          | Web-first assertions wachten zelf        | Een response is direct compleet; een gewone `expect` volstaat                                    |
| Toestand         | De pagina is de toestand                 | De invoker geeft de response terug, de spec geeft hem door aan de asserter                       |
| Testdata         | Enums met losse waarden                  | Getypeerde objecten in `test-data/`                                                              |
| Opruimen         | Vaak niet nodig                          | Data blijft bestaan: ruim op met `DELETE` of maak data uniek per run (bijv. met een tijdstempel) |
| Parallel draaien | Elke test heeft een eigen browsercontext | Tests delen de backend: ga niet uit van "de lijst is leeg" of van vaste ID's                     |
| Foutmeldingen    | Zichtbare tekst                          | Statuscode én body (`message`, foutcodes)                                                        |

Afronden: `npm run format && npm run compile && npm run lint && npm run test:framework && npm run test:api`.
