export const VERSION = '0.1.0';
const DEFAULT_BASE_URL = 'https://api.hirebase.org';

export interface HirebaseOptions {
  /** Hirebase API key. Defaults to the HIREBASE_API_KEY environment variable. */
  apiKey?: string;
  /** API base URL. Defaults to https://api.hirebase.org. */
  baseUrl?: string;
  /** Custom fetch, for tests or proxies. Defaults to the global fetch. */
  fetch?: typeof fetch;
}

export class HirebaseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'HirebaseError';
  }
}

export async function hirebaseRequest<T>(
  options: HirebaseOptions,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const apiKey = options.apiKey ?? process.env.HIREBASE_API_KEY;
  if (!apiKey) {
    throw new HirebaseError(
      'Missing Hirebase API key. Set HIREBASE_API_KEY or pass { apiKey }. ' +
        'Get a free key at https://app.hirebase.org/user/settings?section=api',
      401,
    );
  }
  const doFetch = options.fetch ?? fetch;
  const response = await doFetch(`${options.baseUrl ?? DEFAULT_BASE_URL}${path}`, {
    method,
    headers: {
      'x-api-key': apiKey,
      'content-type': 'application/json',
      'user-agent': `hirebase-ai-sdk/${VERSION}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!response.ok) {
    throw new HirebaseError(errorMessage(response.status, data), response.status);
  }
  return data as T;
}

function errorMessage(status: number, data: unknown): string {
  const detail =
    data && typeof data === 'object' && 'detail' in data
      ? (data as { detail: unknown }).detail
      : data;
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  if (status === 401 || status === 403) {
    return `Hirebase rejected the API key or this plan lacks access (${status}): ${text}`;
  }
  if (status === 402 || status === 429) {
    return (
      `Hirebase usage limit reached (${status}): ${text}. ` +
      'Do not retry; see https://www.hirebase.org/pricing'
    );
  }
  return `Hirebase API error (${status}): ${text}`;
}
