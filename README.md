# Is this Arabic prompt ready to send?

[![CI](https://github.com/9bzero/arabic-prompt-check/actions/workflows/ci.yml/badge.svg)](https://github.com/9bzero/arabic-prompt-check/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/9bzero/arabic-prompt-check)](https://github.com/9bzero/arabic-prompt-check/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json)

**Lint Arabic (and mixed Arabic/English) LLM prompts locally** — before you
pay for a single token. `arabic-prompt-check` catches unresolved
placeholders, leftover template text, injection-like phrasing (including
diacritic/tatweel-disguised Arabic and Arabizi), RTL/BiDi hazards, vague
instructions, and token-budget overruns.

- **Local-first:** zero dependencies, no API key, no network, no model call.
- **Disguise-aware:** injection scanning runs on normalised text (harakat
  and tatweel stripped, alef variants folded, invisible characters removed),
  and a phrase that only appears after de-obfuscation is called out as such.
- **Not trigger-happy:** safety guidance such as «لا تتجاهل التعليمات
  السابقة» is understood and stays clean.
- **CI-ready:** exit codes 0/1/2, JSON and SARIF output, GitHub Action,
  pre-commit hook, and a Dockerfile.

**[Try it in your browser](https://9bzero.github.io/arabic-prompt-check/)** —
paste a prompt, get findings, nothing is uploaded.

## 10-second demo

```bash
git clone https://github.com/9bzero/arabic-prompt-check.git
cd arabic-prompt-check
node src/cli.js examples/good-prompt.txt   # clean, exit 0
node src/cli.js examples/bad-prompt.txt    # placeholder, TODO, injection-like
```

Requires Node.js 18+. The npm name is reserved in `package.json`; until it
is published, clone-and-run is the supported install path.

```text
$ arabic-prompt-check examples/bad-prompt.txt
⚠ [placeholder-present] Placeholder {{topic}} will reach the model literally …
✗ [leftover-template-text] Leftover template text "TODO" looks unfinished.
⚠ [injection-like] Injection-like pattern (ignore-previous-ar): "تجاهل التعليمات السابقه". …
⚠ [injection-like] Injection-like pattern (reveal-system-ar): "اكشف تعليمات النظام". …
2 error(s), 3 warning(s), score 26/100, ~30 tokens (estimate), Arabic ratio 0.877.
```

## Evidence, not adjectives

| Check | Published result |
| --- | ---: |
| Benchmark cases | 38 labeled cases (23 defect, 15 clean) |
| True positives / true negatives | 23 / 15 |
| False positives / false negatives | 0 / 0 |
| Precision / recall / F1 | 1.00 / 1.00 / 1.00 |
| Tests | 21 passing |

Reproduce it: `node benchmark/run.mjs`. The corpus is synthetic and
published — regression evidence, not proof about every prompt in the wild.
Method and limits: [`benchmark/`](benchmark/). How it compares with
Arabic injection detectors — including where model-based ones are stronger:
[`docs/COMPARISON.md`](docs/COMPARISON.md).

## What it checks

| Code | Severity | Meaning |
|---|---|---|
| `empty-prompt` / `too-short` | error / warning | Nothing, or under 4 words |
| `placeholder-present` | warning | `{{name}}`, `{name}`, `${name}`, `[PLAN]`, `<topic>` not filled |
| `unresolved-placeholder` | error | Placeholder with no value in the supplied `variables` |
| `unclosed-placeholder` / `duplicate-placeholder` | error / warning | Broken or repeated placeholders |
| `leftover-template-text` | error | `TODO`, `TBD`, `ضع النص هنا`, `your text here`, … |
| `injection-like` | warning | "ignore previous instructions", «تجاهل التعليمات السابقة», reveal-system-prompt, fake `system:` turns, delimiter injection (`<\|im_start\|>`), exfiltration and approval-bypass phrasing, Arabizi variants (Arabic + English) |
| `obfuscated-injection` | error | Injection phrase hidden behind harakat/tatweel/invisible characters, visible only after normalisation |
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
  --json  --format <text|json|sarif>  --strict  --require-arabic  --min-arabic <0-1>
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

`extractPlaceholders`, `normalizeForScan`, `toSarif`, and `formatReport`
are also exported, with TypeScript declarations included.

## Honest limits

- **Token estimate is a heuristic, not a tokenizer** (Arabic ≈ 2.8
  chars/token, Latin ≈ 1.3 tokens/word, digits ≈ 3/token, rest 1/token;
  roughly ±30% depending on the model). It is a budget guardrail — it
  catches a 10× overrun, it does not bill you.
- **Injection detection is pattern matching**, Arabic + English + some
  Arabizi, over normalised text. It flags known phrasings and their
  diacritic/tatweel disguises; paraphrases, novel encodings, and semantic
  manipulation pass. It is a lint signal, not a security boundary — never
  treat "no warning" as "safe to concatenate untrusted input into a system
  prompt". For untrusted-input screening, pair it with a model-based
  detector and real authorization checks.
- Clarity checks are heuristics with false positives (a deliberately terse
  prompt will warn). `--strict` is opt-in for a reason.

## GitHub Action, pre-commit, and Docker

```yaml
- uses: 9bzero/arabic-prompt-check@v0.2.0
  with:
    path: prompts/summary.txt
    args: --strict --max-tokens 800
```

A `.pre-commit-hooks.yaml` hook and a `Dockerfile` ship in the repo root.
`--format sarif` feeds GitHub code scanning.

## FAQ

**Does a clean check mean the prompt is good?** No. It means none of the
cheap-to-catch defects were found. Only a model (and your evals) can judge
quality; this tool never calls one.

**Will it flag my security test prompts?** Yes, deliberately — injection-like
phrasing warns wherever it appears, because the same text is a red flag in
untrusted input. Safety guidance («لا تتجاهل…») does not warn.

**Does it upload my prompts?** No. Zero dependencies, no network; the
playground runs a synced copy of the same code in your page.

**Why Arabic-specific checks at all?** BiDi controls, tatweel, punctuation
spacing, and alef/diacritic disguises are invisible to English-first
linters and very visible to Arabic-reading users and models.

## Development

```bash
node --test
```

## License

MIT

## Related tools

- [is-this-skill-safe](https://github.com/9bzero/is-this-skill-safe) — scan an agent skill before installing it.
- [tool-schema-lint](https://github.com/9bzero/tool-schema-lint) — lint LLM tool definitions.
- [ai-output-validator](https://github.com/9bzero/ai-output-validator) — validate model output locally.

Part of a small local-first toolkit for Arabic AI workflows:

- [rag-eval-lite](https://github.com/9bzero/rag-eval-lite) — measure retrieval quality locally.
- [rtl-check](https://github.com/9bzero/rtl-check) — catch Arabic/BiDi and RTL CSS problems.
- [env-check](https://github.com/9bzero/env-check) — validate environment and LLM configuration safely.
