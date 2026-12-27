import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Gamepad2,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CareerState, Fixture, Player } from '../types/game';
import { createInitialCareerState } from '../utils/generators';
import { ClubCrestSvg, ClubKitSvg } from './ClubVisuals';
import {
  buildRosterFromCareer,
  clearRoomRoster,
  createMatchRoom,
  findOrCreateQuickMatch,
  joinMatchRoom,
  leaveRoom,
  listWaitingRooms,
  MatchRoom,
  MatchRoomChatMessage,
  MatchRoomRoster,
  publishRoomRoster,
  sendRoomChat,
  startRoomMatch,
  subscribeRoom,
  subscribeRoomChat,
  subscribeRoomRosters,
  toggleRoomReady,
  updateRoomClub,
} from '../firebase/pvpMatch';
import { Match3DEngine } from './Match3DEngine';
import { soundEngine } from '../utils/audio';

interface PvpLobbyModalProps {
  user: User | null;
  careerState?: CareerState | null;
  initialRoomCode?: string | null;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const PvpLobbyModal: React.FC<PvpLobbyModalProps> = ({
  user,
  careerState,
  initialRoomCode,
  onOpenAuth,
  onClose,
}) => {
  const sharedWorld = useMemo(
    () =>
      createInitialCareerState({
        managerName: 'Director',
        nationality: 'England',
        philosophy: 'Total Football',
        clubId: careerState?.userClubId || 'c_nlfc',
      }),
    []
  );

  const clubList = useMemo(
    () => Object.values(sharedWorld.clubs).sort((a, b) => b.prestige - a.prestige),
    [sharedWorld.clubs]
  );

  const [selectedClubId, setSelectedClubId] = useState<string>(careerState?.userClubId || 'c_nlfc');
  const [useCareerSquad, setUseCareerSquad] = useState<boolean>(Boolean(careerState));
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode?.toUpperCase() || '');
  const [openRooms, setOpenRooms] = useState<MatchRoom[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<MatchRoom | null>(null);
  const [rosters, setRosters] = useState<{ host?: MatchRoomRoster; guest?: MatchRoomRoster }>({});
  const [chatMsgs, setChatMsgs] = useState<MatchRoomChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickMatching, setQuickMatching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [playing3D, setPlaying3D] = useState(false);

  const careerAvgOvr = useMemo(() => {
    if (!careerState) return 0;
    const club = careerState.clubs[careerState.userClubId];
    if (!club) return 0;
    const list = club.tactics.starterIds.map((id) => careerState.players[id]?.ovr || 75);
    return Math.round(list.reduce((s, n) => s + n, 0) / Math.max(1, list.length));
  }, [careerState]);

  const refreshOpenRooms = async () => {
    if (!user || !user.emailVerified) return;
    setBusy(true);
    try {
      const list = await listWaitingRooms();
      setOpenRooms(list.filter((r) => r.hostUid !== user.uid && r.status === 'waiting'));
    } catch {
      // Ignore transient query errors
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (user && user.emailVerified && !activeRoomCode) {
      refreshOpenRooms();
    }
  }, [user?.uid, user?.emailVerified, activeRoomCode]);

  // Auto-join invite link (?room=CODE)
  useEffect(() => {
    if (!initialRoomCode || !user || !user.emailVerified || activeRoomCode) return;
    const clean = initialRoomCode.trim().toUpperCase();
    if (clean.length < 3) return;
    setBusy(true);
    setErrorMsg(null);
    joinMatchRoom(user, clean, selectedClubId === 'c_nlfc' ? 'c_mcfc' : selectedClubId)
      .then((joined) => {
        setActiveRoomCode(joined.roomCode);
        setRoom(joined);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to join room.');
      })
      .finally(() => setBusy(false));
  }, [initialRoomCode, user?.uid, user?.emailVerified]);

  const role: 'host' | 'guest' = room && user && room.hostUid === user.uid ? 'host' : 'guest';

  // Real-time room, chat & custom Career Mode rosters subscriptions
  useEffect(() => {
    if (!activeRoomCode) return;
    const unsubRoom = subscribeRoom(
      activeRoomCode,
      (nextRoom) => {
        if (!nextRoom) {
          setRoom(null);
          setActiveRoomCode(null);
          setPlaying3D(false);
          setErrorMsg('Host closed the match room.');
          return;
        }
        setRoom(nextRoom);
        if (nextRoom.guestUid) {
          setQuickMatching(false);
        }
        if (nextRoom.status === 'playing') {
          setPlaying3D(true);
        }
      },
      (err) => setErrorMsg(err.message)
    );
    const unsubChat = subscribeRoomChat(activeRoomCode, setChatMsgs);
    const unsubRosters = subscribeRoomRosters(activeRoomCode, setRosters);
    return () => {
      unsubRoom();
      unsubChat();
      unsubRosters();
    };
  }, [activeRoomCode]);

  // Sync user's Career Mode XI to Firestore whenever toggled inside an active room
  useEffect(() => {
    if (!room || !user || !user.emailVerified) return;
    if (useCareerSquad && careerState) {
      const built = buildRosterFromCareer(user, careerState);
      if (built) {
        publishRoomRoster(room.roomCode, role, built);
      }
    } else {
      clearRoomRoster(room.roomCode, role);
    }
  }, [room?.roomCode, role, useCareerSquad, careerState?.userClubId, user?.uid]);

  const handleCreateRoom = async () => {
    if (!user || !user.emailVerified) return;
    soundEngine.click();
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await createMatchRoom(user, selectedClubId);
      setActiveRoomCode(created.roomCode);
      setRoom(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickMatch = async () => {
    if (!user || !user.emailVerified) return;
    soundEngine.click();
    setQuickMatching(true);
    setBusy(true);
    setErrorMsg(null);
    try {
      const matched = await findOrCreateQuickMatch(user, selectedClubId);
      setActiveRoomCode(matched.room.roomCode);
      setRoom(matched.room);
      if (matched.role === 'host') {
        // Stay in radar wait until a random opponent joins
      } else {
        setQuickMatching(false);
      }
    } catch (err) {
      setQuickMatching(false);
      setErrorMsg(err instanceof Error ? err.message : 'Quick matchmaking failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (codeOverride?: string) => {
    if (!user || !user.emailVerified) return;
    soundEngine.click();
    setBusy(true);
    setErrorMsg(null);
    try {
      const joined = await joinMatchRoom(user, codeOverride || joinCode, selectedClubId);
      setActiveRoomCode(joined.roomCode);
      setRoom(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async (mode: 'code' | 'link') => {
    if (!room) return;
    soundEngine.click();
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`;
    const text = mode === 'code' ? room.roomCode : url;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(mode === 'code' ? 'Code Copied!' : 'Invite Link Copied!');
      setTimeout(() => setCopiedNotice(null), 2200);
    } catch {
      setCopiedNotice(text);
      setTimeout(() => setCopiedNotice(null), 3500);
    }
  };

  const handleLeaveCurrentRoom = async () => {
    if (room && user) {
      await leaveRoom(room.roomCode, role);
    }
    setActiveRoomCode(null);
    setRoom(null);
    setQuickMatching(false);
    setRosters({});
    setPlaying3D(false);
    setChatMsgs([]);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !user || !chatInput.trim()) return;
    const msg = chatInput;
    setChatInput('');
    await sendRoomChat(room.roomCode, user, msg);
  };

  // Build live 3D match world merging any uploaded Career Mode squads & kits!
  if (playing3D && room && user) {
    const pvpWorld: CareerState = JSON.parse(JSON.stringify(sharedWorld));
    const baseHome = pvpWorld.clubs[room.hostClubId] || pvpWorld.clubs['c_nlfc'];
    const baseAway = pvpWorld.clubs[room.guestClubId || 'c_mcfc'] || pvpWorld.clubs['c_mcfc'];

    const injectRoster = (clubObj: typeof baseHome, custom: MatchRoomRoster | undefined, tag: string) => {
      if (!custom || custom.players.length !== 11) return;
      clubObj.name = custom.clubName;
      clubObj.shortName = custom.shortName;
      clubObj.tactics.formation = custom.formation;
      clubObj.kits.home = {
        ...clubObj.kits.home,
        primary: custom.kitPrimary,
        secondary: custom.kitSecondary,
        accent: custom.kitAccent,
      };
      clubObj.kits.away = {
        ...clubObj.kits.away,
        primary: tag === 'away' && custom.kitPrimary === baseHome.kits.home.primary ? custom.kitSecondary : custom.kitPrimary,
        secondary: custom.kitSecondary,
        accent: custom.kitAccent,
      };
      const newIds: string[] = [];
      custom.players.forEach((rp, idx) => {
        const sid = `pvp_${tag}_${idx}_${rp.id}`;
        const existingTemplate = pvpWorld.players[clubObj.tactics.starterIds[idx]] || Object.values(pvpWorld.players)[0];
        const cloned: Player = {
          ...JSON.parse(JSON.stringify(existingTemplate)),
          id: sid,
          clubId: clubObj.id,
          name: rp.name,
          jerseyNumber: rp.num,
          ovr: rp.ovr,
          attributes: {
            ...existingTemplate.attributes,
            pace: rp.pace,
            shooting: rp.sho,
            passing: rp.pas,
            defending: rp.def,
          },
          avatar: {
            ...existingTemplate.avatar,
            skinTone: rp.skin,
            hairColor: rp.hair,
          },
        };
        pvpWorld.players[sid] = cloned;
        newIds.push(sid);
      });
      clubObj.tactics.starterIds = newIds;
    };

    injectRoster(baseHome, rosters.host, 'home');
    injectRoster(baseAway, rosters.guest, 'away');

    pvpWorld.userClubId = role === 'host' ? baseHome.id : baseAway.id;
    pvpWorld.soundMuted = careerState?.soundMuted ?? false;

    const pvpFixture: Fixture = {
      id: `pvp_${room.roomCode}`,
      competition: 'League1',
      roundLabel: `1v1 Online · Room ${room.roomCode}`,
      matchday: 1,
      homeClubId: baseHome.id,
      awayClubId: baseAway.id,
      played: false,
    };

    return (
      <Match3DEngine
        state={pvpWorld}
        fixture={pvpFixture}
        pvpConfig={{ room, role, user }}
        onFinishMatch={() => {}}
        onExit={() => setPlaying3D(false)}
      />
    );
  }

  const hostClub = room ? sharedWorld.clubs[room.hostClubId] || clubList[0] : clubList[0];
  const guestClub =
    room && room.guestClubId ? sharedWorld.clubs[room.guestClubId] || clubList[1] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-[#101622] p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            if (room) {
              handleLeaveCurrentRoom().then(onClose);
            } else {
              onClose();
            }
          }}
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close online multiplayer lobby"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Swords className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
              Online 1v1 Friend Match
            </h2>
            <p className="text-xs text-slate-400">
              Challenge friends live in rotated 3D with standard clubs or your upgraded Career Mode squad.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {!user || !user.emailVerified ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#0B0F17] p-8 text-center">
            <Cloud className="mx-auto h-10 w-10 text-emerald-400" />
            <h3 className="mt-3 font-display text-2xl font-bold text-white">
              {!user ? 'Sign In Required for Online 1v1' : 'Verify Email to Play Online'}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              {!user
                ? 'Sign in with Google or your manager account to host a match room or join your friend using their invite code.'
                : 'Your account email must be verified before joining real-time multiplayer rooms.'}
            </p>
            <button
              type="button"
              onClick={() => {
                soundEngine.click();
                onOpenAuth();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-500"
            >
              <Cloud className="h-4 w-4" />
              {!user ? 'Sign In / Sign Up' : 'Verify Account'}
            </button>
          </div>
        ) : !room ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Host Match Panel */}
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0F17] p-5 lg:col-span-6">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Gamepad2 className="h-5 w-5 text-emerald-400" />
                Host a Match Room
              </div>

              {careerState && (
                <button
                  type="button"
                  onClick={() => setUseCareerSquad((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition-colors ${
                    useCareerSquad
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-[#121824] text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    Bring My Career XI ({careerState.clubs[careerState.userClubId]?.name} · {careerAvgOvr} OVR)
                  </span>
                  <span className="font-mono-num font-bold">
                    {useCareerSquad ? 'ACTIVE' : 'OFF'}
                  </span>
                </button>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-300">Fallback / Standard Club</label>
                <select
                  value={selectedClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#121824] px-3 py-2.5 text-xs text-white"
                >
                  {clubList.map((c) => (
                    <option key={c.id} value={c.id}>
                      Div {c.division} · {c.name} (Prestige {c.prestige})
                    </option>
                  ))}
                </select>
              </div>

              {sharedWorld.clubs[selectedClubId] && (
                <div className="flex items-center justify-around rounded-xl border border-white/10 bg-[#121824] p-4">
                  <ClubCrestSvg crest={sharedWorld.clubs[selectedClubId].crest} size={60} />
                  <ClubKitSvg
                    kit={sharedWorld.clubs[selectedClubId].kits.home}
                    size={68}
                    sponsorText={sharedWorld.clubs[selectedClubId].shortName}
                  />
                  <div className="text-right">
                    <div className="font-display text-xl font-bold text-white">
                      {useCareerSquad && careerState
                        ? careerState.clubs[careerState.userClubId]?.name
                        : sharedWorld.clubs[selectedClubId].name}
                    </div>
                    <div className="text-[11px] text-emerald-400">
                      {useCareerSquad && careerState
                        ? `Career Squad (${careerAvgOvr} Avg OVR)`
                        : `${sharedWorld.clubs[selectedClubId].tactics.formation} · Home Kit`}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleQuickMatch}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-amber-400 disabled:opacity-50"
                >
                  {busy && quickMatching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                  Quick Match (Random)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreateRoom}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500 disabled:opacity-50"
                >
                  {busy && !quickMatching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                  Create Friend Room
                </button>
              </div>
            </div>

            {/* Join Room Panel */}
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0F17] p-5 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                  <Users className="h-5 w-5 text-sky-400" />
                  Join Friend's Match
                </div>
                <button
                  type="button"
                  onClick={refreshOpenRooms}
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter Room Code (e.g. KICK42)"
                  className="flex-1 rounded-xl border border-white/10 bg-[#121824] px-3 py-2.5 font-mono-num text-sm font-bold uppercase tracking-widest text-white placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={busy || joinCode.trim().length < 3}
                  onClick={() => handleJoinByCode()}
                  className="rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  Join
                </button>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Open Friend Rooms ({openRooms.length})
                </div>
                <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {openRooms.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                      No open rooms listed right now. Create a room on the left or enter your friend's code above.
                    </div>
                  ) : (
                    openRooms.map((r) => {
                      const c = sharedWorld.clubs[r.hostClubId];
                      return (
                        <div
                          key={r.roomCode}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121824] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3">
                            {c && <ClubCrestSvg crest={c.crest} size={32} />}
                            <div>
                              <div className="text-xs font-bold text-white">
                                {r.hostName} · <span className="text-emerald-400">{c?.name || r.hostClubId}</span>
                              </div>
                              <div className="font-mono-num text-[11px] text-slate-400">
                                Code: {r.roomCode}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJoinByCode(r.roomCode)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                          >
                            Join Match
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Active Room Locker */
          <div className="mt-5 space-y-5">
            {quickMatching && !room.guestUid && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 text-xs">
                <div className="flex items-center gap-2 font-bold text-amber-200">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  Searching for a random live opponent... Share code {room.roomCode} or stay on screen!
                </div>
                <button
                  type="button"
                  onClick={handleLeaveCurrentRoom}
                  className="rounded-lg bg-slate-900 px-3 py-1 font-bold text-slate-200 hover:bg-slate-800"
                >
                  Cancel Search
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-[#0B0F17] p-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Room Code (Share With Friend)
                </div>
                <div className="mt-0.5 font-mono-num text-3xl font-extrabold tracking-[0.22em] text-white">
                  {room.roomCode}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {careerState && room.status !== 'finished' && (
                  <button
                    type="button"
                    onClick={() => setUseCareerSquad((v) => !v)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                      useCareerSquad
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-white/15 bg-[#121824] text-slate-300'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    {useCareerSquad ? 'Using My Career XI' : 'Use Standard Club'}
                  </button>
                )}
                {copiedNotice && (
                  <span className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                    {copiedNotice}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyInvite('code')}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#121824] px-3.5 py-2 text-xs font-semibold text-white hover:border-emerald-400"
                >
                  <Copy className="h-3.5 w-3.5 text-emerald-400" />
                  Copy Code
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyInvite('link')}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#121824] px-3.5 py-2 text-xs font-semibold text-white hover:border-sky-400"
                >
                  <Link2 className="h-3.5 w-3.5 text-sky-400" />
                  Copy Invite Link
                </button>
                <button
                  type="button"
                  onClick={handleLeaveCurrentRoom}
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  Leave Room
                </button>
              </div>
            </div>

            {room.status === 'finished' && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5 text-center">
                <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Full-Time Result
                </div>
                <div className="mt-1 font-display text-4xl font-extrabold text-white tabular-nums">
                  {rosters.host?.shortName || hostClub.shortName} {room.homeScore} - {room.awayScore}{' '}
                  {rosters.guest?.shortName || guestClub?.shortName || 'AWAY'}
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  {room.winnerUid === user.uid
                    ? 'Victory! You won this online 1v1 match!'
                    : room.winnerUid === null
                    ? 'Honors even in a competitive draw!'
                    : 'Your opponent took the win this time — host a fresh room for a rematch!'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                {/* Host Card */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0F17] p-4">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-400">HOME · HOST</span>
                      {room.hostReady ? (
                        <span className="flex items-center gap-1 font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> READY
                        </span>
                      ) : (
                        <span className="text-slate-400">Selecting</span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-sm font-bold text-white">{room.hostName}</div>
                    {rosters.host && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Sparkles className="h-3 w-3" />
                        Career XI: {rosters.host.clubName} ({rosters.host.formation})
                      </div>
                    )}

                    <div className="my-4 flex items-center justify-center gap-4">
                      <ClubCrestSvg crest={hostClub.crest} size={64} />
                      <ClubKitSvg
                        kit={
                          rosters.host
                            ? {
                                ...hostClub.kits.home,
                                primary: rosters.host.kitPrimary,
                                secondary: rosters.host.kitSecondary,
                                accent: rosters.host.kitAccent,
                              }
                            : hostClub.kits.home
                        }
                        size={74}
                        sponsorText={rosters.host?.shortName || hostClub.shortName}
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {role === 'host' && room.status !== 'finished' ? (
                      <>
                        {!rosters.host && (
                          <select
                            value={room.hostClubId}
                            onChange={(e) => updateRoomClub(room.roomCode, 'host', e.target.value)}
                            className="w-full rounded-lg border border-white/10 bg-[#121824] px-2.5 py-2 text-xs text-white"
                          >
                            {clubList.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.tactics.formation})
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleRoomReady(room.roomCode, 'host', !room.hostReady)}
                          className={`w-full rounded-xl py-2.5 text-xs font-bold ${
                            room.hostReady
                              ? 'bg-emerald-600 text-white'
                              : 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                          }`}
                        >
                          {room.hostReady ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                        </button>
                      </>
                    ) : (
                      <div className="rounded-lg bg-[#121824] p-2.5 text-center text-xs font-semibold text-white">
                        {rosters.host?.clubName || hostClub.name} ({rosters.host?.formation || hostClub.tactics.formation})
                      </div>
                    )}
                  </div>
                </div>

                {/* Guest Card */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0F17] p-4">
                  {room.guestUid && guestClub ? (
                    <>
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-sky-400">AWAY · FRIEND</span>
                          {room.guestReady ? (
                            <span className="flex items-center gap-1 font-bold text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" /> READY
                            </span>
                          ) : (
                            <span className="text-slate-400">Selecting</span>
                          )}
                        </div>
                        <div className="mt-1 truncate text-sm font-bold text-white">{room.guestName}</div>
                        {rosters.guest && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            <Sparkles className="h-3 w-3" />
                            Career XI: {rosters.guest.clubName} ({rosters.guest.formation})
                          </div>
                        )}

                        <div className="my-4 flex items-center justify-center gap-4">
                          <ClubCrestSvg crest={guestClub.crest} size={64} />
                          <ClubKitSvg
                            kit={
                              rosters.guest
                                ? {
                                    ...guestClub.kits.away,
                                    primary: rosters.guest.kitPrimary,
                                    secondary: rosters.guest.kitSecondary,
                                    accent: rosters.guest.kitAccent,
                                  }
                                : guestClub.kits.away
                            }
                            size={74}
                            sponsorText={rosters.guest?.shortName || guestClub.shortName}
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {role === 'guest' && room.status !== 'finished' ? (
                          <>
                            {!rosters.guest && (
                              <select
                                value={room.guestClubId || guestClub.id}
                                onChange={(e) => updateRoomClub(room.roomCode, 'guest', e.target.value)}
                                className="w-full rounded-lg border border-white/10 bg-[#121824] px-2.5 py-2 text-xs text-white"
                              >
                                {clubList.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name} ({c.tactics.formation})
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleRoomReady(room.roomCode, 'guest', !room.guestReady)}
                              className={`w-full rounded-xl py-2.5 text-xs font-bold ${
                                room.guestReady
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                              }`}
                            >
                              {room.guestReady ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                            </button>
                          </>
                        ) : (
                          <div className="rounded-lg bg-[#121824] p-2.5 text-center text-xs font-semibold text-white">
                            {rosters.guest?.clubName || guestClub.name} ({rosters.guest?.formation || guestClub.tactics.formation})
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                      <Shield className="h-10 w-10 text-slate-600" />
                      <div className="mt-3 text-sm font-bold text-slate-300">
                        Waiting for Friend to Join...
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Send code <span className="font-mono-num font-bold text-white">{room.roomCode}</span> or use Copy Invite Link above.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Locker Room Chat */}
              <div className="flex flex-col rounded-2xl border border-white/10 bg-[#0B0F17] p-4 lg:col-span-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Locker Room Chat
                </div>
                <div className="mt-2 h-48 flex-1 space-y-2 overflow-y-auto pr-1">
                  {chatMsgs.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Say hello before kick-off!
                    </p>
                  ) : (
                    chatMsgs.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg px-3 py-1.5 text-xs ${
                          m.senderUid === user.uid
                            ? 'bg-emerald-500/15 text-emerald-100'
                            : 'bg-[#121824] text-slate-200'
                        }`}
                      >
                        <span className="font-bold text-white">{m.senderName}: </span>
                        {m.text}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Message opponent..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#121824] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-white hover:bg-emerald-500"
                    aria-label="Send message"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>

            {room.status !== 'finished' && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0B0F17] p-4">
                <div className="text-xs text-slate-300">
                  {!room.guestUid
                    ? 'Waiting for your friend to join with the room code.'
                    : !room.hostReady || !room.guestReady
                    ? 'Both players must mark Ready before kick-off.'
                    : role === 'host'
                    ? 'Both managers ready! Press Kick Off to launch full-screen landscape 3D.'
                    : 'Both managers ready! Waiting for Host to start kick-off...'}
                </div>

                {role === 'host' && (
                  <button
                    type="button"
                    disabled={!room.guestUid || !room.hostReady || !room.guestReady}
                    onClick={() => {
                      soundEngine.whistle(true);
                      startRoomMatch(room.roomCode);
                    }}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    Kick Off 1v1 3D Match
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
