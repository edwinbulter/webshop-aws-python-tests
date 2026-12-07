import { ProductListDomHandler } from "@nordicwonen-ui/dom-handlers/product-list-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
import { expect } from "@playwright/test";

export class ProductListAsserter {
	constructor(private readonly _productListDomHandler: ProductListDomHandler) {}

	async expectAddedToCart(product: Products): Promise<void> {
		await expect(this._productListDomHandler.addToCartStatus(product)).toHaveText("Toegevoegd aan winkelwagen ✓");
	}
}
