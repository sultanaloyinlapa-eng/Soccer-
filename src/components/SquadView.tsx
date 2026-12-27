import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpDown, HeartHandshake, Scale, Users, X } from 'lucide-react';
import { CareerState, Player, Position } from '../types/game';
import { formatCurrency, getGradeStyle, getPlayerLetterGrade } from '../utils/grading';
import { PlayerPortraitSvg } from './ClubVisuals';
import { soundEngine } from '../utils/audio';

interface SquadViewProps {
  state: CareerState;
  onInspectPlayer: (playerId: string) => void;
  onDressingRoomTalk?: (
    cliqueId: 'veterans' | 'youth' | 'domestic' | 'overseas',
    mode: 'praise' | 'focus' | 'dinner'
  ) => void;
}

export const SquadView: React.FC<SquadViewProps> = ({
  state,
  onInspectPlayer,
  onDressingRoomTalk,
}) => {
  const club = state.clubs[state.userClubId];
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [sortBy, setSortBy] = useState<'ovr' | 'age' | 'value' | 'fitness' | 'goals'>('ovr');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showComparePanel, setShowComparePanel] = useState(false);

  const allClubPlayers = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === club.id && !p.isYouthAcademy)
        .sort((a, b) => b.ovr - a.ovr),
    [state.players, club.id]
  );

  const squad = useMemo(() => {
    return allClubPlayers
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .sort((a, b) => {
        if (sortBy === 'age') return a.age - b.age;
        if (sortBy === 'value') return b.marketValue - a.marketValue;
        if (sortBy === 'fitness') return b.fitness - a.fitness;
        if (sortBy === 'goals') return b.stats.goals - a.stats.goals;
        return b.ovr - a.ovr;
      });
  }, [allClubPlayers, posFilter, sortBy]);

  const toggleCompare = (playerId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    soundEngine.click();
    setCompareIds((prev) => {
      if (prev.includes(playerId)) return prev.filter((id) => id !== playerId);
      const next = prev.length >= 2 ? [prev[1], playerId] : [...prev, playerId];
      if (next.length === 2) setShowComparePanel(true);
      return next;
    });
  };

  const pA: Player | undefined = compareIds[0] ? state.players[compareIds[0]] : allClubPlayers[0];
  const pB: Player | undefined = compareIds[1] ? state.players[compareIds[1]] : allClubPlayers[1];

  const compareAttrs = useMemo(() => {
    if (!pA || !pB) return [];
    const bothGK = pA.position === 'GK' && pB.position === 'GK';
    if (bothGK) {
      return [
        { label: 'Overall', a: pA.ovr, b: pB.ovr },
        { label: 'Potential', a: pA.potential, b: pB.potential },
        { label: 'Diving', a: pA.attributes.diving, b: pB.attributes.diving },
        { label: 'Handling', a: pA.attributes.handling, b: pB.attributes.handling },
        { label: 'Reflexes', a: pA.attributes.reflexes, b: pB.attributes.reflexes },
        { label: 'Positioning', a: pA.attributes.positioning, b: pB.attributes.positioning },
        { label: 'Passing', a: pA.attributes.passing, b: pB.attributes.passing },
        { label: 'Fitness', a: pA.fitness, b: pB.fitness },
      ];
    }
    return [
      { label: 'Overall', a: pA.ovr, b: pB.ovr },
      { label: 'Potential', a: pA.potential, b: pB.potential },
      { label: 'Pace', a: pA.attributes.pace, b: pB.attributes.pace },
      { label: 'Shooting', a: pA.attributes.shooting, b: pB.attributes.shooting },
      { label: 'Passing', a: pA.attributes.passing, b: pB.attributes.passing },
      { label: 'Dribbling', a: pA.attributes.dribbling, b: pB.attributes.dribbling },
      { label: 'Defending', a: pA.attributes.defending, b: pB.attributes.defending },
      { label: 'Physical', a: pA.attributes.physicality, b: pB.attributes.physicality },
    ];
  }, [pA, pB]);

  const cliques = useMemo(() => {
    const groups: {
      id: 'veterans' | 'youth' | 'domestic' | 'overseas';
      label: string;
      members: Player[];
    }[] = [
      { id: 'veterans', label: 'Veterans (29+)', members: allClubPlayers.filter((p) => p.age >= 29) },
      { id: 'youth', label: 'Young Core (≤22)', members: allClubPlayers.filter((p) => p.age <= 22) },
      {
        id: 'domestic',
        label: 'Domestic Core',
        members: allClubPlayers.filter(
          (p) => p.nationality.toLowerCase() === club.country.toLowerCase()
        ),
      },
      {
        id: 'overseas',
        label: 'Overseas Stars',
        members: allClubPlayers.filter(
          (p) => p.nationality.toLowerCase() !== club.country.toLowerCase()
        ),
      },
    ];
    return groups.map((g) => {
      const avgMorale = g.members.length
        ? Math.round(g.members.reduce((s, p) => s + p.morale, 0) / g.members.length)
        : 75;
      return { ...g, avgMorale };
    });
  }, [allClubPlayers, club.country]);

  const talkOnCooldown = (state.cliques?.lastTalkMatchday ?? -10) >= state.matchday;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Senior Squad ({squad.length})</h1>
          <p className="text-sm text-slate-400">
            Click any player to inspect stats & tokens, or select two players for side-by-side comparison.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.click();
              if (compareIds.length < 2 && allClubPlayers.length >= 2) {
                setCompareIds([allClubPlayers[0].id, allClubPlayers[1].id]);
              }
              setShowComparePanel((v) => !v);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              showComparePanel
                ? 'border-emerald-400 bg-emerald-600 text-white'
                : 'border-white/10 bg-[#121824] text-slate-200 hover:border-emerald-400'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            Compare ({compareIds.length}/2)
          </button>

          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121824] px-3 py-1.5 text-xs">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
              className="bg-transparent text-white outline-none"
            >
              {(['ALL', 'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as const).map((pos) => (
                <option key={pos} value={pos} className="bg-[#121824]">
                  Pos: {pos}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121824] px-3 py-1.5 text-xs">
            <ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="bg-transparent text-white outline-none"
            >
              <option value="ovr" className="bg-[#121824]">Sort: Overall</option>
              <option value="value" className="bg-[#121824]">Sort: Market Value</option>
              <option value="age" className="bg-[#121824]">Sort: Age</option>
              <option value="fitness" className="bg-[#121824]">Sort: Fitness</option>
              <option value="goals" className="bg-[#121824]">Sort: Goals</option>
            </select>
          </div>
        </div>
      </div>

      {/* Dressing Room & Morale Cliques */}
      {onDressingRoomTalk && (
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <HeartHandshake className="h-5 w-5 text-emerald-400" />
              Dressing Room Cliques &amp; Harmony
            </div>
            <span className="text-[11px] text-slate-400">
              {talkOnCooldown ? 'Talk held this matchday — available next week' : 'Hold 1 clique talk per matchday to lift morale'}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {cliques.map((cl) => (
              <div key={cl.id} className="rounded-xl border border-white/10 bg-[#0B0F17] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">{cl.label}</span>
                  <span className="font-mono-num text-[11px] text-slate-400">{cl.members.length}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${
                        cl.avgMorale >= 75 ? 'bg-emerald-400' : cl.avgMorale >= 55 ? 'bg-amber-400' : 'bg-rose-500'
                      }`}
                      style={{ width: `${cl.avgMorale}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-slate-200">{cl.avgMorale}%</span>
                </div>
                <div className="mt-2.5 flex gap-1">
                  <button
                    type="button"
                    disabled={talkOnCooldown || cl.members.length === 0}
                    onClick={() => {
                      soundEngine.click();
                      onDressingRoomTalk(cl.id, 'praise');
                    }}
                    className="flex-1 rounded bg-emerald-600/25 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-600/40 disabled:opacity-35"
                  >
                    Praise
                  </button>
                  <button
                    type="button"
                    disabled={talkOnCooldown || cl.members.length === 0}
                    onClick={() => {
                      soundEngine.click();
                      onDressingRoomTalk(cl.id, 'focus');
                    }}
                    className="flex-1 rounded bg-sky-600/25 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-600/40 disabled:opacity-35"
                  >
                    Focus
                  </button>
                  <button
                    type="button"
                    disabled={talkOnCooldown || cl.members.length === 0}
                    onClick={() => {
                      soundEngine.click();
                      onDressingRoomTalk(cl.id, 'dinner');
                    }}
                    className="flex-1 rounded bg-amber-500/25 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/40 disabled:opacity-35"
                  >
                    Dinner
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Side-by-Side Player Comparison Panel */}
      {showComparePanel && pA && pB && (
        <div className="rounded-2xl border border-emerald-500/35 bg-[#121824] p-5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <ArrowLeftRight className="h-5 w-5 text-emerald-400" />
              Side-by-Side Player Comparison
            </div>
            <button
              type="button"
              onClick={() => setShowComparePanel(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close comparison panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Player A Selector & Header */}
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4 lg:col-span-4">
              <select
                value={pA.id}
                onChange={(e) => setCompareIds([e.target.value, pB.id])}
                className="w-full rounded-lg border border-white/10 bg-[#121824] px-2.5 py-2 text-xs font-semibold text-white"
              >
                {allClubPlayers.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.position} · {pl.name} ({pl.ovr})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-3">
                <PlayerPortraitSvg
                  avatar={pA.avatar}
                  kitColors={[club.kits.home.primary, club.kits.home.secondary]}
                  size={60}
                />
                <div className="min-w-0">
                  <div className="truncate font-display text-xl font-bold text-white">{pA.name}</div>
                  <div className="text-xs text-emerald-400">
                    {pA.position} · Age {pA.age} · {formatCurrency(pA.marketValue)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {pA.traits.slice(0, 2).join(' · ') || 'Balanced'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Goals</div>
                  <div className="font-mono-num font-bold text-white">{pA.stats.goals}</div>
                </div>
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Assists</div>
                  <div className="font-mono-num font-bold text-white">{pA.stats.assists}</div>
                </div>
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Wage/w</div>
                  <div className="font-mono-num font-bold text-amber-300">{formatCurrency(pA.weeklyWage)}</div>
                </div>
              </div>
            </div>

            {/* Center Attribute Bars & Deltas */}
            <div className="space-y-2.5 lg:col-span-4">
              {compareAttrs.map((row) => {
                const diff = row.a - row.b;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className={diff > 0 ? 'font-bold text-emerald-400' : diff < 0 ? 'text-slate-400' : 'text-white'}>
                        {row.a} {diff > 0 ? `(+${diff})` : ''}
                      </span>
                      <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        {row.label}
                      </span>
                      <span className={diff < 0 ? 'font-bold text-sky-400' : diff > 0 ? 'text-slate-400' : 'text-white'}>
                        {diff < 0 ? `(+${Math.abs(diff)}) ` : ''}{row.b}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="flex h-2 justify-end overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${diff >= 0 ? 'bg-emerald-500' : 'bg-emerald-500/45'}`}
                          style={{ width: `${row.a}%` }}
                        />
                      </div>
                      <div className="flex h-2 justify-start overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${diff <= 0 ? 'bg-sky-400' : 'bg-sky-400/45'}`}
                          style={{ width: `${row.b}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Player B Selector & Header */}
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4 lg:col-span-4">
              <select
                value={pB.id}
                onChange={(e) => setCompareIds([pA.id, e.target.value])}
                className="w-full rounded-lg border border-white/10 bg-[#121824] px-2.5 py-2 text-xs font-semibold text-white"
              >
                {allClubPlayers.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.position} · {pl.name} ({pl.ovr})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-3">
                <PlayerPortraitSvg
                  avatar={pB.avatar}
                  kitColors={[club.kits.home.primary, club.kits.home.secondary]}
                  size={60}
                />
                <div className="min-w-0">
                  <div className="truncate font-display text-xl font-bold text-white">{pB.name}</div>
                  <div className="text-xs text-sky-400">
                    {pB.position} · Age {pB.age} · {formatCurrency(pB.marketValue)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {pB.traits.slice(0, 2).join(' · ') || 'Balanced'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Goals</div>
                  <div className="font-mono-num font-bold text-white">{pB.stats.goals}</div>
                </div>
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Assists</div>
                  <div className="font-mono-num font-bold text-white">{pB.stats.assists}</div>
                </div>
                <div className="rounded-lg bg-[#121824] p-2">
                  <div className="text-[10px] text-slate-400">Wage/w</div>
                  <div className="font-mono-num font-bold text-amber-300">{formatCurrency(pB.weeklyWage)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121824]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 bg-[#0B0F17] text-slate-400">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-3 py-3">Player</th>
              <th className="px-3 py-3">Pos</th>
              <th className="px-3 py-3">Age</th>
              <th className="px-3 py-3">OVR / POT</th>
              <th className="px-3 py-3">Grade</th>
              <th className="px-3 py-3">Fit / Morale</th>
              <th className="px-3 py-3">G / A / Avg</th>
              <th className="px-3 py-3">Value / Wage</th>
              <th className="px-4 py-3 text-right">Compare / Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {squad.map((p) => {
              const grade = getPlayerLetterGrade(p);
              const inCompare = compareIds.includes(p.id);
              return (
                <tr
                  key={p.id}
                  onClick={() => onInspectPlayer(p.id)}
                  className="cursor-pointer hover:bg-white/[0.04]"
                >
                  <td className="px-4 py-3 font-mono-num text-slate-400">{p.jerseyNumber}</td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-white">
                      {p.flag} {p.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.growthTier} · {p.traits[0] || 'Standard'}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono-num font-bold text-sky-300">{p.position}</td>
                  <td className="px-3 py-3 font-mono-num text-slate-300">{p.age}</td>
                  <td className="px-3 py-3 font-mono-num font-bold text-white">
                    {p.ovr} <span className="text-emerald-400">/ {p.potential}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`rounded border px-1.5 py-0.5 font-mono-num text-[11px] font-bold ${getGradeStyle(grade)}`}>
                      {grade}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-mono-num">
                    <span className={p.fitness < 70 ? 'text-rose-400' : 'text-emerald-400'}>{p.fitness}%</span>
                    <span className="text-slate-500"> / </span>
                    <span className="text-sky-300">{p.morale}%</span>
                  </td>
                  <td className="px-3 py-3 font-mono-num text-slate-200">
                    {p.stats.goals} / {p.stats.assists} / {p.stats.avgRating > 0 ? p.stats.avgRating.toFixed(1) : '—'}
                  </td>
                  <td className="px-3 py-3 font-mono-num">
                    <div className="text-amber-300">{formatCurrency(p.marketValue)}</div>
                    <div className="text-[11px] text-slate-400">{formatCurrency(p.weeklyWage)}/w · {p.contractYears}y</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={(e) => toggleCompare(p.id, e)}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                          inCompare
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                            : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-emerald-400'
                        }`}
                      >
                        {inCompare ? 'Selected' : 'Compare'}
                      </button>
                      {p.injuredWeeks > 0 ? (
                        <span className="text-rose-400 font-semibold">Inj ({p.injuredWeeks}w)</span>
                      ) : p.suspendedMatches > 0 ? (
                        <span className="text-amber-400 font-semibold">Susp</span>
                      ) : p.isLoanedIn ? (
                        <span className="text-sky-300">Loan</span>
                      ) : (
                        <span className="text-emerald-400">Fit</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
