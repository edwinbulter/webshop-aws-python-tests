import { NordicWonenDomHandlerFactory } from "@fixtures/nordicwonen-dom-handler-factory";
import { CartInvoker } from "@nordicwonen-ui/invokers/cart-invoker";
import { HeaderInvoker } from "@nordicwonen-ui/invokers/header-invoker";
import { LoginInvoker } from "@nordicwonen-ui/invokers/login-invoker";
import { ProductListInvoker } from "@nordicwonen-ui/invokers/product-list-invoker";
import { Page } from "@playwright/test";

export class NordicWonenUiInvokerFactory {
	private _cartInvoker?: CartInvoker;
	private _headerInvoker?: HeaderInvoker;
	private _loginInvoker?: LoginInvoker;
	private _productListInvoker?: ProductListInvoker;

	constructor(
		private readonly _page: Page,
		private readonly _domHandlerFactory: NordicWonenDomHandlerFactory
	) {}

	get cartInvoker(): CartInvoker {
		return (this._cartInvoker ??= new CartInvoker(this._domHandlerFactory.cartDomHandler));
	}

	get headerInvoker(): HeaderInvoker {
		return (this._headerInvoker ??= new HeaderInvoker(this._domHandlerFactory.headerDomHandler));
	}

	get loginInvoker(): LoginInvoker {
		return (this._loginInvoker ??= new LoginInvoker(this._page, this._domHandlerFactory.loginDomHandler));
	}

	get productListInvoker(): ProductListInvoker {
		return (this._productListInvoker ??= new ProductListInvoker(
			this._page,
			this._domHandlerFactory.productListDomHandler
		));
	}
}
