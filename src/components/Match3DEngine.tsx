import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Flame,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Shield,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Trophy,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CareerState,
  Club,
  Fixture,
  MatchEvent,
  MatchStats,
  Player,
} from '../types/game';
import { FORMATIONS } from '../utils/grading';
import { ClubCrestSvg, PlayerPortraitSvg } from './ClubVisuals';
import { SimMatchOutput } from '../engine/matchSim';
import { soundEngine } from '../utils/audio';
import { disposeAllFaceTextures, getRealisticFaceTexture } from '../utils/faceTexture';
import { pickCommentary, speakCommentary, stopCommentarySpeech } from '../utils/commentary';
import {
  finishRoomMatch,
  MatchGuestInput,
  MatchHostState,
  MatchRoom,
  publishGuestInput,
  publishHostState,
  subscribeGuestInput,
  subscribeHostState,
  updateRoomScore,
} from '../firebase/pvpMatch';

export type DefenseSetup = 'Low Block' | 'Balanced' | 'High Press';
export type CameraAngle = 'Broadcast' | 'Action Follow' | 'Tactical High' | 'Pitch Side';
export type LiveTactic = 'Balanced' | 'Wing Play' | 'Counter' | 'Keep Ball' | 'High Line';

export interface PvpMatchConfig {
  room: MatchRoom;
  role: 'host' | 'guest';
  user: User;
}

interface Match3DEngineProps {
  state: CareerState;
  fixture: Fixture;
  pvpConfig?: PvpMatchConfig;
  onFinishMatch: (result: SimMatchOutput, wasHalftimeTrailing: boolean) => void;
  onExit: () => void;
}

// Pitch dimensions in meters (Three.js world units: X = length -52..+52, Z = width -34..+34)
const PITCH_HALF_L = 52;
const PITCH_HALF_W = 34;
const GOAL_HALF_W = 4.0;
const GOAL_HEIGHT = 2.6;
const GOAL_LINE_X = PITCH_HALF_L - 2.7; // 49.3 (matches white endline)
const TOUCH_LINE_Z = PITCH_HALF_W - 2.4; // 31.6 (matches white touchline)
const PENALTY_SPOT_X = GOAL_LINE_X - 11.0; // 38.3
const BOX_DEPTH_X = GOAL_LINE_X - 15.5; // 33.8
const BOX_HALF_Z = 15.5;

// Reusable module-scope math helpers (zero GC inside frame loop)
const _camTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _oppProjVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();

type QueuedAction =
  | { type: 'pass' | 'cross' | 'throughBall' | 'finesse' | 'tackle' | 'switch' | 'offsideTrap' | 'skill'; power?: number }
  | { type: 'shoot'; power: number };

type SetPieceType = 'throwin' | 'corner' | 'goalkick' | 'freekick' | 'penalty';

interface SetPieceState {
  type: SetPieceType;
  team: 'home' | 'away';
  x: number;
  z: number;
  takerIdx: number;
  timer: number;
}

interface ShootoutUIState {
  active: boolean;
  turnTeam: 'home' | 'away';
  phase: 'aim' | 'flight' | 'result';
  round: number;
  homeDots: ('score' | 'miss')[];
  awayDots: ('score' | 'miss')[];
  homeScore: number;
  awayScore: number;
  aimZ: number;
  timer: number;
}

interface FinalMatchReport {
  homeGoals: number;
  awayGoals: number;
  penHome?: number;
  penAway?: number;
  stats: MatchStats;
  motmPlayer?: Player;
  motmClub?: Club;
  motmRating: number;
  homeScorers: string[];
  awayScorers: string[];
  winnerLabel?: string;
}

interface Actor3D {
  id: string;
  name: string;
  num: number;
  team: 'home' | 'away';
  isGK: boolean;
  ejected?: boolean;
  speedStat: number;
  shootStat: number;
  passStat: number;
  defStat: number;
  anchorX: number;
  anchorZ: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  vx: number;
  vz: number;
  facing: number;
  stamina: number;
  tackleCooldown: number;
  skillCooldown: number;
  lungeTimer: number;
  skillTimer: number;
  kickTimer: number;
  diveTimer: number;
  diveDir: number;
  injuredTimer: number;
  superSubActive: boolean;
  group: THREE.Group;
  bodyRoot: THREE.Group;
  torsoGroup: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  shadow: THREE.Mesh;
  backNumMesh: THREE.Mesh;
  chestNumMesh: THREE.Mesh;
  stridePhase: number;
}

function getContrastingTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma > 165 ? '#0F172A' : '#FFFFFF';
}

function createTurfTexture(
  pattern: Club['stadium']['turfPattern'],
  lighting: Club['stadium']['lighting'],
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 680;
  const ctx = c.getContext('2d')!;

  const base = lighting === 'Sunset' ? '#1E5B32' : '#164E2A';
  const alt = lighting === 'Sunset' ? '#256F3E' : '#1D6036';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, c.width, c.height);

  if (pattern === 'Stripes') {
    ctx.fillStyle = alt;
    const sw = c.width / 14;
    for (let i = 0; i < 14; i += 2) ctx.fillRect(i * sw, 0, sw, c.height);
  } else if (pattern === 'Checkered') {
    ctx.fillStyle = alt;
    const cw = c.width / 14;
    const ch = c.height / 10;
    for (let x = 0; x < 14; x++) {
      for (let y = 0; y < 10; y++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * cw, y * ch, cw, ch);
      }
    }
  } else if (pattern === 'Circles') {
    ctx.strokeStyle = alt;
    ctx.lineWidth = 22;
    for (let r = 60; r < c.width; r += 75) {
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 2400; i++) {
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }

  const padX = 28;
  const padY = 24;
  const pw = c.width - padX * 2;
  const ph = c.height - padY * 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 4;
  ctx.strokeRect(padX, padY, pw, ph);

  ctx.beginPath();
  ctx.moveTo(c.width / 2, padY);
  ctx.lineTo(c.width / 2, c.height - padY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeRect(padX, c.height / 2 - 155, 145, 310);
  ctx.strokeRect(c.width - padX - 145, c.height / 2 - 155, 145, 310);
  ctx.strokeRect(padX, c.height / 2 - 70, 52, 140);
  ctx.strokeRect(c.width - padX - 52, c.height / 2 - 70, 52, 140);

  ctx.beginPath();
  ctx.arc(padX + 102, c.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c.width - padX - 102, c.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + 102, c.height / 2, 68, -0.72, 0.72);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width - padX - 102, c.height / 2, 68, Math.PI - 0.72, Math.PI + 0.72);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#111827';
  for (let x = 16; x < 256; x += 48) {
    for (let y = 16; y < 128; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJerseyNumberTexture(num: number, textHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.font = '900 42px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(String(num), 32, 34);
  ctx.fillStyle = textHex;
  ctx.fillText(String(num), 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositePlayerMesh(
  jerseyHex: string,
  shortsHex: string,
  skinHex: string,
  hairHex: string,
  numTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  facialHair: 'none' | 'stubble' | 'beard' = 'none',
  hairStyle: 'short' | 'fade' | 'curly' | 'long' | 'bald' | 'mohawk' = 'short',
  seedStr = ''
) {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyHex, roughness: 0.56, metalness: 0.08 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: shortsHex, roughness: 0.65, metalness: 0.05 });
  const sockMat = new THREE.MeshStandardMaterial({ color: jerseyHex, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.5, metalness: 0.02 });
  const faceTex = getRealisticFaceTexture(skinHex, hairHex, facialHair, hairStyle, seedStr);
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.48, metalness: 0.03 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.82, metalness: 0.04 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.32, metalness: 0.28 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const buildLeg = (offsetX: number) => {
    const hip = new THREE.Group();
    hip.position.set(offsetX, 0.76, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.24, 4, 8), shortsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = !isSoftwareGl;
    hip.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), sockMat);
    shin.position.y = -0.46;
    shin.castShadow = !isSoftwareGl;
    hip.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.3), bootMat);
    boot.position.set(0, -0.68, 0.06);
    hip.add(boot);

    bodyRoot.add(hip);
    return hip;
  };

  const leftHip = buildLeg(-0.14);
  const rightHip = buildLeg(0.14);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.76;
  bodyRoot.add(torsoGroup);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.18, 10), shortsMat);
  waist.position.y = 0.05;
  torsoGroup.add(waist);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.58, 10), jerseyMat);
  chest.position.y = 0.42;
  chest.castShadow = !isSoftwareGl;
  torsoGroup.add(chest);

  // Jersey Collar Trim
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.026, 6, 14), shortsMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.715;
  torsoGroup.add(collar);

  // Back & Chest Jersey Numbers
  const backNumMat = new THREE.MeshBasicMaterial({
    map: numTex,
    transparent: true,
    depthWrite: false,
  });
  const backNumMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), backNumMat);
  backNumMesh.position.set(0, 0.44, -0.275);
  backNumMesh.rotation.y = Math.PI;
  torsoGroup.add(backNumMesh);

  const chestNumMat = new THREE.MeshBasicMaterial({
    map: numTex,
    transparent: true,
    depthWrite: false,
  });
  const chestNumMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), chestNumMat);
  chestNumMesh.position.set(0, 0.5, 0.28);
  torsoGroup.add(chestNumMesh);

  const buildArm = (offsetX: number, tiltZ: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(offsetX, 0.64, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 4, 6), jerseyMat);
    sleeve.position.y = -0.12;
    sleeve.rotation.z = tiltZ;
    shoulder.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 4, 6), skinMat);
    forearm.position.set(tiltZ * 0.2, -0.34, 0.04);
    forearm.rotation.x = -0.25;
    shoulder.add(forearm);

    torsoGroup.add(shoulder);
    return shoulder;
  };

  const leftShoulder = buildArm(-0.35, 0.15);
  const rightShoulder = buildArm(0.35, -0.15);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.092, 0.13, 10), skinMat);
  neck.position.y = 0.76;
  torsoGroup.add(neck);

  // Realistic Sculpted Head with procedural CanvasTexture face map
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 14), headMat);
  head.scale.set(0.95, 1.08, 1.0);
  head.position.y = 0.965;
  head.rotation.y = -Math.PI / 2;
  head.castShadow = !isSoftwareGl;
  torsoGroup.add(head);

  // Sculpted Ears & subtle Nose Bridge for 3D profile silhouette
  const earGeo = new THREE.SphereGeometry(0.042, 6, 6);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.19, 0.955, -0.01);
  leftEar.scale.set(0.45, 1.0, 0.75);
  torsoGroup.add(leftEar);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.19, 0.955, -0.01);
  rightEar.scale.set(0.45, 1.0, 0.75);
  torsoGroup.add(rightEar);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 5), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.945, 0.205);
  torsoGroup.add(nose);

  // Hair geometry tailored to player's hairstyle
  if (hairStyle !== 'bald') {
    if (hairStyle === 'mohawk') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.29), hairMat);
      crest.position.set(0, 1.18, -0.02);
      torsoGroup.add(crest);
    } else if (hairStyle === 'curly') {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.195, 1), hairMat);
      crown.scale.set(1.02, 0.78, 1.04);
      crown.position.set(0, 1.07, -0.02);
      torsoGroup.add(crown);
    } else if (hairStyle === 'long') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.212, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      cap.position.set(0, 1.01, -0.01);
      torsoGroup.add(cap);
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.12), hairMat);
      backHair.position.set(0, 0.89, -0.17);
      torsoGroup.add(backHair);
    } else {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 12, 10, 0, Math.PI * 2, 0, Math.PI * (hairStyle === 'fade' ? 0.42 : 0.52)),
        hairMat
      );
      hairCap.scale.set(0.97, 1.04, 1.0);
      hairCap.position.set(0, 1.005, -0.015);
      torsoGroup.add(hairCap);
    }
  }

  return {
    group,
    bodyRoot,
    torsoGroup,
    leftHip,
    rightHip,
    leftShoulder,
    rightShoulder,
    shadow,
    backNumMesh,
    chestNumMesh,
  };
}

function buildGoalAssembly(netColor: string, isSoftwareGl: boolean) {
  const goal = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.25, metalness: 0.75 });
  const netMat = new THREE.MeshStandardMaterial({
    color: netColor,
    roughness: 0.85,
    transparent: true,
    opacity: 0.44,
    wireframe: true,
  });

  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HEIGHT, 10);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(0, GOAL_HEIGHT / 2, -GOAL_HALF_W);
  leftPost.castShadow = !isSoftwareGl;
  goal.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(0, GOAL_HEIGHT / 2, GOAL_HALF_W);
  rightPost.castShadow = !isSoftwareGl;
  goal.add(rightPost);

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, GOAL_HALF_W * 2 + 0.16, 10), postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = !isSoftwareGl;
  goal.add(crossbar);

  const netBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, GOAL_HEIGHT, GOAL_HALF_W * 2), netMat);
  netBox.position.set(1.05, GOAL_HEIGHT / 2, 0);
  goal.add(netBox);

  return { goal, netBox };
}

