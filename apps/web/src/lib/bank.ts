// Your chip bank: the chips you take to poker and blackjack tables. It lasts
// between games, so starting a new table costs a buy-in instead of handing out
// fresh chips. Club coins (for the shop) are separate.
//
// - Tournament tables (poker Tournament/Turbo, blackjack): everyone pays the
//   same buy-in; the pool is paid out by finishing place.
// - Cash tables (poker's cash table): you can stand up whenever you like and take
//   your stack back to the bank.
// - Title matches and Club Cups are free to enter: no chips at stake.
// - Short of chips? A free top-up once a day.

import type { Wallet, LedgerEntry } from './progress.ts';
import { store } from './store.ts';

export const START_CHIPS = 10000;
export const STAKES = [500, 1000, 2500, 5000, 10000] as const;
export const TOP_UP = 2000;

/** What a table costs and how it pays. Kept on the table's setup. */
export interface Stake { amount: number; cash: boolean }

export const chipsOf = (w: Wallet): number => (typeof w.chips === 'number' ? w.chips : START_CHIPS);
export const fmtChips = (n: number) => n.toLocaleString('en-GB');

/** How a tournament pool is split: winner takes all at small tables, top two or three at bigger ones. */
export function prizeShares(players: number): number[] {
  if (players <= 3) return [1];
  if (players <= 5) return [0.65, 0.35];
  return [0.5, 0.3, 0.2];
}

/** What finishing in this place pays, from a pool of everyone's buy-ins. */
export function prizeFor(stake: number, players: number, place: number): number {
  const share = prizeShares(players)[place - 1] ?? 0;
  return Math.floor(stake * players * share);
}

function moveChips(w: Wallet, amount: number, reason: string): Wallet {
  const chips = Math.max(0, chipsOf(w) + amount);
  const entry: LedgerEntry = { date: new Date().toISOString(), amount, reason, balance: chips };
  return { ...w, chips, chipLog: [entry, ...(w.chipLog ?? [])].slice(0, 60) };
}

/** Pays the buy-in from the bank. False if there aren't enough chips. */
export function payBuyIn(amount: number, reason: string): boolean {
  const w = store.get().wallet;
  if (chipsOf(w) < amount) return false;
  store.setWallet(moveChips(w, -amount, reason));
  return true;
}

/** Chips back into the bank (a prize, or your stack when you stand up). */
export function payOut(amount: number, reason: string) {
  if (amount <= 0) return;
  store.setWallet(moveChips(store.get().wallet, amount, reason));
}

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local

/** The free daily top-up: available once a day when you can't afford the smallest table. */
export function topUpState(w: Wallet): { ready: boolean; short: boolean } {
  const short = chipsOf(w) < STAKES[0];
  return { short, ready: short && w.chipTopUp !== today() };
}
export function claimTopUp(): boolean {
  const w = store.get().wallet;
  if (!topUpState(w).ready) return false;
  store.setWallet({ ...moveChips(w, TOP_UP, 'Daily top-up'), chipTopUp: today() });
  return true;
}

/** Table settings for a stake: blinds and bets scale with the buy-in. */
export function pokerConfigFor(stake: number, blindsUpEvery: number) {
  return { startingStack: stake, smallBlind: Math.max(1, Math.round(stake / 100)), bigBlind: Math.max(2, Math.round(stake / 50)), blindsUpEvery };
}
export function blackjackConfigFor(stake: number) {
  return { startingChips: stake, minBet: Math.max(1, Math.round(stake / 100)), maxBet: Math.max(10, Math.round(stake / 2)) };
}

// ------------------------------------------------------------------ online tables
// The buy-in is paid when you first sit down; the prize is paid when the result
// arrives (even if you'd left and a club member finished for you).

/** Which online games use the chip bank, and the buy-in a table's rules set. */
export const CHIP_GAMES = ['poker', 'draw', 'blackjack'] as const;
export function stakeOfRules(game: string, rules: Record<string, unknown> | undefined): number {
  if (!(CHIP_GAMES as readonly string[]).includes(game)) return 0;
  const n = Number(game === 'blackjack' ? rules?.startingChips : rules?.startingStack);
  return Number.isFinite(n) && n > 0 ? n : 1000;
}

export function onlineBuyIn(roomId: string, stake: number, players: number, game: string): void {
  const w = store.get().wallet;
  if (w.stakes?.[roomId]) return; // already paid for this table
  const paid = Math.min(stake, chipsOf(w));
  const after = moveChips(w, -paid, `Online ${game} buy-in`);
  store.setWallet({ ...after, stakes: { ...(w.stakes ?? {}), [roomId]: { stake, players, game, paid } } });
}

/** Pays an online table's prize once. Returns the chips paid (0 if nothing was owed). */
export function settleOnline(roomId: string, place: number): number {
  const w = store.get().wallet;
  const s = w.stakes?.[roomId];
  if (!s) return 0;
  // Short of chips when you sat down? Your prize is in proportion to what you paid in.
  const prize = Math.floor(prizeFor(s.stake, s.players, place) * Math.min(1, (s.paid ?? s.stake) / s.stake));
  const rest = { ...(w.stakes ?? {}) };
  delete rest[roomId];
  const paid = prize > 0 ? moveChips(w, prize, `Online ${s.game}: ${place === 1 ? 'won' : `finished ${place}`}`) : w;
  store.setWallet({ ...paid, stakes: rest });
  return prize;
}
