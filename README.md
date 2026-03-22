# Claude.ai Screen Reader Support (NVDA/JAWS)

A userscript that makes Claude.ai usable with screen readers. Fixes three problems Anthropic hasn't solved:

1. Blocks streaming spam. Anthropic adds aria-live="polite" to response containers during streaming, causing NVDA and JAWS to repeatedly read partial text as tokens arrive. This script intercepts and disables these aria-live regions in real-time.

2. Announces completed responses. When a response finishes streaming, the full text is announced once via a controlled aria-live region.

3. Adds heading navigation. Hidden h2 headings for user messages and h3 headings for Claude responses, so you can jump between turns using the H key in browse mode.

## Install

Requires [Tampermonkey](https://www.tampermonkey.net/) or a compatible userscript manager.

Install from [Greasyfork](https://greasyfork.org/scripts/560229-claudeai-screen-reader-support-nvda-jaws) or copy the .user.js file directly.

## Tested with

NVDA + Chrome, March 2026.

## License

MIT

## Author

Anouk — [github.com/aradix85](https://github.com/aradix85)
