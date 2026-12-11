import { act, afterEach, beforeEach, describe, expect, it, renderHook, vi } from '@dekovino/testing';
import { useTransient } from './useTransient';

describe('useTransient', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('clears the message by itself after the given time', () => {
    const { result } = renderHook(() => useTransient('', 5000));
    act(() => result.current[1]('Something went wrong'));
    expect(result.current[0]).toBe('Something went wrong');
    act(() => void vi.advanceTimersByTime(4999));
    expect(result.current[0]).toBe('Something went wrong');
    act(() => void vi.advanceTimersByTime(2));
    expect(result.current[0]).toBe('');
  });

  it('restarts the time when a new message arrives', () => {
    const { result } = renderHook(() => useTransient('', 5000));
    act(() => result.current[1]('first'));
    act(() => void vi.advanceTimersByTime(4000));
    act(() => result.current[1]('second'));
    act(() => void vi.advanceTimersByTime(4000));
    expect(result.current[0]).toBe('second');
    act(() => void vi.advanceTimersByTime(1500));
    expect(result.current[0]).toBe('');
  });

  it('clears the message when the person goes back or forward', () => {
    const { result } = renderHook(() => useTransient('', 60000));
    act(() => result.current[1]('Could not save'));
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(result.current[0]).toBe('');
    act(() => result.current[1]('Could not save again'));
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
    expect(result.current[0]).toBe('');
  });

  it('works with a missing value as the empty state', () => {
    const { result } = renderHook(() => useTransient<{ message: string } | undefined>(undefined, 1000));
    act(() => result.current[1]({ message: 'Wrong password' }));
    expect(result.current[0]?.message).toBe('Wrong password');
    act(() => void vi.advanceTimersByTime(1001));
    expect(result.current[0]).toBeUndefined();
  });
});
