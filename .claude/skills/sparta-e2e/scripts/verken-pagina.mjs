#!/usr/bin/env node
// Toont de testbare elementen van een echte pagina, zodat je selectors en teksten
// niet hoeft te raden. Draai vanuit de root van het testproject (gebruikt diens Playwright).
//
// Gebruik: node <skill>/scripts/verken-pagina.mjs <url> [--state <storageState.json>] [--attr data-testid]
//   --state   Optioneel: een opgeslagen sessie (bijv. .auth/ui/user-user.json) om ingelogd te kijken.
//             Het script leest het bestand alleen in Playwright in; de inhoud wordt niet getoond.
//   --attr    Het test-id-attribuut van de app (standaard data-testid; soms data-test of data-cy).
//
// Uitvoer per element: tag, test-id, rol-relevante attributen en (ingekorte) zichtbare tekst.

import { createRequire } from "node:module";
import path from "node:path";

const args = process.argv.slice(2);
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const url = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const statePath = opt("--state");
const attr = opt("--attr") ?? "data-testid";

if (!url) {
	console.error("Gebruik: node verken-pagina.mjs <url> [--state <storageState.json>] [--attr data-testid]");
	process.exit(1);
}

const require = createRequire(path.join(process.cwd(), "package.json"));
let chromium;
try {
	({ chromium } = require("playwright"));
} catch {
	({ chromium } = require("@playwright/test"));
}

const browser = await chromium.launch();
try {
	const context = await browser.newContext(statePath ? { storageState: statePath } : {});
	const page = await context.newPage();
	await page.goto(url);
	await page.waitForLoadState("networkidle").catch(() => {});

	console.log(`URL: ${page.url()}\nTitel: ${await page.title()}\n`);
	const rows = await page.$$eval(
		`[${attr}], a, button, input, select, textarea, label, h1, h2, h3, [role]`,
		(els, attr) =>
			els
				.filter(e => e.getAttribute("type") !== "hidden")
				.map(e => {
					const bits = [e.tagName.toLowerCase()];
					const tid = e.getAttribute(attr);
					if (tid) bits.push(`${attr}="${tid}"`);
					for (const a of ["role", "name", "type", "id", "href", "aria-label", "placeholder", "for"]) {
						const v = e.getAttribute(a);
						if (v) bits.push(`${a}="${v}"`);
					}
					const text = (e.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 70);
					return bits.join(" ") + (text ? `  ::  ${text}` : "");
				}),
		attr
	);
	console.log([...new Set(rows)].join("\n"));
} finally {
	await browser.close();
}
