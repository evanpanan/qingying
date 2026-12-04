export type Range = { start: number; end: number }
export type Segment = Range & { text: string }
export type Failure = { code: string; retryable: boolean; recovery: string }
export type Result = {
  text: string; language: string; language_source: 'platform' | 'subtitle' | 'unavailable'
  source: 'subtitles' | 'speech_recognition'; timing: 'source' | 'none'; segments: Segment[] | null
  coverage: { status: 'complete' | 'partial' | 'unknown'; ranges: Range[]; duration_seconds: number | null; basis: string }
}
export type Snapshot = { status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled'; stage: string; processed_seconds: number; total_seconds: number | null; result: Result | null; error: Failure | null }
export function failure(code: string): Failure {
  const allowed: Record<string, [boolean, string]> = {
    LOGIN_REQUIRED: [false, 'open_source_and_sign_in'], ACCESS_RESTRICTED: [false, 'try_desktop_or_another_source'],
    UNAVAILABLE: [false, 'check_source_link'], MEDIA_UNAVAILABLE: [true, 'submit_new_request_after_source_recovers'],
    RATE_LIMITED: [true, 'retry_later'], UNSUPPORTED_CONTENT: [false, 'submit_supported_video'], EXTRACTION_FAILED: [false, 'try_desktop_or_another_source'], IMAGE_POST: [false, 'submit_video'],
    TIMEOUT: [true, 'submit_new_request_after_source_recovers'], QUOTA_EXCEEDED: [true, 'retry_after_reset'],
    PROVIDER_BALANCE_LOW: [false, 'contact_service_owner'], PROVIDER_AUTH_FAILED: [false, 'contact_service_owner'],
    CONFIG_MISSING: [false, 'contact_service_owner'], SERVICE_BUSY: [true, 'retry_later'],
    DURATION_LIMIT: [false, 'use_shorter_video'], MEDIA_TOO_LARGE: [false, 'use_smaller_video'],
    NO_USABLE_FORMAT: [false, 'try_another_source'], IMAGE_GALLERY: [false, 'submit_video'],
    NO_SPEECH: [false, 'check_audio'], BILLING_OUTCOME_UNKNOWN: [false, 'contact_service_owner_before_retry'],
    INVALID_REQUEST: [false, 'check_request'], IDEMPOTENCY_CONFLICT: [false, 'use_original_request_or_new_key'],
    UNAUTHORIZED: [false, 'check_api_key'], NOT_FOUND: [false, 'check_task_id_and_caller'],
    SERVICE_UNAVAILABLE: [true, 'retry_later'], RESULT_EXPIRED: [false, 'use_saved_result'],
  }
  const safe = allowed[code] ? code : 'SERVICE_UNAVAILABLE'
  return { code: safe, retryable: allowed[safe][0], recovery: allowed[safe][1] }
}
export class ApiError extends Error { constructor(public code: string, public status = 400) { super(code) } }
export const queued = (): Snapshot => ({ status: 'queued', stage: 'queued', processed_seconds: 0, total_seconds: null, result: null, error: null })
