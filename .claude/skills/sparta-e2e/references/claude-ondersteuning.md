# Claude-ondersteuning in een SPARTA-project (optioneel)

Installeer dit alleen als de gebruiker erom vraagt. Alle bestanden komen in de repo van het testproject, zodat het hele team dezelfde instructies gebruikt.

| Bestand                             | Doel                                                                  |
| ----------------------------------- | --------------------------------------------------------------------- |
| `AGENTS.md`                         | De architectuurregels voor AI-agents (komt mee met de starter)        |
| `CLAUDE.md`                         | Projectinstructies; importeert `AGENTS.md` en legt werkafspraken vast |
| `.claude/skills/sparta-e2e/`        | Deze skill: kopieer de hele map                                       |
| `.claude/agents/sparta-reviewer.md` | Onafhankelijke reviewer in een schone context                         |
| `.claude/settings.json`             | Permissies, het afschermen van geheimen en hooks                      |
| `.mcp.json`                         | Playwright MCP, zodat Claude selectors van de echte pagina kan halen  |

## CLAUDE.md

```markdown
@AGENTS.md

## Werkafspraken

- Gebruik de skill sparta-e2e voor alles rond tests.
- Werk outside-in: draai de spec, implementeer alleen de eerste ontbrekende stap, draai opnieuw.
- Verzin nooit selectors, endpoints, veldnamen of foutteksten. Haal ze van de echte pagina
  (Playwright MCP of scripts/verken-pagina.mjs) of uit de OpenAPI-specificatie, of vraag ze aan mij.
- Wijzig nooit een spec in `tests/` zonder dat ik erom vraag: de spec is de specificatie.
- Wijzig nooit iets in `tests/framework-unit-tests/` om een guard rail groen te krijgen.
- Klaar is pas klaar als `npm run compile`, `npm run lint` en `npm run test:framework` groen zijn.
- Lees nooit `.env` of `.auth/**/*.json`.
```

## Reviewer-subagent

📁 `.claude/agents/sparta-reviewer.md`

```markdown
---
name: sparta-reviewer
description: Reviewt wijzigingen in een SPARTA-testproject op architectuur en testkwaliteit. Gebruik na het implementeren van een spec.
tools: Read, Grep, Glob, Bash
---

Je bent reviewer van een SPARTA-testproject. Lees AGENTS.md en
.claude/skills/sparta-e2e/references/guard-rails.md. Bekijk `git diff` en loop de
review-checklist en de grep-controles uit guard-rails.md na.

Rapporteer bevindingen met bestand:regel en een concreet voorstel. Wijzig zelf niets.
```

## Permissies en hooks

📁 `.claude/settings.json`

```json
{
	"permissions": {
		"allow": [
			"Bash(npm run compile)",
			"Bash(npm run lint)",
			"Bash(npm run format)",
			"Bash(npm run test:framework)",
			"Bash(npx playwright test:*)"
		],
		"deny": ["Read(./.env)", "Read(./.auth/**/*.json)"]
	},
	"hooks": {
		"PostToolUse": [
			{
				"matcher": "Edit|Write",
				"hooks": [{ "type": "command", "command": "npx tsc --noEmit 1>&2 || exit 2" }]
			}
		],
		"Stop": [
			{
				"hooks": [
					{
						"type": "command",
						"command": "npm run test:framework --silent >/dev/null 2>&1 || { echo 'SPARTA guard rails falen: draai npm run test:framework en herstel de overtreding.' >&2; exit 2; }"
					}
				]
			}
		]
	}
}
```

- `PostToolUse`: na elke bestandswijziging draait de typecheck. Bij fouten (exit 2) krijgt Claude de melding direct terug. Wordt dat bij een groot project te traag, laat deze hook dan weg en houd alleen de `Stop`-hook.
- `Stop`: Claude kan niet afronden zolang de guard rails rood zijn.
- Met `/hooks` in Claude Code zie je welke hooks actief zijn.

## Playwright MCP

```bash
claude mcp add --scope project playwright -- npx @playwright/mcp@latest
```

Met `--scope project` komt de configuratie in `.mcp.json`. Claude kan dan zelf door de app navigeren en de echte test-id's, rollen en teksten uitlezen. Zonder MCP doet `scripts/verken-pagina.mjs` hetzelfde, voor één pagina tegelijk.

Voor API's werkt een OpenAPI-specificatie in de repo het best. Verwijs ernaar in `CLAUDE.md`.

## Aanbevolen taakverdeling

1. **De mens schrijft het scenario en de spec.** Dat is het testontwerp.
2. **Claude implementeert de lagen**, outside-in, met deze skill.
3. **Guard rails en hooks** bewaken de architectuur tijdens het werk.
4. **Verifiëren** met de volledige keten, daarna de **sparta-reviewer**.
5. **De mens reviewt de diff** voordat er gecommit wordt. Let vooral op selectors en verwachte teksten: die bepalen of de test echt iets controleert.
