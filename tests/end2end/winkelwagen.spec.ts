import { uiTest } from "@fixtures/nordicwonen-ui-fixture";
import { Products } from "@nordicwonen-ui/enums/products";

uiTest().describe("Winkelwagen", () => {
	uiTest()("should remove all products when the cart is emptied", async ({ nordicwonenUi }) => {
		// Arrange
		await nordicwonenUi.invoke.productList.openHomePage();
		await nordicwonenUi.invoke.productList.addProductToCart(Products.TundrisBureaulamp);
		await nordicwonenUi.assert.productList.expectAddedToCart(Products.TundrisBureaulamp);
		await nordicwonenUi.invoke.header.openCart();
		await nordicwonenUi.assert.cart.expectProductInCart(Products.TundrisBureaulamp);

		// Act
		await nordicwonenUi.invoke.cart.emptyCart();

		// Assert
		await nordicwonenUi.assert.cart.expectCartToBeEmpty();
	});
});
