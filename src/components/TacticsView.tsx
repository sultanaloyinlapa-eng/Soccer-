import React, { useMemo, useState } from 'react';
import { AlertTriangle, Sparkles, Users, Wand2 } from 'lucide-react';
import {
  CareerState,
  ClubTactics,
  FormationName,
  Mentality,
  PassingStyle,
  Player,
  PressingIntensity,
  TempoStyle,
} from '../types/game';
import {
  calculateTeamChemistry,
  FORMATIONS,
  getPlayerLetterGrade,
  getPositionFit,
} from '../utils/grading';
import { pickBestLineup } from '../utils/generators';
import { soundEngine } from '../utils/audio';

interface TacticsViewProps {
  state: CareerState;
  onUpdateTactics: (tactics: ClubTactics) => void;
  onInspectPlayer: (playerId: string) => void;
}

const FORMATION_LIST: FormationName[] = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2'];

export const TacticsView: React.FC<TacticsViewProps> = ({
  state,
  onUpdateTactics,
  onInspectPlayer,
}) => {
  const club = state.clubs[state.userClubId];
  const tactics = club.tactics;
  const slots = FORMATIONS[tactics.formation];

  const [selectedSwap, setSelectedSwap] = useState<{ zone: 'starter' | 'bench' | 'reserve'; indexOrId: number | string } | null>(null);
  const [dragPayload, setDragPayload] = useState<{ zone: 'starter' | 'bench' | 'reserve'; indexOrId: number | string } | null>(null);

  const clubPlayers = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === club.id && !p.isYouthAcademy)
        .sort((a, b) => b.ovr - a.ovr),
    [state.players, club.id]
  );

  const starters = tactics.starterIds.map((id) => state.players[id]);
  const bench = tactics.benchIds.map((id) => state.players[id]).filter(Boolean);
  const usedIds = new Set([...tactics.starterIds, ...tactics.benchIds]);
  const reserves = clubPlayers.filter((p) => !usedIds.has(p.id));

  const chemData = useMemo(
    () => calculateTeamChemistry(tactics.formation, starters),
    [tactics.formation, starters]
  );

  const warnings = useMemo(() => {
    const list: string[] = [];
    starters.forEach((p, idx) => {
      if (!p) return;
      if (p.injuredWeeks > 0) list.push(`${p.name} is injured (${p.injuredWeeks}w out).`);
      if (p.suspendedMatches > 0) list.push(`${p.name} is suspended.`);
      if (p.fitness < 70) list.push(`${p.name} has low fitness (${p.fitness}%).`);
      const fit = getPositionFit(p, slots[idx].role);
      if (fit.status === 'out') list.push(`${p.name} (${p.position}) is out of position at ${slots[idx].label}.`);
    });
    return list;
  }, [starters, slots]);

  const swapPlayers = (
    src: { zone: 'starter' | 'bench' | 'reserve'; indexOrId: number | string },
    dst: { zone: 'starter' | 'bench' | 'reserve'; indexOrId: number | string }
  ) => {
    const newStarters = [...tactics.starterIds];
    const newBench = [...tactics.benchIds];

    const getId = (loc: typeof src): string => {
      if (loc.zone === 'starter') return newStarters[loc.indexOrId as number];
      if (loc.zone === 'bench') return newBench[loc.indexOrId as number];
      return loc.indexOrId as string;
    };

    const setId = (loc: typeof src, id: string) => {
      if (loc.zone === 'starter') newStarters[loc.indexOrId as number] = id;
      else if (loc.zone === 'bench') newBench[loc.indexOrId as number] = id;
    };

    const idA = getId(src);
    const idB = getId(dst);
    if (!idA || !idB || idA === idB) return;

    if (src.zone !== 'reserve' && dst.zone !== 'reserve') {
      setId(src, idB);
      setId(dst, idA);
    } else if (src.zone === 'reserve' && dst.zone !== 'reserve') {
      setId(dst, idA);
    } else if (dst.zone === 'reserve' && src.zone !== 'reserve') {
      setId(src, idB);
    }

    soundEngine.click();
    onUpdateTactics({
      ...tactics,
      starterIds: newStarters,
      benchIds: newBench,
    });
  };

  const handleSelectOrSwap = (zone: 'starter' | 'bench' | 'reserve', indexOrId: number | string) => {
    if (!selectedSwap) {
      soundEngine.click();
      setSelectedSwap({ zone, indexOrId });
      return;
    }
    if (selectedSwap.zone === zone && selectedSwap.indexOrId === indexOrId) {
      setSelectedSwap(null);
      return;
    }
    swapPlayers(selectedSwap, { zone, indexOrId });
    setSelectedSwap(null);
  };

  const handleAutoPick = () => {
    soundEngine.click();
    const best = pickBestLineup(clubPlayers, tactics.formation);
    onUpdateTactics({
      ...tactics,
      starterIds: best.starterIds,
      benchIds: best.benchIds,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-wide text-white">
            Tactics & Team Chemistry
          </h1>
          <p className="text-sm text-slate-400">
            Drag or click any two players to swap positions · Shared nations, history & traits ignite chemistry links
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-white/10 bg-[#121824] px-4 py-2 text-right">
            <div className="text-[11px] text-slate-400">Team Chemistry</div>
            <div className="font-mono-num text-xl font-bold text-emerald-400">
              {chemData.teamChemistry} / 100
            </div>
          </div>
          <button
            type="button"
            onClick={handleAutoPick}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Wand2 className="h-4 w-4" />
            Auto-Pick Best XI
          </button>
        </div>
      </div>

      {/* Warnings Banner */}
      {warnings.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Squad Selection Alerts ({warnings.length})
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-100/90">
              {warnings.slice(0, 5).map((w, i) => (
                <span key={i}>• {w}</span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleAutoPick}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Auto-Fix Lineup
          </button>
        </div>
      )}

      {/* Main Split: Interactive Pitch + Right Tactical Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Interactive Pitch */}
        <div className="xl:col-span-7">
          <div className="relative aspect-[4/4.6] w-full overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-[#0D3822] via-[#104429] to-[#0B301D] shadow-2xl">
            {/* Pitch Markings SVG */}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-35">
              {/* Turf Stripes */}
              {[0, 20, 40, 60, 80].map((y) => (
                <rect key={y} x="0" y={y} width="100" height="10" fill="rgba(255,255,255,0.04)" />
              ))}
              <rect x="4" y="4" width="92" height="92" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <line x1="4" y1="50" x2="96" y2="50" stroke="#FFFFFF" strokeWidth="0.4" />
              <circle cx="50" cy="50" r="10" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <rect x="24" y="4" width="52" height="15" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <rect x="24" y="81" width="52" height="15" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
            </svg>

            {/* Glowing Chemistry Links SVG */}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
              {chemData.links.map((link, idx) => {
                const sA = slots[link.fromSlot];
                const sB = slots[link.toSlot];
                if (!sA || !sB) return null;
                const stroke =
                  link.strength === 'duo'
                    ? '#F59E0B'
                    : link.strength === 'strong'
                    ? '#10B981'
                    : '#38BDF8';
                return (
                  <g key={idx}>
                    <line
                      x1={sA.x}
                      y1={sA.y}
                      x2={sB.x}
                      y2={sB.y}
                      stroke={stroke}
                      strokeWidth={link.strength === 'duo' ? '0.9' : '0.6'}
                      strokeOpacity="0.8"
                      strokeDasharray={link.strength === 'duo' ? undefined : '1.5 1'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* 11 Player Nodes */}
            {slots.map((slot, idx) => {
              const player = starters[idx];
              if (!player) return null;
              const fit = getPositionFit(player, slot.role);
              const isSelected = selectedSwap?.zone === 'starter' && selectedSwap.indexOrId === idx;
              const fitBadge =
                fit.status === 'natural'
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : fit.status === 'secondary'
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-rose-400 bg-rose-500 text-white';

              return (
                <div
                  key={slot.index}
                  draggable
                  onDragStart={() => setDragPayload({ zone: 'starter', indexOrId: idx })}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragPayload) {
                      swapPlayers(dragPayload, { zone: 'starter', indexOrId: idx });
                      setDragPayload(null);
                    }
                  }}
                  onClick={() => handleSelectOrSwap('starter', idx)}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer select-none transition-transform duration-150 hover:scale-105 ${
                    isSelected ? 'scale-110 z-20' : 'z-10'
                  }`}
                >
                  <div
                    className={`flex flex-col items-center rounded-xl border px-2.5 py-1.5 backdrop-blur-md ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/25 ring-2 ring-amber-400'
                        : 'border-white/20 bg-[#0B0F17]/88 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full font-display text-xs font-extrabold text-white shadow"
                        style={{ backgroundColor: club.kits.home.primary }}
                      >
                        {player.ovr}
                      </span>
                      <span className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase ${fitBadge}`}>
                        {slot.label}
                      </span>
                    </div>
                    <div
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onInspectPlayer(player.id);
                      }}
                      className="mt-0.5 max-w-[82px] truncate text-[11px] font-semibold text-white"
                    >
                      {player.name.split(' ').slice(-1)[0]}
                    </div>
                    <div className="flex items-center gap-1 text-[9px] text-slate-300 tabular-nums">
                      <span>{player.position}</span>
                      <span>·</span>
                      <span className={player.fitness < 70 ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                        {player.fitness}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Controls: Formation, Instructions, Chemistry Duos, Bench */}
        <div className="space-y-4 xl:col-span-5">
          {/* Formation Selector */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Formation Blueprint
            </div>
            <div className="mt-2.5 grid grid-cols-5 gap-1.5">
              {FORMATION_LIST.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    soundEngine.click();
                    const best = pickBestLineup(clubPlayers, f);
                    onUpdateTactics({
                      ...tactics,
                      formation: f,
                      starterIds: best.starterIds,
                      benchIds: best.benchIds,
                    });
                  }}
                  className={`rounded-lg py-2 font-mono-num text-xs font-bold transition-colors ${
                    tactics.formation === f
                      ? 'bg-emerald-600 text-white'
                      : 'border border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Tactical Instructions */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Match Instructions
            </div>

            <div>
              <label className="text-xs text-slate-400">Mentality</label>
              <div className="mt-1 grid grid-cols-4 gap-1">
                {(['Defensive', 'Balanced', 'Attacking', 'All-Out Attack'] as Mentality[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      soundEngine.click();
                      onUpdateTactics({ ...tactics, mentality: m });
                    }}
                    className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      tactics.mentality === m
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0B0F17] text-slate-400 hover:text-white'
                    }`}
                  >
                    {m === 'All-Out Attack' ? 'All-Out' : m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs text-slate-400">Pressing</label>
                <select
                  value={tactics.pressing}
                  onChange={(e) => onUpdateTactics({ ...tactics, pressing: e.target.value as PressingIntensity })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Low Block">Low Block</option>
                  <option value="Mid Press">Mid Press</option>
                  <option value="High Gegenpress">High Gegenpress</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Passing</label>
                <select
                  value={tactics.passing}
                  onChange={(e) => onUpdateTactics({ ...tactics, passing: e.target.value as PassingStyle })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Short">Short</option>
                  <option value="Mixed">Mixed</option>
                  <option value="Direct">Direct</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Tempo</label>
                <select
                  value={tactics.tempo}
                  onChange={(e) => onUpdateTactics({ ...tactics, tempo: e.target.value as TempoStyle })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Patient">Patient</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Fast">Fast</option>
                </select>
              </div>
            </div>
          </div>

          {/* Active Chemistry Links & Dynamic Duos */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Active Chemistry Links ({chemData.links.length})
              </div>
              <span className="text-xs text-emerald-400">Avg Fit {chemData.avgFit}%</span>
            </div>
            <div className="mt-2.5 max-h-32 space-y-1.5 overflow-y-auto pr-1">
              {chemData.links.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Pair players with shared nationalities or traits (Playmaker + Clinical Finisher) to ignite links.
                </p>
              ) : (
                chemData.links.slice(0, 8).map((l, i) => {
                  const pA = starters[l.fromSlot];
                  const pB = starters[l.toSlot];
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg bg-[#0B0F17] px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-slate-200">
                        {pA?.name.split(' ').slice(-1)[0]} ↔ {pB?.name.split(' ').slice(-1)[0]}
                      </span>
                      <span
                        className={`ml-2 shrink-0 text-[11px] font-semibold ${
                          l.strength === 'duo'
                            ? 'text-amber-300'
                            : l.strength === 'strong'
                            ? 'text-emerald-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {l.reasons[0]}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Substitutes Bench (7) */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                Substitutes Bench (7)
              </span>
              <span className="text-[11px] normal-case text-slate-400">Click or drag to swap</span>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {bench.map((p, idx) => {
                const isSelected = selectedSwap?.zone === 'bench' && selectedSwap.indexOrId === idx;
                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragPayload({ zone: 'bench', indexOrId: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragPayload) {
                        swapPlayers(dragPayload, { zone: 'bench', indexOrId: idx });
                        setDragPayload(null);
                      }
                    }}
                    onClick={() => handleSelectOrSwap('bench', idx)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/20'
                        : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.position} · Grade {getPlayerLetterGrade(p)} · {p.fitness}% Fit
                      </div>
                    </div>
                    <span className="ml-2 font-mono-num text-sm font-bold text-emerald-400">{p.ovr}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Reserves Strip */}
      {reserves.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Reserves & Rotation ({reserves.length})
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {reserves.map((p: Player) => {
              const isSelected = selectedSwap?.zone === 'reserve' && selectedSwap.indexOrId === p.id;
              return (
                <div
                  key={p.id}
                  draggable
                  onDragStart={() => setDragPayload({ zone: 'reserve', indexOrId: p.id })}
                  onClick={() => handleSelectOrSwap('reserve', p.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/20'
                      : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-slate-200">{p.position}</span>
                    <span className="font-mono-num font-bold text-emerald-400">{p.ovr}</span>
                  </div>
                  <div className="mt-0.5 truncate font-medium text-white">{p.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {p.injuredWeeks > 0 ? `Inj ${p.injuredWeeks}w` : `Fit ${p.fitness}%`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
