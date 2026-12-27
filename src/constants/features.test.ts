import { afterEach, expect, it, vi } from 'vitest';
import { isLoyaltyPilotEnabled } from './features';

afterEach(() => vi.unstubAllEnvs());

it.each([undefined, '', 'false', 'yes', '1'])('keeps the pilot off for %s', (setting) => {
  vi.stubEnv('VITE_ENABLE_LOYALTY_PILOT', setting);
  expect(isLoyaltyPilotEnabled()).toBe(false);
});

it('allows only an explicit pilot opt-in', () => {
  vi.stubEnv('VITE_ENABLE_LOYALTY_PILOT', 'true');
  expect(isLoyaltyPilotEnabled()).toBe(true);
});
