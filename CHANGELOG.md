# Changelog

## [0.2.0] - 2026-12-26

### Added

- Injection scanning over normalised text (`normalizeForScan`): harakat,
  tatweel, alef-variant, invisible-character, and digit folding, with an
  `obfuscated-injection` error when a phrase was disguised.
- New patterns: delimiter injection, exfiltration and approval-bypass
  phrasing (Arabic + English), Arabizi variants, hide-from-user phrasing.
- Safety guidance («لا تتجاهل التعليمات السابقة», "never ignore previous
  instructions") no longer warns.
- `--format sarif` output and a `toSarif` export for code scanning.
- Published synthetic benchmark (`benchmark/`, 38 cases) run in CI.
- GitHub Action, pre-commit hook, and Dockerfile.
- Playground presets on a synced copy of the library (no CDN); CI fails if
  the copy drifts.
- README evidence table, FAQ, and `docs/COMPARISON.md`.

## 0.1.0

- Initial release: `checkPrompt`, `extractPlaceholders`, `fillPrompt`, `estimateTokens` and a CI-friendly CLI.
- Checks clarity, placeholders, injection-like phrasing, BiDi/zero-width controls, and token budget. All local, zero dependencies.

