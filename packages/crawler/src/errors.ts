export type CrawlerErrorCode =
  | 'HANDLE_NOT_FOUND'
  | 'PRIVATE_ACCOUNT'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'PARSE_ERROR';

export class CrawlerError extends Error {
  readonly code: CrawlerErrorCode;
  readonly handle: string;
  override readonly cause?: unknown;

  constructor(code: CrawlerErrorCode, handle: string, message: string, cause?: unknown) {
    super(message);
    this.name = 'CrawlerError';
    this.code = code;
    this.handle = handle;
    this.cause = cause;
  }
}
