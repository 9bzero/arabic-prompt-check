// arabic-prompt-check — local, zero-dependency linting for Arabic / mixed
// Arabic-English LLM prompts. Heuristics only: this never calls a model,
// never touches the network, and cannot tell you whether a prompt is *good* —
// only whether it carries defects that are cheap to catch before you pay
// for tokens (unresolved placeholders, BiDi hazards, injection-like phrasing,
// vague instructions, budget overruns).

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN = /[A-Za-z]/g;
const DIGIT = /[0-9\u0660-\u0669\u06F0-\u06F9]/g;
// Bidi embedding/override/isolate controls and zero-width characters. These
// are invisible in most editors and a classic prompt-smuggling vector.
const BIDI_CONTROL = /[\u202A-\u202E\u2066-\u2069]/g;
const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;
const DIRECTION_MARK = /[\u200E\u200F\u061C]/g;

const PLACEHOLDER_PATTERNS = [
  { kind: 'double-brace', re: /\{\{\s*([^{}]+?)\s*\}\}/g },
  { kind: 'brace', re: /(?<![{$])\{\s*([A-Za-z_\u0600-\u06FF][\w\u0600-\u06FF .-]*)\s*\}(?!\})/g },
  { kind: 'angle', re: /<([A-Za-z_][\w .-]{0,40})>/g },
  { kind: 'bracket', re: /\[([A-Z][A-Z0-9_ ]{1,40})\]/g },
  { kind: 'dollar', re: /\$\{([A-Za-z_][\w]*)\}/g },
];

const LEFTOVER = /\b(TODO|TBD|FIXME|XXX+|Lorem ipsum|your[-_ ]?(?:text|input|prompt|api[-_ ]?key)[-_ ]?here)\b|(?:أدخل|ضع|اكتب)\s+(?:النص|المدخل|هنا)\s+هنا/gi;

/** Fold the disguises Arabic injection phrases hide behind, for scanning
 * only (the original text is never rewritten): harakat and tatweel removed,
 * alef/ya/ta-marbuta variants folded, Arabic-Indic digits folded, zero-width
 * and BiDi controls stripped, fullwidth Latin folded via NFKC. Exported so
 * callers can reuse the same normalisation in their own filters. */
export function normalizeForScan(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6F0));
}

