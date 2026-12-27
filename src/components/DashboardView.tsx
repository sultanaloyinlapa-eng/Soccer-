import React from 'react';
import {
  Mail,
  MessageSquare,
  Play,
  ShieldCheck,
  Swords,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { CareerState, NavTab } from '../types/game';
import { ClubCrestSvg } from './ClubVisuals';
import { SpecialCardView } from './SpecialCard';
import { sortLeagueTable } from '../engine/matchSim';

interface DashboardViewProps {
  state: CareerState;
  onNavigate: (tab: NavTab) => void;
  onOpenPvp: () => void;
  onAnswerPressConference: (optionIndex: number) => void;
  onMarkInboxRead: (msgId: string) => void;
  onTogglePinCard: (cardId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onNavigate,
  onOpenPvp,
  onAnswerPressConference,
  onMarkInboxRead,
  onTogglePinCard,
}) => {
  const club = state.clubs[state.userClubId];
  const divTable = sortLeagueTable(
    Object.values(state.clubs).filter((c) => c.division === club.division)
  );
  const leaguePos = divTable.findIndex((c) => c.id === club.id) + 1;

  const nextFixture = [
    ...state.continentalFixtures,
    ...state.cupFixtures,
    ...state.fixtures,
  ].find(
    (f) =>
      f.matchday === state.matchday &&
      (f.homeClubId === club.id || f.awayClubId === club.id)
  );

  const oppClub = nextFixture
    ? state.clubs[
        nextFixture.homeClubId === club.id ? nextFixture.awayClubId : nextFixture.homeClubId
      ]
    : undefined;

  const pinnedCards = state.manager.pinnedCardIds
    .map((id) => state.specialCards.find((c) => c.id === id))
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Manager Office Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#121824]">
        <img
          src="/src/assets/images/manager_office_tactics_1798399572995.jpg"
          alt="Manager Tactical Room"
          referrerPolicy="no-referrer"
          className="h-48 w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-[#0B0F17]/70 to-transparent" />
        <div className="relative -mt-28 flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-end">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Manager Profile · {state.manager.philosophy}
            </div>
            <h1 className="font-display text-4xl font-extrabold text-white">
              {state.manager.name} — {club.name}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              {state.manager.nationality} · Career Record:{' '}
              <span className="font-mono-num font-bold text-white">
                {state.manager.careerWins}W-{state.manager.careerDraws}D-{state.manager.careerLosses}L
              </span>{' '}
              · League Pos:{' '}
              <span className="font-mono-num font-bold text-amber-300">#{leaguePos} (Div {club.division})</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenPvp}
              className="flex items-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-5 py-3 text-sm font-bold text-sky-200 transition-transform hover:scale-[1.02] hover:bg-sky-500/25"
            >
              <Swords className="h-4 w-4" />
              Play 1v1 Friend
            </button>
            <button
              type="button"
              onClick={() => onNavigate('matchday')}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-emerald-500"
            >
              <Play className="h-4 w-4 fill-current" />
              {nextFixture?.played ? 'View Match Result' : `Play Matchday ${state.matchday}`}
            </button>
          </div>
        </div>
      </div>

      {/* KPIs Strip: Confidence, Reputation, Objective, Next Match */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Board Confidence</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-white">
            {state.manager.boardConfidence}%
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-emerald-500" style={{ width: `${state.manager.boardConfidence}%` }} />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Reputation / Fans</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-white">
            {state.manager.reputation} <span className="text-sm text-slate-400">/ {state.manager.fanSupport}% Fans</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-sky-500" style={{ width: `${state.manager.fanSupport}%` }} />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Season Objective</span>
            <Target className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-1 text-sm font-bold text-white">{state.manager.seasonObjective}</div>
          <div className="mt-1 text-xs text-slate-400">
            Trophies Won: <span className="font-mono-num text-amber-300">{state.manager.trophies.length}</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Next Fixture</span>
            <Trophy className="h-4 w-4 text-emerald-400" />
          </div>
          {nextFixture && oppClub ? (
            <div className="mt-1.5 flex items-center gap-2.5">
              <ClubCrestSvg crest={oppClub.crest} size={32} />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">
                  {nextFixture.homeClubId === club.id ? 'vs' : '@'} {oppClub.name}
                </div>
                <div className="text-[11px] text-slate-400">{nextFixture.roundLabel}</div>
              </div>
            </div>
          ) : (
            <div className="mt-2 text-xs text-slate-400">No fixture scheduled</div>
          )}
        </div>
      </div>

      {/* Pinned 3 Special Cards Showcase */}
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Pinned Signature Cards ({pinnedCards.length}/3)
            </h2>
            <p className="text-xs text-slate-400">
              Pin your ♠️ Ace, Top Scorer, or Captain from the Card Collection tab.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cards')}
            className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            Manage Album
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {pinnedCards.map((card) =>
            card ? (
              <SpecialCardView
                key={card.id}
                card={card}
                compact
                isPinned
                onTogglePin={onTogglePinCard}
              />
            ) : null
          )}
          {Array.from({ length: Math.max(0, 3 - pinnedCards.length) }).map((_, i) => (
            <button
              key={`empty_${i}`}
              type="button"
              onClick={() => onNavigate('cards')}
              className="flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#0B0F17]/60 text-xs text-slate-400 hover:border-emerald-400/50 hover:text-emerald-300"
            >
              + Pin Special Card from Collection
            </button>
          ))}
        </div>
      </div>

      {/* Press Conference + Inbox News Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Press Conference */}
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-5">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <MessageSquare className="h-5 w-5 text-sky-400" />
            Press Room Briefing
          </div>

          {state.pendingPressConference && !state.pendingPressConference.answered ? (
            <div className="mt-3 space-y-3">
              <div className="text-xs font-semibold text-emerald-400">
                {state.pendingPressConference.context}
              </div>
              <p className="text-sm text-slate-200">{state.pendingPressConference.question}</p>
              <div className="space-y-2">
                {state.pendingPressConference.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onAnswerPressConference(idx)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0F17] p-3 text-left text-xs text-slate-200 hover:border-sky-400/60 hover:bg-sky-500/10"
                  >
                    <span className="font-bold text-sky-300">{opt.tone}: </span>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-400">
              No active press conferences right now. Media briefings trigger before key derbies and milestone fixtures.
            </p>
          )}
        </div>

        {/* Inbox Feed */}
        <div className="rounded-2xl border border-white/10 bg-[#121824] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Mail className="h-5 w-5 text-amber-400" />
              Club Inbox & News Feed
            </div>
            <span className="text-xs text-slate-400">{state.inbox.length} messages</span>
          </div>

          <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {state.inbox.slice(0, 20).map((msg) => (
              <div
                key={msg.id}
                onClick={() => onMarkInboxRead(msg.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                  msg.read
                    ? 'border-white/5 bg-[#0B0F17]/70'
                    : 'border-emerald-500/40 bg-emerald-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white">{msg.title}</span>
                  <span className="text-[11px] text-slate-400">
                    {msg.category} · MD {msg.matchday}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{msg.body}</p>
                {msg.actionOfferId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate('transfers');
                    }}
                    className="mt-2 rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
                  >
                    Review Transfer Offer →
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
