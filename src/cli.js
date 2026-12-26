#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { checkPrompt, formatReport, toSarif } from './index.js';

const HELP = `arabic-prompt-check — lint an Arabic / mixed LLM prompt locally (no API key)

Usage:
  arabic-prompt-check <file> [options]
  arabic-prompt-check --text "<prompt>" [options]
  cat prompt.txt | arabic-prompt-check [options]

Options:
  --json               print the full result as JSON
  --format <fmt>       text (default) | json | sarif
  --strict             warnings also fail (exit 1)
  --require-arabic     fail when the Arabic letter ratio is too low
  --min-arabic <0-1>   minimum Arabic ratio with --require-arabic (default 0.5)
  --max-tokens <n>     fail when the token estimate exceeds n
  --var <name=value>   a variable that fills a placeholder (repeatable)
  --allow-placeholders do not warn about {{placeholders}}
  --help               this text

Exit codes: 0 ok · 1 issues found · 2 usage or file error`;

function fail(msg) { console.error(msg); process.exit(2); }

const args = process.argv.slice(2);
const opts = { variables: undefined };
let file = null, text = null, json = false, format = 'text';
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--json') { json = true; format = 'json'; }
  else if (a === '--format') { format = args[++i]; if (!['text','json','sarif'].includes(format)) fail('--format needs text, json, or sarif'); json = format === 'json'; }
  else if (a === '--strict') opts.strict = true;
  else if (a === '--require-arabic') opts.requireArabic = true;
  else if (a === '--allow-placeholders') opts.allowPlaceholders = true;
  else if (a === '--min-arabic') { opts.minArabicRatio = Number(args[++i]); if (!(opts.minArabicRatio >= 0 && opts.minArabicRatio <= 1)) fail('--min-arabic needs a number between 0 and 1'); }
  else if (a === '--max-tokens') { opts.maxTokens = Number(args[++i]); if (!Number.isFinite(opts.maxTokens) || opts.maxTokens < 0) fail('--max-tokens needs a non-negative number'); }
  else if (a === '--text') { text = args[++i]; if (text === undefined) fail('--text needs a value'); }
  else if (a === '--var') {
    const kv = args[++i] ?? ''; const eq = kv.indexOf('=');
    if (eq < 1) fail('--var needs name=value');
    (opts.variables ??= {})[kv.slice(0, eq)] = kv.slice(eq + 1);
  }
  else if (a.startsWith('--')) fail(`Unknown option: ${a}\n\n${HELP}`);
  else if (!file) file = a;
  else fail(`Unexpected argument: ${a}`);
}

if (text === null) {
  if (file) {
    try { text = readFileSync(file, 'utf8'); }
    catch (e) { fail(`Cannot read ${file}: ${e.message}`); }
  } else if (!process.stdin.isTTY) {
    text = readFileSync(0, 'utf8');
  } else fail(HELP);
}

const result = checkPrompt(text, opts);
console.log(format === 'sarif' ? JSON.stringify(toSarif(result, { source: file ?? 'prompt.txt' }), null, 2) : json ? JSON.stringify(result, null, 2) : formatReport(result));
process.exit(result.ok ? 0 : 1);
