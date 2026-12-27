import React, { useState } from 'react';
import { Pin, Sparkles, X } from 'lucide-react';
import { SpecialCard, SpecialCardEdition } from '../types/game';
import { PlayerPortraitSvg } from './ClubVisuals';
import { soundEngine } from '../utils/audio';

const EDITION_STYLES: Record<
  SpecialCardEdition,
  { border: string; ring: string; bg: string; badgeText: string; accentBar: string; foil: string; icon: string; rimGlow: string }
> = {
  'Ace of Spades': {
    border: 'border-amber-300/80',
    ring: 'ring-1 ring-amber-400/40',
    bg: 'from-[#18140C] via-[#0B0C11] to-[#211A0E]',
    badgeText: 'text-amber-200',
    accentBar: 'from-amber-200 via-amber-500 to-amber-200',
    foil: 'ace-foil',
    icon: '♠',
    rimGlow: 'shadow-[0_14px_38px_-10px_rgba(245,158,11,0.45)]',
  },
  TOTW: {
    border: 'border-amber-300/75',
    ring: 'ring-1 ring-yellow-300/35',
    bg: 'from-[#2A200B] via-[#13100A] to-[#0D111B]',
    badgeText: 'text-amber-200',
    accentBar: 'from-yellow-200 via-amber-400 to-yellow-200',
    foil: 'holo-foil',
    icon: '★',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(251,191,36,0.4)]',
  },
  'Future Stars': {
    border: 'border-emerald-300/75',
    ring: 'ring-1 ring-emerald-400/35',
    bg: 'from-[#07261F] via-[#0A141C] to-[#0D3028]',
    badgeText: 'text-emerald-200',
    accentBar: 'from-emerald-200 via-teal-400 to-emerald-200',
    foil: 'holo-foil',
    icon: '◆',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(16,185,129,0.42)]',
  },
  'Club Legend': {
    border: 'border-yellow-100/80',
    ring: 'ring-1 ring-amber-200/45',
    bg: 'from-[#2E291D] via-[#161411] to-[#3A3122]',
    badgeText: 'text-yellow-100',
    accentBar: 'from-white via-amber-200 to-white',
    foil: 'ace-foil',
    icon: '♛',
    rimGlow: 'shadow-[0_14px_38px_-10px_rgba(254,240,138,0.4)]',
  },
  Flashback: {
    border: 'border-sky-300/75',
    ring: 'ring-1 ring-sky-400/35',
    bg: 'from-[#0D213A] via-[#0B1220] to-[#122D4E]',
    badgeText: 'text-sky-200',
    accentBar: 'from-sky-200 via-cyan-400 to-sky-200',
    foil: 'holo-foil',
    icon: '↺',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(56,189,248,0.4)]',
  },
  'Derby Hero': {
    border: 'border-rose-300/75',
    ring: 'ring-1 ring-rose-400/35',
    bg: 'from-[#2F0D18] via-[#130C14] to-[#2B101C]',
    badgeText: 'text-rose-200',
    accentBar: 'from-rose-200 via-rose-500 to-rose-200',
    foil: 'holo-foil',
    icon: '⚔',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(244,63,94,0.42)]',
  },
  'Golden Boot': {
    border: 'border-amber-300/90',
    ring: 'ring-1 ring-amber-300/50',
    bg: 'from-[#3A2706] via-[#171107] to-[#2F2107]',
    badgeText: 'text-amber-100',
    accentBar: 'from-amber-100 via-yellow-400 to-amber-100',
    foil: 'ace-foil',
    icon: '⚽',
    rimGlow: 'shadow-[0_14px_38px_-10px_rgba(245,158,11,0.5)]',
  },
  'Golden Glove': {
    border: 'border-cyan-300/80',
    ring: 'ring-1 ring-cyan-400/40',
    bg: 'from-[#082B36] via-[#0B141D] to-[#0E3645]',
    badgeText: 'text-cyan-100',
    accentBar: 'from-cyan-100 via-sky-400 to-cyan-100',
    foil: 'holo-foil',
    icon: '🧤',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(34,211,238,0.42)]',
  },
  Marquee: {
    border: 'border-indigo-300/75',
    ring: 'ring-1 ring-indigo-400/35',
    bg: 'from-[#1B193C] via-[#0D0F1C] to-[#241F4F]',
    badgeText: 'text-indigo-200',
    accentBar: 'from-indigo-200 via-violet-400 to-indigo-200',
    foil: 'holo-foil',
    icon: '✦',
    rimGlow: 'shadow-[0_12px_32px_-12px_rgba(129,140,248,0.4)]',
  },
};

