import { beforeEach, describe, expect, test } from 'bun:test';
import { STAKES, START_CHIPS, TOP_UP, chipsOf, claimTopUp, onlineBuyIn, payBuyIn, payOut, prizeFor, prizeShares, settleOnline, stakeOfRules, topUpState } from './bank.ts';
import { store } from './store.ts';
import { createWallet } from './progress.ts';

beforeEach(() => store.setWallet(createWallet()));

describe('the chip bank', () => {
  test('everyone starts with 10,000 chips, and old saves without a bank get them too', () => {
    expect(chipsOf(createWallet())).toBe(START_CHIPS);
    const old = { ...createWallet() } as ReturnType<typeof createWallet>;
    delete old.chips;
    expect(chipsOf(old)).toBe(START_CHIPS);
  });
  test('sitting down costs the buy-in; no chips, no seat', () => {
    expect(payBuyIn(1000, 'test')).toBe(true);
    expect(chipsOf(store.get().wallet)).toBe(9000);
    expect(payBuyIn(9500, 'test')).toBe(false);
    expect(chipsOf(store.get().wallet)).toBe(9000);
    payOut(2500, 'won');
    expect(chipsOf(store.get().wallet)).toBe(11500);
    expect(store.get().wallet.chipLog![0]).toMatchObject({ amount: 2500, balance: 11500 });
  });
  test('prize pools never pay out more than went in, and the winner always gets the most', () => {
    for (let n = 2; n <= 9; n++) {
      const shares = prizeShares(n);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      for (const s of STAKES) {
        let total = 0;
        for (let p = 1; p <= n; p++) total += prizeFor(s, n, p);
        expect(total).toBeLessThanOrEqual(s * n);
        expect(prizeFor(s, n, 1)).toBeGreaterThan(s);
      }
    }
    expect(prizeFor(1000, 6, 1)).toBe(3000);
    expect(prizeFor(1000, 6, 4)).toBe(0);
  });
  test('the free top-up: only when short, once a day', () => {
    expect(topUpState(store.get().wallet).ready).toBe(false);
    store.setWallet({ ...store.get().wallet, chips: 120 });
    expect(claimTopUp()).toBe(true);
    expect(chipsOf(store.get().wallet)).toBe(120 + TOP_UP);
    store.setWallet({ ...store.get().wallet, chips: 0 });
    expect(claimTopUp()).toBe(false); // already had today's
  });
  test('online: the buy-in is paid once per table, the prize once', () => {
    onlineBuyIn('r1', 1000, 4, "Hold'em");
    onlineBuyIn('r1', 1000, 4, "Hold'em");
    expect(chipsOf(store.get().wallet)).toBe(9000);
    expect(settleOnline('r1', 1)).toBe(2600);
    expect(settleOnline('r1', 1)).toBe(0);
    expect(chipsOf(store.get().wallet)).toBe(11600);
    expect(stakeOfRules('poker', { startingStack: 2500 })).toBe(2500);
    expect(stakeOfRules('blackjack', { startingChips: 500 })).toBe(500);
    expect(stakeOfRules('take2', {})).toBe(0);
  });
});
