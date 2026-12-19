import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatCountdownMMSS, useLoginLockout } from '../hooks/useLoginLockout';

describe('useLoginLockout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T10:00:00.000Z'));
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats countdown in MM:SS', () => {
    expect(formatCountdownMMSS(299)).toBe('04:59');
    expect(formatCountdownMMSS(5)).toBe('00:05');
    expect(formatCountdownMMSS(0)).toBe('00:00');
  });

  it('handles 429 lockout payload, counts down, and clears automatically on expiry', () => {
    const { result } = renderHook(() => useLoginLockout('hr'));

    expect(result.current.isLocked).toBe(false);

    act(() => {
      const outcome = result.current.applyServerError({
        response: {
          status: 429,
          data: {
            lockout: {
              isLocked: true,
              retryAfterSeconds: 5,
              lockoutMinutes: 5,
              lockoutLevel: 1,
              unlocksAtIST: '03:35:00 PM IST',
            },
          },
        },
      });
      expect(outcome).toEqual({ isLocked: true, remainingFormatted: '00:05' });
    });

    expect(result.current.isLocked).toBe(true);
    expect(result.current.remainingFormatted).toBe('00:05');
    expect(result.current.lockoutMessage).toContain('00:05');

    // Advance 3 seconds -> 00:02 remaining
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.remainingFormatted).toBe('00:02');

    // Advance past 5 seconds -> automatically clears lockout
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.isLocked).toBe(false);
    expect(result.current.lockout).toBeNull();
  });

  it('returns attemptsRemaining for non-429 errors', () => {
    const { result } = renderHook(() => useLoginLockout('employee'));
    let outcome;
    act(() => {
      outcome = result.current.applyServerError({
        response: {
          status: 401,
          data: { attemptsRemaining: 2 },
        },
      });
    });
    expect(outcome).toEqual({ isLocked: false, attemptsRemaining: 2 });
    expect(result.current.isLocked).toBe(false);
  });
});
