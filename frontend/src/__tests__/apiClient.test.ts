import { describe, expect, it } from 'vitest';
import { formatApiError, getMemoryAccessToken, setMemoryAccessToken } from '@/lib/apiClient';

describe('apiClient helpers', () => {
  it('stores and clears in-memory access tokens', () => {
    setMemoryAccessToken('token-abc');
    expect(getMemoryAccessToken()).toBe('token-abc');
    setMemoryAccessToken(null);
    expect(getMemoryAccessToken()).toBeNull();
  });

  it('formats HTTP status errors, validation details, and fallbacks', () => {
    expect(formatApiError({ response: { status: 401, data: {} } })).toContain('Authentication failed');
    expect(formatApiError({ response: { status: 403, data: {} } })).toContain('Access denied');
    expect(formatApiError({ response: { status: 423, data: {} } })).toContain('temporarily locked');
    expect(formatApiError({ response: { status: 429, data: {} } })).toContain('Too many requests');
    expect(formatApiError({ response: { status: 500, data: {} } })).toContain('port 5000');

    expect(
      formatApiError({
        response: {
          status: 400,
          data: {
            error: 'Validation failed',
            details: [{ message: 'Email is required' }, { message: 'Password too short' }],
          },
        },
      })
    ).toBe('Validation failed: Email is required, Password too short');

    expect(formatApiError(new Error('Network down'), 'Fallback')).toBe('Network down');
    expect(formatApiError(undefined, 'Custom fallback')).toBe('Custom fallback');
  });
});
