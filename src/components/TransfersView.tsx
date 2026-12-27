import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Bookmark, Clock, Filter, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  CareerState,
  Player,
  Position,
  StructuredTransferOffer,
} from '../types/game';
import { formatCurrency, getGradeStyle, getPlayerLetterGrade } from '../utils/grading';
import { soundEngine } from '../utils/audio';

interface TransfersViewProps {
  state: CareerState;
  initialTargetPlayerId?: string | null;
  onInspectPlayer: (playerId: string) => void;
  onCompleteTransfer: (
    offer: StructuredTransferOffer,
    contractYears: number,
    weeklyWage: number,
    signingBonus: number
  ) => { success: boolean; message: string };
  onRespondIncomingOffer: (offerId: string, accept: boolean) => void;
  onAdvanceDeadlineHour: () => void;
  onTriggerDeadlineOffer?: () => void;
  onClearInitialTarget: () => void;
  onToggleShortlist?: (playerId: string) => void;
}

const POSITIONS: ('ALL' | Position)[] = [
  'ALL', 'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST',
];

export const TransfersView: React.FC<TransfersViewProps> = ({
  state,
  initialTargetPlayerId,
  onInspectPlayer,
  onCompleteTransfer,
  onRespondIncomingOffer,
  onAdvanceDeadlineHour,
  onTriggerDeadlineOffer,
  onClearInitialTarget,
  onToggleShortlist,
}) => {
  const userClub = state.clubs[state.userClubId];
  const shortlistIds = state.shortlistIds || [];
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [minOvr, setMinOvr] = useState(68);
  const [maxAge, setMaxAge] = useState(35);
  const [maxPriceM, setMaxPriceM] = useState(120);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [shortlistOnly, setShortlistOnly] = useState(false);

  // Live ticking seconds for Deadline Day drama clock
  const [clockSec, setClockSec] = useState(59);
  React.useEffect(() => {
    if (!state.isDeadlineDay) return;
    const t = window.setInterval(() => setClockSec((s) => (s <= 0 ? 59 : s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [state.isDeadlineDay]);

  // Negotiation Modal State
  const [negPlayerId, setNegPlayerId] = useState<string | null>(initialTargetPlayerId || null);
  const negPlayer = negPlayerId ? state.players[negPlayerId] : null;

  const [dealType, setDealType] = useState<'permanent' | 'loan' | 'loanToBuy'>('permanent');
  const isLoan = dealType === 'loan' || dealType === 'loanToBuy';
  const [buyOptionM, setBuyOptionM] = useState(15);
  const [upfrontM, setUpfrontM] = useState(10);
  const [installmentM, setInstallmentM] = useState(0);
  const [installmentMonths, setInstallmentMonths] = useState<0 | 12 | 24 | 36>(12);
  const [addOnGoalsM, setAddOnGoalsM] = useState(0);
  const [addOnAppsM, setAddOnAppsM] = useState(0);
  const [addOnTrophyM, setAddOnTrophyM] = useState(0);
  const [sellOnPct, setSellOnPct] = useState(10);
  const [swapPlayerId, setSwapPlayerId] = useState('');
  const [contractYears, setContractYears] = useState(4);
  const [wageK, setWageK] = useState(50);
  const [signingBonusM, setSigningBonusM] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);

  const openNegotiation = (p: Player) => {
    soundEngine.click();
    setNegPlayerId(p.id);
    setDealType('permanent');
    setBuyOptionM(Number(((p.marketValue * 0.9) / 1_000_000).toFixed(1)));
    setUpfrontM(Number((p.marketValue / 1_000_000).toFixed(1)));
    setInstallmentM(0);
    setInstallmentMonths(12);
    setAddOnGoalsM(0);
    setAddOnAppsM(0);
    setAddOnTrophyM(0);
    setSellOnPct(10);
    setSwapPlayerId('');
    setContractYears(4);
    setWageK(Math.round((p.weeklyWage * 1.15) / 1000));
    setSigningBonusM(Number(((p.marketValue * 0.05) / 1_000_000).toFixed(1)));
    setFeedback(null);
  };

  React.useEffect(() => {
    if (initialTargetPlayerId && state.players[initialTargetPlayerId]) {
      openNegotiation(state.players[initialTargetPlayerId]);
      onClearInitialTarget();
    }
  }, [initialTargetPlayerId]);

  const userSquad = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === userClub.id && !p.isYouthAcademy)
        .sort((a, b) => a.ovr - b.ovr),
    [state.players, userClub.id]
  );

  const marketPlayers = useMemo(() => {
    return Object.values(state.players)
      .filter((p) => {
        if (p.clubId === userClub.id || p.isYouthAcademy) return false;
        if (shortlistOnly && !shortlistIds.includes(p.id)) return false;
        if (posFilter !== 'ALL' && p.position !== posFilter) return false;
        if (!shortlistOnly && (p.ovr < minOvr || p.age > maxAge)) return false;
        if (!shortlistOnly && p.marketValue > maxPriceM * 1_000_000) return false;
        if (expiringOnly && p.contractYears > 1) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const cName = state.clubs[p.clubId]?.name.toLowerCase() || '';
          if (!p.name.toLowerCase().includes(q) && !cName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 80);
  }, [state.players, state.clubs, userClub.id, posFilter, minOvr, maxAge, maxPriceM, expiringOnly, shortlistOnly, shortlistIds, search]);

  const submitOffer = (triggerReleaseClause = false) => {
    if (!negPlayer) return;
    if (!state.transferWindowOpen) {
      setFeedback('Transfer window is currently closed! Wait for Summer (MD 1-5) or Winter (MD 19-22).');
      return;
    }
    const upfrontFee = triggerReleaseClause && negPlayer.releaseClause
      ? negPlayer.releaseClause
      : Math.round(upfrontM * 1_000_000);

    const offer: StructuredTransferOffer = {
      id: `tx_${Date.now()}`,
      playerId: negPlayer.id,
      fromClubId: userClub.id,
      toClubId: negPlayer.clubId,
      upfrontFee: isLoan ? Math.round(negPlayer.marketValue * 0.08) : upfrontFee,
      installmentTotal: isLoan || triggerReleaseClause ? 0 : Math.round(installmentM * 1_000_000),
      installmentMonths: isLoan || triggerReleaseClause ? 0 : installmentMonths,
      addOnGoalsAmount: Math.round(addOnGoalsM * 1_000_000),
      addOnGoalsTarget: addOnGoalsM > 0 ? 10 : 0,
      addOnAppsAmount: Math.round(addOnAppsM * 1_000_000),
      addOnAppsTarget: addOnAppsM > 0 ? 20 : 0,
      addOnTrophyAmount: Math.round(addOnTrophyM * 1_000_000),
      sellOnPercent: sellOnPct,
      swapPlayerId: swapPlayerId || undefined,
      isLoan,
      isLoanToBuy: dealType === 'loanToBuy',
      buyOptionFee: dealType === 'loanToBuy' ? Math.round(buyOptionM * 1_000_000) : undefined,
      loanFee: isLoan ? Math.round(negPlayer.marketValue * 0.08) : undefined,
      status: 'pending',
      createdMatchday: state.matchday,
      isDeadlineDay: state.isDeadlineDay,
    };

    const res = onCompleteTransfer(
      offer,
      contractYears,
      wageK * 1000,
      Math.round(signingBonusM * 1_000_000)
    );
    setFeedback(res.message);
    if (res.success) {
      soundEngine.coinChime();
      setTimeout(() => setNegPlayerId(null), 900);
    }
  };

  const pendingIncoming = state.incomingOffers.filter((o) => o.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Window Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-white">Transfer Market & Scouting</h1>
            <span
              className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${
                state.transferWindowOpen
                  ? state.isDeadlineDay
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                    : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              {state.transferWindowOpen
                ? state.isDeadlineDay
                  ? `DEADLINE DAY · ${state.deadlineHoursLeft}h LEFT`
                  : 'WINDOW OPEN'
                : 'WINDOW CLOSED'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Available Transfer Budget: <span className="font-mono-num font-bold text-emerald-400">{formatCurrency(userClub.transferBudget)}</span> · Wage Headroom: <span className="font-mono-num font-bold text-sky-300">{formatCurrency(userClub.wageBudget)}/wk</span>
          </p>
        </div>

        {state.isDeadlineDay && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-rose-500/50 bg-rose-950/80 px-3 py-1.5 font-mono-num text-sm font-extrabold text-rose-300">
              {String(state.deadlineHoursLeft).padStart(2, '0')}:
              {String(clockSec).padStart(2, '0')}:
              {String((clockSec * 7) % 60).padStart(2, '0')}
            </div>
            {onTriggerDeadlineOffer && (
              <button
                type="button"
                onClick={onTriggerDeadlineOffer}
                className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Breaking Panic Bid
              </button>
            )}
            {state.deadlineHoursLeft > 1 && (
              <button
                type="button"
                onClick={onAdvanceDeadlineHour}
                className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <Clock className="h-4 w-4" />
                -3h
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Deadline Day Ticker */}
      {state.isDeadlineDay && (state.deadlineDayLog || []).length > 0 && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-2.5 text-xs">
          <div className="text-[10px] font-extrabold uppercase tracking-widest text-rose-300">
            Deadline Day Breaking Ticker
          </div>
          <div className="mt-1 space-y-1 text-slate-200">
            {(state.deadlineDayLog || []).slice(0, 3).map((line, i) => (
              <div key={i}>• {line}</div>
            ))}
          </div>
        </div>
      )}

      {/* Incoming AI Transfer Offers */}
      {pendingIncoming.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Incoming Club Offers ({pendingIncoming.length})
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingIncoming.map((offer) => {
              const player = state.players[offer.playerId];
              const buyer = state.clubs[offer.fromClubId];
              if (!player || !buyer) return null;
              const totalVal = offer.upfrontFee + offer.installmentTotal;
              return (
                <div key={offer.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-3.5">
                  <div>
                    <div className="text-sm font-bold text-white">
                      {buyer.name} bid for {player.name}
                    </div>
                    <div className="mt-0.5 font-mono-num text-xs text-emerald-300">
                      Total: {formatCurrency(totalVal)} ({formatCurrency(offer.upfrontFee)} upfront + {offer.installmentMonths}m) · {offer.sellOnPercent}% sell-on
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondIncomingOffer(offer.id, true)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondIncomingOffer(offer.id, false)}
                      className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#121824] p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search player or club..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
          />
        </div>
        <select
          value={posFilter}
          onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
          className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
        >
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              Pos: {p}
            </option>
          ))}
        </select>
        <div>
          <label className="block text-[10px] text-slate-400">Min OVR: {minOvr}</label>
          <input
            type="range"
            min={55}
            max={90}
            value={minOvr}
            onChange={(e) => setMinOvr(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-400">Max Price: €{maxPriceM}M</label>
          <input
            type="range"
            min={1}
            max={150}
            value={maxPriceM}
            onChange={(e) => setMaxPriceM(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </div>
        <div className="flex gap-2">
          <label className="flex flex-1 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={expiringOnly}
              onChange={(e) => setExpiringOnly(e.target.checked)}
              className="accent-emerald-500"
            />
            <Filter className="h-3.5 w-3.5 text-amber-400" />
            1y Deal
          </label>
          <button
            type="button"
            onClick={() => {
              soundEngine.click();
              setShortlistOnly((s) => !s);
            }}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
              shortlistOnly
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-amber-400/50'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5 text-amber-400" />
            {shortlistIds.length}
          </button>
        </div>
      </div>

      {/* Global Player Database Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121824]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 bg-[#0B0F17] text-slate-400">
            <tr>
              <th className="px-4 py-3">Player</th>
              <th className="px-3 py-3">Club</th>
              <th className="px-3 py-3">Pos</th>
              <th className="px-3 py-3">Age</th>
              <th className="px-3 py-3">OVR / POT</th>
              <th className="px-3 py-3">Grade</th>
              <th className="px-3 py-3">Value</th>
              <th className="px-3 py-3">Contract</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {marketPlayers.map((p) => {
              const club = state.clubs[p.clubId];
              const grade = getPlayerLetterGrade(p);
              return (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(p.id)}
                      className="text-left font-semibold text-white hover:text-emerald-300"
                    >
                      {p.flag} {p.name}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {p.growthTier} · {p.traits[0] || 'Balanced'}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-slate-300">{club?.shortName || 'EXT'}</td>
                  <td className="px-3 py-3 font-mono-num font-bold text-sky-300">{p.position}</td>
                  <td className="px-3 py-3 font-mono-num text-slate-300">{p.age}</td>
                  <td className="px-3 py-3 font-mono-num font-bold text-white">
                    {p.ovr} <span className="text-emerald-400">/ {p.scoutedFull ? p.potential : '??'}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`rounded border px-1.5 py-0.5 font-mono-num text-[11px] font-bold ${getGradeStyle(grade)}`}>
                      {grade}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-mono-num font-semibold text-amber-300">
                    {formatCurrency(p.marketValue)}
                  </td>
                  <td className="px-3 py-3 font-mono-num text-slate-400">
                    {p.contractYears}y · {formatCurrency(p.weeklyWage)}/w
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {onToggleShortlist && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.click();
                            onToggleShortlist(p.id);
                          }}
                          className={`rounded-lg border p-1.5 ${
                            shortlistIds.includes(p.id)
                              ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                              : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-amber-300'
                          }`}
                          title={shortlistIds.includes(p.id) ? 'Remove from Shortlist' : 'Add to Shortlist'}
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openNegotiation(p)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                      >
                        Negotiate
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Structured Transfer Negotiation Modal */}
      {negPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setNegPlayerId(null)}
              className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="font-display text-2xl font-bold text-white">
              Structured Negotiation · {negPlayer.name}
            </h3>
            <p className="text-xs text-slate-400">
              {state.clubs[negPlayer.clubId]?.name} · {negPlayer.position} · {negPlayer.ovr} OVR · Valued at{' '}
              <span className="font-mono-num text-amber-300">{formatCurrency(negPlayer.marketValue)}</span>
            </p>

            {/* Deal Type */}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDealType('permanent')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${dealType === 'permanent' ? 'bg-emerald-600 text-white' : 'bg-[#0B0F17] text-slate-300'}`}
              >
                Permanent Transfer
              </button>
              <button
                type="button"
                onClick={() => setDealType('loan')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${dealType === 'loan' ? 'bg-sky-600 text-white' : 'bg-[#0B0F17] text-slate-300'}`}
              >
                Season Loan ({formatCurrency(negPlayer.marketValue * 0.08)})
              </button>
              <button
                type="button"
                onClick={() => setDealType('loanToBuy')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${dealType === 'loanToBuy' ? 'bg-purple-600 text-white' : 'bg-[#0B0F17] text-slate-300'}`}
              >
                Loan-to-Buy Option
              </button>
              {negPlayer.releaseClause && !isLoan && (
                <button
                  type="button"
                  onClick={() => submitOffer(true)}
                  className="ml-auto flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Release Clause ({formatCurrency(negPlayer.releaseClause)})
                </button>
              )}
            </div>

            {dealType === 'loanToBuy' && (
              <div className="mt-4 rounded-xl border border-purple-500/35 bg-purple-950/20 p-4">
                <label className="text-xs font-semibold text-purple-200">
                  Future Option-to-Buy Clause (€M) — Upfront Loan Fee: {formatCurrency(negPlayer.marketValue * 0.08)}
                </label>
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={buyOptionM}
                  onChange={(e) => setBuyOptionM(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-purple-400/40 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
            )}

            {!isLoan && (
              <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs text-slate-400">Upfront Fee (€M)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={upfrontM}
                    onChange={(e) => setUpfrontM(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Installments (€M) & Term</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={installmentM}
                      onChange={(e) => setInstallmentM(Number(e.target.value))}
                      className="w-1/2 rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                    />
                    <select
                      value={installmentMonths}
                      onChange={(e) => setInstallmentMonths(Number(e.target.value) as 0 | 12 | 24 | 36)}
                      className="w-1/2 rounded-lg border border-white/10 bg-[#121824] px-2 py-2 text-xs text-white"
                    >
                      <option value={12}>12 Months</option>
                      <option value={24}>24 Months</option>
                      <option value={36}>36 Months</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-400">Bonus after 10 Goals (€M)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={addOnGoalsM}
                    onChange={(e) => setAddOnGoalsM(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Bonus after 20 Apps (€M)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={addOnAppsM}
                    onChange={(e) => setAddOnAppsM(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Sell-On Clause (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1 text-xs text-slate-400">
                    <ArrowRightLeft className="h-3 w-3" /> Swap Player (Optional)
                  </label>
                  <select
                    value={swapPlayerId}
                    onChange={(e) => setSwapPlayerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">None</option>
                    {userSquad.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name} ({sp.position} · {sp.ovr} · {formatCurrency(sp.marketValue)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Contract Terms */}
            <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4">
              <div>
                <label className="text-xs text-slate-400">Contract Years</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={contractYears}
                  onChange={(e) => setContractYears(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Weekly Wage (€K)</label>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={wageK}
                  onChange={(e) => setWageK(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Signing Bonus (€M)</label>
                <input
                  type="number"
                  min={0}
                  step={0.2}
                  value={signingBonusM}
                  onChange={(e) => setSigningBonusM(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#121824] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
            </div>

            {feedback && (
              <div className="mt-3 rounded-lg border border-sky-400/40 bg-sky-500/15 p-3 text-xs font-medium text-sky-100">
                {feedback}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between">
              <div className="text-xs text-slate-400">
                Escrow installments & bonuses are tracked automatically in Finances.
              </div>
              <button
                type="button"
                onClick={() => submitOffer(false)}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <ShieldCheck className="h-4 w-4" />
                Submit Structured Offer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
