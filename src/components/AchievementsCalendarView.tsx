import React, { useState } from 'react';
import { Award, Calendar, CheckCircle2, Coins, HardDrive, Trash2 } from 'lucide-react';
import { CareerState } from '../types/game';

interface AchievementsViewProps {
  state: CareerState;
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({ state }) => {
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const categories = ['ALL', 'Trophies', 'Manager Career', 'Tactics & Matches', 'Transfers & Economy', 'Youth Development'];

  const filtered = state.achievements.filter((a) => catFilter === 'ALL' || a.category === catFilter);
  const unlockedCount = state.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Achievements & Milestones Hub</h1>
          <p className="text-sm text-slate-400">
            Unlocked {unlockedCount} of {state.achievements.length} Career Milestones · Earn Manager Coins on unlock
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#121824] p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                catFilter === cat ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ach) => {
          const pct = Math.min(100, Math.round((ach.progress / ach.target) * 100));
          const tierColor =
            ach.tier === 'Legend'
              ? 'text-amber-300 border-amber-400/50 bg-amber-500/15'
              : ach.tier === 'Gold'
              ? 'text-yellow-300 border-yellow-500/40 bg-yellow-500/10'
              : ach.tier === 'Silver'
              ? 'text-slate-200 border-slate-400/40 bg-slate-500/10'
              : 'text-amber-500 border-amber-700/40 bg-amber-900/15';

          return (
            <div
              key={ach.id}
              className={`rounded-2xl border p-4 ${
                ach.unlocked ? 'border-emerald-500/45 bg-[#121824]' : 'border-white/10 bg-[#121824]/75'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className={`h-5 w-5 ${ach.unlocked ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <h3 className="font-semibold text-white">{ach.title}</h3>
                </div>
                <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${tierColor}`}>
                  {ach.tier}
                </span>
              </div>

              <p className="mt-2 text-xs text-slate-400">{ach.description}</p>

              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{ach.category}</span>
                  <span className="font-mono-num">{ach.progress} / {ach.target}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${ach.unlocked ? 'bg-emerald-400' : 'bg-sky-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2.5 text-xs">
                <span className="flex items-center gap-1 font-mono-num text-amber-300">
                  <Coins className="h-3.5 w-3.5" /> +{ach.coinReward} Coins
                </span>
                {ach.unlocked ? (
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {ach.unlockedDate}
                  </span>
                ) : (
                  <span className="text-slate-500">In Progress</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface CalendarViewProps {
  state: CareerState;
  onManualSaveSlot: (slotKey: string) => void;
  onLoadSlot: (slotKey: string) => void;
  onResetCareer: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  onManualSaveSlot,
  onLoadSlot,
  onResetCareer,
}) => {
  const userClub = state.clubs[state.userClubId];
  const allUserFixtures = [
    ...state.fixtures,
    ...state.cupFixtures,
    ...state.continentalFixtures,
  ]
    .filter((f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    .sort((a, b) => a.matchday - b.matchday);

  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Season Calendar & Career Saves</h1>
          <p className="text-sm text-slate-400">
            Season {state.season} · Matchday {state.matchday} of 38 · Auto-save enabled to localStorage
          </p>
        </div>

        <button
          type="button"
          onClick={onResetCareer}
          className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Return to Title / New Career
        </button>
      </div>

      {/* Save / Load Slots */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <HardDrive className="h-5 w-5 text-emerald-400" />
            Manual Save & Load Slots
          </div>
          {saveMessage && <span className="text-xs font-semibold text-emerald-400">{saveMessage}</span>}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {['pitchline_slot_1', 'pitchline_slot_2', 'pitchline_slot_3'].map((slot, idx) => {
            const raw = typeof window !== 'undefined' ? localStorage.getItem(slot) : null;
            let meta = 'Empty Slot';
            if (raw) {
              try {
                const parsed = JSON.parse(raw) as CareerState;
                meta = `${parsed.clubs[parsed.userClubId]?.name} · S${parsed.season} MD${parsed.matchday}`;
              } catch {
                meta = 'Saved Career';
              }
            }
            return (
              <div key={slot} className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="text-sm font-bold text-white">Save Slot {idx + 1}</div>
                <div className="mt-1 text-xs text-slate-400">{meta}</div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onManualSaveSlot(slot);
                      setSaveMessage(`Saved to Slot ${idx + 1}`);
                    }}
                    className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    disabled={!raw}
                    onClick={() => {
                      onLoadSlot(slot);
                      setSaveMessage(`Loaded Slot ${idx + 1}`);
                    }}
                    className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                  >
                    Load
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Season Fixture Schedule */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Calendar className="h-5 w-5 text-sky-400" />
          Club Fixture Schedule ({allUserFixtures.length} Matches)
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {allUserFixtures.map((f) => {
            const h = state.clubs[f.homeClubId];
            const a = state.clubs[f.awayClubId];
            const isCurrent = f.matchday === state.matchday;
            return (
              <div
                key={f.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                  isCurrent
                    ? 'border-emerald-400/60 bg-emerald-500/15'
                    : 'border-white/10 bg-[#0B0F17]'
                }`}
              >
                <div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    MD {f.matchday} · {f.roundLabel}
                  </div>
                  <div className="mt-0.5 font-semibold text-white">
                    {h?.shortName} vs {a?.shortName}
                  </div>
                </div>
                <div className="font-mono-num text-sm font-bold text-white">
                  {f.played ? `${f.homeGoals} - ${f.awayGoals}` : isCurrent ? 'NEXT' : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
