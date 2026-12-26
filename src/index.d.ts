export interface PromptIssue { code: string; severity: 'error' | 'warning'; message: string; index?: number; }
export interface Placeholder { name: string; raw: string; kind: string; index: number; }
export interface PromptStats {
  chars: number; words: number; lines: number;
  arabicRatio: number; latinRatio: number;
  estimatedTokens: number; placeholders: string[];
}
export interface CheckOptions {
  strict?: boolean;
  requireArabic?: boolean;
  minArabicRatio?: number;
  maxTokens?: number;
  variables?: Record<string, unknown>;
  allowPlaceholders?: boolean;
}
export interface CheckResult {
  ok: boolean; score: number; errors: number; warnings: number;
  issues: PromptIssue[]; stats: PromptStats; placeholders: Placeholder[];
}
export declare function checkPrompt(text: string, options?: CheckOptions): CheckResult;
export declare function extractPlaceholders(text: string): Placeholder[];
export declare function fillPrompt(template: string, variables?: Record<string, unknown>): { text: string; missing: string[] };
/** Documented heuristic estimate (±30%), not a real tokenizer. */
export declare function estimateTokens(text: string): number;
/** Fold harakat/tatweel/alef variants/invisible chars for scanning. */
export declare function normalizeForScan(text: string): string;
export declare function toSarif(result: CheckResult, options?: { source?: string; version?: string }): object;
export declare function formatReport(result: CheckResult): string;
