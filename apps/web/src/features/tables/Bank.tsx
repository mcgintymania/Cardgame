// The chip bank on screen: pick a stake, see your balance and history, claim the
// daily top-up, and the gate that takes the buy-in when you sit down.

import React, { useEffect, useRef, useState } from 'react';
import { Button, ChipIcon } from '../../design/ui.tsx';
import { store, useStore } from '../../lib/store.ts';
import { STAKES, TOP_UP, chipsOf, claimTopUp, fmtChips, payBuyIn, prizeShares, topUpState, type Stake } from '../../lib/bank.ts';

/** Choose how many chips to buy in for. Stakes you can't afford are greyed out. */
export function StakePicker({ value, onChange, players, cash }: { value: number; onChange: (n: number) => void; players: number; cash: boolean }) {
  const { wallet } = useStore();
  const bank = chipsOf(wallet);
  const shares = prizeShares(players);
  const pool = value * players;
  return (
    <div className="row-setting row-col stake-picker" role="group" aria-labelledby="stake-l">
      <span className="row-text">
        <span className="row-label" id="stake-l">Buy-in</span>
        <span className="row-hint">{cash
          ? 'You sit down with this many chips. Stand up whenever you like and your stack goes back to your bank.'
          : `Everyone pays in. Prize pool ${fmtChips(pool)}: ${shares.map((s, i) => `${['1st', '2nd', '3rd'][i]} ${fmtChips(Math.floor(pool * s))}`).join(', ')}.`}</span>
      </span>
      <div className="seg">
        {STAKES.map((s) => (
          <button key={s} type="button" className={`seg-btn ${value === s ? 'is-on' : ''}`} aria-pressed={value === s} disabled={s > bank} onClick={() => onChange(s)}>
            {s >= 1000 ? `${s / 1000}k` : s}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Your bank balance, the free top-up when you're short, and recent chip moves. */
export function BankLine() {
  const { wallet } = useStore();
  const [open, setOpen] = useState(false);
  const top = topUpState(wallet);
  const log = wallet.chipLog ?? [];
  return (
    <div className="bank-line">
      <span className="bank-bal"><ChipIcon /> <b>{fmtChips(chipsOf(wallet))}</b> <em>chips in your bank</em></span>
      {top.ready && <Button size="sm" onClick={() => claimTopUp()}>Free top-up: {fmtChips(TOP_UP)}</Button>}
      {top.short && !top.ready && <small className="muted">Out of chips. Your free top-up comes back tomorrow.</small>}
      {log.length > 0 && <button className="link-btn" aria-expanded={open} onClick={() => setOpen((o: boolean) => !o)}>{open ? 'Hide history' : 'History'}</button>}
      {open && (
        <ul className="chip-log">
          {log.slice(0, 12).map((e, i) => (
            <li key={i}><span>{e.reason}</span><b className={e.amount >= 0 ? 'is-up' : 'is-down'}>{e.amount >= 0 ? '+' : ''}{fmtChips(e.amount)}</b></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Takes the buy-in from the bank once when a staked table opens (again on a rematch).
 * If the bank can't cover it, shows that instead of the table.
 */
export function StakeGate({ stake, label, onBack, children }: { stake?: Stake; label: string; onBack: () => void; children: React.ReactNode }) {
  const paid = useRef(false);
  const [ok, setOk] = useState<boolean>(() => !stake || chipsOf(store.get().wallet) >= stake.amount);
  useEffect(() => {
    if (!stake || paid.current) return;
    paid.current = true;
    setOk(payBuyIn(stake.amount, `${label} buy-in`));
  }, []);
  if (ok) return <>{children}</>;
  return (
    <div className="page">
      <div className="soon">
        <p className="eyebrow">Not enough chips</p>
        <h1 className="display h-lg">{label}</h1>
        <p className="lede">This table's buy-in is {fmtChips(stake!.amount)} chips. Pick a smaller stake, or claim your free top-up if it's ready.</p>
        <BankLine />
        <div className="soon-actions"><Button onClick={onBack}>Back</Button></div>
      </div>
    </div>
  );
}
