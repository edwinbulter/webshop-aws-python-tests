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
