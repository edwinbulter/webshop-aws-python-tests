import { CartDomHandler } from "@nordicwonen-ui/dom-handlers/cart-dom-handler";

export class CartInvoker {
	constructor(private readonly _cartDomHandler: CartDomHandler) {}

	async emptyCart(): Promise<void> {
		await this._cartDomHandler.btnEmptyCart.click();
	}
}
