import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";
import { expect } from "@playwright/test";

export class HeaderAsserter {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async expectLoggedIn(): Promise<void> {
		await expect(this._headerDomHandler.flashSuccess).toHaveText("Ingelogd.");
		await expect(this._headerDomHandler.accountMenu).toBeVisible();
	}
}
