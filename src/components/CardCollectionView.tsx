import React, { useMemo, useState } from 'react';
import { Coins, PackageOpen, Sparkles } from 'lucide-react';
import {
  CareerState,
  CardRarity,
  PackInventory,
  SpecialCard,
  SpecialCardEdition,
} from '../types/game';
import { PackOpeningModal, SpecialCardView } from './SpecialCard';
import { soundEngine } from '../utils/audio';

interface CardCollectionViewProps {
  state: CareerState;
  onTogglePinCard: (cardId: string) => void;
  onOpenPack: (packType: keyof PackInventory, coinCost?: number) => SpecialCard[];
}

const EDITIONS: ('ALL' | SpecialCardEdition)[] = [
  'ALL',
  'Ace of Spades',
  'TOTW',
  'Future Stars',
  'Club Legend',
  'Flashback',
  'Derby Hero',
  'Golden Boot',
  'Golden Glove',
  'Marquee',
];

const RARITIES: ('ALL' | CardRarity)[] = ['ALL', 'Bronze', 'Silver', 'Gold', 'Elite', 'Legendary'];

export const CardCollectionView: React.FC<CardCollectionViewProps> = ({
  state,
  onTogglePinCard,
  onOpenPack,
}) => {
  const [editionFilter, setEditionFilter] = useState<'ALL' | SpecialCardEdition>('ALL');
  const [rarityFilter, setRarityFilter] = useState<'ALL' | CardRarity>('ALL');
  const [revealedPack, setRevealedPack] = useState<{ name: string; cards: SpecialCard[] } | null>(null);

  const filteredCards = useMemo(() => {
    return state.specialCards.filter((c) => {
      if (editionFilter !== 'ALL' && c.edition !== editionFilter) return false;
      if (rarityFilter !== 'ALL' && c.rarity !== rarityFilter) return false;
      return true;
    });
  }, [state.specialCards, editionFilter, rarityFilter]);

  const completionPct = Math.min(100, Math.round((state.specialCards.length / 24) * 100));

  const handleOpen = (packType: keyof PackInventory, label: string, coinCost?: number) => {
    const cards = onOpenPack(packType, coinCost);
    if (cards.length > 0) {
      soundEngine.click();
      setRevealedPack({ name: label, cards });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Special Player Cards & Packs
          </h1>
          <p className="text-sm text-slate-400">
            Collect holographic editions · Pin up to 3 cards to your Manager Profile · Album Completion:{' '}
            <span className="font-mono-num font-bold text-amber-300">{completionPct}% ({state.specialCards.length}/24)</span>
          </p>
        </div>

        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-right">
          <div className="text-[11px] text-amber-300">Manager Coins</div>
          <div className="font-mono-num text-lg font-bold text-amber-300">{state.manager.coins}</div>
        </div>
      </div>

      {/* Pack Inventory & Pack Store */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { key: 'bronze' as const, label: 'Bronze Pack', owned: state.manager.packs.bronze, cost: 100, border: 'border-amber-700/50', desc: '1 Special Card + Training Token' },
          { key: 'silver' as const, label: 'Silver Pack', owned: state.manager.packs.silver, cost: 200, border: 'border-slate-400/40', desc: '2 Special Cards (TOTW / Future Star)' },
          { key: 'gold' as const, label: 'Gold Elite Pack', owned: state.manager.packs.gold, cost: 350, border: 'border-amber-400/60', desc: '3 Special Cards · High Elite Odds' },
          { key: 'aceGuarantee' as const, label: '♠️ Ace Guarantee Pack', owned: state.manager.packs.aceGuarantee, cost: 600, border: 'border-amber-300', desc: 'Guaranteed Ace of Spades / Legend' },
        ].map((pk) => (
          <div key={pk.key} className={`flex flex-col justify-between rounded-2xl border ${pk.border} bg-[#121824] p-4`}>
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-white">{pk.label}</span>
                <span className="font-mono-num text-xs text-emerald-400">Owned: {pk.owned}</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{pk.desc}</p>
            </div>
            <div className="mt-4 flex gap-2">
              {pk.owned > 0 ? (
                <button
                  type="button"
                  onClick={() => handleOpen(pk.key, pk.label)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <PackageOpen className="h-3.5 w-3.5" />
                  Open Owned ({pk.owned})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={state.manager.coins < pk.cost}
                  onClick={() => handleOpen(pk.key, pk.label, pk.cost)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Coins className="h-3.5 w-3.5" />
                  Buy & Open ({pk.cost})
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#121824] p-3.5">
        <Sparkles className="h-4 w-4 text-amber-400" />
        <select
          value={editionFilter}
          onChange={(e) => setEditionFilter(e.target.value as 'ALL' | SpecialCardEdition)}
          className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white"
        >
          {EDITIONS.map((ed) => (
            <option key={ed} value={ed}>
              Edition: {ed}
            </option>
          ))}
        </select>
        <select
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value as 'ALL' | CardRarity)}
          className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white"
        >
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              Rarity: {r}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-slate-400">
          Pinned on Profile: {state.manager.pinnedCardIds.length} / 3
        </span>
      </div>

      {/* Card Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {filteredCards.map((card) => (
          <SpecialCardView
            key={card.id}
            card={card}
            isPinned={state.manager.pinnedCardIds.includes(card.id)}
            onTogglePin={onTogglePinCard}
          />
        ))}
      </div>

      {revealedPack && (
        <PackOpeningModal
          packName={revealedPack.name}
          cards={revealedPack.cards}
          bonusTokensText="Includes +1 Training XP Token & Scouting Insight!"
          onClose={() => setRevealedPack(null)}
        />
      )}
    </div>
  );
};
