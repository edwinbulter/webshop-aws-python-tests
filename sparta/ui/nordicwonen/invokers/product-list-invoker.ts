import { ProductListDomHandler } from "@nordicwonen-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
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
