import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './client';
import type { DefenseSetup } from '../components/Match3DEngine';
import type { CareerState, FormationName } from '../types/game';

export type MatchRoomStatus = 'waiting' | 'ready' | 'playing' | 'finished';

export interface MatchRoom {
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostClubId: string;
  hostReady: boolean;
  guestUid: string | null;
  guestName: string | null;
  guestClubId: string | null;
  guestReady: boolean;
  status: MatchRoomStatus;
  homeScore: number;
  awayScore: number;
  matchMinute: number;
  winnerUid: string | null;
}

export interface MatchHostState {
  hostUid: string;
  p: number[]; // length 66: 22 players * [x, z, facing]
  ball: number[]; // length 8: [x, y, z, vx, vy, vz, ownerTeamCode (0=none,1=home,2=away), ownerIdx]
  hScore: number;
  aScore: number;
  minute: number;
  hActive: number;
  aActive: number;
  seq: number;
  lastComment: string;
}

export interface MatchGuestInput {
  guestUid: string;
  inX: number;
  inZ: number;
  sprint: boolean;
  press: boolean;
  defenseSetup: DefenseSetup;
  actionType: string;
  actionSeq: number;
}

export interface MatchRoomChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  text: string;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function sanitizeName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || 'Manager';
  const cleaned = raw.trim().slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'Manager';
}

