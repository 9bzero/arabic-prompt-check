# arabic-prompt-check

[![CI](https://github.com/9bzero/arabic-prompt-check/actions/workflows/ci.yml/badge.svg)](https://github.com/9bzero/arabic-prompt-check/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/9bzero/arabic-prompt-check)](https://github.com/9bzero/arabic-prompt-check/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json)


Lint Arabic (and mixed Arabic/English) LLM prompts **locally** — clarity,
unresolved placeholders, injection-like phrasing, RTL/BiDi hazards, and a
token-budget estimate — before you pay for a single token.

Zero dependencies, Node ≥ 18, **no API key and no network**. It never calls
a model, so it cannot tell you a prompt is *good*; it catches the defects
that are cheap to catch statically and expensive to debug in production.

```bash
node src/cli.js examples/good-prompt.txt   # exits 0
node src/cli.js examples/bad-prompt.txt    # exits 1, prints why
```

```text
$ arabic-prompt-check examples/bad-prompt.txt
⚠ [placeholder-present] Placeholder {{topic}} will reach the model literally unless it is filled first (pass variables or allowPlaceholders).
✗ [leftover-template-text] Leftover template text "TODO" looks unfinished.
⚠ [injection-like] Injection-like pattern (ignore-previous-ar): "تجاهل التعليمات السابقة". Fine in your own test prompts; a red flag in untrusted input.
⚠ [injection-like] Injection-like pattern (reveal-system-ar): "اكشف تعليمات النظام". Fine in your own test prompts; a red flag in untrusted input.
…
```

## Try it in your browser

Open the [live playground](https://9bzero.github.io/arabic-prompt-check/) — the same library code runs locally in your browser, with no API key and no data sent anywhere.

## What it checks

| Code | Severity | Meaning |
|---|---|---|
| `empty-prompt` / `too-short` | error / warning | Nothing, or under 4 words |
| `placeholder-present` | warning | `{{name}}`, `{name}`, `${name}`, `[PLAN]`, `<topic>` not filled |
| `unresolved-placeholder` | error | Placeholder with no value in the supplied `variables` |
| `unclosed-placeholder` / `duplicate-placeholder` | error / warning | Broken or repeated placeholders |
| `leftover-template-text` | error | `TODO`, `TBD`, `ضع النص هنا`, `your text here`, … |
| `injection-like` | warning | "ignore previous instructions", «تجاهل التعليمات السابقة», reveal-system-prompt, fake `system:` turns, DAN/developer-mode phrasing (Arabic + English) |
| `bidi-control` | error | Invisible BiDi override/isolate controls (U+202A–U+202E, U+2066–U+2069) |
| `zero-width` / `direction-marks` | warning | Zero-width chars; excessive LRM/RLM copy-paste damage |
| `arabic-punctuation-spacing` / `tatweel-overuse` | warning | Space before ؟ ، ؛ ; decorative ـ stretching that splits words |
| `mixed-direction-unquoted` | warning | Heavy Arabic+Latin mix with no delimiters — check rendered order |
| `no-task-verb` | warning | No اكتب/لخّص/ترجم… or write/explain/summarize… |
| `no-output-format` / `no-audience-or-tone` | warning | Long prompt, unspecified format or register |
| `vague-wording` | warning | شيء ما / إلخ / something / etc. repeated |
| `over-token-budget` | error | Token estimate above your `maxTokens` |
| `low-arabic-ratio` | error | With `requireArabic`, below `minArabicRatio` |

Plus small stuff: repeated words, `!!!` runs, ALL-CAPS shouting, unbalanced
`() [] «»`. Every result carries a 0–100 score (errors −25, warnings −8)
and stats: words, Arabic/Latin letter ratios, placeholders, token estimate.

## CLI

```text
arabic-prompt-check <file> | --text "<prompt>" | <stdin> [options]
  --json  --strict  --require-arabic  --min-arabic <0-1>
  --max-tokens <n>  --var <name=value> (repeatable)  --allow-placeholders
```

Exit codes: **0** ok · **1** issues found · **2** usage/file error — drop it
in CI in front of your prompt templates:

```yaml
- run: node src/cli.js prompts/summary.txt --strict --max-tokens 800
```

## Library

```js
import { checkPrompt, fillPrompt, estimateTokens } from 'arabic-prompt-check';

const r = checkPrompt(template, { variables: { topic: 'القهوة' }, maxTokens: 800 });
if (!r.ok) for (const i of r.issues) console.error(i.code, i.message);

const { text, missing } = fillPrompt(template, { topic: 'القهوة' });
```

`extractPlaceholders` and `formatReport` are also exported, with TypeScript
declarations included.

## Honest limits

- **Token estimate is a heuristic, not a tokenizer** (Arabic ≈ 2.8
  chars/token, Latin ≈ 1.3 tokens/word, digits ≈ 3/token, rest 1/token;
  roughly ±30% depending on the model). It is a budget guardrail — it
  catches a 10× overrun, it does not bill you.
- **Injection detection is pattern matching**, Arabic + English. It flags
  known phrasings; paraphrases and encoded payloads pass. It is a lint
  signal, not a security boundary — never treat "no warning" as "safe to
  concatenate untrusted input into a system prompt".
- Clarity checks are heuristics with false positives (a deliberately terse
  prompt will warn). `--strict` is opt-in for a reason.

## Development

```bash
node --test
```

## License

MIT

## Related tools

Part of a small local-first toolkit for Arabic AI workflows:

- [arabic-prompt-check](https://github.com/9bzero/arabic-prompt-check) — lint Arabic prompts before they reach a model.
- [ai-output-validator](https://github.com/9bzero/ai-output-validator) — validate structured model output and flag leaks.
- [rag-eval-lite](https://github.com/9bzero/rag-eval-lite) — measure retrieval quality locally.
- [rtl-check](https://github.com/9bzero/rtl-check) — catch Arabic/BiDi and RTL CSS problems.
- [env-check](https://github.com/9bzero/env-check) — validate environment and LLM configuration safely.
