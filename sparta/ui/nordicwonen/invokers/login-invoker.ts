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