export const Match3DEngine: React.FC<Match3DEngineProps> = ({
  state,
  fixture,
  pvpConfig,
  onFinishMatch,
  onExit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);
  const floatingTagRef = useRef<HTMLDivElement | null>(null);
  const oppTagRef = useRef<HTMLDivElement | null>(null);

  const homeClub = state.clubs[fixture.homeClubId];
  const awayClub = state.clubs[fixture.awayClubId];
  const userIsHome = pvpConfig ? pvpConfig.role === 'host' : fixture.homeClubId === state.userClubId;
  const isPvp = Boolean(pvpConfig);
  const isGuestClient = pvpConfig?.role === 'guest';
  const userClub = userIsHome ? homeClub : awayClub;

  const [isRotated, setIsRotated] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const isRotatedRef = useRef(isRotated);
  isRotatedRef.current = isRotated;

  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [defenseSetup, setDefenseSetup] = useState<DefenseSetup>('Balanced');
  const [liveTactic, setLiveTactic] = useState<LiveTactic>('Balanced');
  const [cameraMode, setCameraMode] = useState<CameraAngle>('Broadcast');
  const [voiceCommentary, setVoiceCommentary] = useState(false);
  const [replayActive, setReplayActive] = useState(false);
  const [injuryAlert, setInjuryAlert] = useState<string | null>(null);
  const [weatherBadge, setWeatherBadge] = useState<'Clear' | 'Sunset' | 'Rain'>(
    homeClub.stadium.lighting === 'Rain' ? 'Rain' : homeClub.stadium.lighting === 'Sunset' ? 'Sunset' : 'Clear'
  );
  const [sprintLocked, setSprintLocked] = useState(false);
  const [soundMuted, setSoundMuted] = useState(state.soundMuted);
  const [minute, setMinute] = useState(0);
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [activePlayerName, setActivePlayerName] = useState('Starter');
  const [oppPlayerName, setOppPlayerName] = useState('Opponent');
  const [activeStamina, setActiveStamina] = useState(100);
  const [shotPowerPct, setShotPowerPct] = useState(0);
  const [activeSetPieceBanner, setActiveSetPieceBanner] = useState<string | null>(null);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [lastComment, setLastComment] = useState(
    isPvp
      ? 'Online 1v1 Live! WASD move · Space Pass · Z Through · X Curl · Hold K Shoot.'
      : 'Kick-off! WASD move · Space Pass · Z Through · X Curl · Hold K Shoot · E Tackle.'
  );
  const [matchFinished, setMatchFinished] = useState(false);
  const [finalReport, setFinalReport] = useState<FinalMatchReport | null>(null);
  const [htTalkOpen, setHtTalkOpen] = useState(false);
  const [isExtraTime, setIsExtraTime] = useState(false);
  const [shootoutUI, setShootoutUI] = useState<ShootoutUIState | null>(null);
  const [pvpPauseSecs, setPvpPauseSecs] = useState(0);
  const [pvpPausesLeft, setPvpPausesLeft] = useState(3);
  const [webglError, setWebglError] = useState(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Live 3D Substitutions State (Single Player & Online 1v1 PvP)
  const [subsOpen, setSubsOpen] = useState(false);
  const [subsUsed, setSubsUsed] = useState(0);
  const [subOutSlot, setSubOutSlot] = useState<number | null>(null);
  const [liveStarterIds, setLiveStarterIds] = useState<string[]>(userClub.tactics.starterIds);
  const [liveBenchIds, setLiveBenchIds] = useState<string[]>(userClub.tactics.benchIds);

  // Mutable control state read cleanly inside 60fps loop
  const controlRef = useRef({
    paused: false,
    defenseSetup: 'Balanced' as DefenseSetup,
    liveTactic: 'Balanced' as LiveTactic,
    cameraMode: 'Broadcast' as CameraAngle,
    voiceCommentary: false,
    soundMuted: state.soundMuted,
    skipReplayReq: false,
    keys: new Set<string>(),
    actionQueue: [] as QueuedAction[],
    pendingSubQueue: [] as { team: 'home' | 'away'; slotIdx: number; inPlayer: Player }[],
    pendingHtBoost: null as 'fire' | 'calm' | 'defense' | null,
    pvpPauseToggleReq: null as 'pause' | 'resume' | null,
    shotCharging: false,
    shotCharge: 0,
    pressingHeld: false,
    sprintLocked: false,
    padX: 0,
    padZ: 0,
  });

  // PvP multiplayer refs
  const guestInputRef = useRef<MatchGuestInput | null>(null);
  const hostStateRef = useRef<MatchHostState | null>(null);
  const guestActionSeqRef = useRef(0);
  const lastProcessedGuestSeqRef = useRef(0);

  useEffect(() => {
    controlRef.current.sprintLocked = sprintLocked;
  }, [sprintLocked]);
  useEffect(() => {
    controlRef.current.paused = isPaused || htTalkOpen || (!isPvp && subsOpen);
  }, [isPaused, htTalkOpen, subsOpen, isPvp]);
  useEffect(() => {
    controlRef.current.soundMuted = soundMuted;
    if (soundMuted || isPaused || htTalkOpen || matchFinished) {
      soundEngine.stopCrowdAmbience();
      stopCommentarySpeech();
    } else {
      soundEngine.startCrowdAmbience();
    }
  }, [soundMuted, isPaused, htTalkOpen, matchFinished]);
  useEffect(() => {
    controlRef.current.voiceCommentary = voiceCommentary;
    if (!voiceCommentary) stopCommentarySpeech();
  }, [voiceCommentary]);
  useEffect(() => {
    controlRef.current.defenseSetup = defenseSetup;
  }, [defenseSetup]);
  useEffect(() => {
    controlRef.current.liveTactic = liveTactic;
  }, [liveTactic]);
  useEffect(() => {
    controlRef.current.cameraMode = cameraMode;
  }, [cameraMode]);

  const toggleBrowserFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.()
        .then(() => {
          setIsFullscreen(true);
          const ori = (screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
          ori?.lock?.('landscape').catch(() => {});
        })
        .catch(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => setIsFullscreen(false));
    }
  };

  useEffect(() => {
    if (!pvpConfig) return;
    if (pvpConfig.role === 'host') {
      return subscribeGuestInput(pvpConfig.room.roomCode, (inp) => {
        guestInputRef.current = inp;
      });
    } else {
      return subscribeHostState(pvpConfig.room.roomCode, (hs) => {
        hostStateRef.current = hs;
      });
    }
  }, [pvpConfig?.room.roomCode, pvpConfig?.role]);

  const queueCustomActionStr = (actionStr: string) => {
    if (isGuestClient && pvpConfig) {
      guestActionSeqRef.current += 1;
      publishGuestInput(pvpConfig.room.roomCode, {
        guestUid: pvpConfig.user.uid,
        inX: Number(controlRef.current.padX.toFixed(2)),
        inZ: Number(controlRef.current.padZ.toFixed(2)),
        sprint: controlRef.current.sprintLocked || controlRef.current.keys.has('shift'),
        press: controlRef.current.pressingHeld,
        defenseSetup: controlRef.current.defenseSetup,
        actionType: actionStr.slice(0, 20),
        actionSeq: guestActionSeqRef.current,
      });
    }
  };

  const queueAction = (
    act: 'pass' | 'shoot' | 'cross' | 'throughBall' | 'finesse' | 'tackle' | 'switch' | 'offsideTrap' | 'skill',
    power = 0.72
  ) => {
    if (isGuestClient && pvpConfig) {
      const actionStr =
        act === 'shoot' ? `shoot:${Math.round(power * 100)}` : act;
      queueCustomActionStr(actionStr);
    } else {
      if (act === 'shoot') {
        controlRef.current.actionQueue.push({ type: 'shoot', power });
      } else {
        controlRef.current.actionQueue.push({ type: act });
      }
    }
  };

  const beginShotCharge = () => {
    if (!controlRef.current.shotCharging) {
      controlRef.current.shotCharging = true;
      controlRef.current.shotCharge = 0.12;
      setShotPowerPct(12);
    }
  };

  const releaseShotCharge = () => {
    if (controlRef.current.shotCharging) {
      const pwr = Math.max(0.25, Math.min(1, controlRef.current.shotCharge));
      controlRef.current.shotCharging = false;
      controlRef.current.shotCharge = 0;
      setShotPowerPct(0);
      queueAction('shoot', pwr);
    }
  };

  // Keyboard Listeners
  useEffect(() => {
    const CAMERA_ANGLES: CameraAngle[] = ['Broadcast', 'Action Follow', 'Tactical High', 'Pitch Side'];
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (e.repeat && k === 'k') return;
      controlRef.current.keys.add(k);

      if (k === ' ' || k === 'j') queueAction('pass');
      else if (k === 'z') queueAction('throughBall');
      else if (k === 'x') queueAction('finesse');
      else if (k === 'k') beginShotCharge();
      else if (k === 'l') queueAction('cross');
      else if (k === 'e') queueAction('tackle');
      else if (k === 'c') queueAction('skill');
      else if (k === 'q') queueAction('switch');
      else if (k === 't') queueAction('offsideTrap');
      else if (k === 'v') setCameraMode((prev) => CAMERA_ANGLES[(CAMERA_ANGLES.indexOf(prev) + 1) % CAMERA_ANGLES.length]);
      else if (k === 'g') setVoiceCommentary((v) => !v);
      else if (k === 'f') controlRef.current.pressingHeld = true;
      else if (k === '1') setDefenseSetup('Low Block');
      else if (k === '2') setDefenseSetup('Balanced');
      else if (k === '3') setDefenseSetup('High Press');
      else if (k === 'h') setDockCollapsed((c) => !c);
      else if (k === 'r') setIsRotated((r) => !r);
      else if (k === 'escape' && !isPvp) setIsPaused((p) => !p);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      controlRef.current.keys.delete(k);
      if (k === 'k') releaseShotCharge();
      if (k === 'f') controlRef.current.pressingHeld = false;
    };

    const onBlur = () => {
      controlRef.current.keys.clear();
      controlRef.current.pressingHeld = false;
      controlRef.current.shotCharging = false;
      controlRef.current.shotCharge = 0;
      setShotPowerPct(0);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isPvp, isGuestClient]);

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joystickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const sx = clientX - cx;
    const sy = clientY - cy;

    const vx = isRotatedRef.current ? sy : sx;
    const vy = isRotatedRef.current ? -sx : sy;

    const maxR = 38;
    const dist = Math.hypot(vx, vy);
    const clamped = Math.min(dist, maxR);
    const nx = dist > 2 ? (vx / dist) * (clamped / maxR) : 0;
    const ny = dist > 2 ? (vy / dist) * (clamped / maxR) : 0;
    controlRef.current.padX = nx;
    controlRef.current.padZ = ny;
    setJoyKnob({ x: nx * 22, y: ny * 22 });
  };

  const resetJoystick = () => {
    controlRef.current.padX = 0;
    controlRef.current.padZ = 0;
    setJoyKnob({ x: 0, y: 0 });
  };

  const handleConfirmSub = (benchPlayerId: string) => {
    if (subOutSlot === null || subsUsed >= 5) return;
    const inPlayer = state.players[benchPlayerId];
    const outId = liveStarterIds[subOutSlot];
    const benchIdx = liveBenchIds.indexOf(benchPlayerId);
    if (!inPlayer || !outId || benchIdx < 0) return;

    const nextStarters = [...liveStarterIds];
    nextStarters[subOutSlot] = benchPlayerId;
    const nextBench = [...liveBenchIds];
    nextBench[benchIdx] = outId;

    if (isGuestClient) {
      queueCustomActionStr(`sub:${subOutSlot}:${benchIdx}`);
    } else {
      controlRef.current.pendingSubQueue.push({
        team: userIsHome ? 'home' : 'away',
        slotIdx: subOutSlot,
        inPlayer,
      });
    }
    soundEngine.click();
    setLiveStarterIds(nextStarters);
    setLiveBenchIds(nextBench);
    setSubsUsed((s) => s + 1);
    setSubOutSlot(null);
    setSubsOpen(false);
  };

  const handleRequestPvpPause = () => {
    if (!isPvp) return;
    soundEngine.click();
    if (pvpPauseSecs > 0) {
      if (isGuestClient) queueCustomActionStr('pause_res');
      else controlRef.current.pvpPauseToggleReq = 'resume';
      return;
    }
    if (pvpPausesLeft <= 0) return;
    setPvpPausesLeft((n) => Math.max(0, n - 1));
    if (isGuestClient) queueCustomActionStr('pause_req');
    else controlRef.current.pvpPauseToggleReq = 'pause';
  };

  const handleSelectHalftimeTalk = (mode: 'fire' | 'calm' | 'defense') => {
    soundEngine.click();
    soundEngine.whistle(false);
    controlRef.current.pendingHtBoost = mode;
    setHtTalkOpen(false);
  };

  // Main Three.js Scene & Simulation Lifecycle
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const skyColor =
      homeClub.stadium.lighting === 'Sunset'
        ? 0x261914
        : homeClub.stadium.lighting === 'Rain'
        ? 0x0b131e
        : 0x080d17;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.FogExp2(skyColor, homeClub.stadium.lighting === 'Rain' ? 0.0062 : 0.0042);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 450);
    camera.position.set(0, 27, 37);
    camera.lookAt(0, 0, 0);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      homeClub.stadium.lighting === 'Sunset' ? 0xfbbf24 : 0x60a5fa,
      0x143320,
      homeClub.stadium.lighting === 'Rain' ? 0.65 : 0.82
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      homeClub.stadium.lighting === 'Sunset' ? 0xffd29d : 0xffffff,
      homeClub.stadium.lighting === 'Rain' ? 1.85 : 2.18
    );
    keyLight.position.set(28, 52, 26);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 140;
    keyLight.shadow.camera.left = -62;
    keyLight.shadow.camera.right = 62;
    keyLight.shadow.camera.top = 45;
    keyLight.shadow.camera.bottom = -45;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.78);
    rimLight.position.set(-35, 32, -32);
    scene.add(rimLight);

    // Stadium Apron & Turf Pitch
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({ color: 0x0b121c, roughness: 0.95 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.03;
    apron.receiveShadow = true;
    scene.add(apron);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const turfTex = createTurfTexture(
      homeClub.stadium.turfPattern,
      homeClub.stadium.lighting,
      maxAniso
    );
    const pitchMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_HALF_L * 2 + 6, PITCH_HALF_W * 2 + 6),
      new THREE.MeshStandardMaterial({
        map: turfTex,
        roughness: 0.85,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.receiveShadow = true;
    scene.add(pitchMesh);

    // Perimeter LED Ad-Boards & Corner Flags
    const adMat = new THREE.MeshStandardMaterial({
      color: homeClub.kits.home.primary,
      emissive: homeClub.kits.home.primary,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const northBoard = new THREE.Mesh(new THREE.BoxGeometry(108, 1.0, 0.4), adMat);
    northBoard.position.set(0, 0.5, -(PITCH_HALF_W + 4.5));
    scene.add(northBoard);
    const southBoard = new THREE.Mesh(new THREE.BoxGeometry(108, 1.0, 0.4), adMat);
    southBoard.position.set(0, 0.5, PITCH_HALF_W + 4.5);
    scene.add(southBoard);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
    const flagMat = new THREE.MeshStandardMaterial({
      color: homeClub.kits.home.accent || '#F59E0B',
      side: THREE.DoubleSide,
    });
    [
      [-GOAL_LINE_X, -TOUCH_LINE_Z],
      [GOAL_LINE_X, -TOUCH_LINE_Z],
      [-GOAL_LINE_X, TOUCH_LINE_Z],
      [GOAL_LINE_X, TOUCH_LINE_Z],
    ].forEach(([fx, fz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), poleMat);
      pole.position.set(fx, 0.75, fz);
      scene.add(pole);
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), flagMat);
      pennant.position.set(fx + 0.21, 1.35, fz);
      scene.add(pennant);
    });

    // Stadium Stands + Canopy Roofs
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1a2234, roughness: 0.78, metalness: 0.12 });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: homeClub.kits.home.primary,
      emissive: homeClub.kits.home.primary,
      emissiveIntensity: 0.28,
      roughness: 0.4,
    });
    const roofLevel = Math.max(1, homeClub.stadium.upgrades.roof);
    const northH = 4 + homeClub.stadium.upgrades.northStand * 1.8;
    const southH = 4 + homeClub.stadium.upgrades.southStand * 1.8;
    const westH = 4 + homeClub.stadium.upgrades.westStand * 1.8;
    const eastH = 4 + homeClub.stadium.upgrades.eastStand * 1.8;

    const addStand = (
      w: number,
      h: number,
      d: number,
      x: number,
      z: number,
      canopyTiltX: number,
      canopyTiltZ: number
    ) => {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standMat);
      tier.position.set(x, h / 2, z);
      scene.add(tier);

      if (roofLevel > 0) {
        const canopyH = h + 3.8 + roofLevel * 0.6;
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(w * 1.02, 0.35, d * 1.15),
          roofMat
        );
        canopy.position.set(x, canopyH, z);
        canopy.rotation.x = canopyTiltX;
        canopy.rotation.z = canopyTiltZ;
        scene.add(canopy);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(w * 1.02, 0.45, 0.4),
          roofTrimMat
        );
        trim.position.set(
          x + (canopyTiltZ !== 0 ? Math.sign(x) * -d * 0.56 : 0),
          canopyH - 0.15,
          z + (canopyTiltX !== 0 ? -Math.sign(z) * d * 0.56 : 0)
        );
        if (w < d) trim.rotation.y = Math.PI / 2;
        scene.add(trim);
      }
    };

    addStand(118, northH, 14, 0, -(PITCH_HALF_W + 12), 0.14, 0);
    addStand(118, southH, 14, 0, PITCH_HALF_W + 12, -0.14, 0);
    addStand(14, westH, 76, -(PITCH_HALF_L + 12), 0, 0, -0.14);
    addStand(14, eastH, 76, PITCH_HALF_L + 12, 0, 0, 0.14);

    // Animated Spectator Crowd (InstancedMesh, zero per-frame GC)
    const CROWD_COUNT = 320;
    const crowdGeo = new THREE.BoxGeometry(0.52, 0.72, 0.38);
    const crowdInstMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
    const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdInstMat, CROWD_COUNT);
    const crowdBase = new Float32Array(CROWD_COUNT * 4); // x, y, z, phase
    const palette = [
      new THREE.Color(homeClub.kits.home.primary),
      new THREE.Color(homeClub.kits.home.secondary || '#FFFFFF'),
      new THREE.Color(awayClub.kits.away.primary),
      new THREE.Color('#E2E8F0'),
    ];
    for (let i = 0; i < CROWD_COUNT; i++) {
      let cx = 0;
      let cy = 4;
      let cz = 0;
      if (i < 110) {
        // North stand
        cx = -52 + (i / 110) * 104;
        cz = -(PITCH_HALF_W + 8 + (i % 3) * 2.4);
        cy = northH + 0.35 + (i % 3) * 0.28;
      } else if (i < 200) {
        // South stand
        const j = i - 110;
        cx = -52 + (j / 90) * 104;
        cz = PITCH_HALF_W + 8 + (j % 3) * 2.4;
        cy = southH + 0.35 + (j % 3) * 0.28;
      } else if (i < 260) {
        // West stand
        const j = i - 200;
        cz = -32 + (j / 60) * 64;
        cx = -(PITCH_HALF_L + 8 + (j % 3) * 2.4);
        cy = westH + 0.35 + (j % 3) * 0.28;
      } else {
        // East stand
        const j = i - 260;
        cz = -32 + (j / 60) * 64;
        cx = PITCH_HALF_L + 8 + (j % 3) * 2.4;
        cy = eastH + 0.35 + (j % 3) * 0.28;
      }
      crowdBase[i * 4] = cx;
      crowdBase[i * 4 + 1] = cy;
      crowdBase[i * 4 + 2] = cz;
      crowdBase[i * 4 + 3] = i * 0.43;

      _dummy.position.set(cx, cy, cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, _dummy.matrix);
      crowdMesh.setColorAt(i, palette[i % palette.length]);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    scene.add(crowdMesh);

    // Live 3D Jumbotron behind North Stand
    const jumboCanvas = document.createElement('canvas');
    jumboCanvas.width = 512;
    jumboCanvas.height = 160;
    const jumboCtx = jumboCanvas.getContext('2d')!;
    const jumboTex = new THREE.CanvasTexture(jumboCanvas);
    jumboTex.colorSpace = THREE.SRGBColorSpace;

    const redrawJumbotron = (hG: number, aG: number, minVal: number, tagText: string) => {
      jumboCtx.fillStyle = '#090D16';
      jumboCtx.fillRect(0, 0, 512, 160);
      jumboCtx.strokeStyle = '#10B981';
      jumboCtx.lineWidth = 5;
      jumboCtx.strokeRect(4, 4, 504, 152);

      // Club Accent Bars
      jumboCtx.fillStyle = homeClub.kits.home.primary;
      jumboCtx.fillRect(14, 18, 12, 74);
      jumboCtx.fillStyle = awayClub.kits.away.primary;
      jumboCtx.fillRect(486, 18, 12, 74);

      jumboCtx.fillStyle = '#F8FAFC';
      jumboCtx.font = 'bold 34px Inter, sans-serif';
      jumboCtx.textAlign = 'left';
      jumboCtx.fillText(homeClub.shortName, 38, 66);
      jumboCtx.textAlign = 'right';
      jumboCtx.fillText(awayClub.shortName, 474, 66);

      jumboCtx.fillStyle = '#FBBF24';
      jumboCtx.font = '900 48px Inter, sans-serif';
      jumboCtx.textAlign = 'center';
      jumboCtx.fillText(`${hG}  -  ${aG}`, 256, 70);

      jumboCtx.fillStyle = '#94A3B8';
      jumboCtx.font = 'bold 20px Inter, sans-serif';
      jumboCtx.fillText(tagText || `${homeClub.stadium.name.toUpperCase()} · ${minVal}'`, 256, 126);
      jumboTex.needsUpdate = true;
    };
    redrawJumbotron(0, 0, 0, 'KICK-OFF');

    const jumboScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 7.6),
      new THREE.MeshBasicMaterial({ map: jumboTex })
    );
    const jumboY = northH + 8.5;
    const jumboZ = -(PITCH_HALF_W + 17);
    jumboScreen.position.set(0, jumboY, jumboZ);
    scene.add(jumboScreen);

    const jumboFrame = new THREE.Mesh(
      new THREE.BoxGeometry(25, 8.4, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.7 })
    );
    jumboFrame.position.set(0, jumboY, jumboZ - 0.5);
    scene.add(jumboFrame);

    [-9, 9].forEach((px) => {
      const pylon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, jumboY, 8),
        standMat
      );
      pylon.position.set(px, jumboY / 2, jumboZ - 0.6);
      scene.add(pylon);
    });

    // 4 Corner Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.5 + homeClub.stadium.upgrades.floodlights * 0.3,
    });
    [
      [-PITCH_HALF_L - 8, -PITCH_HALF_W - 8],
      [PITCH_HALF_L + 8, -PITCH_HALF_W - 8],
      [-PITCH_HALF_L - 8, PITCH_HALF_W + 8],
      [PITCH_HALF_L + 8, PITCH_HALF_W + 8],
    ].forEach(([tx, tz]) => {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 24, 8), towerMat);
      pylon.position.set(tx, 12, tz);
      scene.add(pylon);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 0.5), bulbMat);
      panel.position.set(tx, 24, tz);
      panel.lookAt(0, 0, 0);
      scene.add(panel);
    });

    // Dynamic Weather Rain Particles (always allocated for smooth mid-match weather shifts)
    const initialRain = homeClub.stadium.lighting === 'Rain';
    const RAIN_COUNT = 850;
    const rainPositions = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 124;
      rainPositions[i * 3 + 1] = Math.random() * 34;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 86;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.25,
      transparent: true,
      opacity: initialRain ? 0.52 : 0,
      depthWrite: false,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = initialRain;
    scene.add(rainPoints);
    let weatherState: 'Clear' | 'Sunset' | 'Rain' = initialRain
      ? 'Rain'
      : homeClub.stadium.lighting === 'Sunset'
      ? 'Sunset'
      : 'Clear';
    let weatherTargetRain = initialRain ? 1 : 0;
    let weatherRainBlend = initialRain ? 1 : 0;
    let weatherShiftTriggered = false;
    const weatherClearSky = new THREE.Color(0x080d17);
    const weatherSunsetSky = new THREE.Color(0x261914);
    const weatherRainSky = new THREE.Color(0x0b131e);
    const weatherGoalSky = new THREE.Color(skyColor);

    // Goals with net ripple refs
    const leftGoalObj = buildGoalAssembly(homeClub.stadium.netColor, isSoftwareGl);
    leftGoalObj.goal.position.set(-GOAL_LINE_X, 0, 0);
    leftGoalObj.goal.rotation.y = Math.PI;
    scene.add(leftGoalObj.goal);

    const rightGoalObj = buildGoalAssembly(homeClub.stadium.netColor, isSoftwareGl);
    rightGoalObj.goal.position.set(GOAL_LINE_X, 0, 0);
    scene.add(rightGoalObj.goal);

    // Ball + Shadow + Zero-GC Ball Trail Pool + Active Rings + Tackle Burst
    const ballTex = createBallTexture();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 18, 16),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.42, metalness: 0.08 })
    );
    ballMesh.position.set(0, 0.32, 0);
    ballMesh.castShadow = !isSoftwareGl;
    scene.add(ballMesh);

    const TRAIL_LEN = 10;
    const trailGeo = new THREE.SphereGeometry(0.18, 8, 6);
    const trailMeshes: THREE.Mesh[] = [];
    const trailCoords = new Float32Array(TRAIL_LEN * 3);
    for (let i = 0; i < TRAIL_LEN; i++) {
      const m = new THREE.Mesh(
        trailGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      m.visible = false;
      scene.add(m);
      trailMeshes.push(m);
    }
    let trailHead = 0;
    let trailTimer = 0;

    const ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 14),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.025;
    scene.add(ballShadow);

    const activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.88, 28),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
    );
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.y = 0.035;
    scene.add(activeRing);

    const oppRing = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.86, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    oppRing.rotation.x = -Math.PI / 2;
    oppRing.position.y = 0.032;
    oppRing.visible = isPvp;
    scene.add(oppRing);

    const tackleBurst = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.8, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    tackleBurst.rotation.x = -Math.PI / 2;
    tackleBurst.position.y = 0.04;
    scene.add(tackleBurst);

    // Jersey Number Texture Cache (disposed cleanly on unmount)
    const numTextureCache = new Map<string, THREE.CanvasTexture>();
    const getNumTex = (num: number, textHex: string) => {
      const key = `${num}_${textHex}`;
      let tex = numTextureCache.get(key);
      if (!tex) {
        tex = createJerseyNumberTexture(num, textHex);
        numTextureCache.set(key, tex);
      }
      return tex;
    };

    // 22 Articulated 3D Players
    const spawnTeam = (club: Club, team: 'home' | 'away'): Actor3D[] => {
      const slots = FORMATIONS[club.tactics.formation];
      const kit = team === 'home' ? club.kits.home : club.kits.away;
      const numTextHex = getContrastingTextColor(kit.primary);

      return slots.map((slot, idx) => {
        const p: Player | undefined = state.players[club.tactics.starterIds[idx]];
        const pitchNormX = team === 'home' ? (100 - slot.y) * 0.48 : slot.y * 0.48 + 52;
        const anchorX = (pitchNormX / 100) * (PITCH_HALF_L * 2) - PITCH_HALF_L;
        const anchorZ = ((team === 'home' ? slot.x : 100 - slot.x) / 100) * (PITCH_HALF_W * 2) - PITCH_HALF_W;
        const jerseyNum = p?.jerseyNumber || idx + 1;

        const meshParts = buildCompositePlayerMesh(
          kit.primary,
          kit.secondary,
          p?.avatar.skinTone || '#E2B48D',
          p?.avatar.hairColor || '#1C1917',
          getNumTex(jerseyNum, numTextHex),
          isSoftwareGl,
          p?.avatar.facialHair || 'none',
          p?.avatar.hairStyle || 'short',
          p?.id || `${team}_${idx}`
        );
        meshParts.group.position.set(anchorX, 0, anchorZ);
        scene.add(meshParts.group);

        return {
          id: p?.id || `${team}_${idx}`,
          name: p?.name || `${club.shortName} #${idx + 1}`,
          num: jerseyNum,
          team,
          isGK: idx === 0,
          speedStat: p?.attributes.pace || 75,
          shootStat: p?.attributes.shooting || 72,
          passStat: p?.attributes.passing || 74,
          defStat: p?.attributes.defending || 70,
          anchorX,
          anchorZ,
          x: anchorX,
          z: anchorZ,
          targetX: anchorX,
          targetZ: anchorZ,
          vx: 0,
          vz: 0,
          facing: team === 'home' ? 0 : Math.PI,
          stamina: 100,
          tackleCooldown: 0,
          skillCooldown: 0,
          lungeTimer: 0,
          skillTimer: 0,
          kickTimer: 0,
          diveTimer: 0,
          diveDir: 1,
          injuredTimer: 0,
          superSubActive: false,
          stridePhase: idx * 0.7,
          ...meshParts,
        };
      });
    };

    const homeActors = spawnTeam(homeClub, 'home');
    const awayActors = spawnTeam(awayClub, 'away');
    const allActors = [...homeActors, ...awayActors];
    const userActors = userIsHome ? homeActors : awayActors;

    // On-Pitch 3D Referee (bright yellow kit, black shorts, non-colliding with ball)
    const refMeshParts = buildCompositePlayerMesh(
      '#FACC15',
      '#111827',
      '#E0B28B',
      '#1C1917',
      getNumTex(0, '#111827'),
      isSoftwareGl,
      'stubble',
      'short',
      'ref_official'
    );
    refMeshParts.backNumMesh.visible = false;
    refMeshParts.chestNumMesh.visible = false;
    refMeshParts.group.position.set(-4, 0, -10);
    scene.add(refMeshParts.group);
    const refActor: Actor3D = {
      id: 'ref_official',
      name: 'Referee',
      num: 0,
      team: 'home',
      isGK: false,
      speedStat: 82,
      shootStat: 40,
      passStat: 40,
      defStat: 40,
      anchorX: 0,
      anchorZ: -10,
      x: -4,
      z: -10,
      targetX: 0,
      targetZ: -10,
      vx: 0,
      vz: 0,
      facing: 0,
      stamina: 100,
      tackleCooldown: 0,
      skillCooldown: 0,
      lungeTimer: 0,
      skillTimer: 0,
      kickTimer: 0,
      diveTimer: 0,
      diveDir: 1,
      injuredTimer: 0,
      superSubActive: false,
      stridePhase: 0,
      ...refMeshParts,
    };

    // Sideline Physio Medic (runs onto pitch during injury treatment scenes)
    const physioParts = buildCompositePlayerMesh(
      '#F8FAFC',
      '#DC2626',
      '#D8A47F',
      '#2B2118',
      getNumTex(0, '#DC2626'),
      isSoftwareGl,
      'none',
      'fade',
      'physio_medic'
    );
    physioParts.backNumMesh.visible = false;
    physioParts.chestNumMesh.visible = false;
    const medkit = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.14),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.35 })
    );
    medkit.position.set(0.42, 0.24, 0.08);
    physioParts.torsoGroup.add(medkit);
    const medCross = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.16),
      new THREE.MeshBasicMaterial({ color: '#EF4444' })
    );
    medCross.position.copy(medkit.position);
    physioParts.torsoGroup.add(medCross);
    physioParts.group.position.set(0, 0, -TOUCH_LINE_Z - 4.2);
    physioParts.group.visible = false;
    scene.add(physioParts.group);
    const physioActor: Actor3D = {
      id: 'physio_medic',
      name: 'Physio',
      num: 0,
      team: 'home',
      isGK: false,
      speedStat: 88,
      shootStat: 20,
      passStat: 20,
      defStat: 20,
      anchorX: 0,
      anchorZ: -TOUCH_LINE_Z - 4.2,
      x: 0,
      z: -TOUCH_LINE_Z - 4.2,
      targetX: 0,
      targetZ: -TOUCH_LINE_Z - 4.2,
      vx: 0,
      vz: 0,
      facing: Math.PI / 2,
      stamina: 100,
      tackleCooldown: 0,
      skillCooldown: 0,
      lungeTimer: 0,
      skillTimer: 0,
      kickTimer: 0,
      diveTimer: 0,
      diveDir: 1,
      injuredTimer: 0,
      superSubActive: false,
      stridePhase: 0,
      ...physioParts,
    };

    let injuredActor: Actor3D | null = null;
    let physioSceneTimer = 0;

    // Zero-GC Instant Goal Replay Ring Buffer (140 frames of 22 actors [x,z,f] + ball [x,y,z])
    const REPLAY_FRAMES = 140;
    const REPLAY_STRIDE = 22 * 3 + 3;
    const replayBuf = new Float32Array(REPLAY_FRAMES * REPLAY_STRIDE);
    let replayHead = 0;
    let replayCount = 0;
    let replayPlaying = false;
    let replayPlayIdx = 0;
    let replaySampleAccum = 0;
    let replayFocusX = 0;
    let replayFocusZ = 0;

    const liveAwayBenchIds = [...awayClub.tactics.benchIds];

    let activeIdx = 9;
    let guestActiveIdx = 9;
    setActivePlayerName(`${userActors[activeIdx]?.name || 'Player'} #${userActors[activeIdx]?.num || 9}`);

    const ball = {
      x: 0,
      y: 0.32,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinZ: 0,
      owner: homeActors[9] as Actor3D | null,
      pickupDelay: 0,
      lastTouchTeam: 'home' as 'home' | 'away',
      lastKicker: homeActors[9] as Actor3D | null,
      prevKicker: null as Actor3D | null,
    };

    const simStats: MatchStats = {
      homePossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXG: 0,
      awayXG: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeCorners: 0,
      awayCorners: 0,
    };
    const matchEvents: MatchEvent[] = [];
    const goalScorers: string[] = [];
    const assists: string[] = [];
    const yellows: string[] = [];
    const reds: string[] = [];
    const yellowCounts: Record<string, number> = {};
    const ratings: Record<string, number> = {};
    allActors.forEach((a) => (ratings[a.id] = 6.5));

    const canExtraTime = Boolean(
      fixture.isKnockout ||
        fixture.competition === 'DomesticCup' ||
        fixture.competition === 'ContinentalCup' ||
        isPvp
    );

    let matchMin = 0;
    let maxMinute = 90;
    let etStarted = false;
    let htTalkTriggered = false;
    let hGoals = 0;
    let aGoals = 0;
    let htTrailing = false;
    let homePossTicks = 1;
    let awayPossTicks = 1;
    let goalResetTimer = 0;
    let goalScorerActor: Actor3D | null = null;
    let setPiece: SetPieceState | null = null;
    let netRippleLeft = 0;
    let netRippleRight = 0;
    let tackleBurstTimer = 0;
    let crowdExciteTimer = 0;
    let offsideTrapTimer = 0;
    let pvpPauseTimer = 0;
    let finished = false;
    let uiSyncAccum = 0;
    let pvpPubAccum = 0;
    let pvpSeq = 0;
    let guestInputAccum = 0;
    let prevGuestSig = '';
    let lastBannerComment = '';
    let elapsedTotal = 0;
    let lastJumboMin = -1;

    const shootout = {
      active: false,
      turnTeam: 'home' as 'home' | 'away',
      phase: 'aim' as 'aim' | 'flight' | 'result',
      round: 1,
      timer: 5.5,
      flightTimer: 0,
      aimZ: 0,
      gkDiveChoice: 0,
      kickerOrderH: 0,
      kickerOrderA: 0,
      homeDots: [] as ('score' | 'miss')[],
      awayDots: [] as ('score' | 'miss')[],
      lastKicker: null as Actor3D | null,
      lastGK: null as Actor3D | null,
    };

    soundEngine.whistle(true);
    if (!soundMuted) soundEngine.startCrowdAmbience();

    const triggerBanner = (txt: string, comment: string, spLabel?: string | null) => {
      setBannerText(txt);
      setLastComment(comment);
      lastBannerComment = comment;
      speakCommentary(comment, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
      if (spLabel !== undefined) setActiveSetPieceBanner(spLabel);
      redrawJumbotron(hGoals, aGoals, Math.floor(matchMin), txt);
      setTimeout(() => setBannerText(null), 2300);
    };

    const resetKickoff = (kickerTeam: 'home' | 'away') => {
      allActors.forEach((a) => {
        a.x = a.anchorX;
        a.z = a.anchorZ;
        a.targetX = a.anchorX;
        a.targetZ = a.anchorZ;
        a.vx = 0;
        a.vz = 0;
      });
      ball.x = 0;
      ball.y = 0.32;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      const teamArr = kickerTeam === 'home' ? homeActors : awayActors;
      ball.owner = teamArr[9] || teamArr[6];
      goalScorerActor = null;
      if (kickerTeam === (userIsHome ? 'home' : 'away')) activeIdx = 9;
      if (isPvp && kickerTeam === 'away') guestActiveIdx = 9;
    };

    const setupSetPiece = (
      type: SetPieceType,
      team: 'home' | 'away',
      x: number,
      z: number,
      curMin: number
    ) => {
      const takers = team === 'home' ? homeActors : awayActors;
      const userTeamKey = userIsHome ? 'home' : 'away';
      let takerIdx = 9;
      if (type === 'goalkick') {
        takerIdx = 0;
      } else if (type === 'penalty') {
        let bestS = -1;
        takers.forEach((a, i) => {
          if (i > 0 && a.shootStat > bestS) {
            bestS = a.shootStat;
            takerIdx = i;
          }
        });
      } else {
        let bestD = Infinity;
        takers.forEach((a, i) => {
          if (i === 0) return;
          const d = Math.hypot(a.x - x, a.z - z);
          if (d < bestD) {
            bestD = d;
            takerIdx = i;
          }
        });
      }

      const taker = takers[takerIdx];
      ball.owner = taker;
      ball.x = x;
      ball.y = 0.32;
      ball.z = z;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.pickupDelay = 0.1;

      taker.x = x;
      taker.z = z;
      taker.vx = 0;
      taker.vz = 0;
      taker.facing = team === 'home' ? 0 : Math.PI;

      if (type === 'penalty') {
        const oppTeam = team === 'home' ? awayActors : homeActors;
        const gk = oppTeam[0];
        if (gk) {
          gk.x = team === 'home' ? GOAL_LINE_X - 0.5 : -GOAL_LINE_X + 0.5;
          gk.z = 0;
          gk.vx = 0;
          gk.vz = 0;
        }
        // Push everyone else outside the box
        allActors.forEach((a) => {
          if (a === taker || a === gk) return;
          if (Math.abs(a.x) > BOX_DEPTH_X - 1 && Math.abs(a.z) < BOX_HALF_Z + 1) {
            a.x = Math.sign(x) * (BOX_DEPTH_X - 3.5);
          }
        });
      }

      if (team === userTeamKey) activeIdx = takerIdx;
      if (isPvp && team === 'away') guestActiveIdx = takerIdx;

      const labelMap: Record<SetPieceType, string> = {
        throwin: 'THROW-IN',
        corner: 'CORNER KICK',
        goalkick: 'GOAL KICK',
        freekick: 'FREE KICK',
        penalty: 'PENALTY KICK!',
      };
      const isHumanTaker = team === userTeamKey || (isPvp && team === 'away');
      setPiece = {
        type,
        team,
        x,
        z,
        takerIdx,
        timer: isHumanTaker ? (type === 'penalty' ? 6.5 : 4.2) : 1.15,
      };
      soundEngine.whistle(false);
      const clubLabel = team === 'home' ? homeClub.shortName : awayClub.shortName;
      triggerBanner(
        `${labelMap[type]} · ${clubLabel}`,
        `${curMin}' ${labelMap[type]} awarded to ${clubLabel}.`,
        `${labelMap[type]} (${clubLabel})`
      );
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const animateActorMesh = (a: Actor3D, dt: number) => {
      if (a.injuredTimer > 0) {
        a.injuredTimer = Math.max(0, a.injuredTimer - dt);
        a.group.position.set(a.x, -0.34, a.z);
        a.group.rotation.y = Math.PI / 2 - a.facing;
        a.torsoGroup.rotation.x = 0.55;
        a.torsoGroup.rotation.z = Math.sin(elapsedTotal * 5) * 0.08;
        a.leftHip.rotation.x = -1.25;
        a.rightHip.rotation.x = -0.55;
        a.leftShoulder.rotation.x = -0.75;
        a.rightShoulder.rotation.x = -0.75;
        return;
      }
      a.group.position.set(a.x, a.diveTimer > 0 ? (a.isGK ? 0.2 : 0.36) : a.lungeTimer > 0 ? 0.14 : 0, a.z);
      a.group.rotation.y = Math.PI / 2 - a.facing;

      if (a.skillTimer > 0) {
        a.skillTimer = Math.max(0, a.skillTimer - dt);
        const spinP = 1 - a.skillTimer / 0.42;
        a.torsoGroup.rotation.y = spinP * Math.PI * 2;
      } else {
        a.torsoGroup.rotation.y = 0;
      }

      if (a.lungeTimer > 0) {
        a.lungeTimer = Math.max(0, a.lungeTimer - dt);
        a.bodyRoot.rotation.x = THREE.MathUtils.lerp(a.bodyRoot.rotation.x, -1.15, 0.35);
        a.bodyRoot.rotation.z = 0;
        a.leftHip.rotation.x = 0.7;
        a.rightHip.rotation.x = -0.35;
      } else if (a.diveTimer > 0) {
        a.diveTimer = Math.max(0, a.diveTimer - dt);
        a.bodyRoot.rotation.z = a.diveDir * 1.15;
        a.bodyRoot.rotation.x = 0;
        a.leftShoulder.rotation.x = -2.2;
        a.rightShoulder.rotation.x = -2.2;
      } else {
        a.bodyRoot.rotation.x *= 0.82;
        a.bodyRoot.rotation.z *= 0.82;

        const speed = Math.hypot(a.vx, a.vz);
        if (speed > 0.5) {
          a.stridePhase += dt * speed * 1.55;
          const legAmp = Math.min(0.85, speed * 0.07);
          a.leftHip.rotation.x = Math.sin(a.stridePhase) * legAmp;
          a.rightHip.rotation.x = -Math.sin(a.stridePhase) * legAmp;
          a.leftShoulder.rotation.x = -Math.sin(a.stridePhase) * legAmp * 0.82;
          a.rightShoulder.rotation.x = Math.sin(a.stridePhase) * legAmp * 0.82;
          a.torsoGroup.rotation.x = THREE.MathUtils.lerp(
            a.torsoGroup.rotation.x,
            speed > 9.5 ? 0.24 : 0.11,
            0.2
          );
          a.bodyRoot.position.y = Math.abs(Math.sin(a.stridePhase)) * 0.06;
        } else {
          a.leftHip.rotation.x *= 0.82;
          a.rightHip.rotation.x *= 0.82;
          a.leftShoulder.rotation.x *= 0.82;
          a.rightShoulder.rotation.x *= 0.82;
          a.torsoGroup.rotation.x *= 0.85;
          a.bodyRoot.position.y *= 0.82;
        }

        if (a.kickTimer > 0) {
          a.kickTimer = Math.max(0, a.kickTimer - dt);
          const swing = Math.sin((a.kickTimer / 0.28) * Math.PI);
          a.rightHip.rotation.x = -swing * 1.35;
          a.leftShoulder.rotation.x = -swing * 0.7;
          a.torsoGroup.rotation.x = -swing * 0.18;
        }
      }
    };

    const drawRadar = () => {
      const rc = radarRef.current;
      if (!rc) return;
      const ctx = rc.getContext('2d');
      if (!ctx) return;
      const W = rc.width;
      const H = rc.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(11, 22, 16, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      ctx.beginPath();
      ctx.moveTo(W / 2, 2);
      ctx.lineTo(W / 2, H - 2);
      ctx.stroke();

      const mapX = (wx: number) => 4 + ((wx + PITCH_HALF_L) / (PITCH_HALF_L * 2)) * (W - 8);
      const mapY = (wz: number) => 4 + ((wz + PITCH_HALF_W) / (PITCH_HALF_W * 2)) * (H - 8);

      homeActors.forEach((a, idx) => {
        ctx.fillStyle = userIsHome && idx === activeIdx ? '#10B981' : homeClub.kits.home.primary;
        ctx.beginPath();
        ctx.arc(mapX(a.x), mapY(a.z), userIsHome && idx === activeIdx ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      awayActors.forEach((a, idx) => {
        ctx.fillStyle =
          (!userIsHome && idx === activeIdx) || (isPvp && idx === guestActiveIdx)
            ? '#38BDF8'
            : awayClub.kits.away.primary;
        ctx.beginPath();
        ctx.arc(mapX(a.x), mapY(a.z), !userIsHome && idx === activeIdx ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(mapX(ball.x), mapY(ball.z), 3, 0, Math.PI * 2);
      ctx.fill();
    };

    const projectNameTags = (activeP: Actor3D, oppP: Actor3D | null) => {
      if (floatingTagRef.current) {
        _projVec.set(activeP.x, 2.38, activeP.z).project(camera);
        if (_projVec.z < 1) {
          const sx = (_projVec.x * 0.5 + 0.5) * 100;
          const sy = (-_projVec.y * 0.5 + 0.5) * 100;
          floatingTagRef.current.style.left = `${sx}%`;
          floatingTagRef.current.style.top = `${sy}%`;
          floatingTagRef.current.style.opacity = '1';
        } else {
          floatingTagRef.current.style.opacity = '0';
        }
      }
      if (oppTagRef.current && oppP) {
        _oppProjVec.set(oppP.x, 2.38, oppP.z).project(camera);
        if (_oppProjVec.z < 1) {
          const ox = (_oppProjVec.x * 0.5 + 0.5) * 100;
          const oy = (-_oppProjVec.y * 0.5 + 0.5) * 100;
          oppTagRef.current.style.left = `${ox}%`;
          oppTagRef.current.style.top = `${oy}%`;
          oppTagRef.current.style.opacity = '1';
        } else {
          oppTagRef.current.style.opacity = '0';
        }
      }
    };

    const runTeamPlayerAction = (
      teamActors: Actor3D[],
      teamKey: 'home' | 'away',
      actorIdx: number,
      act: QueuedAction['type'],
      inX: number,
      inZ: number,
      curMin: number,
      shotPower = 0.72
    ): number => {
      const actor = teamActors[actorIdx] || teamActors[9];
      if (actor.ejected) return actorIdx;
      const attackDir = teamKey === 'home' ? 1 : -1;

      if (act === 'switch') {
        if (setPiece && setPiece.team === teamKey) return actorIdx;
        let bestIdx = actorIdx;
        let bestDist = Infinity;
        teamActors.forEach((ua, idx) => {
          if (idx === 0 || ua.ejected) return;
          const d = Math.hypot(ua.x - ball.x, ua.z - ball.z);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        soundEngine.click();
        return bestIdx;
      }

      if (act === 'offsideTrap') {
        offsideTrapTimer = 2.5;
        lastBannerComment = `${curMin}' Tactical Call: Offside Trap!`;
        setLastComment(lastBannerComment);
        soundEngine.click();
        return actorIdx;
      }

      if (act === 'skill' && actor.skillCooldown <= 0 && !setPiece) {
        actor.skillTimer = 0.42;
        actor.skillCooldown = 1.05;
        const oppActors = teamKey === 'home' ? awayActors : homeActors;
        oppActors.forEach((opp) => {
          if (!opp.isGK && !opp.ejected && Math.hypot(opp.x - actor.x, opp.z - actor.z) < 2.4) {
            opp.tackleCooldown = Math.max(opp.tackleCooldown, 0.75);
          }
        });
        soundEngine.click();
        lastBannerComment = `${curMin}' Smooth skill dribble by ${actor.name}!`;
        setLastComment(lastBannerComment);
        return actorIdx;
      }

      if (act === 'tackle' && ball.owner !== actor && actor.tackleCooldown <= 0 && !setPiece) {
        actor.lungeTimer = 0.34;
        actor.tackleCooldown = 0.88;
        tackleBurst.position.set(actor.x, 0.04, actor.z);
        tackleBurstTimer = 0.35;
        const distToBall = Math.hypot(actor.x - ball.x, actor.z - ball.z);
        if (distToBall < 3.6) {
          soundEngine.kick();
          const fouledVictim = ball.owner && ball.owner.team !== teamKey ? ball.owner : null;
          if (fouledVictim && Math.random() < 0.2) {
            if (teamKey === 'home') simStats.homeFouls += 1;
            else simStats.awayFouls += 1;

            const victimTeam = fouledVictim.team;
            const inTacklerBox =
              (teamKey === 'home' ? fouledVictim.x < -BOX_DEPTH_X : fouledVictim.x > BOX_DEPTH_X) &&
              Math.abs(fouledVictim.z) < BOX_HALF_Z;

            const isDirectRed = Math.random() < 0.12;
            const priorY = yellowCounts[actor.id] || 0;
            if (isDirectRed || (priorY >= 1 && Math.random() < 0.55)) {
              actor.ejected = true;
              reds.push(actor.id);
              ratings[actor.id] = Math.max(3.8, Number(((ratings[actor.id] || 6.5) - 1.5).toFixed(1)));
              matchEvents.push({
                minute: curMin,
                type: 'red',
                teamId: teamKey === 'home' ? homeClub.id : awayClub.id,
                playerId: actor.id,
                playerName: actor.name,
                text: `${curMin}' RED CARD! ${actor.name} is sent off${priorY >= 1 && !isDirectRed ? ' (2nd Yellow)' : ' for a reckless challenge'}!`,
              });
              soundEngine.cardTone(true);
              soundEngine.crowdSwell(0.85);
              triggerBanner(
                `RED CARD! ${actor.name}`,
                `${curMin}' RED CARD! ${actor.name} is marching off the pitch!`
              );
              const replacementIdx = teamActors.findIndex((t, i) => i > 0 && !t.ejected);
              if (replacementIdx !== -1) {
                if (teamKey === (userIsHome ? 'home' : 'away')) activeIdx = replacementIdx;
                if (isPvp && teamKey === 'away') guestActiveIdx = replacementIdx;
              }
            } else if (Math.random() < 0.45) {
              yellowCounts[actor.id] = 1;
              if (!yellows.includes(actor.id)) yellows.push(actor.id);
              ratings[actor.id] = Math.max(4.5, Number(((ratings[actor.id] || 6.5) - 0.3).toFixed(1)));
              matchEvents.push({
                minute: curMin,
                type: 'yellow',
                teamId: teamKey === 'home' ? homeClub.id : awayClub.id,
                playerId: actor.id,
                playerName: actor.name,
                text: `${curMin}' Yellow Card shown to ${actor.name} for a late tackle!`,
              });
              soundEngine.cardTone(false);
            }

            if (inTacklerBox) {
              const spotX = teamKey === 'home' ? -PENALTY_SPOT_X : PENALTY_SPOT_X;
              setupSetPiece('penalty', victimTeam, spotX, 0, curMin);
            } else {
              setupSetPiece('freekick', victimTeam, fouledVictim.x, fouledVictim.z, curMin);
            }
          } else {
            ball.owner = actor;
            ball.pickupDelay = 0.25;
            ball.lastTouchTeam = teamKey;
            const tComment = pickCommentary('tackle', actor.name);
            lastBannerComment = `${curMin}' ${tComment}`;
            setLastComment(lastBannerComment);
          }
          // Heavy tackle injury + physio treatment scene (single-player only so PvP stays fluid)
          if (!isPvp && !setPiece && !injuredActor && Math.random() < 0.085) {
            const oppVictim = (teamKey === 'home' ? awayActors : homeActors).find(
              (o) => !o.isGK && !o.ejected && Math.hypot(o.x - actor.x, o.z - actor.z) < 3.4
            );
            if (oppVictim) {
              injuredActor = oppVictim;
              oppVictim.injuredTimer = 4.2;
              physioSceneTimer = 4.0;
              physioActor.x = oppVictim.x;
              physioActor.z = -TOUCH_LINE_Z - 3.6;
              physioActor.group.visible = true;
              const injComment = `${curMin}' ${pickCommentary('injury', oppVictim.name)}`;
              setInjuryAlert(`${oppVictim.name} receiving physio treatment...`);
              triggerBanner(`INJURY · ${oppVictim.name}`, injComment);
              matchEvents.push({
                minute: curMin,
                type: 'injury',
                teamId: oppVictim.team === 'home' ? homeClub.id : awayClub.id,
                playerId: oppVictim.id,
                playerName: oppVictim.name,
                text: injComment,
              });
            }
          }
        }
        return actorIdx;
      }

      if (act === 'throughBall' && ball.owner === actor) {
        if (setPiece) {
          setPiece = null;
          setActiveSetPieceBanner(null);
        }
        actor.kickTimer = 0.28;
        let bestRunner: Actor3D | null = null;
        let bestRunScore = -999;
        teamActors.forEach((mate) => {
          if (mate === actor || mate.ejected || mate.isGK) return;
          const gainX = (mate.x - actor.x) * attackDir;
          const dist = Math.hypot(mate.x - actor.x, mate.z - actor.z);
          if (dist < 4 || dist > 38) return;
          const runScore = gainX * 1.4 + (mate.speedStat - 70) * 0.2 - Math.abs(mate.z - actor.z) * 0.2;
          if (runScore > bestRunScore) {
            bestRunScore = runScore;
            bestRunner = mate;
          }
        });
        ball.prevKicker = ball.lastKicker;
        ball.lastKicker = actor;
        ball.owner = null;
        ball.pickupDelay = 0.24;
        ball.lastTouchTeam = teamKey;
        ball.spinZ = 0;
        soundEngine.kick();
        if (bestRunner) {
          const r = bestRunner as Actor3D;
          const leadX = THREE.MathUtils.clamp(r.x + attackDir * 7.8, -GOAL_LINE_X + 3, GOAL_LINE_X - 3);
          const leadZ = THREE.MathUtils.clamp(r.z * 0.92, -TOUCH_LINE_Z + 2, TOUCH_LINE_Z - 2);
          const dx = leadX - ball.x;
          const dz = leadZ - ball.z;
          const d = Math.hypot(dx, dz) || 1;
          ball.vx = (dx / d) * 26.5;
          ball.vz = (dz / d) * 26.5;
          ball.vy = 1.65;
          const tbTxt = `${curMin}' ${pickCommentary('throughBall', actor.name)}`;
          lastBannerComment = tbTxt;
          setLastComment(tbTxt);
          speakCommentary(tbTxt, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
        } else {
          ball.vx = attackDir * 25;
          ball.vz = inZ * 10;
          ball.vy = 1.5;
        }
        return actorIdx;
      }

      if (act === 'finesse' && ball.owner === actor) {
        if (setPiece) {
          setPiece = null;
          setActiveSetPieceBanner(null);
        }
        actor.kickTimer = 0.3;
        const targetGoalX = attackDir * GOAL_LINE_X;
        const farCornerZ = actor.z >= 0 ? -GOAL_HALF_W + 0.85 : GOAL_HALF_W - 0.85;
        const dx = targetGoalX - ball.x;
        const dz = farCornerZ - ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const spd = 25 + (actor.shootStat - 68) * 0.14;
        ball.prevKicker = ball.lastKicker;
        ball.lastKicker = actor;
        ball.owner = null;
        ball.pickupDelay = 0.32;
        ball.lastTouchTeam = teamKey;
        ball.vx = (dx / dist) * spd;
        ball.vz = (dz / dist) * spd - Math.sign(farCornerZ) * 4.6;
        // Magnus curl bends back into far corner
        ball.spinZ = Math.sign(farCornerZ) * 11.5;
        ball.vy = 4.6;
        crowdExciteTimer = 1.5;
        const oppGK = (teamKey === 'home' ? awayActors : homeActors)[0];
        if (oppGK && dist < 34) {
          oppGK.diveTimer = 0.65;
          oppGK.diveDir = Math.sign(farCornerZ - oppGK.z) || 1;
        }
        if (teamKey === 'home') {
          simStats.homeShots += 1;
          simStats.homeXG = Number((simStats.homeXG + 0.19).toFixed(2));
        } else {
          simStats.awayShots += 1;
          simStats.awayXG = Number((simStats.awayXG + 0.19).toFixed(2));
        }
        soundEngine.kick();
        soundEngine.crowdSwell(0.75);
        const fTxt = `${curMin}' ${pickCommentary('finesse', actor.name)}`;
        lastBannerComment = fTxt;
        setLastComment(fTxt);
        speakCommentary(fTxt, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
        return actorIdx;
      }

      if ((act === 'pass' || act === 'cross') && ball.owner === actor) {
        const wasThrow = setPiece?.type === 'throwin';
        const wasCorner = setPiece?.type === 'corner';
        const wasGk = setPiece?.type === 'goalkick';
        if (setPiece) {
          setPiece = null;
          setActiveSetPieceBanner(null);
        }
        actor.kickTimer = 0.28;
        const dirX = inX !== 0 || inZ !== 0 ? inX : attackDir;
        const dirZ = inX !== 0 || inZ !== 0 ? inZ : 0;
        const dLen = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / dLen;
        const nz = dirZ / dLen;

        let bestMate: Actor3D | null = null;
        let bestScore = -999;
        teamActors.forEach((mate) => {
          if (mate === actor || mate.ejected) return;
          const dx = mate.x - actor.x;
          const dz = mate.z - actor.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2) return;
          const align = (dx * nx + dz * nz) / dist;
          const score = align * 2.3 - dist * 0.025;
          if (score > bestScore) {
            bestScore = score;
            bestMate = mate;
          }
        });

        // Offside detection on open-play forward passes
        if (bestMate && !wasThrow && !wasCorner && !wasGk) {
          const target = bestMate as Actor3D;
          const oppActors = (teamKey === 'home' ? awayActors : homeActors).filter((o) => !o.ejected);
          const oppsSorted = [...oppActors].sort((a, b) => b.x * attackDir - a.x * attackDir);
          const secondLastOpp = oppsSorted[1];
          const inOppHalf = target.x * attackDir > 0.5;
          const aheadOfBall = (target.x - ball.x) * attackDir > 0.9;
          if (
            inOppHalf &&
            aheadOfBall &&
            secondLastOpp &&
            target.x * attackDir > secondLastOpp.x * attackDir + 0.65
          ) {
            const oppTeam = teamKey === 'home' ? 'away' : 'home';
            matchEvents.push({
              minute: curMin,
              type: 'offside',
              teamId: teamKey === 'home' ? homeClub.id : awayClub.id,
              playerId: target.id,
              playerName: target.name,
              text: `${curMin}' OFFSIDE! ${target.name} caught behind the defensive line.`,
            });
            soundEngine.whistle(false);
            triggerBanner(
              `OFFSIDE! ${target.name}`,
              `${curMin}' Assistant raises the flag! ${target.name} is offside.`
            );
            setupSetPiece('freekick', oppTeam, target.x, target.z, curMin);
            return actorIdx;
          }
        }

        ball.prevKicker = ball.lastKicker;
        ball.lastKicker = actor;
        ball.owner = null;
        ball.pickupDelay = 0.22;
        ball.lastTouchTeam = teamKey;
        ball.spinZ = 0;
        soundEngine.kick();

        if (bestMate) {
          const target = bestMate as Actor3D;
          const dx = target.x - ball.x;
          const dz = target.z - ball.z;
          const dist = Math.hypot(dx, dz) || 1;
          const spd = act === 'cross' ? 27 : wasThrow ? 20 : 25;
          ball.vx = (dx / dist) * spd;
          ball.vz = (dz / dist) * spd;
          ball.vy = wasThrow ? 4.8 : act === 'cross' ? 9.6 : 1.3;
          lastBannerComment = `${curMin}' ${actor.name} ${wasThrow ? 'throws in' : act === 'cross' ? 'lofts a cross' : 'passes'} to ${target.name}.`;
        } else {
          ball.vx = nx * 24;
          ball.vz = nz * 24;
          ball.vy = act === 'cross' ? 9.0 : 1.2;
        }
        setLastComment(lastBannerComment);
        return actorIdx;
      }

      if (act === 'shoot' && ball.owner === actor) {
        const wasPenalty = setPiece?.type === 'penalty';
        if (setPiece) {
          setPiece = null;
          setActiveSetPieceBanner(null);
        }
        actor.kickTimer = 0.28;
        const targetGoalX = attackDir * GOAL_LINE_X;
        const variance = shotPower > 0.94 ? 2.6 : 1.1;
        const aimZ = THREE.MathUtils.clamp(inZ * 3.5 + (Math.random() - 0.5) * variance, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
        const dx = targetGoalX - ball.x;
        const dz = aimZ - ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const pwr = THREE.MathUtils.clamp(shotPower, 0.2, 1);
        const shotSpd = 24 + pwr * 18 + (actor.shootStat - 70) * 0.16 + (actor.superSubActive ? 2.2 : 0);

        ball.prevKicker = ball.lastKicker;
        ball.lastKicker = actor;
        ball.owner = null;
        ball.pickupDelay = 0.3;
        ball.lastTouchTeam = teamKey;
        ball.spinZ = 0;
        ball.vx = (dx / dist) * shotSpd;
        ball.vz = (dz / dist) * shotSpd;
        ball.vy = 2.4 + pwr * 4.8;
        crowdExciteTimer = 1.4;

        const oppGK = (teamKey === 'home' ? awayActors : homeActors)[0];
        if (oppGK && dist < 32) {
          oppGK.diveTimer = 0.58;
          oppGK.diveDir = Math.sign(aimZ - oppGK.z) || 1;
        }

        if (teamKey === 'home') {
          simStats.homeShots += 1;
          simStats.homeXG = Number((simStats.homeXG + (wasPenalty ? 0.76 : 0.12 + pwr * 0.14)).toFixed(2));
        } else {
          simStats.awayShots += 1;
          simStats.awayXG = Number((simStats.awayXG + (wasPenalty ? 0.76 : 0.12 + pwr * 0.14)).toFixed(2));
        }
        soundEngine.kick();
        if (pwr > 0.7 || wasPenalty) soundEngine.crowdSwell(0.75);
        lastBannerComment = `${curMin}' ${wasPenalty ? 'PENALTY STRIKE!' : 'STRIKE!'} ${actor.name} hammers it (${Math.round(pwr * 100)}% power)!`;
        setLastComment(lastBannerComment);
        return actorIdx;
      }

      return actorIdx;
    };

    const finalizeMatch = (explicitWinnerClubId?: string, penHome?: number, penAway?: number) => {
      if (finished) return;
      finished = true;
      setMinute(Math.max(90, Math.floor(matchMin)));
      setMatchFinished(true);
      setShootoutUI(null);
      soundEngine.whistle(true);
      soundEngine.stopCrowdAmbience();
      const totPoss = homePossTicks + awayPossTicks;
      simStats.homePossession = Math.round((homePossTicks / totPoss) * 100);

      // Compute MOTM & scorers report
      let bestPid = goalScorers[0] || allActors[9].id;
      let bestScore = -1;
      Object.entries(ratings).forEach(([pid, r]) => {
        if (r > bestScore) {
          bestScore = r;
          bestPid = pid;
        }
      });
      const motmPlayer = state.players[bestPid];
      const motmClub = motmPlayer ? state.clubs[motmPlayer.clubId] : userClub;
      const homeScorersList = matchEvents
        .filter((e) => e.type === 'goal' && e.teamId === homeClub.id)
        .map((e) => `${e.playerName || homeClub.shortName} ${e.minute}'`);
      const awayScorersList = matchEvents
        .filter((e) => e.type === 'goal' && e.teamId === awayClub.id)
        .map((e) => `${e.playerName || awayClub.shortName} ${e.minute}'`);

      setFinalReport({
        homeGoals: hGoals,
        awayGoals: aGoals,
        penHome,
        penAway,
        stats: { ...simStats },
        motmPlayer,
        motmClub,
        motmRating: Number(Math.max(6.5, bestScore).toFixed(1)),
        homeScorers: homeScorersList,
        awayScorers: awayScorersList,
        winnerLabel:
          explicitWinnerClubId === homeClub.id
            ? `${homeClub.name} win on penalties`
            : explicitWinnerClubId === awayClub.id
            ? `${awayClub.name} win on penalties`
            : undefined,
      });

      if (isPvp && pvpConfig && pvpConfig.role === 'host') {
        const winnerUid =
          explicitWinnerClubId === homeClub.id || (!explicitWinnerClubId && hGoals > aGoals)
            ? pvpConfig.room.hostUid
            : explicitWinnerClubId === awayClub.id || (!explicitWinnerClubId && aGoals > hGoals)
            ? pvpConfig.room.guestUid
            : null;
        publishHostState(pvpConfig.room.roomCode, {
          hostUid: pvpConfig.user.uid,
          p: allActors.flatMap((a) => [Number(a.x.toFixed(2)), Number(a.z.toFixed(2)), Number(a.facing.toFixed(2))]),
          ball: [Number(ball.x.toFixed(2)), Number(ball.y.toFixed(2)), Number(ball.z.toFixed(2)), 0, 0, 0, 0, -1],
          hScore: hGoals,
          aScore: aGoals,
          minute: Math.max(90, Math.floor(matchMin)),
          hActive: activeIdx,
          aActive: guestActiveIdx,
          seq: ++pvpSeq,
          lastComment:
            penHome !== undefined && penAway !== undefined
              ? `[FINAL:${hGoals}-${aGoals}(${penHome}-${penAway})]`
              : `[FINAL:${hGoals}-${aGoals}]`,
        });
        finishRoomMatch(pvpConfig.room.roomCode, hGoals, aGoals, winnerUid).catch(() => {});
      }

      onFinishMatch(
        {
          homeGoals: hGoals,
          awayGoals: aGoals,
          events: matchEvents,
          stats: simStats,
          playerRatings: ratings,
          goalScorerIds: goalScorers,
          assistPlayerIds: assists,
          yellowIds: yellows,
          redIds: reds,
          injuredIds: [],
          motmId: bestPid,
          winnerClubId: explicitWinnerClubId,
        },
        htTrailing
      );
    };

    const step = (dt: number) => {
      if (controlRef.current.paused || finished) return;
      elapsedTotal += dt;

      // Read local player movement input
      let localInX = controlRef.current.padX;
      let localInZ = controlRef.current.padZ;
      const keys = controlRef.current.keys;
      if (keys.has('w') || keys.has('arrowup')) localInZ -= 1;
      if (keys.has('s') || keys.has('arrowdown')) localInZ += 1;
      if (keys.has('a') || keys.has('arrowleft')) localInX -= 1;
      if (keys.has('d') || keys.has('arrowright')) localInX += 1;
      localInX = THREE.MathUtils.clamp(localInX, -1, 1);
      localInZ = THREE.MathUtils.clamp(localInZ, -1, 1);

      // Update Animated Crowd InstancedMesh
      const cheerBoost = goalResetTimer > 0 ? 1.0 : crowdExciteTimer > 0 ? 0.55 : 0.12;
      if (crowdExciteTimer > 0) crowdExciteTimer = Math.max(0, crowdExciteTimer - dt);
      for (let i = 0; i < CROWD_COUNT; i++) {
        const bx = crowdBase[i * 4];
        const by = crowdBase[i * 4 + 1];
        const bz = crowdBase[i * 4 + 2];
        const ph = crowdBase[i * 4 + 3];
        const bounce = Math.abs(Math.sin(elapsedTotal * (goalResetTimer > 0 ? 8.5 : 3.2) + ph)) * cheerBoost;
        _dummy.position.set(bx, by + bounce, bz);
        _dummy.updateMatrix();
        crowdMesh.setMatrixAt(i, _dummy.matrix);
      }
      crowdMesh.instanceMatrix.needsUpdate = true;

      // Dynamic Weather Shifting mid-match (smoothly lerps sky, fog, lighting & rain particles)
      if (!weatherShiftTriggered && matchMin >= 36 && !isPvp) {
        weatherShiftTriggered = true;
        if (weatherState === 'Rain') {
          weatherState = 'Clear';
          weatherTargetRain = 0;
          setWeatherBadge('Clear');
          const wt = pickCommentary('weatherClear');
          setLastComment(`${Math.floor(matchMin)}' ${wt}`);
          speakCommentary(wt, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
        } else {
          weatherState = 'Rain';
          weatherTargetRain = 1;
          setWeatherBadge('Rain');
          const wt = pickCommentary('weatherRain');
          setLastComment(`${Math.floor(matchMin)}' ${wt}`);
          speakCommentary(wt, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
        }
      }
      weatherRainBlend = THREE.MathUtils.lerp(weatherRainBlend, weatherTargetRain, Math.min(1, dt * 0.35));
      rainPoints.visible = weatherRainBlend > 0.02;
      rainMat.opacity = weatherRainBlend * 0.52;
      if (scene.background instanceof THREE.Color) {
        weatherGoalSky.copy(
          weatherState === 'Rain' ? weatherRainSky : weatherState === 'Sunset' ? weatherSunsetSky : weatherClearSky
        );
        scene.background.lerp(weatherGoalSky, Math.min(1, dt * 0.4));
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(scene.background);
          scene.fog.density = THREE.MathUtils.lerp(0.0042, 0.0066, weatherRainBlend);
        }
      }
      if (rainPoints.visible) {
        const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < RAIN_COUNT; i++) {
          let rx = rainPositions[i * 3] - 4.5 * dt;
          let ry = rainPositions[i * 3 + 1] - 28 * dt;
          if (ry < 0) {
            ry = 32 + Math.random() * 4;
            rx = (Math.random() - 0.5) * 124;
          }
          rainPositions[i * 3] = rx;
          rainPositions[i * 3 + 1] = ry;
        }
        attr.needsUpdate = true;
      }

      // Physio Injury Treatment Scene Update
      if (physioSceneTimer > 0 && injuredActor) {
        physioSceneTimer = Math.max(0, physioSceneTimer - dt);
        const targetX = injuredActor.x + 0.9;
        const targetZ = injuredActor.z - 0.6;
        const pdx = targetX - physioActor.x;
        const pdz = targetZ - physioActor.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd > 0.5 && physioSceneTimer > 1.2) {
          physioActor.vx = (pdx / pd) * 10.5;
          physioActor.vz = (pdz / pd) * 10.5;
          physioActor.x += physioActor.vx * dt;
          physioActor.z += physioActor.vz * dt;
          physioActor.facing = Math.atan2(pdz, pdx);
        } else if (physioSceneTimer <= 1.2) {
          physioActor.vx = 0;
          physioActor.vz = -11;
          physioActor.z -= 11 * dt;
          physioActor.facing = -Math.PI / 2;
        } else {
          physioActor.vx = 0;
          physioActor.vz = 0;
        }
        animateActorMesh(physioActor, dt);
        if (physioSceneTimer <= 0) {
          physioActor.group.visible = false;
          injuredActor = null;
          setInjuryAlert(null);
        }
      }

      // GUEST CLIENT PATH in Online 1v1 PvP
      if (isGuestClient && pvpConfig) {
        guestInputAccum += dt;
        const sprintNow = keys.has('shift') || controlRef.current.sprintLocked;
        const sig = `${localInX.toFixed(1)},${localInZ.toFixed(1)},${sprintNow},${controlRef.current.pressingHeld},${controlRef.current.defenseSetup}`;
        if ((sig !== prevGuestSig && guestInputAccum >= 0.08) || guestInputAccum >= 0.25) {
          prevGuestSig = sig;
          guestInputAccum = 0;
          publishGuestInput(pvpConfig.room.roomCode, {
            guestUid: pvpConfig.user.uid,
            inX: Number(localInX.toFixed(2)),
            inZ: Number(localInZ.toFixed(2)),
            sprint: sprintNow,
            press: controlRef.current.pressingHeld,
            defenseSetup: controlRef.current.defenseSetup,
            actionType: '',
            actionSeq: guestActionSeqRef.current,
          });
        }

        if (controlRef.current.shotCharging) {
          controlRef.current.shotCharge = Math.min(1, controlRef.current.shotCharge + dt * 1.45);
        }

        const hs = hostStateRef.current;
        if (hs && hs.p.length === 66 && hs.ball.length === 8) {
          const lerpAlpha = 1 - Math.exp(-15 * dt);
          allActors.forEach((a, idx) => {
            const base = idx * 3;
            const nx = hs.p[base];
            const nz = hs.p[base + 1];
            const nf = hs.p[base + 2];
            a.vx = (nx - a.x) / Math.max(dt, 0.016);
            a.vz = (nz - a.z) / Math.max(dt, 0.016);
            a.x = THREE.MathUtils.lerp(a.x, nx, lerpAlpha);
            a.z = THREE.MathUtils.lerp(a.z, nz, lerpAlpha);
            a.facing = nf;
            animateActorMesh(a, dt);
          });

          ball.x = THREE.MathUtils.lerp(ball.x, hs.ball[0] + hs.ball[3] * 0.03, lerpAlpha);
          ball.y = THREE.MathUtils.lerp(ball.y, hs.ball[1], lerpAlpha);
          ball.z = THREE.MathUtils.lerp(ball.z, hs.ball[2] + hs.ball[5] * 0.03, lerpAlpha);
          ball.vx = hs.ball[3];
          ball.vy = hs.ball[4];
          ball.vz = hs.ball[5];

          ballMesh.position.set(ball.x, ball.y, ball.z);
          ballShadow.position.set(ball.x, 0.025, ball.z);

          activeIdx = hs.aActive;
          guestActiveIdx = hs.hActive;
          const guestActive = awayActors[activeIdx] || awayActors[9];
          const hostActive = homeActors[hs.hActive] || homeActors[9];
          activeRing.position.set(guestActive.x, 0.035, guestActive.z);
          oppRing.position.set(hostActive.x, 0.032, hostActive.z);
          projectNameTags(guestActive, hostActive);

          if (hs.hScore !== hGoals || hs.aScore !== aGoals) {
            hGoals = hs.hScore;
            aGoals = hs.aScore;
            setHomeScore(hGoals);
            setAwayScore(aGoals);
            soundEngine.goalCheer();
            crowdExciteTimer = 2.6;
            triggerBanner('GOAL!', hs.lastComment || 'Goal scored!');
          }

          if (hs.minute !== lastJumboMin) {
            lastJumboMin = hs.minute;
            redrawJumbotron(hGoals, aGoals, hs.minute, `${homeClub.stadium.name.toUpperCase()} · ${hs.minute}'`);
          }

          uiSyncAccum += dt;
          if (uiSyncAccum >= 0.12) {
            uiSyncAccum = 0;
            setMinute(hs.minute);
            if (hs.minute > 90) setIsExtraTime(true);
            setActivePlayerName(`${guestActive.name} #${guestActive.num}`);
            setOppPlayerName(`${hostActive.name} #${hostActive.num}`);
            setShotPowerPct(controlRef.current.shotCharging ? Math.round(controlRef.current.shotCharge * 100) : 0);

            const rawComment = hs.lastComment || '';
            const pauseMatch = rawComment.match(/^\[PAUSED:(\d+)\]\s*(.*)$/);
            if (pauseMatch) {
              setPvpPauseSecs(Number(pauseMatch[1]));
              setLastComment(pauseMatch[2] || 'Tactical Pause active...');
            } else {
              setPvpPauseSecs(0);
              const penMatch = rawComment.match(/^\[PEN:([^|]*)\|([^|]*)\|(\w+)\|(\w+)\|(\d+)-(\d+)\]$/);
              if (penMatch) {
                const parseDots = (s: string): ('score' | 'miss')[] =>
                  s ? s.split('').map((c) => (c === '1' ? 'score' : 'miss')) : [];
                const hDots = parseDots(penMatch[1]);
                const aDots = parseDots(penMatch[2]);
                setShootoutUI({
                  active: true,
                  turnTeam: penMatch[3] === 'away' ? 'away' : 'home',
                  phase: penMatch[4] === 'flight' ? 'flight' : penMatch[4] === 'result' ? 'result' : 'aim',
                  round: Math.max(1, Math.min(hDots.length, aDots.length) + 1),
                  homeDots: hDots,
                  awayDots: aDots,
                  homeScore: Number(penMatch[5]),
                  awayScore: Number(penMatch[6]),
                  aimZ: 0,
                  timer: 5,
                });
                setLastComment('3D Penalty Shootout Live!');
              } else if (rawComment) {
                setShootoutUI(null);
                setLastComment(rawComment);
              }
            }
          }

          if (hs.lastComment.startsWith('[FINAL:') && !finished) {
            const fm = hs.lastComment.match(/^\[FINAL:(\d+)-(\d+)(?:\((\d+)-(\d+)\))?\]/);
            finished = true;
            setMinute(hs.minute);
            setMatchFinished(true);
            setShootoutUI(null);
            soundEngine.whistle(true);
            if (fm) {
              setFinalReport({
                homeGoals: Number(fm[1]),
                awayGoals: Number(fm[2]),
                penHome: fm[3] !== undefined ? Number(fm[3]) : undefined,
                penAway: fm[4] !== undefined ? Number(fm[4]) : undefined,
                stats: simStats,
                motmPlayer: state.players[guestActive.id],
                motmClub: awayClub,
                motmRating: 8.6,
                homeScorers: [],
                awayScorers: [],
              });
            }
          }
        }

        const guestAct = awayActors[activeIdx] || awayActors[9];
        if (shootoutUI?.active) {
          _camGoal.set(17.5, 5.0, 0);
          _camTarget.set(GOAL_LINE_X, 1.3, 0);
        } else if (controlRef.current.cameraMode === 'Broadcast') {
          _camGoal.set(ball.x * 0.65, 25.5, ball.z * 0.45 + 34);
          _camTarget.set(ball.x * 0.85, 0.5, ball.z * 0.6);
        } else {
          _camGoal.set(guestAct.x + 16, 11, guestAct.z + 14);
          _camTarget.set(ball.x * 0.5 + guestAct.x * 0.5, 1, ball.z * 0.5 + guestAct.z * 0.5);
        }
        camera.position.lerp(_camGoal, 1 - Math.exp(-5.5 * dt));
        camera.lookAt(_camTarget);
        drawRadar();
        return;
      }

      // Apply pending Live 3D Substitutions (Home or Away)
      while (controlRef.current.pendingSubQueue.length > 0) {
        const { team, slotIdx, inPlayer } = controlRef.current.pendingSubQueue.shift()!;
        const targetArr = team === 'home' ? homeActors : awayActors;
        const targetActor = targetArr[slotIdx];
        const subClub = team === 'home' ? homeClub : awayClub;
        if (targetActor && !targetActor.ejected) {
          const outName = targetActor.name;
          const isSuper =
            matchMin >= 60 &&
            (inPlayer.traits.includes('Super-Sub') ||
              inPlayer.traits.includes('Clutchness') ||
              state.specialCards.some((c) => c.playerId === inPlayer.id));

          targetActor.id = inPlayer.id;
          targetActor.name = inPlayer.name;
          targetActor.num = inPlayer.jerseyNumber;
          targetActor.speedStat = inPlayer.attributes.pace;
          targetActor.shootStat = inPlayer.attributes.shooting;
          targetActor.passStat = inPlayer.attributes.passing;
          targetActor.defStat = inPlayer.attributes.defending;
          targetActor.stamina = 100;
          targetActor.superSubActive = isSuper;
          ratings[inPlayer.id] = isSuper ? 7.1 : 6.5;

          const kit = team === 'home' ? homeClub.kits.home : awayClub.kits.away;
          const nextNumTex = getNumTex(inPlayer.jerseyNumber, getContrastingTextColor(kit.primary));
          (targetActor.backNumMesh.material as THREE.MeshBasicMaterial).map = nextNumTex;
          (targetActor.backNumMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
          (targetActor.chestNumMesh.material as THREE.MeshBasicMaterial).map = nextNumTex;
          (targetActor.chestNumMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;

          const subTxt = `${Math.floor(matchMin)}' SUB (${subClub.shortName}): ${inPlayer.name} replaces ${outName}${isSuper ? ' (Super-Sub!)' : ''}.`;
          matchEvents.push({
            minute: Math.max(1, Math.floor(matchMin)),
            type: 'sub',
            teamId: subClub.id,
            playerId: inPlayer.id,
            playerName: inPlayer.name,
            text: subTxt,
          });
          triggerBanner(`SUB: ${inPlayer.name}`, subTxt);
        }
      }

      // Apply Halftime Team Talk Boost (Single Player)
      if (controlRef.current.pendingHtBoost) {
        const mode = controlRef.current.pendingHtBoost;
        controlRef.current.pendingHtBoost = null;
        userActors.forEach((ua) => {
          if (ua.ejected) return;
          ua.stamina = Math.min(100, ua.stamina + (mode === 'calm' ? 18 : 15));
          if (mode === 'fire') {
            ua.speedStat = Math.min(99, ua.speedStat + 6);
            ua.shootStat = Math.min(99, ua.shootStat + 6);
          } else if (mode === 'calm') {
            ua.passStat = Math.min(99, ua.passStat + 7);
          } else {
            ua.defStat = Math.min(99, ua.defStat + 7);
          }
        });
        const talkLabel =
          mode === 'fire'
            ? 'FIRED UP FOR 2ND HALF!'
            : mode === 'calm'
            ? 'COMPOSED & SHARP!'
            : 'DEFENSIVE SHAPE LOCKED!';
        triggerBanner(talkLabel, `45' Manager team talk energizes ${userClub.shortName}!`);
      }

      // Handle PvP Tactical Pause Requests (Host & Guest)
      if (controlRef.current.pvpPauseToggleReq) {
        const req = controlRef.current.pvpPauseToggleReq;
        controlRef.current.pvpPauseToggleReq = null;
        if (req === 'pause') {
          pvpPauseTimer = 15;
          setPvpPauseSecs(15);
        } else {
          pvpPauseTimer = 0;
          setPvpPauseSecs(0);
        }
      }

      // Shot Power Charge Tick
      if (controlRef.current.shotCharging) {
        controlRef.current.shotCharge = Math.min(1, controlRef.current.shotCharge + dt * 1.45);
      }

      // Tackle Burst & Net Ripple Physics
      if (tackleBurstTimer > 0) {
        tackleBurstTimer = Math.max(0, tackleBurstTimer - dt);
        const p = 1 - tackleBurstTimer / 0.35;
        tackleBurst.scale.setScalar(1 + p * 2.2);
        (tackleBurst.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
      } else {
        (tackleBurst.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      if (netRippleLeft > 0) {
        netRippleLeft = Math.max(0, netRippleLeft - dt);
        const wave = Math.sin(netRippleLeft * 26) * (netRippleLeft / 1.6);
        leftGoalObj.netBox.scale.x = 1 + wave * 0.22;
        leftGoalObj.netBox.position.x = 1.05 + wave * 0.22;
      } else {
        leftGoalObj.netBox.scale.x = 1;
        leftGoalObj.netBox.position.x = 1.05;
      }
      if (netRippleRight > 0) {
        netRippleRight = Math.max(0, netRippleRight - dt);
        const wave = Math.sin(netRippleRight * 26) * (netRippleRight / 1.6);
        rightGoalObj.netBox.scale.x = 1 + wave * 0.22;
        rightGoalObj.netBox.position.x = 1.05 + wave * 0.22;
      } else {
        rightGoalObj.netBox.scale.x = 1;
        rightGoalObj.netBox.position.x = 1.05;
      }

      // Goal Celebration & Instant Goal Replay Playback
      if (goalResetTimer > 0) {
        goalResetTimer -= dt;
        if (controlRef.current.skipReplayReq) {
          controlRef.current.skipReplayReq = false;
          replayPlaying = false;
          setReplayActive(false);
          goalResetTimer = 0.01;
        }
        if (replayPlaying && replayCount > 12) {
          replayPlayIdx += dt * 32 * 0.55; // 0.55x cinematic slow-mo replay
          const frameOffset = Math.floor(replayPlayIdx);
          if (frameOffset < replayCount) {
            const oldestIdx = (replayHead - replayCount + REPLAY_FRAMES) % REPLAY_FRAMES;
            const slotIdx = (oldestIdx + frameOffset) % REPLAY_FRAMES;
            const base = slotIdx * REPLAY_STRIDE;
            for (let i = 0; i < allActors.length; i++) {
              const a = allActors[i];
              a.x = replayBuf[base + i * 3];
              a.z = replayBuf[base + i * 3 + 1];
              a.facing = replayBuf[base + i * 3 + 2];
              a.group.position.set(a.x, 0, a.z);
              a.group.rotation.y = Math.PI / 2 - a.facing;
            }
            const bBase = base + 22 * 3;
            ballMesh.position.set(replayBuf[bBase], replayBuf[bBase + 1], replayBuf[bBase + 2]);
            ballShadow.position.set(replayBuf[bBase], 0.025, replayBuf[bBase + 2]);
            const swoopAngle = elapsedTotal * 0.9 + 1.1;
            _camGoal.set(
              THREE.MathUtils.clamp(replayBuf[bBase] + Math.cos(swoopAngle) * 14, -PITCH_HALF_L + 4, PITCH_HALF_L - 4),
              6.4,
              THREE.MathUtils.clamp(replayBuf[bBase + 2] + Math.sin(swoopAngle) * 13, -PITCH_HALF_W + 4, PITCH_HALF_W - 4)
            );
            _camTarget.set(replayBuf[bBase], 1.1, replayBuf[bBase + 2]);
          } else {
            replayPlaying = false;
            setReplayActive(false);
          }
        } else {
          const focus = goalScorerActor || ball;
          const swoopAngle = elapsedTotal * 1.1;
          _camGoal.set(
            THREE.MathUtils.clamp(focus.x + Math.cos(swoopAngle) * 11, -PITCH_HALF_L + 4, PITCH_HALF_L - 4),
            5.2,
            THREE.MathUtils.clamp(focus.z + Math.sin(swoopAngle) * 11, -PITCH_HALF_W + 4, PITCH_HALF_W - 4)
          );
          _camTarget.set(focus.x, 1.2, focus.z);
          allActors.forEach((a) => animateActorMesh(a, dt));
        }
        camera.position.lerp(_camGoal, 1 - Math.exp(-4.5 * dt));
        camera.lookAt(_camTarget);

        if (goalResetTimer <= 0) {
          replayPlaying = false;
          setReplayActive(false);
          resetKickoff(ball.lastTouchTeam === 'home' ? 'away' : 'home');
        }
        drawRadar();
        if (isPvp && pvpConfig && pvpConfig.role === 'host') {
          pvpPubAccum += dt;
          if (pvpPubAccum >= 0.1) {
            pvpPubAccum = 0;
            publishHostState(pvpConfig.room.roomCode, {
              hostUid: pvpConfig.user.uid,
              p: allActors.flatMap((a) => [Number(a.x.toFixed(2)), Number(a.z.toFixed(2)), Number(a.facing.toFixed(2))]),
              ball: [
                Number(ball.x.toFixed(2)),
                Number(ball.y.toFixed(2)),
                Number(ball.z.toFixed(2)),
                Number(ball.vx.toFixed(2)),
                Number(ball.vy.toFixed(2)),
                Number(ball.vz.toFixed(2)),
                ball.owner ? (ball.owner.team === 'home' ? 1 : 2) : 0,
                ball.owner ? (ball.owner.team === 'home' ? homeActors.indexOf(ball.owner) : awayActors.indexOf(ball.owner)) : -1,
              ],
              hScore: hGoals,
              aScore: aGoals,
              minute: Math.floor(matchMin),
              hActive: activeIdx,
              aActive: guestActiveIdx,
              seq: ++pvpSeq,
              lastComment: lastBannerComment,
            });
          }
        }
        return;
      }

      const gInp = guestInputRef.current;
      const guestPlayer = isPvp ? awayActors[guestActiveIdx] || awayActors[9] : null;
      if (isPvp && gInp && gInp.actionSeq > lastProcessedGuestSeqRef.current) {
        lastProcessedGuestSeqRef.current = gInp.actionSeq;
        if (gInp.actionType === 'pause_req') {
          pvpPauseTimer = 15;
          setPvpPauseSecs(15);
        } else if (gInp.actionType === 'pause_res') {
          pvpPauseTimer = 0;
          setPvpPauseSecs(0);
        } else if (gInp.actionType.startsWith('sub:')) {
          const parts = gInp.actionType.split(':');
          const sIdx = Number(parts[1]);
          const bIdx = Number(parts[2]);
          const inPid = liveAwayBenchIds[bIdx];
          const inP = inPid ? state.players[inPid] : undefined;
          if (inP && awayActors[sIdx]) {
            liveAwayBenchIds[bIdx] = awayActors[sIdx].id;
            controlRef.current.pendingSubQueue.push({
              team: 'away',
              slotIdx: sIdx,
              inPlayer: inP,
            });
          }
        } else if (!shootout.active && pvpPauseTimer <= 0) {
          let parsedType: QueuedAction['type'] | '' = '';
          let parsedPower = 0.72;
          if (gInp.actionType.startsWith('shoot:')) {
            parsedType = 'shoot';
            parsedPower = Math.max(0.25, Math.min(1, Number(gInp.actionType.split(':')[1] || 72) / 100));
          } else if (
            gInp.actionType === 'pass' ||
            gInp.actionType === 'shoot' ||
            gInp.actionType === 'cross' ||
            gInp.actionType === 'throughBall' ||
            gInp.actionType === 'finesse' ||
            gInp.actionType === 'tackle' ||
            gInp.actionType === 'switch' ||
            gInp.actionType === 'offsideTrap' ||
            gInp.actionType === 'skill'
          ) {
            parsedType = gInp.actionType;
          }
          if (parsedType && (!setPiece || setPiece.team === 'away')) {
            guestActiveIdx = runTeamPlayerAction(
              awayActors,
              'away',
              guestActiveIdx,
              parsedType,
              gInp.inX,
              gInp.inZ,
              Math.floor(matchMin),
              parsedPower
            );
          }
        }
      }

      // PvP Tactical Pause Freeze Loop (keeps hostState publishing live)
      if (isPvp && pvpPauseTimer > 0) {
        pvpPauseTimer = Math.max(0, pvpPauseTimer - dt);
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.25) {
          uiSyncAccum = 0;
          setPvpPauseSecs(Math.ceil(pvpPauseTimer));
        }
        allActors.forEach((a) => animateActorMesh(a, 0));
        animateActorMesh(refActor, 0);
        if (pvpConfig && pvpConfig.role === 'host') {
          pvpPubAccum += dt;
          if (pvpPubAccum >= 0.12) {
            pvpPubAccum = 0;
            publishHostState(pvpConfig.room.roomCode, {
              hostUid: pvpConfig.user.uid,
              p: allActors.flatMap((a) => [Number(a.x.toFixed(2)), Number(a.z.toFixed(2)), Number(a.facing.toFixed(2))]),
              ball: [
                Number(ball.x.toFixed(2)),
                Number(ball.y.toFixed(2)),
                Number(ball.z.toFixed(2)),
                0,
                0,
                0,
                ball.owner ? (ball.owner.team === 'home' ? 1 : 2) : 0,
                ball.owner ? (ball.owner.team === 'home' ? homeActors.indexOf(ball.owner) : awayActors.indexOf(ball.owner)) : -1,
              ],
              hScore: hGoals,
              aScore: aGoals,
              minute: Math.floor(matchMin),
              hActive: activeIdx,
              aActive: guestActiveIdx,
              seq: ++pvpSeq,
              lastComment: `[PAUSED:${Math.ceil(pvpPauseTimer)}] Tactical Pause (${Math.ceil(pvpPauseTimer)}s)`,
            });
          }
        }
        return;
      }

      const userTeamKey = userIsHome ? 'home' : 'away';
      const userAttackDir = userIsHome ? 1 : -1;

      // 3D PENALTY SHOOTOUT ENGINE
      if (shootout.active) {
        const kickTeamActors = shootout.turnTeam === 'home' ? homeActors : awayActors;
        const gkTeamActors = shootout.turnTeam === 'home' ? awayActors : homeActors;
        const kickCandidates = kickTeamActors.filter((a, i) => i > 0 && !a.ejected);
        const kickerOrder = shootout.turnTeam === 'home' ? shootout.kickerOrderH : shootout.kickerOrderA;
        const kicker = kickCandidates[kickerOrder % kickCandidates.length] || kickTeamActors[9];
        const gk = gkTeamActors[0];
        shootout.lastKicker = kicker;
        shootout.lastGK = gk;

        const isHomeUserTurn = shootout.turnTeam === userTeamKey;
        const isGuestPvpTurn = isPvp && shootout.turnTeam === 'away';
        const attackerIsHuman = isHomeUserTurn || isGuestPvpTurn;
        const attInZ = isGuestPvpTurn ? gInp?.inZ ?? 0 : localInZ;
        const defIsHuman = isPvp || !isHomeUserTurn;
        const defInZ = isPvp ? (shootout.turnTeam === 'home' ? gInp?.inZ ?? 0 : localInZ) : !isHomeUserTurn ? localInZ : 0;

        // Place idle players at center circle
        allActors.forEach((a, idx) => {
          if (a === kicker || a === gk) return;
          a.x = -6 + (idx % 4) * 1.4;
          a.z = -10 + Math.floor(idx / 4) * 3.5;
          a.vx = 0;
          a.vz = 0;
          a.facing = 0;
          animateActorMesh(a, dt);
        });
        refActor.x = PENALTY_SPOT_X - 4;
        refActor.z = -9;
        refActor.facing = 0.5;
        animateActorMesh(refActor, dt);

        if (shootout.phase === 'aim') {
          kicker.x = PENALTY_SPOT_X - 1.5;
          kicker.z = 0;
          kicker.facing = 0;
          gk.x = GOAL_LINE_X - 0.5;
          gk.facing = Math.PI;
          if (defIsHuman) {
            gk.z = THREE.MathUtils.clamp(gk.z + defInZ * 2.8 * dt, -1.6, 1.6);
            if (Math.abs(defInZ) > 0.25) shootout.gkDiveChoice = Math.sign(defInZ);
          } else {
            gk.z = Math.sin(elapsedTotal * 3.4) * 0.85;
          }
          ball.x = PENALTY_SPOT_X;
          ball.y = 0.32;
          ball.z = 0;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;

          if (attackerIsHuman) {
            shootout.aimZ = THREE.MathUtils.clamp(shootout.aimZ + attInZ * 4.2 * dt, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
          }

          shootout.timer -= dt;
          let triggerShot = false;
          let shotPwr = 0.78;
          while (controlRef.current.actionQueue.length > 0) {
            const act = controlRef.current.actionQueue.shift()!;
            if (isHomeUserTurn && act.type === 'shoot') {
              triggerShot = true;
              shotPwr = act.power || 0.78;
            }
          }
          if (isGuestPvpTurn && gInp && gInp.actionSeq >= lastProcessedGuestSeqRef.current && gInp.actionType.startsWith('shoot')) {
            triggerShot = true;
            shotPwr = Number(gInp.actionType.split(':')[1] || 78) / 100;
          }
          if ((!attackerIsHuman && shootout.timer <= 3.2) || shootout.timer <= 0) {
            triggerShot = true;
            if (!attackerIsHuman) {
              shootout.aimZ = (Math.random() - 0.5) * 6.5;
              shotPwr = 0.72 + Math.random() * 0.22;
            }
          }

          if (triggerShot) {
            kicker.x = PENALTY_SPOT_X - 0.4;
            kicker.kickTimer = 0.3;
            const aimTargetZ = shootout.aimZ;
            const flightDur = 0.44 - Math.min(0.1, shotPwr * 0.08);
            ball.vx = (GOAL_LINE_X - PENALTY_SPOT_X + 0.8) / flightDur;
            ball.vz = aimTargetZ / flightDur;
            ball.vy = 2.6 + shotPwr * 2.5;
            const divePick = defIsHuman
              ? shootout.gkDiveChoice || (Math.abs(defInZ) > 0.15 ? Math.sign(defInZ) : 0)
              : Math.random() < 0.36
              ? Math.sign(aimTargetZ)
              : Math.random() < 0.5
              ? -1
              : 1;
            gk.diveDir = divePick || (Math.random() < 0.5 ? -1 : 1);
            gk.diveTimer = 0.65;
            soundEngine.kick();
            soundEngine.crowdSwell(0.9);
            shootout.phase = 'flight';
            shootout.flightTimer = 0.9;
          }
        } else if (shootout.phase === 'flight') {
          shootout.flightTimer -= dt;
          ball.x += ball.vx * dt;
          ball.z += ball.vz * dt;
          ball.y += ball.vy * dt;
          ball.vy -= 14 * dt;
          if (ball.y < 0.32) {
            ball.y = 0.32;
            ball.vy = Math.abs(ball.vy) * 0.45;
          }
          gk.z = THREE.MathUtils.clamp(gk.z + gk.diveDir * 6.2 * dt, -GOAL_HALF_W + 0.3, GOAL_HALF_W - 0.3);

          const saved =
            ball.x >= GOAL_LINE_X - 1.0 &&
            ball.x <= GOAL_LINE_X + 0.25 &&
            Math.abs(ball.z - gk.z) < 1.15 &&
            ball.y < GOAL_HEIGHT + 0.15;
          const scored =
            !saved &&
            ball.x > GOAL_LINE_X &&
            Math.abs(ball.z) < GOAL_HALF_W - 0.15 &&
            ball.y < GOAL_HEIGHT;
          const missed = !saved && !scored && (ball.x > GOAL_LINE_X + 0.45 || shootout.flightTimer <= 0);

          if (saved || scored || missed) {
            if (scored) {
              netRippleRight = 1.5;
              soundEngine.goalCheer();
              crowdExciteTimer = 2.0;
              if (shootout.turnTeam === 'home') shootout.homeDots.push('score');
              else shootout.awayDots.push('score');
              triggerBanner('PENALTY SCORED!', `${kicker.name} buries the spot-kick!`);
            } else {
              soundEngine.crowdSwell(0.75);
              if (saved) {
                ball.vx = -9;
                ball.vz += gk.diveDir * 5;
              }
              if (shootout.turnTeam === 'home') shootout.homeDots.push('miss');
              else shootout.awayDots.push('miss');
              triggerBanner(saved ? 'SAVED BY GK!' : 'OFF TARGET!', saved ? `${gk.name} makes a huge penalty save!` : `${kicker.name} misses the target!`);
            }
            shootout.phase = 'result';
            shootout.timer = 1.35;
          }
        } else if (shootout.phase === 'result') {
          shootout.timer -= dt;
          ball.x += ball.vx * dt * 0.4;
          ball.z += ball.vz * dt * 0.4;
          if (shootout.timer <= 0) {
            const hTaken = shootout.homeDots.length;
            const aTaken = shootout.awayDots.length;
            const hPen = shootout.homeDots.filter((d) => d === 'score').length;
            const aPen = shootout.awayDots.filter((d) => d === 'score').length;
            const hRem = Math.max(0, 5 - hTaken);
            const aRem = Math.max(0, 5 - aTaken);
            const decided =
              (hTaken <= 5 && aTaken <= 5 && (hPen > aPen + aRem || aPen > hPen + hRem)) ||
              (hTaken >= 5 && aTaken >= 5 && hTaken === aTaken && hPen !== aPen);

            if (decided) {
              const penWinClubId = hPen > aPen ? homeClub.id : awayClub.id;
              shootout.active = false;
              setShootoutUI(null);
              matchEvents.push({
                minute: 120,
                type: 'penalty',
                teamId: penWinClubId,
                text: `120' PENALTY SHOOTOUT: ${homeClub.shortName} ${hPen} - ${aPen} ${awayClub.shortName}. ${hPen > aPen ? homeClub.name : awayClub.name} win!`,
              });
              finalizeMatch(penWinClubId, hPen, aPen);
              return;
            }

            if (shootout.turnTeam === 'home') {
              shootout.kickerOrderH += 1;
              shootout.turnTeam = 'away';
            } else {
              shootout.kickerOrderA += 1;
              shootout.turnTeam = 'home';
              shootout.round += 1;
            }
            shootout.phase = 'aim';
            shootout.timer = 5.5;
            shootout.aimZ = 0;
            shootout.gkDiveChoice = 0;
            gk.z = 0;
            gk.diveTimer = 0;
          }
        }

        animateActorMesh(kicker, dt);
        animateActorMesh(gk, dt);
        ballMesh.position.set(ball.x, ball.y, ball.z);
        ballShadow.position.set(ball.x, 0.025, ball.z);
        _camGoal.set(17.5, 5.0, 0);
        _camTarget.set(GOAL_LINE_X, 1.3, 0);
        camera.position.lerp(_camGoal, 1 - Math.exp(-6 * dt));
        camera.lookAt(_camTarget);
        drawRadar();

        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          setShootoutUI({
            active: true,
            turnTeam: shootout.turnTeam,
            phase: shootout.phase,
            round: shootout.round,
            homeDots: [...shootout.homeDots],
            awayDots: [...shootout.awayDots],
            homeScore: shootout.homeDots.filter((d) => d === 'score').length,
            awayScore: shootout.awayDots.filter((d) => d === 'score').length,
            aimZ: shootout.aimZ,
            timer: Math.max(0, Math.ceil(shootout.timer)),
          });
        }
        if (isPvp && pvpConfig && pvpConfig.role === 'host') {
          pvpPubAccum += dt;
          if (pvpPubAccum >= 0.1) {
            pvpPubAccum = 0;
            const hStr = shootout.homeDots.map((d) => (d === 'score' ? '1' : '0')).join('');
            const aStr = shootout.awayDots.map((d) => (d === 'score' ? '1' : '0')).join('');
            const hPen = shootout.homeDots.filter((d) => d === 'score').length;
            const aPen = shootout.awayDots.filter((d) => d === 'score').length;
            publishHostState(pvpConfig.room.roomCode, {
              hostUid: pvpConfig.user.uid,
              p: allActors.flatMap((a) => [Number(a.x.toFixed(2)), Number(a.z.toFixed(2)), Number(a.facing.toFixed(2))]),
              ball: [Number(ball.x.toFixed(2)), Number(ball.y.toFixed(2)), Number(ball.z.toFixed(2)), Number(ball.vx.toFixed(2)), Number(ball.vy.toFixed(2)), Number(ball.vz.toFixed(2)), 0, -1],
              hScore: hGoals,
              aScore: aGoals,
              minute: 120,
              hActive: allActors.indexOf(kicker),
              aActive: awayActors.indexOf(gk) >= 0 ? awayActors.indexOf(gk) : 0,
              seq: ++pvpSeq,
              lastComment: `[PEN:${hStr}|${aStr}|${shootout.turnTeam}|${shootout.phase}|${hPen}-${aPen}]`,
            });
          }
        }
        return;
      }

      const prevMin = Math.floor(matchMin);
      matchMin = Math.min(maxMinute, matchMin + dt * (setPiece ? 0.25 : 1.45));
      const curMin = Math.floor(matchMin);
      if (curMin !== lastJumboMin && !setPiece) {
        lastJumboMin = curMin;
        redrawJumbotron(hGoals, aGoals, curMin, `${homeClub.stadium.name.toUpperCase()} · ${curMin}'`);
      }
      if (prevMin < 45 && curMin >= 45) {
        const ug = userIsHome ? hGoals : aGoals;
        const og = userIsHome ? aGoals : hGoals;
        htTrailing = ug < og;
        if (!isPvp && !htTalkTriggered) {
          htTalkTriggered = true;
          soundEngine.whistle(true);
          setHtTalkOpen(true);
        }
      }

      if (offsideTrapTimer > 0) offsideTrapTimer -= dt;
      if (ball.pickupDelay > 0) ball.pickupDelay -= dt;

      if (!setPiece && ball.owner && ball.owner.team === userTeamKey && !ball.owner.ejected) {
        const newIdx = userActors.indexOf(ball.owner);
        if (newIdx !== -1) activeIdx = newIdx;
      }
      if (!setPiece && isPvp && ball.owner && ball.owner.team === 'away' && !ball.owner.ejected) {
        const gIdx = awayActors.indexOf(ball.owner);
        if (gIdx !== -1) guestActiveIdx = gIdx;
      }

      if (userActors[activeIdx]?.ejected) {
        const fallbackIdx = userActors.findIndex((u, idx) => idx > 0 && !u.ejected);
        if (fallbackIdx !== -1) activeIdx = fallbackIdx;
      }
      if (isPvp && awayActors[guestActiveIdx]?.ejected) {
        const fallbackG = awayActors.findIndex((u, idx) => idx > 0 && !u.ejected);
        if (fallbackG !== -1) guestActiveIdx = fallbackG;
      }

      const activePlayer = userActors[activeIdx] || userActors[9];
      const sprinting = (keys.has('shift') || controlRef.current.sprintLocked) && activePlayer.stamina > 8;

      while (controlRef.current.actionQueue.length > 0) {
        const act = controlRef.current.actionQueue.shift()!;
        if (!setPiece || setPiece.team === userTeamKey) {
          activeIdx = runTeamPlayerAction(
            userActors,
            userTeamKey,
            activeIdx,
            act.type,
            localInX,
            localInZ,
            curMin,
            act.power
          );
        }
      }

      // Set-Piece Timer & Auto-Restart
      if (setPiece) {
        setPiece.timer -= dt;
        const takers = setPiece.team === 'home' ? homeActors : awayActors;
        const taker = takers[setPiece.takerIdx] || takers[9];
        taker.x = setPiece.x;
        taker.z = setPiece.z;
        taker.vx = 0;
        taker.vz = 0;
        if (setPiece.team === userTeamKey && (Math.abs(localInX) > 0.1 || Math.abs(localInZ) > 0.1)) {
          taker.facing = Math.atan2(localInZ, localInX);
        }
        if (setPiece.timer <= 0) {
          const spAct: QueuedAction['type'] =
            setPiece.type === 'penalty' || setPiece.type === 'freekick'
              ? 'shoot'
              : setPiece.type === 'corner'
              ? 'cross'
              : 'pass';
          runTeamPlayerAction(
            takers,
            setPiece.team,
            setPiece.takerIdx,
            spAct,
            setPiece.team === 'home' ? 1 : -1,
            (Math.random() - 0.5) * 0.6,
            curMin,
            0.78
          );
        }
      }

      // Move User Active Player
      if (activePlayer.tackleCooldown > 0) activePlayer.tackleCooldown -= dt;
      if (activePlayer.skillCooldown > 0) activePlayer.skillCooldown -= dt;
      if (setPiece && setPiece.team === userTeamKey && activeIdx === setPiece.takerIdx) {
        activePlayer.vx = 0;
        activePlayer.vz = 0;
      } else if (activePlayer.lungeTimer > 0) {
        activePlayer.vx = Math.cos(activePlayer.facing) * 16.5;
        activePlayer.vz = Math.sin(activePlayer.facing) * 16.5;
      } else if (activePlayer.skillTimer > 0) {
        activePlayer.vx = Math.cos(activePlayer.facing) * 14.0;
        activePlayer.vz = Math.sin(activePlayer.facing) * 14.0;
      } else if (Math.abs(localInX) > 0.05 || Math.abs(localInZ) > 0.05) {
        const len = Math.hypot(localInX, localInZ);
        const superBoost = activePlayer.superSubActive ? 1.07 : 1.0;
        const topSpd = (9.4 + (activePlayer.speedStat - 70) * 0.06) * (sprinting ? 1.32 : 1.0) * superBoost;
        activePlayer.vx = (localInX / len) * topSpd;
        activePlayer.vz = (localInZ / len) * topSpd;
        activePlayer.facing = Math.atan2(activePlayer.vz, activePlayer.vx);
        if (sprinting) activePlayer.stamina = Math.max(0, activePlayer.stamina - dt * 15);
      } else {
        activePlayer.vx *= 0.8;
        activePlayer.vz *= 0.8;
        activePlayer.stamina = Math.min(100, activePlayer.stamina + dt * 6);
      }

      // Move Remote Guest Active Player in PvP
      if (isPvp && guestPlayer) {
        if (guestPlayer.tackleCooldown > 0) guestPlayer.tackleCooldown -= dt;
        if (guestPlayer.skillCooldown > 0) guestPlayer.skillCooldown -= dt;
        const gx = gInp?.inX ?? 0;
        const gz = gInp?.inZ ?? 0;
        const gSprint = Boolean(gInp?.sprint && guestPlayer.stamina > 8);
        if (setPiece && setPiece.team === 'away' && guestActiveIdx === setPiece.takerIdx) {
          guestPlayer.vx = 0;
          guestPlayer.vz = 0;
        } else if (guestPlayer.lungeTimer > 0) {
          guestPlayer.vx = Math.cos(guestPlayer.facing) * 16.5;
          guestPlayer.vz = Math.sin(guestPlayer.facing) * 16.5;
        } else if (guestPlayer.skillTimer > 0) {
          guestPlayer.vx = Math.cos(guestPlayer.facing) * 14.0;
          guestPlayer.vz = Math.sin(guestPlayer.facing) * 14.0;
        } else if (Math.abs(gx) > 0.05 || Math.abs(gz) > 0.05) {
          const len = Math.hypot(gx, gz);
          const topSpd = (9.4 + (guestPlayer.speedStat - 70) * 0.06) * (gSprint ? 1.32 : 1.0);
          guestPlayer.vx = (gx / len) * topSpd;
          guestPlayer.vz = (gz / len) * topSpd;
          guestPlayer.facing = Math.atan2(guestPlayer.vz, guestPlayer.vx);
          if (gSprint) guestPlayer.stamina = Math.max(0, guestPlayer.stamina - dt * 15);
        } else {
          guestPlayer.vx *= 0.8;
          guestPlayer.vz *= 0.8;
          guestPlayer.stamina = Math.min(100, guestPlayer.stamina + dt * 6);
        }
      }

      // Defense setups for both teams
      const homeDefShift =
        controlRef.current.defenseSetup === 'Low Block'
          ? -11
          : controlRef.current.defenseSetup === 'High Press'
          ? 10
          : 0;
      const awayDefShift =
        isPvp && gInp
          ? gInp.defenseSetup === 'Low Block'
            ? 11
            : gInp.defenseSetup === 'High Press'
            ? -10
            : 0
          : !userIsHome
          ? -homeDefShift
          : 0;

      // Determine closest AI presser + passing-lane interceptor per team
      const findPresserPair = (teamList: Actor3D[]) => {
        let first: Actor3D | null = null;
        let second: Actor3D | null = null;
        let d1 = Infinity;
        let d2 = Infinity;
        for (const a of teamList) {
          if (a.isGK || a.ejected || a === activePlayer || (isPvp && a === guestPlayer)) continue;
          const d = Math.hypot(a.x - ball.x, a.z - ball.z);
          if (d < d1) {
            d2 = d1;
            second = first;
            d1 = d;
            first = a;
          } else if (d < d2) {
            d2 = d;
            second = a;
          }
        }
        return { first, second };
      };
      const homePair = findPresserPair(homeActors);
      const awayPair = findPresserPair(awayActors);

      const updateActorAI = (a: Actor3D) => {
        if (a.ejected) {
          const benchX = a.team === 'home' ? -6 : 6;
          const benchZ = -TOUCH_LINE_Z - 3.6;
          const dx = benchX - a.x;
          const dz = benchZ - a.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.5) {
            a.vx = (dx / dist) * 5.0;
            a.vz = (dz / dist) * 5.0;
            a.facing = Math.atan2(a.vz, a.vx);
          } else {
            a.vx = 0;
            a.vz = 0;
          }
          return;
        }
        if (a === activePlayer || (isPvp && a === guestPlayer)) return;
        if (setPiece && ball.owner === a) return;
        const attackDir = a.team === 'home' ? 1 : -1;
        const isUserTeam = a.team === userTeamKey;

        if (a.tackleCooldown > 0) a.tackleCooldown -= dt;
        if (a.skillCooldown > 0) a.skillCooldown -= dt;

        if (a.isGK) {
          const gkX = a.team === 'home' ? -GOAL_LINE_X + 0.8 : GOAL_LINE_X - 0.8;
          const targetZ = THREE.MathUtils.clamp(ball.z * 0.45, -GOAL_HALF_W + 0.4, GOAL_HALF_W - 0.4);
          a.vx = (gkX - a.x) * 4.5;
          a.vz = (targetZ - a.z) * 5.2;
          a.facing = a.team === 'home' ? 0 : Math.PI;
          return;
        }

        // AI Ball-Carrier Decision Making (smart open passing lanes + shooting)
        if (ball.owner === a) {
          const goalX = attackDir * GOAL_LINE_X;
          const distGoal = Math.hypot(goalX - a.x, -a.z);
          if (distGoal < 24 && Math.random() < dt * 2.2) {
            a.kickTimer = 0.28;
            const dx = goalX - a.x;
            const dz = (Math.random() - 0.5) * 5.8 - a.z;
            const d = Math.hypot(dx, dz) || 1;
            ball.prevKicker = ball.lastKicker;
            ball.lastKicker = a;
            ball.owner = null;
            ball.pickupDelay = 0.3;
            ball.lastTouchTeam = a.team;
            ball.vx = (dx / d) * 31;
            ball.vz = (dz / d) * 31;
            ball.vy = 4.2;
            crowdExciteTimer = 1.2;
            if (a.team === 'home') {
              simStats.homeShots += 1;
              simStats.homeXG = Number((simStats.homeXG + 0.14).toFixed(2));
            } else {
              simStats.awayShots += 1;
              simStats.awayXG = Number((simStats.awayXG + 0.14).toFixed(2));
            }
            soundEngine.kick();
            lastBannerComment = `${curMin}' ${a.name} fires a strike on goal!`;
            setLastComment(lastBannerComment);
            return;
          }

          if (Math.random() < dt * 1.4) {
            const mates = a.team === 'home' ? homeActors : awayActors;
            const opps = a.team === 'home' ? awayActors : homeActors;
            let bestTarget: Actor3D | null = null;
            let bestScore = -999;

            for (let m = 1; m < mates.length; m++) {
              const cand = mates[m];
              if (cand === a || cand.ejected) continue;
              const dx = cand.x - a.x;
              const dz = cand.z - a.z;
              const d = Math.hypot(dx, dz);
              if (d < 4 || d > 36) continue;

              // Check passing lane openness against opponents
              let minOppDist = 99;
              let laneBlocked = 0;
              for (const o of opps) {
                const od = Math.hypot(o.x - cand.x, o.z - cand.z);
                if (od < minOppDist) minOppDist = od;
                const proj = ((o.x - a.x) * dx + (o.z - a.z) * dz) / (d * d);
                if (proj > 0.08 && proj < 0.95) {
                  const px = a.x + dx * proj;
                  const pz = a.z + dz * proj;
                  if (Math.hypot(o.x - px, o.z - pz) < 2.3) laneBlocked += 1;
                }
              }
              const forwardGain = dx * attackDir * 0.12;
              const score = forwardGain + Math.min(minOppDist, 10) * 0.45 - laneBlocked * 3.5;
              if (score > bestScore) {
                bestScore = score;
                bestTarget = cand;
              }
            }

            if (bestTarget && bestScore > -1) {
              a.kickTimer = 0.26;
              const dx = bestTarget.x - a.x;
              const dz = bestTarget.z - a.z;
              const d = Math.hypot(dx, dz) || 1;
              ball.prevKicker = ball.lastKicker;
              ball.lastKicker = a;
              ball.owner = null;
              ball.pickupDelay = 0.25;
              ball.lastTouchTeam = a.team;
              ball.vx = (dx / d) * 23;
              ball.vz = (dz / d) * 23;
              ball.vy = 1.3;
              soundEngine.kick();
              return;
            }
          }

          const dx = goalX - a.x;
          const dz = -a.z * 0.3;
          const d = Math.hypot(dx, dz) || 1;
          a.vx = (dx / d) * 8.4;
          a.vz = (dz / d) * 8.4;
          a.facing = Math.atan2(a.vz, a.vx);
          return;
        }

        // Defending & Off-Ball Positioning with Live Tactical Instructions
        const ballShift = ball.x * 0.36;
        const trapShift = isUserTeam && offsideTrapTimer > 0 ? 9 * userAttackDir : 0;
        const teamDefShift = a.team === 'home' ? homeDefShift : awayDefShift;
        const tac = isUserTeam ? controlRef.current.liveTactic : 'Balanced';
        const tacXShift =
          tac === 'High Line'
            ? 8.5 * userAttackDir
            : tac === 'Counter'
            ? -7.5 * userAttackDir
            : tac === 'Keep Ball'
            ? -1.5 * userAttackDir
            : 0;
        const tacZScale = tac === 'Wing Play' ? 1.24 : tac === 'Keep Ball' ? 0.78 : 1.0;
        let destX = THREE.MathUtils.clamp(
          a.anchorX + ballShift + teamDefShift + trapShift + tacXShift,
          -GOAL_LINE_X + 3,
          GOAL_LINE_X - 3
        );
        let destZ = THREE.MathUtils.clamp(
          a.anchorZ * tacZScale + ball.z * 0.25,
          -TOUCH_LINE_Z + 2,
          TOUCH_LINE_Z - 2
        );

        const pair = a.team === 'home' ? homePair : awayPair;
        const distBall = Math.hypot(ball.x - a.x, ball.z - a.z);
        const oppHasBall = ball.owner !== null && ball.owner.team !== a.team;
        const teamPressing =
          (isUserTeam && controlRef.current.pressingHeld) ||
          (isPvp && a.team === 'away' && Boolean(gInp?.press));

        let urgent = false;
        if (oppHasBall && !setPiece) {
          if (a === pair.first && (distBall < 15 || teamPressing)) {
            destX = ball.x;
            destZ = ball.z;
            urgent = true;
            // Clean AI standing tackle attempt when close
            if (distBall < 1.6 && a.tackleCooldown <= 0 && Math.random() < dt * 2.5) {
              a.tackleCooldown = 1.4;
              ball.owner = a;
              ball.pickupDelay = 0.25;
              ball.lastTouchTeam = a.team;
              soundEngine.kick();
            }
          } else if (a === pair.second && ball.owner) {
            // Passing-lane shadow between ball carrier and own goal center
            const ownGoalX = a.team === 'home' ? -GOAL_LINE_X : GOAL_LINE_X;
            destX = THREE.MathUtils.lerp(ball.owner.x, ownGoalX, 0.28);
            destZ = THREE.MathUtils.lerp(ball.owner.z, 0, 0.25);
            urgent = true;
          }
        } else if (!ball.owner && a === pair.first && distBall < 16) {
          destX = ball.x;
          destZ = ball.z;
          urgent = true;
        }

        const dx = destX - a.x;
        const dz = destZ - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.6) {
          const spd = urgent ? 9.1 : 7.4;
          a.vx = (dx / dist) * spd;
          a.vz = (dz / dist) * spd;
          a.facing = Math.atan2(a.vz, a.vx);
        } else {
          a.vx *= 0.8;
          a.vz *= 0.8;
        }
      };

      allActors.forEach((a) => {
        updateActorAI(a);
        if (a.ejected) {
          a.x = THREE.MathUtils.clamp(a.x + a.vx * dt, -PITCH_HALF_L - 2, PITCH_HALF_L + 2);
          a.z = THREE.MathUtils.clamp(a.z + a.vz * dt, -TOUCH_LINE_Z - 5, PITCH_HALF_W + 2);
        } else {
          a.x = THREE.MathUtils.clamp(a.x + a.vx * dt, -PITCH_HALF_L - 0.5, PITCH_HALF_L + 0.5);
          a.z = THREE.MathUtils.clamp(a.z + a.vz * dt, -PITCH_HALF_W - 0.5, PITCH_HALF_W + 0.5);
        }
        animateActorMesh(a, dt);
      });

      // Update On-Pitch 3D Referee tracking play cleanly behind ball carrier
      {
        const refGoalX = THREE.MathUtils.clamp(ball.x - Math.sign(ball.vx || 1) * 11, -GOAL_LINE_X + 5, GOAL_LINE_X - 5);
        const refGoalZ = THREE.MathUtils.clamp(ball.z * 0.55 - 8.5, -TOUCH_LINE_Z + 3, TOUCH_LINE_Z - 3);
        const rdx = refGoalX - refActor.x;
        const rdz = refGoalZ - refActor.z;
        const rdist = Math.hypot(rdx, rdz);
        if (rdist > 1.2) {
          refActor.vx = (rdx / rdist) * 6.8;
          refActor.vz = (rdz / rdist) * 6.8;
        } else {
          refActor.vx *= 0.85;
          refActor.vz *= 0.85;
        }
        refActor.x += refActor.vx * dt;
        refActor.z += refActor.vz * dt;
        refActor.facing = Math.atan2(ball.z - refActor.z, ball.x - refActor.x);
        animateActorMesh(refActor, dt);
      }

      activeRing.position.set(activePlayer.x, 0.035, activePlayer.z);
      (activeRing.material as THREE.MeshBasicMaterial).color.setHex(
        ball.owner?.team === userTeamKey ? 0x10b981 : 0xf59e0b
      );
      if (isPvp && guestPlayer) {
        oppRing.position.set(guestPlayer.x, 0.032, guestPlayer.z);
      }
      projectNameTags(activePlayer, guestPlayer);

      // Ball Physics & Set-Piece Out-of-Bounds Detection
      if (ball.owner) {
        ball.x = ball.owner.x + Math.cos(ball.owner.facing) * 0.72;
        ball.z = ball.owner.z + Math.sin(ball.owner.facing) * 0.72;
        ball.y = 0.32;
        ball.vx = ball.owner.vx;
        ball.vz = ball.owner.vz;
        if (ball.owner.team === 'home') homePossTicks++;
        else awayPossTicks++;
      } else {
        ball.x += ball.vx * dt;
        ball.z += ball.vz * dt;
        ball.y += ball.vy * dt;
        ball.vy -= 18 * dt;
        // Magnus lateral curl force on finesse shots
        if (Math.abs(ball.spinZ) > 0.1 && ball.y > 0.34) {
          ball.vz += ball.spinZ * dt;
          ball.spinZ *= Math.pow(0.55, dt);
        }
        if (ball.y <= 0.32) {
          ball.y = 0.32;
          ball.vy = Math.abs(ball.vy) > 1.8 ? -ball.vy * 0.48 : 0;
          ball.vx *= Math.pow(0.28, dt);
          ball.vz *= Math.pow(0.28, dt);
          ball.spinZ *= 0.4;
        }

        const hitPostOrBar =
          Math.abs(ball.x) > GOAL_LINE_X - 0.35 &&
          Math.abs(ball.x) < GOAL_LINE_X + 0.55 &&
          ((Math.abs(Math.abs(ball.z) - GOAL_HALF_W) < 0.42 && ball.y < GOAL_HEIGHT + 0.32) ||
            (Math.abs(ball.z) < GOAL_HALF_W && Math.abs(ball.y - GOAL_HEIGHT) < 0.36));

        const inGoalMouthZ = Math.abs(ball.z) < GOAL_HALF_W - 0.2 && ball.y < GOAL_HEIGHT;
        if (hitPostOrBar) {
          ball.vx = -Math.sign(ball.x) * Math.max(8, Math.abs(ball.vx) * 0.55);
          ball.x = Math.sign(ball.x) * (GOAL_LINE_X - 0.55);
          ball.vz += (Math.random() - 0.5) * 8;
          ball.vy = Math.abs(ball.vy) * 0.5 + 2.2;
          crowdExciteTimer = 1.6;
          soundEngine.postClank();
          soundEngine.crowdSwell(0.85);
          triggerBanner('OFF THE WOODWORK!', `${curMin}' CLANG! ${ball.lastKicker?.name || 'The striker'} rattles the woodwork!`);
        } else if (ball.x > GOAL_LINE_X && inGoalMouthZ) {
          hGoals += 1;
          simStats.homeShotsOnTarget += 1;
          netRippleRight = 1.6;
          crowdExciteTimer = 2.8;
          setHomeScore(hGoals);
          soundEngine.goalCheer();
          goalResetTimer = isPvp ? 2.5 : 4.2;
          if (!isPvp && replayCount > 24) {
            replayPlaying = true;
            replayPlayIdx = 0;
            replayFocusX = ball.x;
            replayFocusZ = ball.z;
            setReplayActive(true);
          }
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.spinZ = 0;
          ball.x = GOAL_LINE_X + 1.0;
          const scorer =
            ball.lastKicker?.team === 'home'
              ? ball.lastKicker
              : homeActors.find((a) => a.team === 'home' && !a.isGK) || homeActors[9];
          goalScorerActor = scorer || null;
          const assister =
            ball.prevKicker && ball.prevKicker.team === 'home' && ball.prevKicker.id !== scorer?.id
              ? ball.prevKicker
              : undefined;
          triggerBanner(
            `GOAL! ${scorer?.name || homeClub.name}`,
            `${curMin}' ${pickCommentary('goal', scorer?.name || homeClub.name)}`
          );
          matchEvents.push({
            minute: curMin,
            type: 'goal',
            teamId: homeClub.id,
            playerId: scorer?.id,
            playerName: scorer?.name,
            secondaryPlayerName: assister?.name,
            text: `${curMin}' GOAL! ${scorer?.name || homeClub.shortName} scores for ${homeClub.name}!`,
          });
          if (scorer) {
            goalScorers.push(scorer.id);
            ratings[scorer.id] = Math.min(10, Number(((ratings[scorer.id] || 6.5) + 1.2).toFixed(1)));
          }
          if (assister) assists.push(assister.id);
          if (isPvp && pvpConfig) updateRoomScore(pvpConfig.room.roomCode, hGoals, aGoals, curMin);
        } else if (ball.x < -GOAL_LINE_X && inGoalMouthZ) {
          aGoals += 1;
          simStats.awayShotsOnTarget += 1;
          netRippleLeft = 1.6;
          crowdExciteTimer = 2.8;
          setAwayScore(aGoals);
          soundEngine.goalCheer();
          goalResetTimer = isPvp ? 2.5 : 4.2;
          if (!isPvp && replayCount > 24) {
            replayPlaying = true;
            replayPlayIdx = 0;
            replayFocusX = ball.x;
            replayFocusZ = ball.z;
            setReplayActive(true);
          }
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.spinZ = 0;
          ball.x = -GOAL_LINE_X - 1.0;
          const scorer =
            ball.lastKicker?.team === 'away'
              ? ball.lastKicker
              : awayActors.find((a) => a.team === 'away' && !a.isGK) || awayActors[9];
          goalScorerActor = scorer || null;
          const assister =
            ball.prevKicker && ball.prevKicker.team === 'away' && ball.prevKicker.id !== scorer?.id
              ? ball.prevKicker
              : undefined;
          triggerBanner(
            `GOAL! ${scorer?.name || awayClub.name}`,
            `${curMin}' ${pickCommentary('goal', scorer?.name || awayClub.name)}`
          );
          matchEvents.push({
            minute: curMin,
            type: 'goal',
            teamId: awayClub.id,
            playerId: scorer?.id,
            playerName: scorer?.name,
            secondaryPlayerName: assister?.name,
            text: `${curMin}' GOAL! ${scorer?.name || awayClub.shortName} strikes for ${awayClub.name}!`,
          });
          if (scorer) {
            goalScorers.push(scorer.id);
            ratings[scorer.id] = Math.min(10, Number(((ratings[scorer.id] || 6.5) + 1.2).toFixed(1)));
          }
          if (assister) assists.push(assister.id);
          if (isPvp && pvpConfig) updateRoomScore(pvpConfig.room.roomCode, hGoals, aGoals, curMin);
        } else if (Math.abs(ball.x) > GOAL_LINE_X + 0.35 && !setPiece) {
          // Crossed Endline outside Goal Mouth -> Corner or Goal Kick
          const crossedRight = ball.x > 0;
          const cornerTeam: 'home' | 'away' = crossedRight ? 'home' : 'away';
          if (ball.lastTouchTeam !== cornerTeam) {
            if (cornerTeam === 'home') simStats.homeCorners += 1;
            else simStats.awayCorners += 1;
            matchEvents.push({
              minute: curMin,
              type: 'corner',
              teamId: cornerTeam === 'home' ? homeClub.id : awayClub.id,
              text: `${curMin}' Corner kick won by ${cornerTeam === 'home' ? homeClub.shortName : awayClub.shortName}.`,
            });
            setupSetPiece(
              'corner',
              cornerTeam,
              crossedRight ? GOAL_LINE_X - 0.5 : -GOAL_LINE_X + 0.5,
              ball.z >= 0 ? TOUCH_LINE_Z - 0.5 : -TOUCH_LINE_Z + 0.5,
              curMin
            );
          } else {
            const gkTeam: 'home' | 'away' = crossedRight ? 'away' : 'home';
            setupSetPiece(
              'goalkick',
              gkTeam,
              crossedRight ? GOAL_LINE_X - 4.8 : -GOAL_LINE_X + 4.8,
              Math.sign(ball.z || 1) * 4.2,
              curMin
            );
          }
        } else if (Math.abs(ball.z) > TOUCH_LINE_Z + 0.35 && !setPiece) {
          // Crossed Touchline -> Throw-In
          const throwTeam: 'home' | 'away' = ball.lastTouchTeam === 'home' ? 'away' : 'home';
          setupSetPiece(
            'throwin',
            throwTeam,
            THREE.MathUtils.clamp(ball.x, -GOAL_LINE_X + 2.5, GOAL_LINE_X - 2.5),
            Math.sign(ball.z) * (TOUCH_LINE_Z - 0.25),
            curMin
          );
        }

        if (!setPiece && ball.pickupDelay <= 0 && ball.y < 1.65) {
          for (const actor of allActors) {
            if (actor.ejected) continue;
            const d = Math.hypot(actor.x - ball.x, actor.z - ball.z);
            if (d < (actor.isGK ? 1.85 : 1.08)) {
              ball.owner = actor;
              ball.lastTouchTeam = actor.team;
              if (actor.isGK) {
                const isLowFast = ball.y < 1.15 && Math.hypot(ball.vx, ball.vz) > 15;
                if (isLowFast) {
                  actor.diveTimer = 0.55;
                  actor.diveDir = Math.sign(ball.z - actor.z) || 1;
                }
                if (actor.team === 'home') simStats.awayShotsOnTarget += 1;
                else simStats.homeShotsOnTarget += 1;
                soundEngine.crowdSwell(isLowFast ? 0.8 : 0.65);
                const svTxt = `${curMin}' ${pickCommentary(isLowFast ? 'slideSave' : 'save', actor.name)}`;
                lastBannerComment = svTxt;
                setLastComment(svTxt);
                speakCommentary(svTxt, controlRef.current.voiceCommentary, controlRef.current.soundMuted);
              }
              break;
            }
          }
        }
      }

      // Record Instant Goal Replay Ring Buffer (~30Hz, zero GC)
      replaySampleAccum += dt;
      if (replaySampleAccum >= 0.032) {
        replaySampleAccum = 0;
        const base = replayHead * REPLAY_STRIDE;
        for (let i = 0; i < allActors.length; i++) {
          const a = allActors[i];
          replayBuf[base + i * 3] = a.x;
          replayBuf[base + i * 3 + 1] = a.z;
          replayBuf[base + i * 3 + 2] = a.facing;
        }
        const bBase = base + 22 * 3;
        replayBuf[bBase] = ball.x;
        replayBuf[bBase + 1] = ball.y;
        replayBuf[bBase + 2] = ball.z;
        replayHead = (replayHead + 1) % REPLAY_FRAMES;
        if (replayCount < REPLAY_FRAMES) replayCount += 1;
      }

      // Ball & Zero-GC Trail Mesh Updates
      ballMesh.position.set(ball.x, ball.y, ball.z);
      ballMesh.rotation.z -= ball.vx * dt * 0.9;
      ballMesh.rotation.x += ball.vz * dt * 0.9;
      ballShadow.position.set(ball.x, 0.025, ball.z);
      ballShadow.scale.setScalar(Math.max(0.4, 1 - (ball.y - 0.32) * 0.12));

      const ballSpd = Math.hypot(ball.vx, ball.vz);
      trailTimer += dt;
      if (!ball.owner && ballSpd > 14 && trailTimer >= 0.024) {
        trailTimer = 0;
        trailCoords[trailHead * 3] = ball.x;
        trailCoords[trailHead * 3 + 1] = ball.y;
        trailCoords[trailHead * 3 + 2] = ball.z;
        trailHead = (trailHead + 1) % TRAIL_LEN;
      }
      for (let i = 0; i < TRAIL_LEN; i++) {
        const tm = trailMeshes[i];
        if (!ball.owner && ballSpd > 14) {
          const idx = (trailHead - 1 - i + TRAIL_LEN) % TRAIL_LEN;
          const fade = 1 - i / TRAIL_LEN;
          tm.visible = true;
          tm.position.set(trailCoords[idx * 3], trailCoords[idx * 3 + 1], trailCoords[idx * 3 + 2]);
          tm.scale.setScalar(fade * 0.95);
          (tm.material as THREE.MeshBasicMaterial).opacity = fade * 0.42;
        } else {
          tm.visible = false;
        }
      }

      // 4 Broadcast / Tactical Camera Angles
      const camMode = controlRef.current.cameraMode;
      if (camMode === 'Broadcast') {
        _camGoal.set(ball.x * 0.65, 25.5, ball.z * 0.45 + 34);
        _camTarget.set(ball.x * 0.85, 0.5, ball.z * 0.6);
      } else if (camMode === 'Tactical High') {
        _camGoal.set(ball.x * 0.4, 42, ball.z * 0.3 + 26);
        _camTarget.set(ball.x * 0.65, 0, ball.z * 0.4);
      } else if (camMode === 'Pitch Side') {
        _camGoal.set(ball.x * 0.82, 9.2, ball.z * 0.35 + 28.5);
        _camTarget.set(ball.x * 0.95, 1.3, ball.z * 0.5);
      } else {
        _camGoal.set(activePlayer.x - userAttackDir * 16, 11, activePlayer.z + 14);
        _camTarget.set(ball.x * 0.5 + activePlayer.x * 0.5, 1, ball.z * 0.5 + activePlayer.z * 0.5);
      }
      camera.position.lerp(_camGoal, 1 - Math.exp(-5.5 * dt));
      camera.lookAt(_camTarget);

      drawRadar();

      if (isPvp && pvpConfig && pvpConfig.role === 'host') {
        pvpPubAccum += dt;
        if (pvpPubAccum >= 0.1) {
          pvpPubAccum = 0;
          publishHostState(pvpConfig.room.roomCode, {
            hostUid: pvpConfig.user.uid,
            p: allActors.flatMap((a) => [Number(a.x.toFixed(2)), Number(a.z.toFixed(2)), Number(a.facing.toFixed(2))]),
            ball: [
              Number(ball.x.toFixed(2)),
              Number(ball.y.toFixed(2)),
              Number(ball.z.toFixed(2)),
              Number(ball.vx.toFixed(2)),
              Number(ball.vy.toFixed(2)),
              Number(ball.vz.toFixed(2)),
              ball.owner ? (ball.owner.team === 'home' ? 1 : 2) : 0,
              ball.owner ? (ball.owner.team === 'home' ? homeActors.indexOf(ball.owner) : awayActors.indexOf(ball.owner)) : -1,
            ],
            hScore: hGoals,
            aScore: aGoals,
            minute: curMin,
            hActive: activeIdx,
            aActive: guestActiveIdx,
            seq: ++pvpSeq,
            lastComment: lastBannerComment,
          });
        }
      }

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.12) {
        uiSyncAccum = 0;
        setMinute(curMin);
        setActivePlayerName(`${activePlayer.name} #${activePlayer.num}`);
        setActiveStamina(Math.round(activePlayer.stamina));
        if (isPvp && guestPlayer) {
          setOppPlayerName(`${guestPlayer.name} #${guestPlayer.num}`);
        }
        setShotPowerPct(controlRef.current.shotCharging ? Math.round(controlRef.current.shotCharge * 100) : 0);
      }

      if (matchMin >= 90 && !etStarted && !finished) {
        if (hGoals === aGoals && canExtraTime) {
          etStarted = true;
          maxMinute = 120;
          setIsExtraTime(true);
          soundEngine.whistle(true);
          soundEngine.crowdSwell(0.85);
          allActors.forEach((a) => {
            if (!a.ejected) a.stamina = Math.min(100, a.stamina + 25);
          });
          resetKickoff('home');
          triggerBanner('EXTRA TIME!', "90' Level! 30 minutes of Extra Time begin!");
          return;
        }
        finalizeMatch();
        return;
      }

      if (matchMin >= 120 && etStarted && !finished) {
        if (hGoals === aGoals) {
          shootout.active = true;
          shootout.turnTeam = 'home';
          shootout.phase = 'aim';
          shootout.round = 1;
          shootout.timer = 5.5;
          shootout.aimZ = 0;
          shootout.gkDiveChoice = 0;
          soundEngine.whistle(true);
          soundEngine.crowdSwell(0.9);
          triggerBanner('PENALTY SHOOTOUT!', "120' Still deadlocked! The tie goes to a 3D Penalty Shootout!");
          return;
        }
        finalizeMatch();
      }
    };

    const tick = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      step(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const updateSize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || window.innerWidth;
      const h = mountRef.current.clientHeight || window.innerHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };

    const resizeObs = new ResizeObserver(() => updateSize());
    resizeObs.observe(mount);
    window.addEventListener('resize', updateSize);

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      soundEngine.stopCrowdAmbience();
      stopCommentarySpeech();
      resizeObs.disconnect();
      window.removeEventListener('resize', updateSize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      turfTex.dispose();
      ballTex.dispose();
      jumboTex.dispose();
      numTextureCache.forEach((tex) => tex.dispose());
      numTextureCache.clear();
      disposeAllFaceTextures();
      crowdGeo.dispose();
      crowdInstMat.dispose();
      trailGeo.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      renderer.dispose();
    };
  }, [fixture.id]);

  if (webglError) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0F17] p-6 text-center">
        <h2 className="font-display text-3xl font-bold text-white">WebGL 3D Context Unavailable</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Your browser could not initialize a 3D WebGL context. Return to the 2D Tactical Pitch Engine.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white"
        >
          Return to Match View
        </button>
      </div>
    );
  }

  const rotatedFrameStyle: React.CSSProperties = isRotated
    ? {
        position: 'fixed',
        top: '50%',
        left: '50%',
        width: '100dvh',
        height: '100dvw',
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : {};

  return (
    <div
      ref={containerRef}
      style={rotatedFrameStyle}
      className={`${
        isRotated ? 'z-50' : 'fixed inset-0 z-50 h-[100dvh] w-[100dvw]'
      } overflow-hidden bg-[#080D17] select-none`}
    >
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Projected Floating Nameplate & Shot Power Gauge above Active Player */}
      <div
        ref={floatingTagRef}
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-emerald-400/50 bg-[#0B0F17]/88 px-2 py-0.5 text-center shadow-lg transition-opacity duration-75"
        style={{ left: '50%', top: '50%', opacity: 0 }}
      >
        <div className="whitespace-nowrap text-[10px] font-bold text-emerald-300">
          {activePlayerName}
        </div>
        <div className="mt-0.5 h-1 w-16 overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full ${activeStamina > 45 ? 'bg-emerald-400' : 'bg-amber-400'}`}
            style={{ width: `${activeStamina}%` }}
          />
        </div>
        {shotPowerPct > 0 && (
          <div className="mt-0.5 h-1.5 w-16 overflow-hidden rounded-full bg-slate-900">
            <div
              className={`h-full ${
                shotPowerPct > 88 ? 'bg-rose-500' : shotPowerPct > 60 ? 'bg-amber-400' : 'bg-sky-400'
              }`}
              style={{ width: `${shotPowerPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Projected Opponent Nameplate in Online 1v1 PvP */}
      {isPvp && (
        <div
          ref={oppTagRef}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-sky-400/50 bg-[#0B0F17]/88 px-2 py-0.5 text-center shadow-lg"
          style={{ left: '50%', top: '50%', opacity: 0 }}
        >
          <div className="whitespace-nowrap text-[10px] font-bold text-sky-300">
            {oppPlayerName}
          </div>
        </div>
      )}

      {/* Top Broadcast Scoreboard & Utility Bar */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0B0F17]/92 px-3.5 py-2 shadow-xl">
          <div className="text-right">
            <div className="font-display text-base font-bold leading-tight text-white">
              {homeClub.shortName}
            </div>
            <div className="text-[10px] font-semibold text-emerald-400">
              {isPvp ? (pvpConfig?.role === 'host' ? 'YOU' : pvpConfig?.room.hostName.split(' ')[0]) : userIsHome ? 'YOU' : 'CPU'}
            </div>
          </div>
          <div className="font-display text-2xl font-extrabold text-white tabular-nums sm:text-3xl">
            {homeScore} - {awayScore}
          </div>
          <div>
            <div className="font-display text-base font-bold leading-tight text-white">
              {awayClub.shortName}
            </div>
            <div className="text-[10px] font-semibold text-sky-400">
              {isPvp ? (pvpConfig?.role === 'guest' ? 'YOU' : pvpConfig?.room.guestName?.split(' ')[0] || 'FRIEND') : !userIsHome ? 'YOU' : 'CPU'}
            </div>
          </div>
          <div className="border-l border-white/15 pl-3 font-mono-num text-sm font-bold text-amber-300">
            {matchFinished ? 'FT' : shootoutUI?.active ? 'PENS' : isExtraTime ? `ET ${minute}'` : `${minute}'`}
          </div>
          {activeSetPieceBanner && (
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              {activeSetPieceBanner}
            </span>
          )}
          <span className="rounded border border-white/10 bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
            {weatherBadge === 'Rain' ? '🌧 Rain' : weatherBadge === 'Sunset' ? '🌇 Sunset' : '✨ Clear'}
          </span>
        </div>

        {/* Active Player & Telemetry */}
        <div className="pointer-events-auto hidden max-w-sm rounded-xl border border-white/15 bg-[#0B0F17]/92 px-3.5 py-2 text-xs text-slate-200 sm:block">
          <div className="flex items-center justify-between gap-4">
            <span className="truncate font-bold text-emerald-400">{activePlayerName}</span>
            <span className="font-mono-num text-[11px] text-slate-300">STM {activeStamina}%</span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-[width] duration-150 ${
                activeStamina > 45 ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${activeStamina}%` }}
            />
          </div>
          <div className="mt-1 truncate text-[10px] text-slate-300">{lastComment}</div>
        </div>

        {/* Top-Right Utility Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSubsOpen((o) => !o);
              setSubOutSlot(null);
            }}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
              subsOpen
                ? 'border-sky-400 bg-sky-600 text-white'
                : 'border-white/15 bg-[#0B0F17]/92 text-sky-300 hover:bg-slate-800'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Subs ({subsUsed}/5)
          </button>
          {isPvp && (
            <button
              type="button"
              onClick={handleRequestPvpPause}
              disabled={pvpPauseSecs === 0 && pvpPausesLeft <= 0}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                pvpPauseSecs > 0
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/15 bg-[#0B0F17]/92 text-amber-300 hover:bg-slate-800 disabled:opacity-40'
              }`}
            >
              {pvpPauseSecs > 0 ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {pvpPauseSecs > 0 ? `Resume (${pvpPauseSecs}s)` : `Pause Req (${pvpPausesLeft})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsRotated((r) => !r)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
              isRotated
                ? 'border-emerald-400 bg-emerald-600 text-white'
                : 'border-white/15 bg-[#0B0F17]/92 text-slate-200 hover:bg-slate-800'
            }`}
            title="Rotate 90° Landscape Screen (R)"
          >
            <RotateCw className="h-3.5 w-3.5" />
            {isRotated ? 'Rotated 90°' : 'Rotate 90°'}
          </button>
          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            className="rounded-lg border border-white/15 bg-[#0B0F17]/92 p-1.5 text-slate-200 hover:bg-slate-800"
            title="Full Screen"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setVoiceCommentary((v) => !v)}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
              voiceCommentary
                ? 'border-emerald-400 bg-emerald-600 text-white'
                : 'border-white/15 bg-[#0B0F17]/92 text-slate-200 hover:bg-slate-800'
            }`}
            title="Toggle Live Voice Commentary (G)"
          >
            {voiceCommentary ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{voiceCommentary ? 'Voice ON' : 'Voice'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !soundMuted;
              soundEngine.muted = next;
              setSoundMuted(next);
            }}
            className="rounded-lg border border-white/15 bg-[#0B0F17]/92 p-1.5 text-slate-200 hover:bg-slate-800"
            title="Mute/Unmute"
          >
            {soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          {!isPvp && (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="rounded-lg border border-white/15 bg-[#0B0F17]/92 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              {isPaused ? <Play className="inline h-3.5 w-3.5 mr-1" /> : <Pause className="inline h-3.5 w-3.5 mr-1" />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg border border-rose-500/40 bg-[#0B0F17]/92 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-950"
          >
            <X className="inline h-3.5 w-3.5 mr-1" />
            Exit
          </button>
        </div>
      </div>

      {/* Live In-Match 3D Substitutions Drawer (Single-Player & Online 1v1 PvP) */}
      {subsOpen && (
        <div className="absolute right-3 top-16 z-30 w-80 max-w-[90vw] rounded-2xl border border-white/15 bg-[#0B0F17]/96 p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                Live Substitutions ({subsUsed}/5)
              </div>
              <div className="text-[11px] text-slate-400">
                {subOutSlot === null ? 'Select a starter to replace' : 'Select bench replacement'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubsOpen(false);
                setSubOutSlot(null);
              }}
              className="rounded-lg bg-slate-800 p-1 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {subOutSlot === null
              ? liveStarterIds.map((pid, idx) => {
                  const p = state.players[pid];
                  if (!p) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={subsUsed >= 5}
                      onClick={() => setSubOutSlot(idx)}
                      className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#121824] px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-emerald-400 disabled:opacity-40"
                    >
                      <span className="truncate font-semibold">
                        #{p.jerseyNumber} {p.name}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        {p.position} · {p.ovr}
                      </span>
                    </button>
                  );
                })
              : liveBenchIds.map((pid) => {
                  const p = state.players[pid];
                  if (!p) return null;
                  const superCandidate =
                    minute >= 60 &&
                    (p.traits.includes('Super-Sub') || p.traits.includes('Clutchness'));
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => handleConfirmSub(pid)}
                      className="flex w-full items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-left text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
                    >
                      <span className="truncate">
                        IN #{p.jerseyNumber} {p.name}
                        {superCandidate && (
                          <Sparkles className="ml-1 inline h-3 w-3 text-amber-300" />
                        )}
                      </span>
                      <span className="font-mono-num text-[11px] text-emerald-300">
                        {p.position} · {p.ovr}
                      </span>
                    </button>
                  );
                })}
          </div>
          {subOutSlot !== null && (
            <button
              type="button"
              onClick={() => setSubOutSlot(null)}
              className="mt-2.5 w-full rounded-lg bg-slate-800 py-1.5 text-xs font-semibold text-slate-300"
            >
              Back to Starters
            </button>
          )}
        </div>
      )}

      {/* Goal / Set-Piece / Offside / Card Center Banner */}
      {bannerText && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-xl border border-amber-400 bg-[#0B0F17]/95 px-7 py-2.5 text-center shadow-2xl">
          <div className="font-display text-3xl font-extrabold tracking-wider text-amber-300">
            {bannerText}
          </div>
        </div>
      )}

      {/* Instant Slow-Mo Goal Replay Banner & Skip Button */}
      {replayActive && !matchFinished && (
        <div className="absolute left-1/2 top-36 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-400/70 bg-[#0B0F17]/95 px-4 py-2 shadow-2xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Instant Goal Replay · 0.55×
          </span>
          <button
            type="button"
            onClick={() => {
              controlRef.current.skipReplayReq = true;
            }}
            className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-slate-200"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Skip Replay
          </button>
        </div>
      )}

      {/* Physio Injury Treatment Alert */}
      {injuryAlert && !matchFinished && (
        <div className="pointer-events-none absolute left-3 top-20 z-20 max-w-xs rounded-xl border border-rose-500/50 bg-[#0B0F17]/95 px-3.5 py-2 shadow-xl">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-400">
            Physio On Pitch
          </div>
          <div className="text-xs font-semibold text-white">{injuryAlert}</div>
        </div>
      )}

      {/* Compact Mobile / Rotated Commentary Ticker */}
      <div className="pointer-events-none absolute left-3 right-3 top-16 z-10 flex justify-center sm:hidden">
        <div className="max-w-full truncate rounded-lg border border-white/10 bg-[#0B0F17]/88 px-3 py-1 text-[10px] font-medium text-slate-200">
          {lastComment}
        </div>
      </div>

      {/* PvP Tactical Pause Overlay Banner */}
      {isPvp && pvpPauseSecs > 0 && (
        <div className="absolute left-1/2 top-24 z-30 -translate-x-1/2 rounded-2xl border border-amber-400/50 bg-[#0B0F17]/95 px-6 py-3 text-center shadow-2xl">
          <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Tactical Pause Active · {pvpPauseSecs}s
          </div>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Make your tactical adjustments or substitutions. Match resumes automatically.
          </p>
        </div>
      )}

      {/* 3D Penalty Shootout Broadcast Scoreboard */}
      {shootoutUI?.active && !matchFinished && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 w-[92vw] max-w-md -translate-x-1/2 rounded-2xl border border-amber-400/50 bg-[#0B0F17]/94 p-3 shadow-2xl">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <span>3D Penalty Shootout · Rd {shootoutUI.round}</span>
            <span>{shootoutUI.phase === 'aim' ? `${shootoutUI.timer}s` : 'LOCKED'}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-[#121824] px-2.5 py-1.5">
              <span className="font-bold text-white">{homeClub.shortName}</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.max(5, shootoutUI.homeDots.length) }).map((_, i) => {
                  const res = shootoutUI.homeDots[i];
                  return (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        res === 'score'
                          ? 'border-emerald-300 bg-emerald-400'
                          : res === 'miss'
                          ? 'border-rose-300 bg-rose-500'
                          : 'border-white/25 bg-slate-800'
                      }`}
                    />
                  );
                })}
                <span className="ml-1 font-mono-num font-extrabold text-amber-300">
                  {shootoutUI.homeScore}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#121824] px-2.5 py-1.5">
              <span className="font-bold text-white">{awayClub.shortName}</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.max(5, shootoutUI.awayDots.length) }).map((_, i) => {
                  const res = shootoutUI.awayDots[i];
                  return (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        res === 'score'
                          ? 'border-emerald-300 bg-emerald-400'
                          : res === 'miss'
                          ? 'border-rose-300 bg-rose-500'
                          : 'border-white/25 bg-slate-800'
                      }`}
                    />
                  );
                })}
                <span className="ml-1 font-mono-num font-extrabold text-sky-300">
                  {shootoutUI.awayScore}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-2 text-center text-[11px] font-semibold text-emerald-300">
            {(shootoutUI.turnTeam === (userIsHome ? 'home' : 'away'))
              ? 'YOUR PENALTY: Move Stick / W-S to Aim · Hold K / SHOOT to Strike!'
              : 'YOUR KEEPER: Move Stick / W-S to Dive Left or Right!'}
          </div>
        </div>
      )}

      {/* Halftime Dressing Room Team Talk Modal (Single Player) */}
      {htTalkOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-emerald-500/35 bg-[#121824] p-6 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Halftime Dressing Room · 45&apos;
            </div>
            <h3 className="mt-1 font-display text-3xl font-extrabold text-white">
              {homeClub.shortName} {homeScore} - {awayScore} {awayClub.shortName}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Deliver your team talk to boost stamina and sharpen attributes for the second half.
            </p>
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => handleSelectHalftimeTalk('fire')}
                className="flex w-full items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/12 p-3 text-left transition hover:bg-rose-500/20"
              >
                <Flame className="h-5 w-5 shrink-0 text-rose-400" />
                <div>
                  <div className="text-sm font-bold text-white">Fire Up the Attack</div>
                  <div className="text-[11px] text-slate-300">+15% Stamina · +6 Pace & Shooting boost</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSelectHalftimeTalk('calm')}
                className="flex w-full items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/12 p-3 text-left transition hover:bg-emerald-500/20"
              >
                <Sparkles className="h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <div className="text-sm font-bold text-white">Stay Composed &amp; Control Tempo</div>
                  <div className="text-[11px] text-slate-300">+18% Stamina · +7 Passing precision boost</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSelectHalftimeTalk('defense')}
                className="flex w-full items-center gap-3 rounded-xl border border-sky-500/40 bg-sky-500/12 p-3 text-left transition hover:bg-sky-500/20"
              >
                <ShieldAlert className="h-5 w-5 shrink-0 text-sky-400" />
                <div>
                  <div className="text-sm font-bold text-white">Lock Down Defensive Shape</div>
                  <div className="text-[11px] text-slate-300">+15% Stamina · +7 Defending &amp; pressing boost</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Time Broadcast Stats & MOTM Showcase */}
      {matchFinished && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                <Trophy className="h-3.5 w-3.5" />
                Full Time · {fixture.roundLabel}
              </div>

              <div className="mt-4 flex items-center justify-center gap-4 sm:gap-8">
                <div className="flex flex-col items-center gap-1">
                  <ClubCrestSvg crest={homeClub.crest} size={44} />
                  <span className="font-display text-lg font-bold text-white">{homeClub.shortName}</span>
                </div>
                <div className="text-center">
                  <div className="font-display text-5xl font-extrabold text-white tabular-nums">
                    {homeScore} - {awayScore}
                  </div>
                  {finalReport?.penHome !== undefined && finalReport?.penAway !== undefined && (
                    <div className="mt-1 rounded-full bg-amber-500/20 px-3 py-0.5 text-xs font-bold text-amber-300">
                      PENS: {finalReport.penHome} - {finalReport.penAway}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-center gap-1">
                  <ClubCrestSvg crest={awayClub.crest} size={44} />
                  <span className="font-display text-lg font-bold text-white">{awayClub.shortName}</span>
                </div>
              </div>

              {finalReport?.winnerLabel && (
                <div className="mt-2 text-xs font-bold text-amber-300">{finalReport.winnerLabel}</div>
              )}

              {(finalReport?.homeScorers.length || finalReport?.awayScorers.length) ? (
                <div className="mt-3 grid grid-cols-2 gap-3 text-[11px] text-slate-300">
                  <div className="text-right">{finalReport.homeScorers.join(' · ') || '—'}</div>
                  <div className="text-left">{finalReport.awayScorers.join(' · ') || '—'}</div>
                </div>
              ) : null}
            </div>

            {finalReport && (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Match Stats Breakdown */}
                <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    3D Match Telemetry
                  </div>
                  {[
                    {
                      label: 'Possession',
                      h: `${finalReport.stats.homePossession}%`,
                      a: `${100 - finalReport.stats.homePossession}%`,
                      pct: finalReport.stats.homePossession,
                    },
                    {
                      label: 'Shots (On Target)',
                      h: `${finalReport.stats.homeShots} (${finalReport.stats.homeShotsOnTarget})`,
                      a: `${finalReport.stats.awayShots} (${finalReport.stats.awayShotsOnTarget})`,
                      pct:
                        (finalReport.stats.homeShots /
                          Math.max(1, finalReport.stats.homeShots + finalReport.stats.awayShots)) *
                        100,
                    },
                    {
                      label: 'Expected Goals (xG)',
                      h: finalReport.stats.homeXG.toFixed(2),
                      a: finalReport.stats.awayXG.toFixed(2),
                      pct:
                        (finalReport.stats.homeXG /
                          Math.max(0.01, finalReport.stats.homeXG + finalReport.stats.awayXG)) *
                        100,
                    },
                    {
                      label: 'Corners / Fouls',
                      h: `${finalReport.stats.homeCorners} / ${finalReport.stats.homeFouls}`,
                      a: `${finalReport.stats.awayCorners} / ${finalReport.stats.awayFouls}`,
                      pct: 50,
                    },
                  ].map((row) => (
                    <div key={row.label} className="text-xs">
                      <div className="flex justify-between font-mono-num text-[11px] text-slate-200">
                        <span>{row.h}</span>
                        <span className="font-sans text-[10px] text-slate-400">{row.label}</span>
                        <span>{row.a}</span>
                      </div>
                      <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-sky-500/40">
                        <div className="bg-emerald-400" style={{ width: `${row.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Man of the Match Card */}
                <div className="flex flex-col justify-between rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/12 to-[#0B0F17] p-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      <Award className="h-3.5 w-3.5" />
                      Man of the Match
                    </span>
                    <span className="rounded-lg bg-amber-400 px-2 py-0.5 font-mono-num text-xs font-extrabold text-slate-950">
                      {finalReport.motmRating.toFixed(1)}
                    </span>
                  </div>
                  {finalReport.motmPlayer ? (
                    <div className="mt-3 flex items-center gap-3">
                      <PlayerPortraitSvg
                        avatar={finalReport.motmPlayer.avatar}
                        kitColors={[
                          finalReport.motmClub?.kits.home.primary || '#10B981',
                          finalReport.motmClub?.kits.home.secondary || '#FFFFFF',
                        ]}
                        size={60}
                      />
                      <div>
                        <div className="font-display text-xl font-bold text-white">
                          {finalReport.motmPlayer.name}
                        </div>
                        <div className="text-xs text-slate-300">
                          {finalReport.motmClub?.name} · {finalReport.motmPlayer.position} · #{finalReport.motmPlayer.jerseyNumber}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 text-sm font-bold text-white">Standout Team Display</div>
                  )}
                  <div className="mt-3 text-[11px] text-slate-400">
                    {isPvp
                      ? 'Online 1v1 match result synced to room.'
                      : 'Stats, ratings, discipline, and points saved to Career.'}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onExit}
              className="mt-5 w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-500"
            >
              {isPvp ? 'Return to Match Room' : 'Continue Career →'}
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Pro HUD */}
      <div
        className={`pointer-events-none fixed bottom-2 left-3 right-3 z-20 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
      >
        <div className="mb-1 flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="pointer-events-auto flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0B0F17]/90 px-3 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-white"
          >
            {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {dockCollapsed ? 'Controls (H)' : 'Hide HUD (H)'}
          </button>
        </div>

        <div className="flex items-end justify-between gap-2 sm:gap-3">
          {/* Left: Virtual Analog Joystick + Sprint + Defense Setup + Live Tactics */}
          <div className="pointer-events-auto flex items-end gap-2">
            <div
              ref={joystickBaseRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0) updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={resetJoystick}
              onPointerCancel={resetJoystick}
              className="relative flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-[#0B0F17]/78 shadow-xl sm:h-28 sm:w-28"
              title="Drag to dribble & move (or use WASD / Arrows)"
            >
              <div className="h-12 w-12 rounded-full border border-white/10 sm:h-14 sm:w-14" />
              <div
                className="absolute h-10 w-10 rounded-full border border-emerald-300 bg-emerald-500/80 shadow-lg sm:h-11 sm:w-11"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            <div className="flex flex-col gap-1.5 pb-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSprintLocked((s) => !s)}
                  className={`min-h-[36px] rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                    sprintLocked
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-white/20 bg-[#0B0F17]/90 text-slate-200'
                  }`}
                >
                  Sprint {sprintLocked ? 'ON' : '(Shift)'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCameraMode((m) =>
                      m === 'Broadcast'
                        ? 'Action Follow'
                        : m === 'Action Follow'
                        ? 'Tactical High'
                        : m === 'Tactical High'
                        ? 'Pitch Side'
                        : 'Broadcast'
                    )
                  }
                  className="min-h-[36px] rounded-lg border border-white/20 bg-[#0B0F17]/90 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800 md:hidden"
                >
                  Cam: {cameraMode.split(' ')[0]}
                </button>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B0F17]/90 p-1">
                <Shield className="ml-1 h-3 w-3 text-sky-400" />
                {(['Low Block', 'Balanced', 'High Press'] as DefenseSetup[]).map((ds, i) => (
                  <button
                    key={ds}
                    type="button"
                    onClick={() => setDefenseSetup(ds)}
                    className={`min-h-[30px] rounded px-2 py-1 text-[10px] font-bold ${
                      defenseSetup === ds ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {i === 0 ? 'Low' : i === 1 ? 'Bal' : 'Press'}
                  </button>
                ))}
              </div>
              {/* Live In-Match Tactical Instructions */}
              <div className="hidden flex-wrap items-center gap-1 rounded-lg border border-white/15 bg-[#0B0F17]/90 p-1 sm:flex">
                {(['Balanced', 'Wing Play', 'Counter', 'Keep Ball', 'High Line'] as LiveTactic[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLiveTactic(t)}
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                      liveTactic === t
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Center: Live Pitch Radar Minimap + Shot Power Meter + 4-Angle Camera Switch */}
          <div className="pointer-events-auto hidden flex-col items-center gap-1 md:flex">
            {shotPowerPct > 0 && (
              <div className="flex w-36 items-center gap-1.5 rounded-md border border-amber-400/50 bg-[#0B0F17]/95 px-2 py-0.5">
                <span className="text-[9px] font-extrabold text-amber-300">PWR</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${
                      shotPowerPct > 88 ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${shotPowerPct}%` }}
                  />
                </div>
                <span className="font-mono-num text-[9px] font-bold text-white">{shotPowerPct}%</span>
              </div>
            )}
            <canvas
              ref={radarRef}
              width={156}
              height={92}
              className="rounded-lg border border-white/20 shadow-lg"
            />
            <button
              type="button"
              onClick={() =>
                setCameraMode((m) =>
                  m === 'Broadcast'
                    ? 'Action Follow'
                    : m === 'Action Follow'
                    ? 'Tactical High'
                    : m === 'Tactical High'
                    ? 'Pitch Side'
                    : 'Broadcast'
                )
              }
              className="rounded-md border border-white/15 bg-[#0B0F17]/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:text-white"
              title="Cycle 4 Camera Angles (V)"
            >
              Cam (V): {cameraMode}
            </button>
          </div>

          {/* Right: Touch-Friendly ≥44px Circular Console-Style Action Controls */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 pb-1">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => queueAction('throughBall')}
                className="min-h-[38px] rounded-lg border border-cyan-400/50 bg-cyan-950/90 px-2.5 py-1 text-[10px] font-extrabold text-cyan-200 hover:bg-cyan-900 active:scale-95"
                title="Space-Leading Through Ball (Z)"
              >
                THRU (Z)
              </button>
              <button
                type="button"
                onClick={() => queueAction('finesse')}
                className="min-h-[38px] rounded-lg border border-fuchsia-400/50 bg-fuchsia-950/90 px-2.5 py-1 text-[10px] font-extrabold text-fuchsia-200 hover:bg-fuchsia-900 active:scale-95"
                title="Curled Finesse Shot (X)"
              >
                CURL (X)
              </button>
              <button
                type="button"
                onClick={() => queueAction('offsideTrap')}
                className="hidden min-h-[38px] rounded-lg border border-amber-400/40 bg-[#0B0F17]/90 px-2.5 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 sm:inline-flex sm:items-center"
              >
                Trap (T)
              </button>
              <button
                type="button"
                onClick={() => queueAction('switch')}
                className="min-h-[38px] rounded-lg border border-white/20 bg-[#0B0F17]/90 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-800"
              >
                Switch (Q)
              </button>
              <button
                type="button"
                onPointerDown={() => (controlRef.current.pressingHeld = true)}
                onPointerUp={() => (controlRef.current.pressingHeld = false)}
                onPointerLeave={() => (controlRef.current.pressingHeld = false)}
                className="min-h-[38px] rounded-lg border border-sky-400/40 bg-[#0B0F17]/90 px-2.5 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/20"
              >
                Press (F)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => queueAction('skill')}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-purple-300/65 bg-purple-600 text-[9px] font-extrabold text-white shadow-lg active:scale-95"
              >
                <span>SKILL</span>
                <span className="text-[8px] opacity-80">C</span>
              </button>
              <button
                type="button"
                onClick={() => queueAction('tackle')}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-rose-300/65 bg-rose-600 text-[9px] font-extrabold text-white shadow-lg active:scale-95"
              >
                <span>TCK</span>
                <span className="text-[8px] opacity-80">E</span>
              </button>
              <button
                type="button"
                onClick={() => queueAction('cross')}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-sky-300/65 bg-sky-600 text-[9px] font-extrabold text-white shadow-lg active:scale-95"
              >
                <span>LOB</span>
                <span className="text-[8px] opacity-80">L</span>
              </button>
              <button
                type="button"
                onClick={() => queueAction('pass')}
                className="flex h-15 w-15 flex-col items-center justify-center rounded-full border-2 border-emerald-200/75 bg-emerald-600 text-xs font-extrabold text-white shadow-xl active:scale-95 sm:h-16 sm:w-16"
              >
                <span>PASS</span>
                <span className="text-[9px] opacity-85">SPC</span>
              </button>
              <button
                type="button"
                onPointerDown={beginShotCharge}
                onPointerUp={releaseShotCharge}
                onPointerLeave={releaseShotCharge}
                className="relative flex h-15 w-15 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-amber-200/85 bg-amber-500 text-xs font-extrabold text-slate-950 shadow-xl active:scale-95 sm:h-16 sm:w-16"
                title="Hold to charge Shot Power, release to shoot! (Hold K)"
              >
                {shotPowerPct > 0 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 bg-rose-500/45"
                    style={{ height: `${shotPowerPct}%` }}
                  />
                )}
                <span className="relative z-10">SHOOT</span>
                <span className="relative z-10 text-[9px] opacity-80">
                  {shotPowerPct > 0 ? `${shotPowerPct}%` : 'Hold K'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
