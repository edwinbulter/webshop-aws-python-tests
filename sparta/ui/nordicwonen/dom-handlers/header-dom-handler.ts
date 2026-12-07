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
