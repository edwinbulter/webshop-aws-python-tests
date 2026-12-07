import { Role, TestUser, TestUserProvider } from "@auth/test-user-provider";
import { uiTest as setup } from "@fixtures/nordicwonen-ui-fixture";
import { HeaderAsserter } from "@nordicwonen-ui/asserters/header-asserter";
import { HeaderDomHandler } from "@nordicwonen-ui/dom-handlers/header-dom-handler";
import { LoginDomHandler } from "@nordicwonen-ui/dom-handlers/login-dom-handler";
import { LoginInvoker } from "@nordicwonen-ui/invokers/login-invoker";
import { Browser, BrowserContextOptions } from "@playwright/test";

setup(Role.Anonymous)("authenticate and store ui user state", async ({ browser, contextOptions }) => {
	await loginAndSaveStorageState(browser, contextOptions, TestUserProvider.getTestUser(Role.User));
});

async function loginAndSaveStorageState(browser: Browser, contextOptions: BrowserContextOptions, testUser: TestUser) {
	const context = await browser.newContext(contextOptions);
	const page = await context.newPage();

	const loginInvoker = new LoginInvoker(page, new LoginDomHandler(page));
	await loginInvoker.login(testUser.username!, testUser.password!);
	await new HeaderAsserter(new HeaderDomHandler(page)).expectLoggedIn();

	await context.storageState({ path: testUser.authFileUi });
	await context.close();
}
