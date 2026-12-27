import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  Cloud,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase/client';
import {
  CloudCareerSummary,
  fetchGlobalLeaderboard,
  LeaderboardRow,
  listUserCareers,
} from '../firebase/careerSync';
import { soundEngine } from '../utils/audio';

interface AuthModalProps {
  user: User | null;
  activeCareerId: string;
  onClose: () => void;
  onLoadCloudCareer: (careerId: string) => Promise<void>;
  onSaveCurrentToCloud: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  activeCareerId,
  onClose,
  onLoadCloudCareer,
  onSaveCurrentToCloud,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cloudSaves, setCloudSaves] = useState<CloudCareerSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [accountTab, setAccountTab] = useState<'saves' | 'leaderboard'>('saves');

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    listUserCareers(user).then(setCloudSaves).catch(() => {});
    fetchGlobalLeaderboard().then(setLeaderboard).catch(() => {});
  }, [user, user?.emailVerified]);

  const handleGoogleSignIn = async () => {
    soundEngine.click();
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setStatusMsg('Signed in with Google! Cloud sync is active.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.click();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        await sendEmailVerification(cred.user);
        setStatusMsg(
          'Account created! Verification email sent — click the link in your inbox, then press Refresh Status below.'
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!cred.user.emailVerified) {
          setStatusMsg('Signed in, but your email is not verified yet. Please verify to enable cloud saves.');
        } else {
          setStatusMsg('Signed in! Cloud sync is active.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in your Firebase Console (Authentication → Sign-in method → Email/Password). You can use Google Sign-In immediately!'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      setStatusMsg('Email verified! Full real-time Firestore cloud sync enabled.');
      setErrorMsg(null);
    } else {
      setErrorMsg('Email is still unverified. Check your inbox (and spam) or use Google Sign-In.');
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close account modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <Cloud className="h-6 w-6 text-emerald-400" />
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Manager Account & Real-Time Cloud Database
            </h2>
            <p className="text-xs text-slate-400">
              Sign in or sign up to sync careers, cards, trophies, and stats across devices.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}

        {!user ? (
          <div className="mt-5 space-y-5">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-3 text-sm font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Continue with Google (Instant Verified Sync)
            </button>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              <span>or with Email & Password</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <div className="flex gap-1 rounded-lg bg-[#0B0F17] p-1">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`flex-1 rounded-md py-2 text-xs font-semibold ${
                  mode === 'signin' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 rounded-md py-2 text-xs font-semibold ${
                  mode === 'signup' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label className="text-xs text-slate-400">Manager Display Name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white"
                  />
                </div>
              )}
              <div>
                <label className="text-xs text-slate-400">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="manager@club.com"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {mode === 'signin' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {mode === 'signin' ? 'Sign In' : 'Create Manager Account'}
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Authenticated Profile Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0F17] p-4">
              <div>
                <div className="text-sm font-bold text-white">
                  {user.displayName || 'Manager'} · {user.email}
                </div>
                <div className="text-xs text-slate-400">
                  {user.emailVerified
                    ? 'Verified · Real-time Firestore Cloud Sync Active'
                    : 'Unverified Email · Verify email to unlock Cloud Sync'}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  soundEngine.click();
                  await signOut(auth);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>

            {!user.emailVerified ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-3">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <MailCheck className="h-4 w-4" />
                  Email Verification Required for Cloud Database Writes
                </div>
                <p>
                  We sent a verification link to {user.email}. Click it and then press Refresh Status, or sign in with Google for instant verification.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCheckVerified}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh Verification Status
                  </button>
                  <button
                    type="button"
                    onClick={() => sendEmailVerification(user)}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-slate-200"
                  >
                    Resend Email
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-1 rounded-lg bg-[#0B0F17] p-1">
                  <button
                    type="button"
                    onClick={() => setAccountTab('saves')}
                    className={`flex-1 rounded-md py-2 text-xs font-semibold ${
                      accountTab === 'saves' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Cloud Career Saves ({cloudSaves.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountTab('leaderboard')}
                    className={`flex-1 rounded-md py-2 text-xs font-semibold ${
                      accountTab === 'leaderboard' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Global Manager Leaderboard
                  </button>
                </div>

                {accountTab === 'saves' && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await onSaveCurrentToCloud();
                        const updated = await listUserCareers(user);
                        setCloudSaves(updated);
                        setStatusMsg('Career synced to real-time Firestore database!');
                        setBusy(false);
                      }}
                      className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Save Current Career to Cloud Now
                    </button>

                    <div className="space-y-2">
                      {cloudSaves.length === 0 ? (
                        <p className="text-center text-xs text-slate-400 py-4">
                          No cloud careers saved yet. Click Save Current Career above!
                        </p>
                      ) : (
                        cloudSaves.map((cs) => (
                          <div
                            key={cs.careerId}
                            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-3 text-xs"
                          >
                            <div>
                              <div className="font-bold text-white">
                                {cs.clubName} · {cs.managerName}
                              </div>
                              <div className="text-slate-400">
                                Season {cs.season} · Matchday {cs.matchday}
                                {cs.careerId === activeCareerId ? ' · Active' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                await onLoadCloudCareer(cs.careerId);
                                setBusy(false);
                                onClose();
                              }}
                              className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
                            >
                              Load
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {accountTab === 'leaderboard' && (
                  <div className="space-y-2">
                    {leaderboard.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">No entries yet.</p>
                    ) : (
                      leaderboard.map((row, idx) => (
                        <div
                          key={row.uid}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num font-bold text-amber-300">#{idx + 1}</span>
                            <div>
                              <div className="font-bold text-white">{row.managerName}</div>
                              <div className="text-slate-400">{row.clubName} · S{row.season}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4 font-mono-num">
                            <span className="text-emerald-400 font-bold">{row.wins}W</span>
                            <span className="flex items-center gap-1 text-amber-300">
                              <Trophy className="h-3.5 w-3.5" /> {row.trophies}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
