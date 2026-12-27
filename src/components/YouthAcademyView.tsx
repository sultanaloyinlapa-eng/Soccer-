import React from 'react';
import { CheckCircle2, Compass, Dumbbell, GraduationCap, Sparkles, UserPlus } from 'lucide-react';
import { CareerState, TrainingFocus } from '../types/game';
import { PlayerPortraitSvg } from './ClubVisuals';
import { formatCurrency, getGradeStyle, getPlayerLetterGrade } from '../utils/grading';

export const SCOUTING_REGIONS = [
  { id: 'south_america', name: 'South America', flag: '🇧🇷', specialty: 'Technical Wingers & CAMs', cost: 450_000 },
  { id: 'west_africa', name: 'West Africa', flag: '🇳🇬', specialty: 'Explosive Pace & Strikers', cost: 350_000 },
  { id: 'iberia', name: 'Iberia & Mediterranean', flag: '🇪🇸', specialty: 'Tiki-Taka Midfielders', cost: 420_000 },
  { id: 'central_europe', name: 'Central Europe', flag: '🇩🇪', specialty: 'Ball-Playing Defenders & GKs', cost: 400_000 },
  { id: 'east_asia', name: 'East Asia', flag: '🇯🇵', specialty: 'Agile Pressing & Engines', cost: 360_000 },
] as const;

interface YouthAcademyViewProps {
  state: CareerState;
  onSetTrainingFocus: (focus: TrainingFocus) => void;
  onPromoteYouth: (playerId: string) => void;
  onInspectPlayer: (playerId: string) => void;
  onClaimChallenge: (challengeId: string) => void;
  onRunScoutingMission?: (regionId: string, cost: number) => void;
}

const TRAINING_OPTIONS: { id: TrainingFocus; label: string; desc: string }[] = [
  { id: 'Balanced', label: 'Balanced', desc: 'Steady technical development and moderate stamina recovery.' },
  { id: 'Attacking', label: 'Attacking Drills', desc: 'Boosts Shooting & Dribbling growth for U-23 attackers.' },
  { id: 'Defending', label: 'Defensive Shape', desc: 'Boosts Defending & Positioning growth for defenders.' },
  { id: 'Tactical', label: 'Tactical Cohesion', desc: 'Boosts Passing & Vision across midfield units.' },
  { id: 'Fitness', label: 'Recovery & Conditioning', desc: 'Maximizes weekly squad fitness recovery (+24% base).' },
];

export const YouthAcademyView: React.FC<YouthAcademyViewProps> = ({
  state,
  onSetTrainingFocus,
  onPromoteYouth,
  onInspectPlayer,
  onClaimChallenge,
  onRunScoutingMission,
}) => {
  const club = state.clubs[state.userClubId];
  const youthPlayers = Object.values(state.players)
    .filter((p) => p.clubId === club.id && p.isYouthAcademy)
    .sort((a, b) => b.potential - a.potential);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Youth Academy & Training</h1>
          <p className="text-sm text-slate-400">
            Academy Level {club.stadium.upgrades.youthAcademy}/5 · Training Complex Level {club.stadium.upgrades.trainingGrounds}/5
          </p>
        </div>
      </div>

      {/* Weekly Training Focus */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Dumbbell className="h-5 w-5 text-emerald-400" />
          Weekly Senior & Youth Training Focus
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TRAINING_OPTIONS.map((opt) => {
            const active = state.trainingFocus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetTrainingFocus(opt.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/15 text-white'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <p className="mt-1 text-[11px] text-slate-400">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* World Youth Scouting Missions */}
      {onRunScoutingMission && (
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Compass className="h-5 w-5 text-sky-400" />
              Global Youth Scouting Network
            </div>
            <span className="font-mono-num text-xs text-emerald-400">
              Club Cash: {formatCurrency(club.cash)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Dispatch regional scouts to uncover 2 fresh wonderkid prospects tailored to your academy level.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {SCOUTING_REGIONS.map((reg) => {
              const canAfford = club.cash >= reg.cost;
              return (
                <div key={reg.id} className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B0F17] p-3.5">
                  <div>
                    <div className="text-sm font-bold text-white">
                      {reg.flag} {reg.name}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{reg.specialty}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onRunScoutingMission(reg.id, reg.cost)}
                    className="mt-3 w-full rounded-lg bg-sky-600 py-1.5 text-xs font-bold text-white hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    Scout · {formatCurrency(reg.cost)}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Challenges */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Sparkles className="h-5 w-5 text-amber-400" />
          Seasonal Manager Challenges
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {state.challenges.map((ch) => {
            const ready = ch.progress >= ch.target && !ch.claimed;
            return (
              <div key={ch.id} className="rounded-xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{ch.title}</span>
                  <span className="font-mono-num text-xs text-amber-300">+{ch.rewardCoins} Coins</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{ch.description}</p>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-mono-num text-slate-300">
                    {ch.progress} / {ch.target}
                  </span>
                  {ch.claimed ? (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => onClaimChallenge(ch.id)}
                      className="rounded-lg bg-amber-500 px-3 py-1 font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      Claim Reward
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Youth Prospects */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <GraduationCap className="h-5 w-5 text-sky-400" />
          Academy Graduates & Wonderkids ({youthPlayers.length})
        </div>
        {youthPlayers.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            All current youth graduates have been promoted. New prospects arrive every season or via Extra Youth Intake in the Coin Shop.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {youthPlayers.map((p) => {
              const grade = getPlayerLetterGrade(p);
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B0F17] p-4"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <PlayerPortraitSvg
                        avatar={p.avatar}
                        kitColors={[club.kits.home.primary, club.kits.home.secondary]}
                        size={52}
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p.id)}
                          className="truncate text-left text-sm font-bold text-white hover:text-emerald-300"
                        >
                          {p.name}
                        </button>
                        <div className="text-xs text-slate-400">
                          {p.flag} {p.position} · Age {p.age}
                        </div>
                        <span className={`mt-1 inline-block rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${getGradeStyle(grade)}`}>
                          {p.growthTier} · {grade}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-[#121824] p-2.5 text-xs">
                      <div>
                        <span className="text-slate-400">Current OVR</span>
                        <div className="font-mono-num text-base font-bold text-white">{p.ovr}</div>
                      </div>
                      <div>
                        <span className="text-slate-400">Potential</span>
                        <div className="font-mono-num text-base font-bold text-emerald-400">{p.potential}</div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPromoteYouth(p.id)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Promote to Senior Squad
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
