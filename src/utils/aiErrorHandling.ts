export interface ParsedAiResponse<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string;
  isRateLimited: boolean;
}

const RATE_LIMIT_PATTERN =
  /429|rate[\s_-]*exceeded|rate[\s_-]*limit|too many requests|resource[\s_-]*exhausted|quota/i;

export const RATE_LIMIT_ASSISTANT_MESSAGE =
  'AI assistant is busy right now due to high traffic/rate limits. Please wait a moment and tap Retry.';

export const RATE_LIMIT_SCANNER_MESSAGE =
  'AI assistant is busy right now due to high traffic/rate limits. Please wait a moment and tap Retry—or enter item details manually.';

export function isRateLimitTextOrStatus(status?: number, text?: string): boolean {
  if (status === 429) return true;
  if (!text) return false;
  return RATE_LIMIT_PATTERN.test(text);
}

const TIMEOUT_PATTERN = /timeout|timed out|aborted|deadline|DEADLINE_EXCEEDED/i;

function unwrapErrorText(rawInput: unknown): string {
  let text =
    typeof rawInput === 'string'
      ? rawInput.trim()
      : rawInput && typeof rawInput === 'object' && 'message' in rawInput
      ? String((rawInput as any).message || '').trim()
      : '';

  for (let depth = 0; depth < 2; depth++) {
    if (!text) break;
    if (text.startsWith('{') && text.endsWith('}')) {
      try {
        const obj = JSON.parse(text);
        const extracted = obj?.error?.message || obj?.error || obj?.message;
        if (typeof extracted === 'string' && extracted.trim()) {
          text = extracted.trim();
          continue;
        }
      } catch {
        break;
      }
    }
    break;
  }

  return text;
}

export function formatFriendlyAiError(
  rawInput: unknown,
  fallbackMessage: string,
  httpStatus?: number,
  rateLimitMessage: string = RATE_LIMIT_ASSISTANT_MESSAGE
): string {
  const errName =
    rawInput && typeof rawInput === 'object' && 'name' in rawInput
      ? String((rawInput as any).name || '')
      : '';
  let text = unwrapErrorText(rawInput);

  if (/^<!DOCTYPE|<html/i.test(text)) {
    text = '';
  }

  if (isRateLimitTextOrStatus(httpStatus, text)) {
    return rateLimitMessage;
  }

  if (errName === 'AbortError' || errName === 'TimeoutError' || httpStatus === 504 || TIMEOUT_PATTERN.test(text)) {
    return 'The AI request took too long to respond. Please tap Retry in a moment.';
  }

  if (httpStatus === 403 || /PERMISSION_DENIED/i.test(text)) {
    return 'AI service permission denied. Please verify GEMINI_API_KEY configuration in server settings.';
  }

  if (httpStatus === 503 || /UNAVAILABLE|high demand/i.test(text)) {
    return 'AI service is temporarily busy. Please wait a moment and tap Retry.';
  }

  if (/API_KEY_INVALID|API key not valid/i.test(text)) {
    return 'Configured GEMINI_API_KEY is invalid. Please update it in server settings.';
  }

  if (httpStatus === 400 || /INVALID_ARGUMENT/i.test(text)) {
    if (text && !text.startsWith('{') && !/deadline|INVALID_ARGUMENT/i.test(text)) {
      return text;
    }
    return 'Could not process this AI request cleanly. Please try a clearer input or tap Retry.';
  }

  if (!text || text.startsWith('{') || text.startsWith('<')) {
    return fallbackMessage;
  }

  return text;
}

export async function parseAiHttpResponse<T = any>(
  response: Response,
  fallbackMessage: string,
  rateLimitMessage: string = RATE_LIMIT_ASSISTANT_MESSAGE
): Promise<ParsedAiResponse<T>> {
  const rawText = await response.text().catch(() => '');
  let parsed: any = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  const candidateErrText =
    (parsed && typeof parsed.error === 'string' && parsed.error) ||
    (parsed && parsed.error && typeof parsed.error.message === 'string' && parsed.error.message) ||
    (parsed && typeof parsed.message === 'string' && parsed.message) ||
    rawText ||
    '';

  const isRateLimited = isRateLimitTextOrStatus(response.status, candidateErrText);

  if (response.ok && parsed) {
    return {
      ok: true,
      status: response.status,
      data: parsed as T,
      errorMessage: '',
      isRateLimited: false,
    };
  }

  if (isRateLimited) {
    return {
      ok: false,
      status: response.status || 429,
      data: parsed,
      errorMessage: rateLimitMessage,
      isRateLimited: true,
    };
  }

  const resolvedFallback =
    response.status === 503
      ? 'AI service is temporarily unavailable or GEMINI_API_KEY is not configured. Check Vercel Environment Variables / AI Studio Secrets.'
      : fallbackMessage;

  const errorMessage = formatFriendlyAiError(
    candidateErrText,
    resolvedFallback,
    response.status,
    rateLimitMessage
  );

  return {
    ok: false,
    status: response.status,
    data: parsed,
    errorMessage,
    isRateLimited: false,
  };
}
