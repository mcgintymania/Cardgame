import { STAKES, chipsOf, fmtChips, pokerConfigFor } from '../../lib/bank.ts';
import { BankLine, StakePicker } from '../tables/Bank.tsx';
import React, { useState } from 'react';
import type { Nav } from '../../app/App.tsx';
import { store, useStore } from '../../lib/store.ts';
import { Button, Segmented, Tag } from '../../design/ui.tsx';
import { pickOpponents } from '../../lib/club.ts';
import { cryptoRng } from '../../../../../packages/engine/src/core/rng.ts';
import { MemberSheet, SeatPicker, TitleStrip } from '../club/bits.tsx';
import type { PokerConfig } from '../../../../../packages/engine/src/poker/types.ts';

export const POKER_PRESETS: Record<string, { label: string; blurb: string; config: PokerConfig }> = {
  casual: { label: 'Cash table', blurb: 'Blinds stay put. Stand up whenever you like and take your stack back to the bank.', config: { startingStack: 1000, smallBlind: 10, bigBlind: 20, blindsUpEvery: 0 } },
  tournament: { label: 'Tournament', blurb: 'Blinds go up every 8 hands. The prize pool pays the top finishers.', config: { startingStack: 1000, smallBlind: 10, bigBlind: 20, blindsUpEvery: 8 } },
  turbo: { label: 'Turbo', blurb: 'Blinds go up every 5 hands. Quicker, wilder, same prizes.', config: { startingStack: 1000, smallBlind: 10, bigBlind: 20, blindsUpEvery: 5 } },
};

export function PokerSetup({ nav, game = 'poker' }: { nav: Nav; game?: 'poker' | 'draw' }) {
  const saved = useStore();
  const draw = game === 'draw';
  const maxOpp = draw ? 5 : 8;
  const initial = draw ? 3 : saved.pokerTable?.count ?? 5;
  const [count, setCount] = useState<number>(initial);
  const [picked, setPicked] = useState<string[]>(() => pickOpponents(saved.club, game, initial, cryptoRng()));
  const [member, setMember] = useState<string | null>(null);
  const [preset, setPreset] = useState<string>(() => (saved.pokerTable?.preset && POKER_PRESETS[saved.pokerTable.preset] ? saved.pokerTable.preset : 'tournament'));

  const changeCount = (n: number) => {
    setCount(n);
    setPicked((p: string[]) => (n <= p.length ? p.slice(0, n) : [...p, ...pickOpponents(saved.club, game, n - p.length, cryptoRng(), p)]));
  };
  const [stake, setStake] = useState<number>(() => {
    const want = saved.pokerTable?.stake ?? 1000;
    const bank = chipsOf(saved.wallet);
    return [...STAKES].reverse().find((s) => s <= Math.min(want, bank)) ?? STAKES[0];
  });
  const afford = chipsOf(saved.wallet) >= stake;
  const start = () => {
    if (!afford) return;
    if (!draw) store.setPokerTable({ opponents: picked, preset, count, stake });
    nav.startPoker({
      config: { ...pokerConfigFor(stake, POKER_PRESETS[preset].config.blindsUpEvery), variant: draw ? 'draw' : 'holdem' },
      opponents: picked, kind: 'casual', stake: { amount: stake, cash: preset === 'casual' },
    });
  };

  return (
    <div className="page setup">
      <header className="page-head">
        <p className="eyebrow">Club table</p>
        <h1 className="display h-lg">{draw ? 'Five-Card Draw' : "Texas Hold'em"}</h1>
        <p className="lede">{draw
          ? 'The classic home game. Five cards each, a round of betting, swap up to three cards, then bet again. Best hand wins. Last player with chips takes the table.'
          : "No-limit Hold'em. Make the best five-card hand from your two cards and the five on the table. Last player with chips wins."}</p>
      </header>

      <section className="block">
        <h2 className="h-sec">Your table</h2>
        <SeatPicker game={game} count={count} min={1} max={maxOpp} ids={picked} onCount={changeCount}
          onShuffle={() => setPicked(pickOpponents(saved.club, game, count, cryptoRng()))} onTap={setMember} />
        <TitleStrip game={game} onClick={() => nav.go('club')} />
      </section>

      <section className="block">
        <div className="panel">
          <Segmented id="p-preset" label="Table" hint={POKER_PRESETS[preset].blurb} value={preset}
            options={Object.entries(POKER_PRESETS).map(([value, p]) => ({ value, label: p.label }))}
            onChange={setPreset} />
          <StakePicker value={stake} onChange={setStake} players={count + 1} cash={preset === 'casual'} />
          <BankLine />
        </div>
      </section>

      <MemberSheet id={member} onClose={() => setMember(null)} myName={saved.profile?.name ?? 'You'} />
      <div className="start-bar">
        <span className="muted small"><Tag>Buy-in {fmtChips(stake)}</Tag> From your chip bank. Coins and XP are paid at the end too</span>
        <Button size="lg" onClick={start} disabled={!afford}>Take a seat</Button>
      </div>
    </div>
  );
}
