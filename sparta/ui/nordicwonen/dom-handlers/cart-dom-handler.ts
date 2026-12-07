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
