import { NordicWonenDomHandlerFactory } from "@fixtures/nordicwonen-dom-handler-factory";
import { CartAsserter } from "@nordicwonen-ui/asserters/cart-asserter";
import { HeaderAsserter } from "@nordicwonen-ui/asserters/header-asserter";
import { ProductListAsserter } from "@nordicwonen-ui/asserters/product-list-asserter";

export class NordicWonenUiAsserterFactory {
	private _cartAsserter?: CartAsserter;
	private _headerAsserter?: HeaderAsserter;
	private _productListAsserter?: ProductListAsserter;

	constructor(private readonly _domHandlerFactory: NordicWonenDomHandlerFactory) {}

	get cartAsserter(): CartAsserter {
		return (this._cartAsserter ??= new CartAsserter(this._domHandlerFactory.cartDomHandler));
	}

	get headerAsserter(): HeaderAsserter {
		return (this._headerAsserter ??= new HeaderAsserter(this._domHandlerFactory.headerDomHandler));
	}

	get productListAsserter(): ProductListAsserter {
		return (this._productListAsserter ??= new ProductListAsserter(this._domHandlerFactory.productListDomHandler));
	}
}
