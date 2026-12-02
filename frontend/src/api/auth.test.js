import { describe, expect, it } from 'vitest';
import { getApiErrorMessage } from './auth.js';

describe('getApiErrorMessage', () => {
  it('reads legacy and success-false backend messages', () => {
    expect(getApiErrorMessage({
      response: { data: { success: false, message: 'Conflict from API' } },
    })).toBe('Conflict from API');
    expect(getApiErrorMessage({
      response: { data: { error: { message: 'Validation failed' } } },
    })).toBe('Validation failed');
  });

  it('returns a network message for request failures and a string fallback for malformed errors', () => {
    expect(getApiErrorMessage({ request: {} })).toBe(
      'Could not reach the server. Check your connection and try again.',
    );
    expect(getApiErrorMessage({ response: { data: { message: { detail: 'bad' } } } })).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
