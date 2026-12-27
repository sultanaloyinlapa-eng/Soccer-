import React from 'react';
import { Coins, FileText, Handshake, ShoppingBag, TrendingDown, TrendingUp } from 'lucide-react';
import { CareerState, SponsorDeal } from '../types/game';
import { formatCurrency } from '../utils/grading';

interface FinancesViewProps {
  state: CareerState;
  onSelectSponsor: (sponsor: SponsorDeal) => void;
  onBuyCoinReward: (itemId: string, cost: number) => void;
}

const COIN_SHOP_ITEMS = [
  { id: 'scout_pass', name: 'Scouting Boost Pass (x2)', desc: 'Instantly reveal full hidden attributes & potential of any target.', cost: 180 },
  { id: 'golden_whistle', name: 'Golden Whistle Ticket', desc: 'Replay one completed big match if the result went against you.', cost: 350 },
  { id: 'morale_camp', name: 'Squad Morale Retreat', desc: 'Boost all senior squad players +12 Morale and +10 Fitness.', cost: 220 },
  { id: 'extra_youth', name: 'Extra Youth Academy Intake', desc: 'Scout 2 fresh high-potential academy wonderkids immediately.', cost: 260 },
  { id: 'turf_checkered', name: 'Theme: Checkered Turf', desc: 'Unlock classic European Checkered grass pattern in Stadium.', cost: 140, cosmeticKey: 'Checkered' },
  { id: 'turf_circles', name: 'Theme: Concentric Circles Turf', desc: 'Unlock signature Circles mowing pattern.', cost: 160, cosmeticKey: 'Circles' },
  { id: 'weather_sunset', name: 'Theme: Golden Sunset Lighting', desc: 'Unlock warm twilight matchday lighting.', cost: 150, cosmeticKey: 'Sunset' },
  { id: 'weather_rain', name: 'Theme: Rainstorm Matchday', desc: 'Unlock dynamic rain streaks in the 3D & 2D Match Engines.', cost: 150, cosmeticKey: 'Rain' },
  { id: 'kit_retro', name: 'Cosmetic: Retro Classic Jersey', desc: 'Unlock vintage Retro collar & chest panel kit pattern.', cost: 200, cosmeticKey: 'RetroKit' },
];

export const FinancesView: React.FC<FinancesViewProps> = ({
  state,
  onSelectSponsor,
  onBuyCoinReward,
}) => {
  const club = state.clubs[state.userClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouthAcademy);
  const weeklyWages = squad.reduce((s, p) => s + p.weeklyWage, 0);
  const sponsorWeekly = state.activeSponsor?.weeklyBase || 0;
  const tvWeekly = club.division === 1 ? 850_000 : 280_000;
  const estNetWeekly = sponsorWeekly + tvWeekly - weeklyWages;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Finances, Escrow & Coin Shop</h1>
          <p className="text-sm text-slate-400">
            Dual Economy: Club Cash (€) runs transfers & stadium; Manager Coins unlock perks & cosmetics.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-white/10 bg-[#121824] px-4 py-2 text-right">
            <div className="text-[11px] text-slate-400">Club Cash Reserve</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400">{formatCurrency(club.cash)}</div>
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-right">
            <div className="text-[11px] text-amber-300">Manager Coins</div>
            <div className="font-mono-num text-lg font-bold text-amber-300">{state.manager.coins}</div>
          </div>
        </div>
      </div>

      {/* Weekly Cash Flow Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Transfer Budget</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-white">{formatCurrency(club.transferBudget)}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Weekly Wage Bill</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono-num text-2xl font-bold text-rose-300">
            <TrendingDown className="h-5 w-5" />
            {formatCurrency(weeklyWages)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Sponsor + TV Weekly</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono-num text-2xl font-bold text-emerald-400">
            <TrendingUp className="h-5 w-5" />
            {formatCurrency(sponsorWeekly + tvWeekly)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Projected Weekly Net</div>
          <div className={`mt-1 font-mono-num text-2xl font-bold ${estNetWeekly >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {estNetWeekly >= 0 ? '+' : ''}
            {formatCurrency(estNetWeekly)}
          </div>
        </div>
      </div>

      {/* Sponsors & Pending Escrow Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Shirt Sponsors */}
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-5">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <Handshake className="h-5 w-5 text-emerald-400" />
            Shirt & Stadium Sponsorship Deals
          </div>
          <div className="mt-3 space-y-3">
            {state.availableSponsors.map((sp) => {
              const active = state.activeSponsor?.id === sp.id;
              return (
                <div
                  key={sp.id}
                  className={`rounded-xl border p-3.5 ${
                    active ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/10 bg-[#0B0F17]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-white">{sp.name}</div>
                      <div className="text-[11px] text-slate-400">{sp.industry} · {sp.tier} Partner</div>
                    </div>
                    <button
                      type="button"
                      disabled={active}
                      onClick={() => onSelectSponsor(sp)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        active ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {active ? 'Active' : 'Sign Deal'}
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-300">
                    <span>Base: <span className="font-mono-num font-bold text-emerald-300">{formatCurrency(sp.weeklyBase)}/wk</span></span>
                    <span>Bonus: <span className="font-mono-num text-amber-300">{formatCurrency(sp.bonusAmount)}</span> ({sp.bonusTarget})</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Payments & Clauses Escrow Ledger */}
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-7">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <FileText className="h-5 w-5 text-sky-400" />
            Pending Payments & Clauses Escrow Ledger
          </div>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
            {state.escrowLedger.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                No active transfer installments, add-ons, or sell-on clauses yet. Complete structured transfers to track cash flow here.
              </p>
            ) : (
              state.escrowLedger.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      {item.playerName} · {item.type}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.description} · {item.counterpartyClubName}
                      {item.weeksRemaining > 0 ? ` · ${item.weeksRemaining}w left` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className={item.direction === 'incoming' ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                      {item.direction === 'incoming' ? '+' : '-'}{formatCurrency(item.remainingAmount || item.totalAmount)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {item.triggered ? 'Settled' : item.conditionText || 'Active'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Manager Coins Shop & Transaction History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-8">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            Manager Coin Rewards & Boosts Shop
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COIN_SHOP_ITEMS.map((item) => {
              const ownedCosmetic = item.cosmeticKey && state.manager.unlockedCosmetics.includes(item.cosmeticKey);
              const canAfford = state.manager.coins >= item.cost;
              return (
                <div key={item.id} className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B0F17] p-3.5">
                  <div>
                    <div className="text-xs font-bold text-white">{item.name}</div>
                    <p className="mt-1 text-[11px] text-slate-400">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!!ownedCosmetic || !canAfford}
                    onClick={() => onBuyCoinReward(item.id, item.cost)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    {ownedCosmetic ? 'Unlocked' : `${item.cost} Coins`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-4">
          <div className="font-display text-xl font-bold text-white">Coin Transaction Log</div>
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
            {state.manager.coinHistory.slice(0, 20).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between rounded-lg bg-[#0B0F17] px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-white">{tx.description}</div>
                  <div className="text-[10px] text-slate-400">{tx.dateLabel}</div>
                </div>
                <span className={`ml-2 font-mono-num font-bold ${tx.amount >= 0 ? 'text-amber-300' : 'text-rose-400'}`}>
                  {tx.amount >= 0 ? '+' : ''}{tx.amount}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
