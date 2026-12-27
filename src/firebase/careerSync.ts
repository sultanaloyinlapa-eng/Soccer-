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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './client';
import { CareerState, Club, Fixture, Player } from '../types/game';

export interface CloudCareerSummary {
  careerId: string;
  clubId: string;
  clubName: string;
  managerName: string;
  season: number;
  matchday: number;
}

export interface LeaderboardRow {
  uid: string;
  managerName: string;
  clubName: string;
  season: number;
  wins: number;
  trophies: number;
  reputation: number;
}

// Recursively remove undefined values because Firestore rejects undefined fields in Maps
function sanitizeForFirestore<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    });
    return out as T;
  }
  return val;
}

export async function ensureUserProfile(user: User, activeCareerId?: string): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const privPath = `users/${user.uid}/private/info`;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Manager').slice(0, 60);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (activeCareerId) payload.activeCareerId = activeCareerId;
      await setDoc(doc(db, 'users', user.uid), payload);
    } else {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      };
      if (activeCareerId || snap.data().activeCareerId) {
        payload.activeCareerId = activeCareerId || snap.data().activeCareerId;
      }
      await setDoc(doc(db, 'users', user.uid), payload);
    }

    if (user.email) {
      await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
        uid: user.uid,
        email: user.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privPath}`);
  }
}

export async function saveCareerToFirestore(
  user: User,
  careerId: string,
  state: CareerState
): Promise<void> {
  if (!user.emailVerified) return;
  const coreRef = doc(db, 'users', user.uid, 'careers', careerId);
  const corePath = `users/${user.uid}/careers/${careerId}`;
  const userClub = state.clubs[state.userClubId];

  try {
    const existingSnap = await getDoc(coreRef);
    const createdAtVal = existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp();

    const corePayload = sanitizeForFirestore({
      ownerId: user.uid,
      careerId,
      clubId: state.userClubId,
      clubName: (userClub?.name || 'Club').slice(0, 80),
      managerName: state.manager.name.slice(0, 60),
      season: state.season,
      matchday: state.matchday,
      manager: {
        ...state.manager,
        coinHistory: state.manager.coinHistory.slice(0, 30),
      },
      settings: {
        version: state.version,
        trainingFocus: state.trainingFocus,
        activeSponsor: state.activeSponsor,
        availableSponsors: state.availableSponsors,
        transferWindowOpen: state.transferWindowOpen,
        isDeadlineDay: state.isDeadlineDay,
        deadlineHoursLeft: state.deadlineHoursLeft,
        soundMuted: state.soundMuted,
        unbeatenStreak: state.unbeatenStreak,
        seasonLosses: state.seasonLosses,
        pendingPressConference: state.pendingPressConference,
        shortlistIds: (state.shortlistIds || []).slice(0, 60),
        nationalTeam: state.nationalTeam,
        cliques: state.cliques,
        testimonialsRun: (state.testimonialsRun || []).slice(0, 50),
        deadlineDayLog: (state.deadlineDayLog || []).slice(0, 30),
      },
      specialCards: state.specialCards.slice(0, 120),
      achievements: state.achievements.slice(0, 50),
      challenges: state.challenges.slice(0, 20),
      hallOfFame: state.hallOfFame.slice(0, 50),
      transferRecords: state.transferRecords.slice(0, 50),
      escrowLedger: state.escrowLedger.slice(0, 60),
      incomingOffers: state.incomingOffers.slice(0, 30),
      inbox: state.inbox.slice(0, 80),
      createdAt: createdAtVal,
      updatedAt: serverTimestamp(),
    });

    await setDoc(coreRef, corePayload);

    // Write world chunks using batched writes for atomicity & clean native Maps
    const batch = writeBatch(db);

    const clubsChunkRef = doc(db, 'users', user.uid, 'careers', careerId, 'worldChunks', 'clubs');
    batch.set(clubsChunkRef, {
      ownerId: user.uid,
      chunkType: 'clubs',
      payload: sanitizeForFirestore({ clubs: state.clubs }),
      updatedAt: serverTimestamp(),
    });

    const fixturesChunkRef = doc(db, 'users', user.uid, 'careers', careerId, 'worldChunks', 'fixtures');
    // Keep only compact fixture fields in cloud to stay lightweight
    const compactFix = (list: Fixture[]) =>
      list.map((f) => ({
        id: f.id,
        competition: f.competition,
        roundLabel: f.roundLabel,
        matchday: f.matchday,
        homeClubId: f.homeClubId,
        awayClubId: f.awayClubId,
        played: f.played,
        homeGoals: f.homeGoals,
        awayGoals: f.awayGoals,
        isKnockout: f.isKnockout,
        winnerClubId: f.winnerClubId,
      }));
    batch.set(fixturesChunkRef, {
      ownerId: user.uid,
      chunkType: 'fixtures',
      payload: sanitizeForFirestore({
        fixtures: compactFix(state.fixtures),
        cupFixtures: compactFix(state.cupFixtures),
        continentalFixtures: compactFix(state.continentalFixtures),
      }),
      updatedAt: serverTimestamp(),
    });

    // Partition players into 4 compact chunks (~275 players each)
    const allPlayers = Object.entries(state.players);
    const chunkCount = 4;
    const chunkSize = Math.max(1, Math.ceil(allPlayers.length / chunkCount));
    for (let i = 0; i < chunkCount; i++) {
      const slice = Object.fromEntries(allPlayers.slice(i * chunkSize, (i + 1) * chunkSize));
      const pRef = doc(db, 'users', user.uid, 'careers', careerId, 'worldChunks', `players_${i}`);
      batch.set(pRef, {
        ownerId: user.uid,
        chunkType: 'players',
        payload: sanitizeForFirestore({ players: slice }),
        updatedAt: serverTimestamp(),
      });
    }

    // Update public non-PII Leaderboard entry
    const lbRef = doc(db, 'leaderboard', user.uid);
    batch.set(lbRef, {
      uid: user.uid,
      managerName: state.manager.name.slice(0, 60),
      clubName: (userClub?.name || 'Club').slice(0, 80),
      season: state.season,
      wins: state.manager.careerWins,
      trophies: state.manager.trophies.length,
      reputation: state.manager.reputation,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, corePath);
  }
}

export async function loadCareerFromFirestore(
  user: User,
  careerId: string
): Promise<CareerState | null> {
  if (!user.emailVerified) return null;
  const corePath = `users/${user.uid}/careers/${careerId}`;
  try {
    const coreSnap = await getDoc(doc(db, 'users', user.uid, 'careers', careerId));
    if (!coreSnap.exists()) return null;
    const core = coreSnap.data();

    const chunksSnap = await getDocs(
      query(
        collection(db, 'users', user.uid, 'careers', careerId, 'worldChunks'),
        where('ownerId', '==', user.uid),
        limit(10)
      )
    );

    let clubs: Record<string, Club> = {};
    let players: Record<string, Player> = {};
    let fixtures: Fixture[] = [];
    let cupFixtures: Fixture[] = [];
    let continentalFixtures: Fixture[] = [];

    chunksSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.chunkType === 'clubs' && d.payload?.clubs) {
        clubs = d.payload.clubs;
      } else if (d.chunkType === 'fixtures' && d.payload) {
        fixtures = d.payload.fixtures || [];
        cupFixtures = d.payload.cupFixtures || [];
        continentalFixtures = d.payload.continentalFixtures || [];
      } else if (d.chunkType === 'players' && d.payload?.players) {
        const chunkPlayers = d.payload.players as Record<string, Player>;
        Object.values(chunkPlayers).forEach((pl) => {
          if (pl.stats && !Array.isArray(pl.stats.ratingsHistory)) {
            pl.stats.ratingsHistory = [];
          }
          if (!Array.isArray(pl.traits)) {
            pl.traits = [];
          }
        });
        players = { ...players, ...chunkPlayers };
      }
    });

    const settings = core.settings || {};
    return {
      version: settings.version || 1,
      season: core.season,
      matchday: core.matchday,
      userClubId: core.clubId,
      manager: core.manager,
      clubs,
      players,
      fixtures,
      cupFixtures,
      continentalFixtures,
      trainingFocus: settings.trainingFocus || 'Balanced',
      activeSponsor: settings.activeSponsor || null,
      availableSponsors: settings.availableSponsors || [],
      escrowLedger: core.escrowLedger || [],
      incomingOffers: core.incomingOffers || [],
      inbox: core.inbox || [],
      pendingPressConference: settings.pendingPressConference || null,
      specialCards: core.specialCards || [],
      achievements: core.achievements || [],
      hallOfFame: core.hallOfFame || [],
      transferRecords: core.transferRecords || [],
      challenges: core.challenges || [],
      transferWindowOpen: settings.transferWindowOpen ?? true,
      isDeadlineDay: settings.isDeadlineDay ?? false,
      deadlineHoursLeft: settings.deadlineHoursLeft ?? 24,
      soundMuted: settings.soundMuted ?? false,
      unbeatenStreak: settings.unbeatenStreak ?? 0,
      seasonLosses: settings.seasonLosses ?? 0,
      shortlistIds: Array.isArray(settings.shortlistIds) ? settings.shortlistIds : [],
      nationalTeam: settings.nationalTeam || undefined,
      cliques: settings.cliques || undefined,
      testimonialsRun: Array.isArray(settings.testimonialsRun) ? settings.testimonialsRun : [],
      deadlineDayLog: Array.isArray(settings.deadlineDayLog) ? settings.deadlineDayLog : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, corePath);
  }
}

export async function listUserCareers(user: User): Promise<CloudCareerSummary[]> {
  if (!user.emailVerified) return [];
  const path = `users/${user.uid}/careers`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'careers'),
      where('ownerId', '==', user.uid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        careerId: data.careerId,
        clubId: data.clubId,
        clubName: data.clubName,
        managerName: data.managerName,
        season: data.season,
        matchday: data.matchday,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCareerFromFirestore(
  user: User,
  careerId: string
): Promise<void> {
  if (!user.emailVerified) return;
  try {
    const chunkIds = ['clubs', 'fixtures', 'players_0', 'players_1', 'players_2', 'players_3'];
    await Promise.all(
      chunkIds.map((id) =>
        deleteDoc(doc(db, 'users', user.uid, 'careers', careerId, 'worldChunks', id)).catch(() => {})
      )
    );
    await deleteDoc(doc(db, 'users', user.uid, 'careers', careerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/careers/${careerId}`);
  }
}

export function subscribeCareerSync(
  user: User,
  careerId: string,
  onMetaUpdate: (meta: { season: number; matchday: number; coins: number }) => void
): Unsubscribe {
  const path = `users/${user.uid}/careers/${careerId}`;
  return onSnapshot(
    doc(db, 'users', user.uid, 'careers', careerId),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onMetaUpdate({
        season: data.season,
        matchday: data.matchday,
        coins: data.manager?.coins ?? 0,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardRow[]> {
  const path = 'leaderboard';
  try {
    const q = query(collection(db, 'leaderboard'), orderBy('wins', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardRow);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
