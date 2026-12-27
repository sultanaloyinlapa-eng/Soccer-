import React, { useMemo } from 'react';
import { Award, Coins, Crown, Sparkles, Star, Trophy } from 'lucide-react';
import { CareerState } from '../types/game';
import { formatCurrency } from '../utils/grading';
import { PlayerPortraitSvg } from './ClubVisuals';
import { soundEngine } from '../utils/audio';

interface TrophyRoomViewProps {
  state: CareerState;
  onHostTestimonial: (playerId: string) => void;
}

export const TrophyRoomView: React.FC<TrophyRoomViewProps> = ({
  state,
  onHostTestimonial,
}) => {
  const club = state.clubs[state.userClubId];
  const trophies = state.manager.trophies || [];
  const runIds = state.testimonialsRun || [];

  const legendCandidates = useMemo(() => {
    return Object.values(state.players)
      .filter((p) => p.clubId === club.id && !p.isYouthAcademy && (p.age >= 29 || p.stats.appearances >= 12 || p.ovr >= 82))
      .sort((a, b) => b.ovr + b.age * 0.5 - (a.ovr + a.age * 0.5))
      .slice(0, 6);
  }, [state.players, club.id]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-500/12 via-[#121824] to-[#0B0F17] p-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Crown className="h-3.5 w-3.5" />
          Club Museum &amp; Legends
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">
          {club.name} Trophy Room
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Silverware cabinet, Hall of Fame history, and Club Legend testimonial nights.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3.5">
            <div className="text-[11px] text-slate-400">Major Trophies</div>
            <div className="mt-1 font-display text-3xl font-bold text-amber-300">{trophies.length}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3.5">
            <div className="text-[11px] text-slate-400">Career Wins</div>
            <div className="mt-1 font-display text-3xl font-bold text-emerald-400">{state.manager.careerWins}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3.5">
            <div className="text-[11px] text-slate-400">World Cups</div>
            <div className="mt-1 font-display text-3xl font-bold text-sky-300">
              {state.nationalTeam?.worldCupsWon || 0}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3.5">
            <div className="text-[11px] text-slate-400">Testimonials Held</div>
            <div className="mt-1 font-display text-3xl font-bold text-purple-300">{runIds.length}</div>
          </div>
        </div>
      </div>

      {/* Metallic Trophy Shelf */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Trophy className="h-5 w-5 text-amber-400" />
          Silverware Cabinet
        </div>
        {trophies.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/15 bg-[#0B0F17] p-8 text-center text-sm text-slate-400">
            No trophies lifted yet. Win the League, Domestic Cup, Continental Cup, or World Cup to fill your cabinet!
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {trophies.map((t, i) => (
              <div
                key={`${t.name}_${i}`}
                className="flex items-center gap-3 rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/15 to-[#0B0F17] p-4 shadow-lg"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-white">{t.name}</div>
                  <div className="text-xs text-slate-300">
                    {t.clubName} · Season {t.season}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Club Legend Testimonials */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <Star className="h-5 w-5 text-purple-400" />
            Club Legend Testimonial Matches
          </div>
          <span className="text-xs text-slate-400">
            Awards +250 Coins, +10 Fan Support &amp; a <span className="font-bold text-amber-300">Club Legend</span> card
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {legendCandidates.map((p) => {
            const held = runIds.includes(p.id);
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerPortraitSvg
                    avatar={p.avatar}
                    kitColors={[club.kits.home.primary, club.kits.home.secondary]}
                    size={52}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.position} · Age {p.age} · {p.ovr} OVR
                    </div>
                    <div className="text-[10px] text-amber-300">
                      {p.stats.appearances} apps · {p.stats.goals}G / {p.stats.assists}A
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={held}
                  onClick={() => {
                    soundEngine.goalCheer();
                    onHostTestimonial(p.id);
                  }}
                  className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold transition ${
                    held
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-purple-600 text-white hover:bg-purple-500'
                  }`}
                >
                  {held ? 'Honored' : (
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> Host
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Transfer Records & Hall of Fame */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <Award className="h-5 w-5 text-emerald-400" />
            Hall of Fame Seasons
          </div>
          {state.hallOfFame.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">Complete Season {state.season} to etch your first campaign into the Hall of Fame.</p>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              {state.hallOfFame.map((h) => (
                <div key={h.season} className="rounded-xl border border-white/5 bg-[#0B0F17] p-3">
                  <div className="flex justify-between font-bold text-white">
                    <span>Season {h.season}</span>
                    <span className="text-emerald-400">Finished #{h.userPosition} (Div {h.userDivision})</span>
                  </div>
                  <div className="mt-1 text-slate-400">
                    Champions: {h.div1ChampionName} · Boot: {h.goldenBootPlayer} ({h.goldenBootGoals}G)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <Coins className="h-5 w-5 text-amber-400" />
            Record Transfers
          </div>
          {state.transferRecords.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">Complete marquee signings to log them here.</p>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              {state.transferRecords.slice(0, 6).map((tr) => (
                <div key={tr.id} className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0B0F17] p-3">
                  <div>
                    <div className="font-bold text-white">{tr.playerName}</div>
                    <div className="text-[11px] text-slate-400">
                      S{tr.season} · {tr.fromClub} → {tr.toClub}
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-amber-300">{formatCurrency(tr.fee)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
