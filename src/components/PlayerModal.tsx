import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Award, Bookmark, FileSignature, Shield, Sparkles, TrendingUp, X, Zap } from 'lucide-react';
import {
  CareerState,
  Player,
  PlayerTrait,
  Position,
  UpgradeTokens,
} from '../types/game';
import { PlayerPortraitSvg } from './ClubVisuals';
import { calculateOvr, formatCurrency, getGradeStyle, getPlayerLetterGrade } from '../utils/grading';
import { soundEngine } from '../utils/audio';

interface PlayerModalProps {
  player: Player;
  state: CareerState;
  onClose: () => void;
  onApplyToken: (playerId: string, action: TokenAction) => void;
  onScoutPlayer?: (playerId: string) => void;
  onStartNegotiation?: (playerId: string) => void;
  onPromoteYouth?: (playerId: string) => void;
  onToggleShortlist?: (playerId: string) => void;
  onRenewContract?: (playerId: string, years: number, weeklyWage: number) => { success: boolean; message: string };
}

export type TokenAction =
  | { type: 'training'; tier: 'bronze' | 'silver' | 'gold' }
  | { type: 'attr'; key: keyof UpgradeTokens; stat: 'pace' | 'shooting' | 'passing' | 'dribbling' | 'defending' | 'physicality' | 'gk' }
  | { type: 'position'; newPos: Position }
  | { type: 'trait'; trait: PlayerTrait }
  | { type: 'limitBreak' };

const ALL_POSITIONS: Position[] = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const ASSIGNABLE_TRAITS: PlayerTrait[] = [
  'Finesse Shot',
  'Power Header',
  'Whipped Cross',
  'Interceptor',
  'Clutchness',
  'Clinical Finisher',
  'Playmaker',
  'Speedster',
  'Super-Sub',
];

