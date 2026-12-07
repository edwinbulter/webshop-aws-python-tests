import { Role, TestUserProvider } from "@auth/test-user-provider";
import { urls } from "@configuration/env-vars";
import { NordicWonenDomHandlerFactory } from "@fixtures/nordicwonen-dom-handler-factory";
import { NordicWonenUiAsserterFactory } from "@fixtures/nordicwonen-ui-asserter-factory";
import { NordicWonenUiInvokerFactory } from "@fixtures/nordicwonen-ui-invoker-factory";
import { CartAsserter } from "@nordicwonen-ui/asserters/cart-asserter";
import { HeaderAsserter } from "@nordicwonen-ui/asserters/header-asserter";
import { ProductListAsserter } from "@nordicwonen-ui/asserters/product-list-asserter";
import { CartInvoker } from "@nordicwonen-ui/invokers/cart-invoker";
import { HeaderInvoker } from "@nordicwonen-ui/invokers/header-invoker";
import { LoginInvoker } from "@nordicwonen-ui/invokers/login-invoker";
import { ProductListInvoker } from "@nordicwonen-ui/invokers/product-list-invoker";
import { test as base } from "@playwright/test";

type NordicWonenUiFixtures = {
	nordicwonenUi: {
		invoke: {
			cart: CartInvoker;
			header: HeaderInvoker;
			login: LoginInvoker;
			productList: ProductListInvoker;
		};
		assert: {
			cart: CartAsserter;
			header: HeaderAsserter;
			productList: ProductListAsserter;
		};
	};
};

export function uiTest(user: Role = Role.User) {
	const testUser = TestUserProvider.getTestUser(user);
	return setupUiTestFixture(testUser.authFileUi);
}

function setupUiTestFixture(stateFile?: string) {
	return base.extend<NordicWonenUiFixtures>({
		contextOptions: async ({ contextOptions }, use) => {
			contextOptions.storageState = stateFile;
			contextOptions.baseURL = urls.BASE_URL;
			await use(contextOptions);
		},
		nordicwonenUi: async ({ page }, use) => {
			const domHandlerFactory = new NordicWonenDomHandlerFactory(page);
			const invokerFactory = new NordicWonenUiInvokerFactory(page, domHandlerFactory);
			const asserterFactory = new NordicWonenUiAsserterFactory(domHandlerFactory);

			await use({
				invoke: {
					cart: invokerFactory.cartInvoker,
					header: invokerFactory.headerInvoker,
					login: invokerFactory.loginInvoker,
					productList: invokerFactory.productListInvoker,
				},
				assert: {
					cart: asserterFactory.cartAsserter,
					header: asserterFactory.headerAsserter,
					productList: asserterFactory.productListAsserter,
				},
			});
		},
	});
}