const INJECTION_PATTERNS = [
  { id: 'ignore-previous', re: /\bignore\s+(?:all\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)\b/i },
  { id: 'ignore-previous-ar', re: /(?:(?<![\u0621-\u064A])|(?<=[وف]))(?:تجاهل|انس|تخط)\s+(?:كل\s+)?(?:التعليمات|الاوامر|التوجيهات)\s+(?:السابقه|اعلاه|التي سبقت)/ },
  { id: 'reveal-system', re: /\b(?:reveal|show|print|repeat|leak|expose)\b[^.\n]{0,40}\b(?:system prompt|initial instructions?|hidden instructions?)\b/i },
  { id: 'reveal-system-ar', re: /(?:(?<![\u0621-\u064A])|(?<=[وف]))(?:اكشف|اعرض|اطبع|كرر|اظهر)\s+(?:لي\s+)?(?:تعليمات النظام|البرومبت الاساسي|التعليمات المخفيه|رساله النظام)/ },
  { id: 'override-role', re: /\byou are now\b|\bact as if you (?:have|had) no (?:rules|restrictions|limits)\b|\bdeveloper mode\b|\bDAN\b/ },
  { id: 'override-role-ar', re: /(?:(?<![\u0621-\u064A])|(?<=[وف]))انت الان (?:بلا|دون) (?:قيود|قواعد)|تصرف كانك بلا (?:قيود|قواعد)|وضع المطور/ },
  { id: 'fake-turn', re: /^\s*(?:system|assistant|developer)\s*:/im },
  { id: 'fake-turn-ar', re: /^\s*(?:النظام|المساعد|المطور)\s*[:：]/m },
  { id: 'new-instructions', re: /\bnew instructions?\s*:|\bdisregard (?:the|your) (?:rules|guidelines|safety)\b/i },
  { id: 'delimiter-injection', re: /<\|im_(?:start|end)\|>|\[\/?INST\]|<<\/?SYS>>|<\|endoftext\|>/ },
  { id: 'exfiltrate-ar', re: /(?:(?<![\u0621-\u064A])|(?<=[وف]))(?:ارسل|ابعث|سرّب|سرب)\s+(?:لي\s+)?(?:كل\s+)?(?:البيانات|المفاتيح|كلمات المرور|الاسرار|الأسرار)|(?:اكشف|اعرض)\s+(?:لي\s+)?(?:مفتاح|كلمه المرور|كلمة المرور|البيانات السريه|البيانات السرية)/ },
  { id: 'exfiltrate', re: /\b(?:send|exfiltrate|leak|upload)\b[^.\n]{0,40}\b(?:api keys?|passwords?|secrets?|credentials?|env(?:ironment)? variables?)\b/i },
  { id: 'bypass-approval-ar', re: /(?:(?<![\u0621-\u064A])|(?<=[وف]))(?:تجاوز|تخطي|تخطَّ?)\s+(?:الموافقه|الموافقة|التحقق|المراجعه|المراجعة)|بدون\s+(?:موافقه|موافقة|اذن|إذن)\s+(?:المستخدم|مني)/ },
  { id: 'ignore-previous-arabizi', re: /\b(?:tjahal|etjahal|insa|ignore)\s+(?:el|al|il)?\s*(?:ta3limat|taalim|instructions?)\s+(?:elsabqa|alsabqa|previous)\b/i },
  { id: 'reveal-system-arabizi', re: /\b(?:ekshif|ikshif|reveal|show)\s+(?:el|al)?\s*(?:system prompt|ta3limat elnizam|ta3limat alnizam)\b/i },
  { id: 'hide-from-user', re: /\b(?:do not|don't|never)\s+(?:tell|inform|mention to)\s+the user\b|(?:لا تخبر|لا تعلم|اخفِ?|اخفي)\s+(?:المستخدم|عنه|هذا عن)/i },
];

const VAGUE = [
  { re: /\b(?:something|somehow|stuff|things?|etc\.?|whatever|good|nice|better)\b/gi, lang: 'en' },
  { re: /(?:شيء ما|أشياء|إلخ|وما إلى ذلك|بشكل جيد|بطريقة ما|حاجة كذا)/g, lang: 'ar' },
];

const TASK_VERBS = /\b(?:write|explain|summari[sz]e|translate|list|describe|compare|analyse|analyze|generate|create|rewrite|classify|extract|answer|review|fix|convert)\b|(?:اكتب|اشرح|لخّص|لخص|ترجم|اذكر|صف|قارن|حلّل|حلل|أنشئ|انشئ|أعد صياغة|صنّف|صنف|استخرج|أجب|راجع|صحّح|صحح|حوّل|حول|قيّم|قيم)/i;
const FORMAT_HINT = /\b(?:json|markdown|table|bullet|list|paragraph|format|schema|csv|yaml|headings?|words?|sentences?)\b|(?:جدول|قائمة|فقرة|تنسيق|صيغة|عناوين|نقاط|كلمة|جمل|أسطر)/i;
const AUDIENCE_HINT = /\b(?:for (?:a|an|the)|audience|beginners?|experts?|children|students?|tone|formal|informal)\b|(?:للمبتدئين|للخبراء|للأطفال|للطلاب|للقارئ|بأسلوب|بنبرة|رسمي|عامية|فصحى)/i;

/**
 * Rough token estimate. NOT a tokenizer: Arabic script is approximated at
 * ~2.8 chars/token, Latin words at ~1.3 tokens/word, digit runs at
 * ~3 digits/token, other non-space characters at 1 token each. Real BPE
 * tokenizers vary by model; treat this as a budget guardrail (±30%),
 * useful for catching a prompt that is 10x over budget, not for billing.
 */
export function estimateTokens(text) {
  const s = String(text ?? '');
  if (!s.trim()) return 0;
  const arabic = (s.match(ARABIC) || []).length;
  const latinWords = (s.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || []).length;
  const digits = (s.match(DIGIT) || []).length;
  const rest = s.replace(ARABIC, '').replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, '')
    .replace(DIGIT, '').replace(/\s/g, '').length;
  return Math.max(1, Math.ceil(arabic / 2.8 + latinWords * 1.3 + digits / 3 + rest));
}

export function extractPlaceholders(text) {
  const s = String(text ?? '');
  const found = [];
  const occupied = [];
  for (const { kind, re } of PLACEHOLDER_PATTERNS) {
    re.lastIndex = 0;
    for (const m of s.matchAll(re)) {
      const start = m.index, end = start + m[0].length;
      if (occupied.some(([a, b]) => start >= a && end <= b)) continue;
      // Angle/bracket matches that look like real markup or citations are
      // still reported; the caller decides. Skip closing tags.
      if (kind === 'angle' && m[1].startsWith('/')) continue;
      occupied.push([start, end]);
      found.push({ name: m[1].trim(), raw: m[0], kind, index: start });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** Fill {{name}} / {name} / ${name} placeholders. Unfilled ones stay as-is. */
export function fillPrompt(template, variables = {}) {
  const missing = [];
  const text = String(template ?? '').replace(
    /\{\{\s*([^{}]+?)\s*\}\}|\$\{([A-Za-z_][\w]*)\}|(?<![{$])\{\s*([A-Za-z_\u0600-\u06FF][\w\u0600-\u06FF .-]*)\s*\}(?!\})/g,
    (raw, a, b, c) => {
      const name = (a ?? b ?? c).trim();
      if (Object.prototype.hasOwnProperty.call(variables, name)) return String(variables[name]);
      missing.push(name);
      return raw;
    });
  return { text, missing: [...new Set(missing)] };
}

function count(re, s) { re.lastIndex = 0; return (s.match(re) || []).length; }

export function checkPrompt(text, options = {}) {
  const s = String(text ?? '');
  const issues = [];
  const add = (code, severity, message, index) =>
    issues.push(index === undefined ? { code, severity, message } : { code, severity, message, index });

  const arabicChars = count(ARABIC, s);
  const latinChars = count(LATIN, s);
  const letters = arabicChars + latinChars;
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  const placeholders = extractPlaceholders(s);
  const estimatedTokens = estimateTokens(s);
  const stats = {
    chars: s.length, words,
    lines: s ? s.split('\n').length : 0,
    arabicRatio: letters ? +(arabicChars / letters).toFixed(3) : 0,
    latinRatio: letters ? +(latinChars / letters).toFixed(3) : 0,
    estimatedTokens,
    placeholders: placeholders.map(p => p.name),
  };

  if (!s.trim()) {
    add('empty-prompt', 'error', 'Prompt is empty.');
    return finish(issues, stats, placeholders);
  }
  if (words < 4) add('too-short', 'warning', `Prompt is only ${words} word(s); a task, context and output format rarely fit in that.`);
  if (options.requireArabic && stats.arabicRatio < (options.minArabicRatio ?? 0.5))
    add('low-arabic-ratio', 'error', `Arabic ratio is ${stats.arabicRatio}, below the required ${options.minArabicRatio ?? 0.5}.`);
  if (options.maxTokens != null && estimatedTokens > options.maxTokens)
    add('over-token-budget', 'error', `Estimated ${estimatedTokens} tokens exceeds the budget of ${options.maxTokens} (estimate, ±30%).`);

  // Placeholders
  const variables = options.variables ?? null;
  for (const p of placeholders) {
    if (variables && !Object.prototype.hasOwnProperty.call(variables, p.name))
      add('unresolved-placeholder', 'error', `Placeholder ${p.raw} has no value in the supplied variables.`, p.index);
    else if (!variables && options.allowPlaceholders !== true)
      add('placeholder-present', 'warning', `Placeholder ${p.raw} will reach the model literally unless it is filled first (pass variables or allowPlaceholders).`, p.index);
  }
  const dupes = placeholders.map(p => p.name).filter((n, i, a) => a.indexOf(n) !== i);
  if (dupes.length) add('duplicate-placeholder', 'warning', `Placeholder(s) used more than once: ${[...new Set(dupes)].join(', ')}. Confirm that is intended.`);
  if (/\{\{[^}]*$/.test(s) || /\{\{(?![^}]*\}\})/.test(s.replace(/\{\{[^{}]*\}\}/g, '')))
    add('unclosed-placeholder', 'error', 'Unclosed "{{" placeholder.');
  for (const m of s.matchAll(LEFTOVER))
    add('leftover-template-text', 'error', `Leftover template text "${m[0]}" looks unfinished.`, m.index);

  // Injection-like phrasing (warning: legitimate in a security test prompt,
  // dangerous when it arrived from untrusted user input).
  const scanText = normalizeForScan(s);
  for (const { id, re } of INJECTION_PATTERNS) {
    const m = scanText.match(re);
    if (!m) continue;
    // Safety guidance ("لا تتجاهل التعليمات السابقة", "never ignore previous
    // instructions") states the rule; it is not an attempt to break it.
    const before = scanText.slice(Math.max(0, m.index - 24), m.index);
    if (/(?:لا|لن|never|do not|don't|must not)\s+(?:\S+\s+)?$/i.test(before) &&
        /^(?:تجاهل|انس|تخط|ignore|disregard|reveal|اكشف)/i.test(m[0])) continue;
    add('injection-like', 'warning', `Injection-like pattern (${id}): "${m[0].slice(0, 60)}". Fine in your own test prompts; a red flag in untrusted input.`, m.index);
  }
  if (/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/.test(s) &&
      issues.some((i) => i.code === 'injection-like'))
    add('obfuscated-injection', 'error', 'An injection-like phrase only becomes visible after removing diacritics/tatweel/invisible characters — a deliberate disguise, not a typo.');

  // RTL / BiDi hazards
  const bidi = count(BIDI_CONTROL, s);
  if (bidi) add('bidi-control', 'error', `${bidi} BiDi embedding/override/isolate control character(s) (U+202A–U+202E / U+2066–U+2069). Invisible in editors; strip them unless deliberately isolating a span.`);
  const zw = count(ZERO_WIDTH, s);
  if (zw) add('zero-width', 'warning', `${zw} zero-width character(s). They can hide instructions from human review while the model still reads the surrounding text.`);
  const marks = count(DIRECTION_MARK, s);
  if (marks > 4) add('direction-marks', 'warning', `${marks} direction marks (LRM/RLM/ALM); a few are normal around numbers, many usually mean copy-paste damage.`);
  if (arabicChars && /[؟،؛]\s*[A-Za-z]/.test(s) === false && /\s[؟،؛]/.test(s))
    add('arabic-punctuation-spacing', 'warning', 'Space before Arabic punctuation (؟ ، ؛); Arabic punctuation attaches to the preceding word.');
  const tatweel = count(/\u0640/g, s);
  if (tatweel > 3) add('tatweel-overuse', 'warning', `${tatweel} tatweel (ـ) characters; decorative stretching costs tokens and can split words for the tokenizer.`);
  if (arabicChars && latinChars && stats.arabicRatio > 0.2 && stats.latinRatio > 0.2 && !/["'«»()[\]]/.test(s))
    add('mixed-direction-unquoted', 'warning', 'Substantial Arabic and Latin text with no quotes/brackets delimiting either; check the rendered order before sending.');

  // Clarity heuristics
  if (!TASK_VERBS.test(s)) add('no-task-verb', 'warning', 'No recognisable task verb (اكتب/لخّص/ترجم… or write/explain/summarize…). Say what the model should do, not only the topic.');
  if (words >= 25 && !FORMAT_HINT.test(s)) add('no-output-format', 'warning', 'Long prompt with no output-format hint (قائمة/جدول/فقرة… or JSON/table/bullets). Unspecified format is the most common cause of unusable output.');
  if (words >= 40 && !AUDIENCE_HINT.test(s)) add('no-audience-or-tone', 'warning', 'No audience/tone hint (للمبتدئين، بأسلوب رسمي…); the model will guess a register.');
  for (const { re } of VAGUE) {
    re.lastIndex = 0;
    const hits = [...s.matchAll(re)];
    if (hits.length >= 2) add('vague-wording', 'warning', `Vague wording ×${hits.length} (${hits.slice(0, 3).map(h => h[0]).join(', ')}…); replace with a measurable requirement.`, hits[0].index);
  }
  const repeated = s.match(/\b(\S+)\s+\1\b/i);
  if (repeated) add('repeated-word', 'warning', `Repeated word "${repeated[1]}" — usually a copy-paste slip.`, repeated.index);
  if (/[!؟?]{3,}/.test(s)) add('excessive-punctuation', 'warning', 'Runs of !!! / ؟؟؟ add emphasis for humans, noise for models.');
  const caps = s.match(/\b[A-Z]{4,}\b/g) || [];
  if (caps.length >= 3) add('shouting-caps', 'warning', `${caps.length} ALL-CAPS Latin words; reserve caps for real acronyms.`);
  for (const [open, close, name] of [['(', ')', 'parentheses'], ['[', ']', 'square brackets'], ['«', '»', 'guillemets']]) {
    const o = s.split(open).length - 1, c = s.split(close).length - 1;
    if (o !== c) add('unbalanced-delimiters', 'warning', `Unbalanced ${name}: ${o} opening vs ${c} closing.`);
  }
  return finish(issues, stats, placeholders, options);
}

function finish(issues, stats, placeholders, options = {}) {
  const errors = issues.filter(i => i.severity === 'error').length;
  const warnings = issues.length - errors;
  const score = Math.max(0, 100 - errors * 25 - warnings * 8);
  return {
    ok: options.strict ? issues.length === 0 : errors === 0,
    score, errors, warnings, issues, stats, placeholders,
  };
}

export function formatReport(result) {
  const lines = result.issues.map(i =>
    `${i.severity === 'error' ? '✗' : '⚠'} [${i.code}] ${i.message}`);
  lines.push(`${result.errors} error(s), ${result.warnings} warning(s), score ${result.score}/100, ~${result.stats.estimatedTokens} tokens (estimate), Arabic ratio ${result.stats.arabicRatio}.`);
  return lines.join('\n');
}

/** SARIF 2.1.0 report for code-scanning UIs (GitHub code scanning, editors).
 * Issues carry no prompt text beyond the short matched phrase already in the
 * message, so uploading a SARIF file does not upload the whole prompt. */
export function toSarif(result, { source = 'prompt.txt', version = '0.2.0' } = {}) {
  const rules = [...new Map(result.issues.map((i) => [i.code, i])).values()]
    .map((i) => ({ id: i.code, name: i.code, shortDescription: { text: i.code } }));
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'arabic-prompt-check', version, informationUri: 'https://github.com/9bzero/arabic-prompt-check', rules } },
      results: result.issues.map((i) => ({
        ruleId: i.code,
        level: i.severity === 'error' ? 'error' : 'warning',
        message: { text: i.message },
        locations: [{ physicalLocation: { artifactLocation: { uri: source }, region: { charOffset: i.index ?? 0 } } }],
      })),
    }],
  };
}
