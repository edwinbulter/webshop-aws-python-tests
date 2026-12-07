import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";

export class HeaderInvoker {
	constructor(private readonly _headerDomHandler: HeaderDomHandler) {}

	async openCart(): Promise<void> {
		await this._headerDomHandler.lnkCart.click();
	}
}
