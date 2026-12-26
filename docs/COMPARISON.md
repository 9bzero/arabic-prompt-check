# How arabic-prompt-check compares

This is a prompt *linter*, not an injection firewall. Model-based Arabic
detectors (for example the Hugging Face `ar-alzamil/arabic-injection-detector`
models, HisnLabs' Guardrino-t7, or Haris) classify paraphrased and dialectal
attacks that no pattern list will catch, and they publish recall/false-positive
figures on their own sets — read their model cards for the caveats, including
synthetic-data and native-review limits. Rule-based guards such as
prompt-shield-guard go deeper on deobfuscation and RAG chunk filtering.

| | arabic-prompt-check | Model-based detectors | Rule-based injection guards |
| --- | --- | --- | --- |
| Job | Lint your own prompt templates | Screen untrusted input | Screen untrusted input / RAG |
| Placeholders, clarity, token budget | Yes | No | No |
| Injection phrasing | Patterns + normalisation | Learned classifier | Patterns + deobfuscation |
| Paraphrase/dialect attacks | Mostly missed | Caught far more often | Partly |
| Runtime | JS, zero deps, browser | 100 MB+ weights, CPU inference | Python, zero deps |
| False-positive cost | A warning in CI | A blocked user | A blocked user |

Use this tool in CI in front of prompt templates you wrote. Use a detector
plus authorization checks in front of input you did not write. They compose;
neither replaces the other.
