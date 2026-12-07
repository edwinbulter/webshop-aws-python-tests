import { CartDomHandler } from "@nordicwonen-ui/dom-handlers/cart-dom-handler";
import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";
import { LoginDomHandler } from "@nordicwonen-ui/dom-handlers/login-dom-handler";
import { ProductListDomHandler } from "@nordicwonen-ui/dom-handlers/product-list-dom-handler";
import { Page } from "@playwright/test";

export class NordicWonenDomHandlerFactory {
	private _cartDomHandler?: CartDomHandler;
	private _headerDomHandler?: HeaderDomHandler;
	private _loginDomHandler?: LoginDomHandler;
	private _productListDomHandler?: ProductListDomHandler;

	constructor(private readonly _page: Page) {}

	get cartDomHandler(): CartDomHandler {
		return (this._cartDomHandler ??= new CartDomHandler(this._page));
	}

	get headerDomHandler(): HeaderDomHandler {
		return (this._headerDomHandler ??= new HeaderDomHandler(this._page));
	}

	get loginDomHandler(): LoginDomHandler {
		return (this._loginDomHandler ??= new LoginDomHandler(this._page));
	}

	get productListDomHandler(): ProductListDomHandler {
		return (this._productListDomHandler ??= new ProductListDomHandler(this._page));
	}
}
