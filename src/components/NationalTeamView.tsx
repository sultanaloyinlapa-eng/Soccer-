import React, { useMemo, useState } from 'react';
import { Award, Flag, Globe, Play, Shield, Trophy } from 'lucide-react';
import { CareerState, NationalTeamMatch, NationalTeamState, Player } from '../types/game';
import { soundEngine } from '../utils/audio';

interface NationalTeamViewProps {
  state: CareerState;
  onUpdateNationalTeam: (
    next: NationalTeamState,
    reward?: { coins: number; trophyName?: string; headline: string }
  ) => void;
}

const TOP_NATIONS = [
  { country: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', ovr: 84 },
  { country: 'Spain', flag: '🇪🇸', ovr: 85 },
  { country: 'France', flag: '🇫🇷', ovr: 86 },
  { country: 'Brazil', flag: '🇧🇷', ovr: 84 },
  { country: 'Argentina', flag: '🇦🇷', ovr: 85 },
  { country: 'Germany', flag: '🇩🇪', ovr: 83 },
  { country: 'Portugal', flag: '🇵🇹', ovr: 84 },
  { country: 'Netherlands', flag: '🇳🇱', ovr: 82 },
  { country: 'Italy', flag: '🇮🇹', ovr: 82 },
  { country: 'Nigeria', flag: '🇳🇬', ovr: 80 },
];

function buildBracket(selectedCountry: string): NationalTeamMatch[] {
  const pool = TOP_NATIONS.filter((n) => n.country !== selectedCountry)
    .sort(() => Math.random() - 0.5);
  return [
    { round: 'R16', opponent: pool[0].country, opponentFlag: pool[0].flag, opponentOvr: 78 + Math.floor(Math.random() * 5), played: false },
    { round: 'QF', opponent: pool[1].country, opponentFlag: pool[1].flag, opponentOvr: 80 + Math.floor(Math.random() * 5), played: false },
    { round: 'SF', opponent: pool[2].country, opponentFlag: pool[2].flag, opponentOvr: 82 + Math.floor(Math.random() * 5), played: false },
    { round: 'Final', opponent: pool[3].country, opponentFlag: pool[3].flag, opponentOvr: 83 + Math.floor(Math.random() * 5), played: false },
  ];
}

export const NationalTeamView: React.FC<NationalTeamViewProps> = ({
  state,
  onUpdateNationalTeam,
}) => {
  const nt = state.nationalTeam;
  const [matchReport, setMatchReport] = useState<string | null>(null);

  const callUps = useMemo<Player[]>(() => {
    const target = nt?.country?.toLowerCase();
    const all = Object.values(state.players).filter((p) => !p.isYouthAcademy);
    if (!target) return [];
    const sameNation = all.filter((p) => p.nationality.toLowerCase().includes(target) || target.includes(p.nationality.toLowerCase()));
    const fallback = all.filter((p) => p.clubId === state.userClubId);
    const merged = sameNation.length >= 8 ? sameNation : [...sameNation, ...fallback];
    const unique = Array.from(new Map(merged.map((p) => [p.id, p])).values());
    return unique.sort((a, b) => b.ovr - a.ovr).slice(0, 11);
  }, [nt?.country, state.players, state.userClubId]);

  const squadOvr = useMemo(() => {
    if (!callUps.length) return 79;
    return Math.round(callUps.reduce((s, p) => s + p.ovr, 0) / callUps.length);
  }, [callUps]);

  const acceptJob = (country: string, flag: string) => {
    soundEngine.click();
    const next: NationalTeamState = {
      country,
      flag,
      tournamentYear: 2026 + Math.floor((state.season - 1) / 1),
      round: 'R16',
      bracket: buildBracket(country),
      worldCupsWon: nt?.worldCupsWon || 0,
    };
    setMatchReport(`Appointed manager of ${flag} ${country}. World Cup Knockout Bracket is live!`);
    onUpdateNationalTeam(next);
  };

  const restartWorldCup = () => {
    if (!nt) return;
    soundEngine.click();
    onUpdateNationalTeam({
      ...nt,
      tournamentYear: nt.tournamentYear + 4,
      round: 'R16',
      bracket: buildBracket(nt.country),
    });
    setMatchReport(`New World Cup Cycle (${nt.tournamentYear + 4}) kicked off for ${nt.flag} ${nt.country}!`);
  };

  const playCurrentRound = () => {
    if (!nt || nt.round === 'Won' || nt.round === 'Eliminated') return;
    const idx = nt.bracket.findIndex((m) => m.round === nt.round);
    if (idx === -1) return;
    const current = nt.bracket[idx];
    const diff = squadOvr - current.opponentOvr;
    const winProb = Math.max(0.28, Math.min(0.86, 0.54 + diff * 0.045));
    const userWon = Math.random() < winProb;

    let ug = Math.floor(Math.random() * 3) + (userWon ? 1 : 0);
    let og = Math.floor(Math.random() * 2) + (userWon ? 0 : 1);
    if (userWon && ug <= og) ug = og + 1;
    if (!userWon && og <= ug) og = ug + 1;

    const updatedBracket = nt.bracket.map((m, i) =>
      i === idx ? { ...m, played: true, userGoals: ug, oppGoals: og, won: userWon } : m
    );

    const roundOrder: NationalTeamState['round'][] = ['R16', 'QF', 'SF', 'Final', 'Won'];
    const nextRound: NationalTeamState['round'] = userWon ? roundOrder[idx + 1] : 'Eliminated';
    const isChampion = nextRound === 'Won';

    const nextState: NationalTeamState = {
      ...nt,
      bracket: updatedBracket,
      round: nextRound,
      worldCupsWon: isChampion ? nt.worldCupsWon + 1 : nt.worldCupsWon,
    };

    if (isChampion) {
      soundEngine.goalCheer();
      setMatchReport(`CHAMPIONS OF THE WORLD! ${nt.flag} ${nt.country} beat ${current.opponentFlag} ${current.opponent} ${ug}-${og} in the Final! (+600 Coins)`);
      onUpdateNationalTeam(nextState, {
        coins: 600,
        trophyName: `World Cup ${nt.tournamentYear}`,
        headline: `${nt.flag} ${nt.country} lifted the World Cup trophy!`,
      });
    } else if (userWon) {
      soundEngine.coinChime();
      setMatchReport(`Victory! ${nt.flag} ${nt.country} ${ug}-${og} ${current.opponentFlag} ${current.opponent}. Advanced to ${nextRound}! (+120 Coins)`);
      onUpdateNationalTeam(nextState, {
        coins: 120,
        headline: `${nt.country} reached the World Cup ${nextRound}!`,
      });
    } else {
      soundEngine.whistle(true);
      setMatchReport(`Heartbreak! Eliminated in ${current.round} by ${current.opponentFlag} ${current.opponent} (${ug}-${og}).`);
      onUpdateNationalTeam(nextState);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-[#121824] to-[#0B0F17] p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <Globe className="h-3.5 w-3.5" />
            International Management &amp; World Cup
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">
            {nt ? `${nt.flag} ${nt.country} National Team` : 'Select a National Team'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {nt
              ? `World Cup ${nt.tournamentYear} · Round: ${nt.round} · World Cups Won: ${nt.worldCupsWon}`
              : 'Lead an international nation alongside your club career and compete in the World Cup knockout bracket.'}
          </p>
        </div>
        {nt && (
          <div className="flex items-center gap-2">
            {(nt.round === 'Won' || nt.round === 'Eliminated') ? (
              <button
                type="button"
                onClick={restartWorldCup}
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <Trophy className="h-4 w-4" />
                Enter Next World Cup
              </button>
            ) : (
              <button
                type="button"
                onClick={playCurrentRound}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-500"
              >
                <Play className="h-4 w-4" />
                Play World Cup {nt.round}
              </button>
            )}
          </div>
        )}
      </div>

      {matchReport && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-sm font-semibold text-emerald-100">
          {matchReport}
        </div>
      )}

      {!nt ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TOP_NATIONS.map((n) => (
            <button
              key={n.country}
              type="button"
              onClick={() => acceptJob(n.country, n.flag)}
              className="group rounded-2xl border border-white/10 bg-[#121824] p-4 text-left transition hover:border-emerald-400/60 hover:bg-[#161E2E]"
            >
              <div className="text-3xl">{n.flag}</div>
              <div className="mt-2 font-display text-xl font-bold text-white group-hover:text-emerald-300">
                {n.country}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                FIFA Strength: <span className="font-mono-num font-bold text-amber-300">{n.ovr} OVR</span>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                <Flag className="h-3 w-3" /> Accept Job
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Knockout Bracket */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">World Cup Knockout Path</h2>
              <span className="font-mono-num text-xs text-amber-300">Squad Rating: {squadOvr} OVR</span>
            </div>
            <div className="space-y-2.5">
              {nt.bracket.map((m) => {
                const isActive = nt.round === m.round;
                return (
                  <div
                    key={m.round}
                    className={`flex items-center justify-between rounded-xl border p-4 ${
                      m.played
                        ? m.won
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-rose-500/40 bg-rose-500/10'
                        : isActive
                        ? 'border-amber-400/60 bg-amber-500/12'
                        : 'border-white/10 bg-[#0B0F17]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono-num text-xs font-bold text-slate-200">
                        {m.round}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {nt.flag} {nt.country} vs {m.opponentFlag} {m.opponent}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Opponent Rating: {m.opponentOvr} OVR
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      {m.played ? (
                        <div className={`text-sm font-extrabold ${m.won ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {m.userGoals} - {m.oppGoals} ({m.won ? 'W' : 'L'})
                        </div>
                      ) : isActive ? (
                        <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                          NEXT
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">Locked</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onUpdateNationalTeam({ ...nt, round: 'Eliminated', country: '', flag: '', bracket: [] } as NationalTeamState)}
                className="text-[11px] font-semibold text-slate-400 hover:text-rose-300"
              >
                Step down &amp; pick another nation
              </button>
            </div>
          </div>

          {/* Called-Up Starting XI */}
          <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-5">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Shield className="h-5 w-5 text-emerald-400" />
              International Call-Ups ({callUps.length})
            </div>
            <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {callUps.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-white/5 bg-[#0B0F17] px-3 py-2 text-xs"
                >
                  <div className="truncate font-semibold text-white">
                    {p.flag} {p.name}{' '}
                    <span className="text-[10px] font-normal text-slate-400">({state.clubs[p.clubId]?.shortName})</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num">
                    <span className="text-sky-300">{p.position}</span>
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                      {p.ovr}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {nt.worldCupsWon > 0 && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/12 p-3 text-xs font-bold text-amber-200">
                <Award className="h-4 w-4 text-amber-400" />
                {nt.worldCupsWon}× World Cup Winner
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
