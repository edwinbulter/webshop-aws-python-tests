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