interface SpecialCardProps {
  card: SpecialCard;
  compact?: boolean;
  isPinned?: boolean;
  onTogglePin?: (cardId: string) => void;
  onClick?: () => void;
}

const statTone = (v: number) =>
  v >= 90 ? 'text-amber-200' : v >= 82 ? 'text-emerald-300' : v >= 74 ? 'text-white' : 'text-slate-300';

export const SpecialCardView: React.FC<SpecialCardProps> = ({
  card,
  compact = false,
  isPinned = false,
  onTogglePin,
  onClick,
}) => {
  const theme = EDITION_STYLES[card.edition];
  const isGK = card.position === 'GK';
  const statPairs: [string, number][] = [
    [isGK ? 'DIV' : 'PAC', isGK ? card.stats.diving : card.stats.pace],
    [isGK ? 'HAN' : 'SHO', isGK ? card.stats.handling : card.stats.shooting],
    [isGK ? 'REF' : 'PAS', isGK ? card.stats.reflexes : card.stats.passing],
    ['DRI', card.stats.dribbling],
    [isGK ? 'POS' : 'DEF', isGK ? card.stats.positioning : card.stats.defending],
    ['PHY', card.stats.physicality],
  ];

  return (
    <div
      onClick={onClick}
      className={`group relative overflow-hidden rounded-[22px] border ${theme.border} ${theme.ring} ${theme.rimGlow} bg-gradient-to-br ${theme.bg} p-4 transition-transform duration-300 hover:-translate-y-1.5 ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Top chamfer metallic accent line */}
      <div className={`pointer-events-none absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r ${theme.accentBar} opacity-90`} />
      {/* Club color subtle top aura */}
      <div
        className="pointer-events-none absolute -top-10 right-0 h-32 w-32 rounded-full opacity-25"
        style={{ background: `radial-gradient(circle, ${card.clubColors[0]} 0%, transparent 72%)` }}
      />
      {/* Diagonal Holographic Foil Sweep */}
      <div className={`pointer-events-none absolute inset-0 ${theme.foil} opacity-75`} />
      {/* Corner inner bevel lines */}
      <div className="pointer-events-none absolute inset-[6px] rounded-[16px] border border-white/10" />

      {/* Top Row: Rating Rail + Portrait Pedestal + Edition Emblem */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex flex-col items-center rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5">
          <div className="font-display text-[32px] font-extrabold leading-none text-white tabular-nums tracking-tight">
            {card.displayOvr}
          </div>
          <div className={`mt-0.5 text-[10px] font-extrabold tracking-[0.14em] ${theme.badgeText}`}>
            {card.position}
          </div>
          <div className="mt-0.5 text-sm leading-none" title={card.nationality}>
            {card.flag}
          </div>
        </div>

        {/* Realistic Portrait Pedestal */}
        <div className="relative flex flex-1 justify-center pt-0.5">
          <div
            className="relative overflow-hidden rounded-2xl border border-white/25 bg-black/40 p-0.5 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.85)]"
            style={{ boxShadow: `0 8px 24px -8px ${card.clubColors[0]}AA` }}
          >
            <PlayerPortraitSvg
              avatar={card.avatar}
              kitColors={card.clubColors}
              size={compact ? 68 : 92}
            />
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/40 font-display text-base font-bold ${theme.badgeText}`}
            title={card.edition}
          >
            {theme.icon}
          </span>
          {onTogglePin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.click();
                onTogglePin(card.id);
              }}
              title={isPinned ? 'Unpin from Manager Profile' : 'Pin to Manager Profile (max 3)'}
              className={`rounded-lg border p-1.5 transition-colors ${
                isPinned
                  ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                  : 'border-white/10 bg-black/35 text-slate-400 hover:text-white'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Nameplate Ribbon */}
      <div className="relative z-10 mt-3 text-center">
        <div className="truncate font-display text-[21px] font-extrabold uppercase leading-tight tracking-wide text-white drop-shadow">
          {card.playerName}
        </div>
        <div className="mt-1 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em]">
          <span className={theme.badgeText}>{card.edition}</span>
          <span className="text-slate-600">•</span>
          <span className="font-mono-num text-emerald-300">+{card.ovrBoost} BOOST</span>
        </div>
      </div>

      {/* Metallic Divider */}
      <div className={`relative z-10 my-2.5 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent`} />

      {/* Crisp Stat Grid */}
      {!compact && (
        <div className="relative z-10 grid grid-cols-3 gap-1.5 text-xs tabular-nums">
          {statPairs.map(([label, val]) => (
            <div
              key={label}
              className="flex items-center justify-between rounded-lg border border-white/10 bg-black/35 px-2 py-1"
            >
              <span className="text-[10px] font-bold tracking-wider text-slate-400">{label}</span>
              <span className={`font-mono-num font-extrabold ${statTone(val)}`}>{val}</span>
            </div>
          ))}
        </div>
      )}

      {/* Footer Club & Trait Bar */}
      <div className="relative z-10 mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[10px] font-semibold text-slate-300">
        <span className="truncate uppercase tracking-wider">{card.trait}</span>
        <span className="shrink-0 truncate text-slate-400">{card.clubName}</span>
      </div>
    </div>
  );
};

interface PackModalProps {
  packName: string;
  cards: SpecialCard[];
  bonusTokensText?: string;
  onClose: () => void;
}

export const PackOpeningModal: React.FC<PackModalProps> = ({
  packName,
  cards,
  bonusTokensText,
  onClose,
}) => {
  const [revealed, setRevealed] = useState(false);

  const handleReveal = () => {
    const hasLegend = cards.some((c) => c.rarity === 'Legendary' || c.edition === 'Ace of Spades');
    soundEngine.packReveal(hasLegend);
    setRevealed(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-3xl rounded-2xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close pack reveal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Special Card Pack Opening
          </p>
          <h3 className="mt-1 font-display text-3xl font-bold text-white">{packName}</h3>
        </div>

        {!revealed ? (
          <div className="my-10 flex flex-col items-center">
            <div
              onClick={handleReveal}
              className="group relative flex h-64 w-48 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-amber-400/60 bg-gradient-to-b from-slate-800 via-slate-900 to-black shadow-2xl transition-transform duration-200 hover:scale-105"
            >
              <div className="ace-foil absolute inset-0" />
              <Sparkles className="relative z-10 h-12 w-12 text-amber-400" />
              <span className="relative z-10 mt-4 font-display text-2xl font-bold tracking-wider text-white">
                OPEN PACK
              </span>
              <span className="relative z-10 mt-1 text-xs text-slate-300">Click to reveal</span>
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <div className={`grid gap-4 ${cards.length === 1 ? 'mx-auto max-w-xs grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
              {cards.map((card) => (
                <SpecialCardView key={card.id} card={card} />
              ))}
            </div>
            {bonusTokensText && (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center text-sm text-emerald-200">
                Bonus Pack Loot: {bonusTokensText}
              </div>
            )}
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Add to Card Album
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