function getRadarPoints(player: Player, radius: number, cx: number, cy: number): string {
  const isGK = player.position === 'GK';
  const vals = isGK
    ? [
        player.attributes.diving,
        player.attributes.handling,
        player.attributes.reflexes,
        player.attributes.positioning,
        player.attributes.passing,
        player.attributes.physicality,
      ]
    : [
        player.attributes.pace,
        player.attributes.shooting,
        player.attributes.passing,
        player.attributes.dribbling,
        player.attributes.defending,
        player.attributes.physicality,
      ];

  return vals
    .map((val, i) => {
      const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const r = (val / 99) * radius;
      return `${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`;
    })
    .join(' ');
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  state,
  onClose,
  onApplyToken,
  onScoutPlayer,
  onStartNegotiation,
  onPromoteYouth,
  onToggleShortlist,
  onRenewContract,
}) => {
  const [compareId, setCompareId] = useState<string>('');
  const [selectedNewPos, setSelectedNewPos] = useState<Position>(player.secondaryPosition || 'CM');
  const [selectedTrait, setSelectedTrait] = useState<PlayerTrait>('Finesse Shot');
  const [activeTab, setActiveTab] = useState<'overview' | 'upgrades' | 'compare' | 'contract'>('overview');
  const [renewYears, setRenewYears] = useState<number>(Math.max(3, Math.min(5, player.contractYears + 2)));
  const [renewWageK, setRenewWageK] = useState<number>(Math.max(5, Math.round((player.weeklyWage * 1.15) / 1000)));
  const [renewFeedback, setRenewFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const club = state.clubs[player.clubId];
  const isUserPlayer = player.clubId === state.userClubId;
  const isShortlisted = (state.shortlistIds || []).includes(player.id);
  const grade = getPlayerLetterGrade(player);
  const tokens = state.manager.tokens;
  const comparePlayer = compareId ? state.players[compareId] : undefined;

  const comparablePlayers = useMemo(() => {
    return Object.values(state.players)
      .filter((p) => p.id !== player.id && !p.isYouthAcademy)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 60);
  }, [state.players, player.id]);

  const isGK = player.position === 'GK';
  const radarLabels = isGK
    ? ['DIV', 'HAN', 'REF', 'POS', 'PAS', 'PHY']
    : ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'];

  const statRows: { label: string; value: number; compareVal?: number; tokenKey?: keyof UpgradeTokens; statKey?: 'pace' | 'shooting' | 'passing' | 'dribbling' | 'defending' | 'physicality' | 'gk' }[] = isGK
    ? [
        { label: 'Diving', value: player.attributes.diving, compareVal: comparePlayer?.attributes.diving, tokenKey: 'attrGK', statKey: 'gk' },
        { label: 'Handling', value: player.attributes.handling, compareVal: comparePlayer?.attributes.handling },
        { label: 'Reflexes', value: player.attributes.reflexes, compareVal: comparePlayer?.attributes.reflexes },
        { label: 'Positioning', value: player.attributes.positioning, compareVal: comparePlayer?.attributes.positioning },
        { label: 'Passing', value: player.attributes.passing, compareVal: comparePlayer?.attributes.passing, tokenKey: 'attrPassing', statKey: 'passing' },
        { label: 'Physicality', value: player.attributes.physicality, compareVal: comparePlayer?.attributes.physicality, tokenKey: 'attrPhysical', statKey: 'physicality' },
      ]
    : [
        { label: 'Pace', value: player.attributes.pace, compareVal: comparePlayer?.attributes.pace, tokenKey: 'attrPace', statKey: 'pace' },
        { label: 'Shooting', value: player.attributes.shooting, compareVal: comparePlayer?.attributes.shooting, tokenKey: 'attrShooting', statKey: 'shooting' },
        { label: 'Passing', value: player.attributes.passing, compareVal: comparePlayer?.attributes.passing, tokenKey: 'attrPassing', statKey: 'passing' },
        { label: 'Dribbling', value: player.attributes.dribbling, compareVal: comparePlayer?.attributes.dribbling, tokenKey: 'attrDribbling', statKey: 'dribbling' },
        { label: 'Defending', value: player.attributes.defending, compareVal: comparePlayer?.attributes.defending, tokenKey: 'attrDefending', statKey: 'defending' },
        { label: 'Physicality', value: player.attributes.physicality, compareVal: comparePlayer?.attributes.physicality, tokenKey: 'attrPhysical', statKey: 'physicality' },
      ];

  const maskedAttributes = !isUserPlayer && !player.scoutedFull;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close player profile"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Player Header */}
        <div className="flex flex-col gap-5 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <PlayerPortraitSvg
              avatar={player.avatar}
              kitColors={[club?.kits.home.primary || '#10B981', club?.kits.home.secondary || '#FFFFFF']}
              size={84}
              className="border border-white/15"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-3xl font-bold tracking-wide text-white">
                  {player.name}
                </h2>
                <span className={`rounded-md border px-2 py-0.5 font-mono-num text-xs font-bold ${getGradeStyle(grade)}`}>
                  Grade {grade}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-300">
                {player.flag} {player.nationality} · {player.position}
                {player.secondaryPosition ? ` / ${player.secondaryPosition}` : ''} · Age {player.age} · #{player.jerseyNumber} · {club?.name}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Ceiling: <span className="font-semibold text-emerald-300">{player.growthTier}</span> · Work Rate: {player.workRate} · Consistency: {player.consistency} · Foot: {player.preferredFoot}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:pr-8">
            <div className="text-right">
              <div className="text-xs text-slate-400">OVR / POT</div>
              <div className="font-display text-3xl font-extrabold text-white tabular-nums">
                {player.ovr} <span className="text-lg text-emerald-400">/ {maskedAttributes ? '??' : player.potential}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Market Value</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">
                {formatCurrency(player.marketValue)}
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                {formatCurrency(player.weeklyWage)}/wk · {player.contractYears}y
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#0B0F17] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'overview' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Attributes & Radar
            </button>
            {isUserPlayer && (
              <button
                type="button"
                onClick={() => setActiveTab('upgrades')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'upgrades' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Upgrade Tokens
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('compare')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'compare' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Compare Player
            </button>
            {isUserPlayer && !player.isYouthAcademy && onRenewContract && (
              <button
                type="button"
                onClick={() => {
                  setRenewFeedback(null);
                  setActiveTab('contract');
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'contract' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Renew Contract
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isUserPlayer && onToggleShortlist && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  onToggleShortlist(player.id);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                  isShortlisted
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-[#0B0F17] text-slate-300 hover:border-amber-400'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {isShortlisted ? 'Shortlisted' : 'Add to Shortlist'}
              </button>
            )}
            {maskedAttributes && onScoutPlayer && (
              <button
                type="button"
                onClick={() => onScoutPlayer(player.id)}
                disabled={state.manager.scoutingPasses <= 0}
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Scout Full Report ({state.manager.scoutingPasses} Passes)
              </button>
            )}
            {!isUserPlayer && onStartNegotiation && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartNegotiation(player.id);
                }}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Make Transfer / Loan Offer
              </button>
            )}
            {isUserPlayer && player.isYouthAcademy && onPromoteYouth && (
              <button
                type="button"
                onClick={() => {
                  onPromoteYouth(player.id);
                  onClose();
                }}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Promote to Senior Squad
              </button>
            )}
          </div>
        </div>

        {/* Tab Body */}
        {activeTab === 'overview' && (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Radar Chart */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0B0F17] p-4 md:col-span-5">
              <svg width="230" height="220" viewBox="0 0 220 220">
                {[0.25, 0.5, 0.75, 1].map((scale) => {
                  const pts = Array.from({ length: 6 })
                    .map((_, i) => {
                      const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                      const r = 74 * scale;
                      return `${110 + Math.cos(angle) * r},${110 + Math.sin(angle) * r}`;
                    })
                    .join(' ');
                  return (
                    <polygon
                      key={scale}
                      points={pts}
                      fill="none"
                      stroke="rgba(148,163,184,0.18)"
                      strokeWidth="1"
                    />
                  );
                })}
                {Array.from({ length: 6 }).map((_, i) => {
                  const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                  return (
                    <g key={i}>
                      <line
                        x1="110"
                        y1="110"
                        x2={110 + Math.cos(angle) * 74}
                        y2={110 + Math.sin(angle) * 74}
                        stroke="rgba(148,163,184,0.18)"
                      />
                      <text
                        x={110 + Math.cos(angle) * 90}
                        y={110 + Math.sin(angle) * 90 + 4}
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {radarLabels[i]}
                      </text>
                    </g>
                  );
                })}
                <polygon
                  points={getRadarPoints(player, 74, 110, 110)}
                  fill="rgba(16, 185, 129, 0.28)"
                  stroke="#10B981"
                  strokeWidth="2.5"
                />
              </svg>
              <div className="mt-2 flex flex-wrap justify-center gap-2 text-xs text-slate-300">
                {player.traits.map((t) => (
                  <span key={t} className="rounded border border-white/10 bg-white/5 px-2 py-0.5">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Detailed Attributes & Season Form */}
            <div className="space-y-4 md:col-span-7">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {statRows.map((row) => (
                  <div key={row.label} className="rounded-xl border border-white/10 bg-[#0B0F17] p-3">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{row.label}</span>
                      <span className="font-mono-num text-sm font-bold text-white">
                        {maskedAttributes ? `${Math.max(40, row.value - 5)}?` : row.value}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${row.value >= 82 ? 'bg-emerald-400' : row.value >= 70 ? 'bg-sky-400' : 'bg-amber-400'}`}
                        style={{ width: `${row.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Fitness, Morale, Form & Season Stats */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-400">Fitness</div>
                  <div className="font-mono-num text-lg font-bold text-emerald-400">{player.fitness}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Morale</div>
                  <div className="font-mono-num text-lg font-bold text-sky-400">{player.morale}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Current Form</div>
                  <div className="font-mono-num text-lg font-bold text-amber-300">{player.form.toFixed(1)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Season G / A</div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {player.stats.goals} / {player.stats.assists}
                  </div>
                </div>
              </div>

              {/* Recent Match Form Grades */}
              <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Recent Match Ratings ({player.stats.appearances} Apps · {player.stats.motmCount} MOTM)</span>
                  <span className="font-mono-num text-slate-200">
                    Avg: {player.stats.avgRating > 0 ? player.stats.avgRating.toFixed(2) : '—'}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  {player.stats.ratingsHistory.length === 0 ? (
                    <span className="text-xs text-slate-500">No competitive appearances logged yet.</span>
                  ) : (
                    player.stats.ratingsHistory.slice(-8).map((r, idx) => (
                      <div
                        key={idx}
                        className={`rounded-md border px-2 py-1 font-mono-num text-xs font-bold ${
                          r >= 8.0
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : r >= 6.8
                            ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {r.toFixed(1)}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'upgrades' && isUserPlayer && (
          <div className="mt-5 space-y-5">
            {/* XP Bar & Limit Breaker */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#0B0F17] p-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-sm font-semibold text-white">
                  Development XP: {player.xp} / {player.xpToNext}
                </div>
                <div className="text-xs text-slate-400">
                  Natural Cap: {player.potential} OVR {player.limitBroken ? '· Limit Broken (+5 Cap Unlocked)' : ''}
                </div>
                <div className="mt-2 h-2 w-64 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${Math.min(100, (player.xp / player.xpToNext) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tokens.trainingBronze <= 0}
                  onClick={() => onApplyToken(player.id, { type: 'training', tier: 'bronze' })}
                  className="rounded-lg border border-amber-700/50 bg-amber-900/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-800/40 disabled:opacity-40"
                >
                  Bronze XP ({tokens.trainingBronze})
                </button>
                <button
                  type="button"
                  disabled={tokens.trainingSilver <= 0}
                  onClick={() => onApplyToken(player.id, { type: 'training', tier: 'silver' })}
                  className="rounded-lg border border-slate-400/40 bg-slate-700/40 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700/70 disabled:opacity-40"
                >
                  Silver XP ({tokens.trainingSilver})
                </button>
                <button
                  type="button"
                  disabled={tokens.trainingGold <= 0}
                  onClick={() => onApplyToken(player.id, { type: 'training', tier: 'gold' })}
                  className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                >
                  Gold XP ({tokens.trainingGold})
                </button>
              </div>
            </div>

            {/* Attribute Boost Tokens */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {statRows
                .filter((r) => r.tokenKey && r.statKey)
                .map((r) => {
                  const count = tokens[r.tokenKey!];
                  return (
                    <div
                      key={r.label}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] p-3"
                    >
                      <div>
                        <div className="text-xs text-slate-400">{r.label}</div>
                        <div className="font-mono-num text-lg font-bold text-white">{r.value}</div>
                      </div>
                      <button
                        type="button"
                        disabled={count <= 0}
                        onClick={() => onApplyToken(player.id, { type: 'attr', key: r.tokenKey!, stat: r.statKey! })}
                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-35"
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        +2 ({count})
                      </button>
                    </div>
                  );
                })}
            </div>

            {/* Position Modifier, Trait & Limit Breaker */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ArrowLeftRight className="h-4 w-4 text-sky-400" />
                  Position Modifier
                </div>
                <p className="mt-1 text-xs text-slate-400">Add a secondary full-chemistry role.</p>
                <div className="mt-3 flex gap-2">
                  <select
                    value={selectedNewPos}
                    onChange={(e) => setSelectedNewPos(e.target.value as Position)}
                    className="flex-1 rounded-lg border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-white"
                  >
                    {ALL_POSITIONS.filter((p) => p !== player.position && p !== 'GK').map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={tokens.positionModifier <= 0 || player.position === 'GK'}
                    onClick={() => onApplyToken(player.id, { type: 'position', newPos: selectedNewPos })}
                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-35"
                  >
                    Apply ({tokens.positionModifier})
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Zap className="h-4 w-4 text-amber-400" />
                  Playstyle Trait Token
                </div>
                <p className="mt-1 text-xs text-slate-400">Equip a signature match-engine trait.</p>
                <div className="mt-3 flex gap-2">
                  <select
                    value={selectedTrait}
                    onChange={(e) => setSelectedTrait(e.target.value as PlayerTrait)}
                    className="flex-1 rounded-lg border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-white"
                  >
                    {ASSIGNABLE_TRAITS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={tokens.traitToken <= 0 || player.traits.includes(selectedTrait)}
                    onClick={() => onApplyToken(player.id, { type: 'trait', trait: selectedTrait })}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-35"
                  >
                    Equip ({tokens.traitToken})
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Award className="h-4 w-4 text-rose-400" />
                  Limit-Breaker Token
                </div>
                <p className="mt-1 text-xs text-slate-400">Break natural ceiling (+5 Potential & +2 OVR).</p>
                <button
                  type="button"
                  disabled={tokens.limitBreaker <= 0 || player.limitBroken}
                  onClick={() => onApplyToken(player.id, { type: 'limitBreak' })}
                  className="mt-3 w-full rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-35"
                >
                  {player.limitBroken ? 'Already Limit Broken' : `Break Limit (${tokens.limitBreaker})`}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'compare' && (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4">
              <Shield className="h-4 w-4 text-sky-400" />
              <span className="text-sm text-slate-300">Compare {player.name} against:</span>
              <select
                value={compareId}
                onChange={(e) => {
                  soundEngine.click();
                  setCompareId(e.target.value);
                }}
                className="flex-1 rounded-lg border border-white/10 bg-[#121824] px-3 py-2 text-sm text-white"
              >
                <option value="">Select a player...</option>
                {comparablePlayers.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.name} ({cp.position} · {cp.ovr} OVR · {state.clubs[cp.clubId]?.shortName})
                  </option>
                ))}
              </select>
            </div>

            {comparePlayer ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0B0F17] p-4 md:col-span-5">
                  <svg width="240" height="230" viewBox="0 0 220 220">
                    {[0.33, 0.66, 1].map((scale) => {
                      const pts = Array.from({ length: 6 })
                        .map((_, i) => {
                          const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                          const r = 74 * scale;
                          return `${110 + Math.cos(angle) * r},${110 + Math.sin(angle) * r}`;
                        })
                        .join(' ');
                      return <polygon key={scale} points={pts} fill="none" stroke="rgba(148,163,184,0.2)" />;
                    })}
                    {Array.from({ length: 6 }).map((_, i) => {
                      const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                      return (
                        <text
                          key={i}
                          x={110 + Math.cos(angle) * 90}
                          y={110 + Math.sin(angle) * 90 + 4}
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="11"
                          fontWeight="700"
                        >
                          {radarLabels[i]}
                        </text>
                      );
                    })}
                    <polygon
                      points={getRadarPoints(player, 74, 110, 110)}
                      fill="rgba(16, 185, 129, 0.28)"
                      stroke="#10B981"
                      strokeWidth="2.5"
                    />
                    <polygon
                      points={getRadarPoints(comparePlayer, 74, 110, 110)}
                      fill="rgba(56, 189, 248, 0.22)"
                      stroke="#38BDF8"
                      strokeWidth="2.5"
                    />
                  </svg>
                  <div className="mt-2 flex items-center gap-4 text-xs">
                    <span className="text-emerald-400">■ {player.name}</span>
                    <span className="text-sky-400">■ {comparePlayer.name}</span>
                  </div>
                </div>

                <div className="space-y-2.5 md:col-span-7">
                  {statRows.map((row) => {
                    const diff = row.value - (row.compareVal ?? 0);
                    return (
                      <div key={row.label} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-2.5">
                        <span className="text-sm text-slate-300">{row.label}</span>
                        <div className="flex items-center gap-4 font-mono-num text-sm">
                          <span className="font-bold text-emerald-400">{row.value}</span>
                          <span className={`text-xs ${diff > 0 ? 'text-emerald-300' : diff < 0 ? 'text-rose-300' : 'text-slate-400'}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                          <span className="font-bold text-sky-400">{row.compareVal}</span>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-2.5">
                    <span className="text-sm text-slate-300">Overall / Age</span>
                    <div className="flex items-center gap-4 font-mono-num text-sm">
                      <span className="font-bold text-emerald-400">{player.ovr} ({player.age}y)</span>
                      <span className="text-xs text-slate-500">vs</span>
                      <span className="font-bold text-sky-400">{comparePlayer.ovr} ({comparePlayer.age}y)</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
                Choose any player from the global database above to overlay radar charts and compare attribute gaps.
              </div>
            )}
          </div>
        )}

        {activeTab === 'contract' && isUserPlayer && onRenewContract && (
          <div className="mt-5 space-y-4 rounded-xl border border-white/10 bg-[#0B0F17] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FileSignature className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Contract Renewal Talks</h3>
                  <p className="text-xs text-slate-400">
                    Current Deal: {player.contractYears} yr(s) · {formatCurrency(player.weeklyWage)}/wk · Morale {player.morale}%
                  </p>
                </div>
              </div>
              <div className="text-right text-xs">
                <span className="text-slate-400">Expected Wage:</span>{' '}
                <span className="font-mono-num font-bold text-amber-300">
                  {formatCurrency(Math.round(player.weeklyWage * (player.ovr >= 82 ? 1.15 : 1.05)))}/wk
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-300">Contract Extension: {renewYears} Years</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={renewYears}
                  onChange={(e) => setRenewYears(Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">
                  Offered Weekly Wage: <span className="font-mono-num font-bold text-emerald-400">€{renewWageK}K/wk</span>
                </label>
                <input
                  type="range"
                  min={Math.max(2, Math.round((player.weeklyWage * 0.7) / 1000))}
                  max={Math.max(25, Math.round((player.weeklyWage * 2.2) / 1000))}
                  value={renewWageK}
                  onChange={(e) => setRenewWageK(Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>
            </div>

            {renewFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  renewFeedback.ok
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                {renewFeedback.msg}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const res = onRenewContract(player.id, renewYears, renewWageK * 1000);
                setRenewFeedback({ ok: res.success, msg: res.message });
              }}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
            >
              Submit Contract Extension Proposal
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
