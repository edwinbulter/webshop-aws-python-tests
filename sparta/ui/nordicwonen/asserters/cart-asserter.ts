import { CartDomHandler } from "@nordicwonen-ui/dom-handlers/cart-dom-handler";
import { Products } from "@nordicwonen-ui/enums/products";
import { expect } from "@playwright/test";

export class CartAsserter {
	constructor(private readonly _cartDomHandler: CartDomHandler) {}

	async expectProductInCart(product: Products): Promise<void> {
		await expect(this._cartDomHandler.cartItem(product)).toBeVisible();
	}

	async expectCartToBeEmpty(): Promise<void> {
		await expect(this._cartDomHandler.cartEmpty).toBeVisible();
		await expect(this._cartDomHandler.cartItems).toHaveCount(0);
	}
}
