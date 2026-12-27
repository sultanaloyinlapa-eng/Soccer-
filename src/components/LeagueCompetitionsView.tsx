import React, { useMemo, useState } from 'react';
import { Award, Crown, Shield, Trophy } from 'lucide-react';
import { CareerState } from '../types/game';
import { sortLeagueTable } from '../engine/matchSim';
import { ClubCrestSvg } from './ClubVisuals';
import { formatCurrency } from '../utils/grading';

interface LeagueCompetitionsViewProps {
  state: CareerState;
  onInspectPlayer: (playerId: string) => void;
}

export const LeagueCompetitionsView: React.FC<LeagueCompetitionsViewProps> = ({
  state,
  onInspectPlayer,
}) => {
  const userClub = state.clubs[state.userClubId];
  const [subTab, setSubTab] = useState<'div1' | 'div2' | 'cups' | 'leaders' | 'hof'>(
    userClub.division === 2 ? 'div2' : 'div1'
  );

  const div1Table = useMemo(
    () => sortLeagueTable(Object.values(state.clubs).filter((c) => c.division === 1)),
    [state.clubs]
  );
  const div2Table = useMemo(
    () => sortLeagueTable(Object.values(state.clubs).filter((c) => c.division === 2)),
    [state.clubs]
  );

  const allSeniorPlayers = useMemo(
    () => Object.values(state.players).filter((p) => !p.isYouthAcademy),
    [state.players]
  );

  const topScorers = useMemo(
    () => [...allSeniorPlayers].sort((a, b) => b.stats.goals - a.stats.goals || b.ovr - a.ovr).slice(0, 12),
    [allSeniorPlayers]
  );
  const topAssists = useMemo(
    () => [...allSeniorPlayers].sort((a, b) => b.stats.assists - a.stats.assists || b.ovr - a.ovr).slice(0, 12),
    [allSeniorPlayers]
  );
  const topCleanSheets = useMemo(
    () =>
      allSeniorPlayers
        .filter((p) => p.position === 'GK')
        .sort((a, b) => b.stats.cleanSheets - a.stats.cleanSheets || b.ovr - a.ovr)
        .slice(0, 10),
    [allSeniorPlayers]
  );

  const renderTable = (table: typeof div1Table, isDiv1: boolean) => (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121824]">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-white/10 bg-[#0B0F17] text-slate-400">
          <tr>
            <th className="px-4 py-3">Pos</th>
            <th className="px-3 py-3">Club</th>
            <th className="px-3 py-3">MP</th>
            <th className="px-3 py-3">W</th>
            <th className="px-3 py-3">D</th>
            <th className="px-3 py-3">L</th>
            <th className="px-3 py-3">GF</th>
            <th className="px-3 py-3">GA</th>
            <th className="px-3 py-3">GD</th>
            <th className="px-3 py-3">Pts</th>
            <th className="px-4 py-3">Last 5</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {table.map((c, idx) => {
            const pos = idx + 1;
            const gd = c.tableStats.gf - c.tableStats.ga;
            const isUser = c.id === userClub.id;
            const zoneLabel = isDiv1
              ? pos === 1
                ? 'Title'
                : pos <= 4
                ? 'Cont. Cup'
                : pos >= 18
                ? 'Relegation'
                : ''
              : pos <= 3
              ? 'Promotion'
              : '';

            return (
              <tr
                key={c.id}
                className={isUser ? 'bg-emerald-500/12 font-semibold' : 'hover:bg-white/[0.02]'}
              >
                <td className="px-4 py-2.5 font-mono-num">
                  <span
                    className={
                      pos === 1
                        ? 'text-amber-300 font-bold'
                        : pos <= 4
                        ? 'text-emerald-400 font-bold'
                        : (isDiv1 && pos >= 18)
                        ? 'text-rose-400 font-bold'
                        : 'text-slate-300'
                    }
                  >
                    {pos}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <ClubCrestSvg crest={c.crest} size={24} />
                    <span className="text-white">{c.name}</span>
                    {zoneLabel && (
                      <span className="text-[10px] text-slate-400">· {zoneLabel}</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.played}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.won}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.drawn}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.lost}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.gf}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-300">{c.tableStats.ga}</td>
                <td className="px-3 py-2.5 font-mono-num text-slate-200">{gd > 0 ? `+${gd}` : gd}</td>
                <td className="px-3 py-2.5 font-mono-num text-sm font-bold text-white">{c.tableStats.points}</td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    {c.tableStats.form.length === 0 ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      c.tableStats.form.map((res, rIdx) => (
                        <span
                          key={rIdx}
                          className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono-num text-[10px] font-bold ${
                            res === 'W'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : res === 'D'
                              ? 'bg-slate-600/30 text-slate-200'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {res}
                        </span>
                      ))
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Leagues, Divisions & Tournaments
          </h1>
          <p className="text-sm text-slate-400">
            Season {state.season} · Matchday {state.matchday}/38 · Promotion/Relegation & Continental Knockout
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl bg-[#121824] p-1 border border-white/10">
          {[
            { id: 'div1', label: 'Division 1' },
            { id: 'div2', label: 'Division 2' },
            { id: 'cups', label: 'Cups & Continental' },
            { id: 'leaders', label: 'Player Stats' },
            { id: 'hof', label: 'Hall of Fame' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                subTab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'div1' && renderTable(div1Table, true)}
      {subTab === 'div2' && renderTable(div2Table, false)}

      {subTab === 'cups' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Domestic Cup */}
          <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
            <div className="flex items-center gap-2 text-lg font-bold text-white font-display">
              <Trophy className="h-5 w-5 text-amber-400" />
              Domestic Knockout Cup
            </div>
            <div className="mt-3 max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {state.cupFixtures.map((f) => {
                const h = state.clubs[f.homeClubId];
                const a = state.clubs[f.awayClubId];
                const isUser = h?.id === userClub.id || a?.id === userClub.id;
                return (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                      isUser ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/5 bg-[#0B0F17]'
                    }`}
                  >
                    <span className="text-slate-400">{f.roundLabel} (MD{f.matchday})</span>
                    <span className="font-semibold text-white">
                      {h?.shortName} {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'vs'} {a?.shortName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Continental Champions Cup */}
          <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
            <div className="flex items-center gap-2 text-lg font-bold text-white font-display">
              <Crown className="h-5 w-5 text-sky-400" />
              Continental Champions Tournament
            </div>
            <div className="mt-3 max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {state.continentalFixtures.map((f) => {
                const h = state.clubs[f.homeClubId];
                const a = state.clubs[f.awayClubId];
                const isUser = h?.id === userClub.id || a?.id === userClub.id;
                return (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                      isUser ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/5 bg-[#0B0F17]'
                    }`}
                  >
                    <span className="text-slate-400">{f.roundLabel} (MD{f.matchday})</span>
                    <span className="font-semibold text-white">
                      {h?.name} {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'vs'} {a?.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'leaders' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {[
            { title: 'Golden Boot Race (Goals)', list: topScorers, statFn: (p: typeof topScorers[0]) => p.stats.goals },
            { title: 'Playmaker Race (Assists)', list: topAssists, statFn: (p: typeof topAssists[0]) => p.stats.assists },
            { title: 'Golden Glove (Clean Sheets)', list: topCleanSheets, statFn: (p: typeof topCleanSheets[0]) => p.stats.cleanSheets },
          ].map((col) => (
            <div key={col.title} className="rounded-2xl border border-white/10 bg-[#121824] p-4">
              <h3 className="font-display text-lg font-bold text-white">{col.title}</h3>
              <div className="mt-3 space-y-2">
                {col.list.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onInspectPlayer(p.id)}
                    className="flex w-full items-center justify-between rounded-lg bg-[#0B0F17] px-3 py-2 text-left text-xs hover:bg-white/5"
                  >
                    <div className="min-w-0">
                      <span className="mr-2 font-mono-num text-slate-500">{idx + 1}.</span>
                      <span className="font-semibold text-white">{p.name}</span>
                      <span className="ml-1.5 text-slate-400">({state.clubs[p.clubId]?.shortName})</span>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-400">{col.statFn(p)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'hof' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#121824] lg:col-span-4">
            <img
              src="/src/assets/images/championship_trophy_showcase_1798399573446.jpg"
              alt="Championship Trophy"
              referrerPolicy="no-referrer"
              className="h-64 w-full object-cover"
            />
            <div className="p-5">
              <h3 className="font-display text-2xl font-bold text-white">Club Trophy Cabinet</h3>
              <p className="mt-1 text-xs text-slate-400">
                Career silverware and all-time record transfer history.
              </p>
              <div className="mt-4 space-y-2">
                {state.manager.trophies.length === 0 ? (
                  <p className="text-xs text-slate-500">No silverware lifted yet. Complete a season or cup run!</p>
                ) : (
                  state.manager.trophies.map((t, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg bg-[#0B0F17] px-3 py-2 text-xs">
                      <span className="font-semibold text-amber-300">{t.name}</span>
                      <span className="text-slate-400">Season {t.season}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Award className="h-5 w-5 text-amber-400" />
                Past Seasons & Award Winners
              </div>
              {state.hallOfFame.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  Season archives populate automatically at the conclusion of Matchday 38.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {state.hallOfFame.map((s) => (
                    <div key={s.season} className="rounded-xl border border-white/10 bg-[#0B0F17] p-4 text-xs">
                      <div className="flex items-center justify-between font-bold text-white">
                        <span>Season {s.season} Archive</span>
                        <span className="text-emerald-400">Your Finish: #{s.userPosition} (Div {s.userDivision})</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-slate-300 sm:grid-cols-3">
                        <div>Div 1 Champ: <span className="text-amber-300">{s.div1ChampionName}</span></div>
                        <div>Cup Winner: <span className="text-white">{s.domesticCupWinnerName}</span></div>
                        <div>Continental: <span className="text-sky-300">{s.continentalWinnerName}</span></div>
                        <div>Golden Boot: {s.goldenBootPlayer} ({s.goldenBootGoals}G)</div>
                        <div>Golden Glove: {s.goldenGlovePlayer} ({s.goldenGloveCS}CS)</div>
                        <div>Ballon d&apos;Or: {s.ballonDorPlayer}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Shield className="h-5 w-5 text-emerald-400" />
                All-Time Club Transfer Records
              </div>
              <div className="mt-3 space-y-2">
                {state.transferRecords.length === 0 ? (
                  <p className="text-xs text-slate-400">No major transfers completed in this career yet.</p>
                ) : (
                  state.transferRecords.slice(0, 8).map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg bg-[#0B0F17] px-3 py-2 text-xs">
                      <span className="text-white font-semibold">{r.playerName} ({r.fromClub} → {r.toClub})</span>
                      <span className="font-mono-num font-bold text-amber-300">{formatCurrency(r.fee)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