export async function createMatchRoom(user: User, hostClubId: string): Promise<MatchRoom> {
  const roomCode = generateRoomCode(6);
  const path = `matchRooms/${roomCode}`;
  const payload: MatchRoom = {
    roomCode,
    hostUid: user.uid,
    hostName: sanitizeName(user),
    hostClubId: hostClubId.slice(0, 64),
    hostReady: false,
    guestUid: null,
    guestName: null,
    guestClubId: null,
    guestReady: false,
    status: 'waiting',
    homeScore: 0,
    awayScore: 0,
    matchMinute: 0,
    winnerUid: null,
  };

  try {
    await setDoc(doc(db, 'matchRooms', roomCode), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinMatchRoom(
  user: User,
  rawCode: string,
  guestClubId: string
): Promise<MatchRoom> {
  const roomCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (roomCode.length < 3) {
    throw new Error('Enter a valid room code (e.g. KICK42).');
  }

  const ref = doc(db, 'matchRooms', roomCode);
  const path = `matchRooms/${roomCode}`;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Match room "${roomCode}" was not found. Ask your friend for a fresh code.`);
    }
    const room = snap.data() as MatchRoom;
    if (room.status === 'finished') {
      throw new Error('That match has already finished. Create a new room to play again!');
    }
    if (room.hostUid === user.uid || room.guestUid === user.uid) {
      return room;
    }
    if (room.guestUid && room.guestUid !== user.uid) {
      throw new Error('That match room already has 2 players.');
    }

    const updatedFields = {
      guestUid: user.uid,
      guestName: sanitizeName(user),
      guestClubId: (guestClubId === room.hostClubId ? 'c_mcfc' : guestClubId).slice(0, 64),
      guestReady: false,
      status: 'ready' as MatchRoomStatus,
      updatedAt: serverTimestamp(),
    };

    await updateDoc(ref, updatedFields);
    return {
      ...room,
      guestUid: updatedFields.guestUid,
      guestName: updatedFields.guestName,
      guestClubId: updatedFields.guestClubId,
      guestReady: false,
      status: 'ready',
    };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission') && !err.message.includes('Firebase')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listWaitingRooms(): Promise<MatchRoom[]> {
  try {
    const q = query(
      collection(db, 'matchRooms'),
      where('status', 'in', ['waiting', 'ready']),
      limit(16)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchRoom);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matchRooms');
  }
}

export async function findOrCreateQuickMatch(
  user: User,
  clubId: string
): Promise<{ room: MatchRoom; role: 'host' | 'guest' }> {
  try {
    const q = query(
      collection(db, 'matchRooms'),
      where('status', '==', 'waiting'),
      limit(10)
    );
    const snap = await getDocs(q);
    const candidates = snap.docs
      .map((d) => d.data() as MatchRoom)
      .filter((r) => r.hostUid !== user.uid && !r.guestUid);

    if (candidates.length > 0) {
      const target = candidates[0];
      const joined = await joinMatchRoom(user, target.roomCode, clubId);
      return { room: joined, role: 'guest' };
    }
    const created = await createMatchRoom(user, clubId);
    return { room: created, role: 'host' };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matchRooms');
  }
}

export async function updateRoomClub(
  roomCode: string,
  role: 'host' | 'guest',
  clubId: string
): Promise<void> {
  const path = `matchRooms/${roomCode}`;
  try {
    await updateDoc(
      doc(db, 'matchRooms', roomCode),
      role === 'host'
        ? { hostClubId: clubId.slice(0, 64), hostReady: false, updatedAt: serverTimestamp() }
        : { guestClubId: clubId.slice(0, 64), guestReady: false, updatedAt: serverTimestamp() }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleRoomReady(
  roomCode: string,
  role: 'host' | 'guest',
  ready: boolean
): Promise<void> {
  const path = `matchRooms/${roomCode}`;
  try {
    await updateDoc(
      doc(db, 'matchRooms', roomCode),
      role === 'host'
        ? { hostReady: ready, updatedAt: serverTimestamp() }
        : { guestReady: ready, updatedAt: serverTimestamp() }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function startRoomMatch(roomCode: string): Promise<void> {
  const path = `matchRooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'matchRooms', roomCode), {
      status: 'playing',
      homeScore: 0,
      awayScore: 0,
      matchMinute: 0,
      winnerUid: null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateRoomScore(
  roomCode: string,
  homeScore: number,
  awayScore: number,
  matchMinute: number
): Promise<void> {
  try {
    await updateDoc(doc(db, 'matchRooms', roomCode), {
      homeScore: Math.max(0, Math.min(99, Math.round(homeScore))),
      awayScore: Math.max(0, Math.min(99, Math.round(awayScore))),
      matchMinute: Math.max(0, Math.min(120, Math.round(matchMinute))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal score sync tick
  }
}

export async function finishRoomMatch(
  roomCode: string,
  homeScore: number,
  awayScore: number,
  winnerUid: string | null
): Promise<void> {
  const path = `matchRooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'matchRooms', roomCode), {
      status: 'finished',
      homeScore: Math.max(0, Math.min(99, Math.round(homeScore))),
      awayScore: Math.max(0, Math.min(99, Math.round(awayScore))),
      matchMinute: 90,
      winnerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function leaveRoom(roomCode: string, role: 'host' | 'guest'): Promise<void> {
  const ref = doc(db, 'matchRooms', roomCode);
  try {
    if (role === 'host') {
      await deleteDoc(ref);
    } else {
      await updateDoc(ref, {
        guestUid: null,
        guestName: null,
        guestClubId: null,
        guestReady: false,
        status: 'waiting',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore cleanup errors if room was already removed or finished
  }
}

export async function sendRoomChat(
  roomCode: string,
  user: User,
  text: string
): Promise<void> {
  const trimmed = text.trim().slice(0, 240);
  if (!trimmed) return;
  const path = `matchRooms/${roomCode}/chat`;
  try {
    const ref = doc(collection(db, 'matchRooms', roomCode, 'chat'));
    await setDoc(ref, {
      senderUid: user.uid,
      senderName: sanitizeName(user),
      text: trimmed,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeRoom(
  roomCode: string,
  onRoom: (room: MatchRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'matchRooms', roomCode),
    (snap) => {
      onRoom(snap.exists() ? (snap.data() as MatchRoom) : null);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeRoomChat(
  roomCode: string,
  onMessages: (msgs: MatchRoomChatMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'matchRooms', roomCode, 'chat'),
    orderBy('createdAt', 'asc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatchRoomChatMessage, 'id'>),
        }))
      );
    },
    () => {
      // Ignore transient listener disconnects on room exit
    }
  );
}

export async function publishHostState(
  roomCode: string,
  state: MatchHostState
): Promise<void> {
  try {
    await setDoc(doc(db, 'matchRooms', roomCode, 'live', 'hostState'), {
      ...state,
      lastComment: state.lastComment.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Keep 60fps 3D match resilient against transient write drops
  }
}

export function subscribeHostState(
  roomCode: string,
  onState: (state: MatchHostState) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'matchRooms', roomCode, 'live', 'hostState'),
    (snap) => {
      if (snap.exists()) onState(snap.data() as MatchHostState);
    },
    () => {}
  );
}

export async function publishGuestInput(
  roomCode: string,
  input: MatchGuestInput
): Promise<void> {
  try {
    await setDoc(doc(db, 'matchRooms', roomCode, 'live', 'guestInput'), {
      ...input,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Resilient on rapid input ticks
  }
}

export function subscribeGuestInput(
  roomCode: string,
  onInput: (input: MatchGuestInput) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'matchRooms', roomCode, 'live', 'guestInput'),
    (snap) => {
      if (snap.exists()) onInput(snap.data() as MatchGuestInput);
    },
    () => {}
  );
}

export interface RoomRosterPlayer {
  id: string;
  name: string;
  num: number;
  pos: string;
  ovr: number;
  pace: number;
  sho: number;
  pas: number;
  def: number;
  skin: string;
  hair: string;
}

export interface MatchRoomRoster {
  ownerUid: string;
  clubName: string;
  shortName: string;
  formation: FormationName;
  kitPrimary: string;
  kitSecondary: string;
  kitAccent: string;
  players: RoomRosterPlayer[];
}

export function buildRosterFromCareer(user: User, career: CareerState): MatchRoomRoster | null {
  const club = career.clubs[career.userClubId];
  if (!club) return null;
  const starterPlayers = club.tactics.starterIds
    .slice(0, 11)
    .map((pid, idx) => {
      const p = career.players[pid];
      return {
        id: p?.id || `career_${idx}`,
        name: (p?.name || `Player ${idx + 1}`).slice(0, 40),
        num: p?.jerseyNumber || idx + 1,
        pos: p?.position || 'CM',
        ovr: p?.ovr || 75,
        pace: p?.attributes.pace || 75,
        sho: p?.attributes.shooting || 72,
        pas: p?.attributes.passing || 74,
        def: p?.attributes.defending || 70,
        skin: p?.avatar.skinTone || '#E2B48D',
        hair: p?.avatar.hairColor || '#1C1917',
      };
    });
  if (starterPlayers.length !== 11) return null;

  return {
    ownerUid: user.uid,
    clubName: club.name.slice(0, 80),
    shortName: club.shortName.slice(0, 12),
    formation: club.tactics.formation,
    kitPrimary: club.kits.home.primary,
    kitSecondary: club.kits.home.secondary,
    kitAccent: club.kits.home.accent,
    players: starterPlayers,
  };
}

export async function publishRoomRoster(
  roomCode: string,
  role: 'host' | 'guest',
  roster: MatchRoomRoster
): Promise<void> {
  try {
    await setDoc(doc(db, 'matchRooms', roomCode, 'rosters', role), {
      ...roster,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if user leaves room mid-sync
  }
}

export async function clearRoomRoster(roomCode: string, role: 'host' | 'guest'): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchRooms', roomCode, 'rosters', role));
  } catch {
    // Ignore if doc already absent
  }
}

export function subscribeRoomRosters(
  roomCode: string,
  onRosters: (rosters: { host?: MatchRoomRoster; guest?: MatchRoomRoster }) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'matchRooms', roomCode, 'rosters'),
    (snap) => {
      const next: { host?: MatchRoomRoster; guest?: MatchRoomRoster } = {};
      snap.docs.forEach((d) => {
        if (d.id === 'host') next.host = d.data() as MatchRoomRoster;
        if (d.id === 'guest') next.guest = d.data() as MatchRoomRoster;
      });
      onRosters(next);
    },
    () => {}
  );
}
