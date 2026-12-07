import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { getAllSpartaTypescriptFiles, spartaDir } from "./get-files";

// The architecture tests check imports. These rules check what is *inside* a layer.
const rules = [
	{
		description: "UI invokers and asserters must not define selectors (use the DomHandler)",
		folderRegex: /\/ui\/.*\/(invokers|asserters)\//,
		forbidden: /\.locator\(|\.getBy[A-Z]\w*\(/,
	},
	{
		description: "Invokers must not verify (use an asserter)",
		folderRegex: /\/(ui|api)\/.*\/invokers\//,
		forbidden: /\bexpect\(/,
	},
	{
		description: "UI asserters must not perform actions (use an invoker)",
		folderRegex: /\/ui\/.*\/asserters\//,
		forbidden: /\.(click|fill|check|selectOption|press|goto)\(/,
	},
	{
		description: "API invokers and asserters must not call HTTP directly (use a service)",
		folderRegex: /\/api\/.*\/(invokers|asserters)\//,
		forbidden: /APIRequestContext/,
	},
];

for (const rule of rules) {
	test(rule.description, () => {
		const violations = getAllSpartaTypescriptFiles()
			.filter(file => rule.folderRegex.test(file))
			.filter(file => rule.forbidden.test(fs.readFileSync(file, "utf-8")))
			.map(file => path.relative(spartaDir, file));

		expect(violations).toEqual([]);
	});
}
