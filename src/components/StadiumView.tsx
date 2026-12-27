import React, { useState } from 'react';
import { Building2, Palette, Sparkles, Sun, Wrench } from 'lucide-react';
import {
  CareerState,
  ClubCrest,
  ClubKit,
  CrestShape,
  KitPattern,
  StadiumLighting,
  StadiumUpgrades,
  TurfPattern,
} from '../types/game';
import { formatCurrency } from '../utils/grading';
import { ClubCrestSvg, ClubKitSvg } from './ClubVisuals';
import { soundEngine } from '../utils/audio';

interface StadiumViewProps {
  state: CareerState;
  onUpgradeStadium: (key: keyof StadiumUpgrades, cost: number) => void;
  onUpdateStadiumVisuals: (turf: TurfPattern, lighting: StadiumLighting, netColor: string) => void;
  onUpdateCrestAndKits: (crest: ClubCrest, kits: { home: ClubKit; away: ClubKit; third: ClubKit }) => void;
  onUpdateStadiumName?: (name: string) => void;
}

const UPGRADE_META: {
  key: keyof StadiumUpgrades;
  label: string;
  max: number;
  baseCost: number;
  impact: string;
}[] = [
  { key: 'northStand', label: 'North Stand', max: 5, baseCost: 4_500_000, impact: '+4,500 Capacity · +3 Atmosphere' },
  { key: 'southStand', label: 'South Stand', max: 5, baseCost: 4_500_000, impact: '+4,500 Capacity · +3 Atmosphere' },
  { key: 'eastStand', label: 'East Stand', max: 5, baseCost: 4_000_000, impact: '+4,000 Capacity · +2 Atmosphere' },
  { key: 'westStand', label: 'West Stand', max: 5, baseCost: 4_000_000, impact: '+4,000 Capacity · +2 Atmosphere' },
  { key: 'roof', label: 'Acoustic Roof', max: 3, baseCost: 6_000_000, impact: '+6 Home Atmosphere Rating' },
  { key: 'floodlights', label: 'LED Floodlights', max: 5, baseCost: 2_200_000, impact: '+3 Atmosphere · Match Clarity' },
  { key: 'pitchQuality', label: 'Hybrid Pitch Turf', max: 5, baseCost: 3_000_000, impact: 'Faster Passing · Lower Injury Risk' },
  { key: 'vipHospitality', label: 'VIP Hospitality Suites', max: 5, baseCost: 5_000_000, impact: '+€8/seat Matchday Revenue' },
  { key: 'fanZone', label: 'Supporters Fan Zone', max: 5, baseCost: 2_500_000, impact: '+4 Atmosphere · +Fan Support' },
  { key: 'jumbotron', label: '360° Jumbotron Screen', max: 3, baseCost: 3_200_000, impact: '+4 Atmosphere Rating' },
  { key: 'trainingGrounds', label: 'Training Complex', max: 5, baseCost: 4_500_000, impact: 'Faster Youth & Squad Growth' },
  { key: 'medicalCenter', label: 'Medical & Rehab Lab', max: 5, baseCost: 4_000_000, impact: 'Faster Recovery · Shorter Injuries' },
  { key: 'youthAcademy', label: 'Youth Academy Campus', max: 5, baseCost: 4_200_000, impact: 'Higher Wonderkid OVR & Potential' },
];

export const StadiumView: React.FC<StadiumViewProps> = ({
  state,
  onUpgradeStadium,
  onUpdateStadiumVisuals,
  onUpdateCrestAndKits,
  onUpdateStadiumName,
}) => {
  const club = state.clubs[state.userClubId];
  const stadium = club.stadium;
  const [tab, setTab] = useState<'builder' | 'themes' | 'identity'>('builder');
  const [activeKitSlot, setActiveKitSlot] = useState<'home' | 'away' | 'third'>('home');

  const unlocked = state.manager.unlockedCosmetics;

  return (
    <div className="space-y-6">
      {/* Stadium Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#121824]">
        <img
          src="/src/assets/images/stadium_aerial_upgrade_1798399573897.jpg"
          alt={stadium.name}
          referrerPolicy="no-referrer"
          className="h-52 w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-[#0B0F17]/65 to-transparent" />
        <div className="relative -mt-28 flex flex-wrap items-end justify-between gap-4 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Home Ground & Club Identity
            </p>
            <h1 className="font-display text-4xl font-extrabold text-white">{stadium.name}</h1>
            <p className="mt-1 text-sm text-slate-300">
              Capacity: <span className="font-mono-num font-bold text-white">{stadium.capacity.toLocaleString()}</span> · Atmosphere:{' '}
              <span className="font-mono-num font-bold text-amber-300">{stadium.atmosphere}%</span> · Club Cash:{' '}
              <span className="font-mono-num font-bold text-emerald-400">{formatCurrency(club.cash)}</span>
            </p>
          </div>

          <div className="flex gap-1 rounded-xl border border-white/10 bg-[#0B0F17]/90 p-1">
            {[
              { id: 'builder', label: 'Stadium & Facilities', icon: Building2 },
              { id: 'themes', label: 'Pitch & Weather', icon: Sun },
              { id: 'identity', label: 'Crest & Kits', icon: Palette },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.click();
                    setTab(item.id as typeof tab);
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    tab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {tab === 'builder' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {UPGRADE_META.map((u) => {
            const lvl = stadium.upgrades[u.key];
            const isMax = lvl >= u.max;
            const cost = Math.round(u.baseCost * (1 + lvl * 0.45));
            const canAfford = club.cash >= cost;

            return (
              <div
                key={u.key}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121824] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{u.label}</span>
                    <span className="font-mono-num text-xs font-bold text-emerald-400">
                      Lv {lvl} / {u.max}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{u.impact}</p>
                  <div className="mt-3 flex gap-1">
                    {Array.from({ length: u.max }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${i < lvl ? 'bg-emerald-500' : 'bg-slate-800'}`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isMax || !canAfford}
                  onClick={() => onUpgradeStadium(u.key, cost)}
                  className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {isMax ? 'Max Level Reached' : `Upgrade · ${formatCurrency(cost)}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'themes' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Turf Pattern */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5">
            <h3 className="font-display text-xl font-bold text-white">Turf Mowing Pattern</h3>
            <p className="mt-1 text-xs text-slate-400">
              Rendered live in the 3D & 2D Match Engines. Unlock Checkered & Circles in the Coin Shop.
            </p>
            <div className="mt-4 space-y-2">
              {(['Stripes', 'Checkered', 'Circles'] as TurfPattern[]).map((pat) => {
                const isUnlocked = pat === 'Stripes' || unlocked.includes(pat);
                return (
                  <button
                    key={pat}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => onUpdateStadiumVisuals(pat, stadium.lighting, stadium.netColor)}
                    className={`flex w-full items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                      stadium.turfPattern === pat
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 disabled:opacity-40'
                    }`}
                  >
                    <span>{pat}</span>
                    <span>{isUnlocked ? (stadium.turfPattern === pat ? 'Active' : 'Select') : 'Locked (Coin Shop)'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lighting / Weather */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5">
            <h3 className="font-display text-xl font-bold text-white">Matchday Lighting & Weather</h3>
            <p className="mt-1 text-xs text-slate-400">
              Customize atmospheric lighting and dynamic rain effects.
            </p>
            <div className="mt-4 space-y-2">
              {(['Night', 'Sunset', 'Rain'] as StadiumLighting[]).map((lgt) => {
                const isUnlocked = lgt === 'Night' || unlocked.includes(lgt);
                return (
                  <button
                    key={lgt}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => onUpdateStadiumVisuals(stadium.turfPattern, lgt, stadium.netColor)}
                    className={`flex w-full items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                      stadium.lighting === lgt
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 disabled:opacity-40'
                    }`}
                  >
                    <span>{lgt}</span>
                    <span>{isUnlocked ? (stadium.lighting === lgt ? 'Active' : 'Select') : 'Locked (Coin Shop)'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Net Color */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5">
            <h3 className="font-display text-xl font-bold text-white">Goal Net Accent</h3>
            <p className="mt-1 text-xs text-slate-400">Customize goal net color on matchday.</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {['#FFFFFF', '#10B981', '#F59E0B', '#38BDF8', '#EF4444', '#E2E8F0'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onUpdateStadiumVisuals(stadium.turfPattern, stadium.lighting, col)}
                  className={`flex items-center justify-center rounded-lg border py-3 ${
                    stadium.netColor === col ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-white/10'
                  }`}
                  style={{ backgroundColor: col }}
                  aria-label={`Select net color ${col}`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'identity' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Crest Customizer */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 lg:col-span-5">
            <h3 className="font-display text-xl font-bold text-white">Club Crest Designer</h3>
            <div className="my-5 flex justify-center">
              <ClubCrestSvg crest={club.crest} size={124} />
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400">Badge Shape</label>
                <div className="mt-1 grid grid-cols-4 gap-1.5">
                  {(['shield', 'circle', 'laurel', 'diamond'] as CrestShape[]).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => onUpdateCrestAndKits({ ...club.crest, shape: sh }, club.kits)}
                      className={`rounded-lg py-1.5 capitalize ${
                        club.crest.shape === sh ? 'bg-emerald-600 text-white' : 'bg-[#0B0F17] text-slate-300'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-slate-400">Crest Pattern</label>
                <div className="mt-1 grid grid-cols-4 gap-1.5">
                  {(['none', 'vertical', 'diagonal', 'halves'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateCrestAndKits({ ...club.crest, stripeStyle: st }, club.kits)}
                      className={`rounded-lg py-1.5 capitalize ${
                        club.crest.stripeStyle === st ? 'bg-sky-600 text-white' : 'bg-[#0B0F17] text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400">Initials</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={club.crest.initials}
                    onChange={(e) =>
                      onUpdateCrestAndKits(
                        { ...club.crest, initials: e.target.value.toUpperCase().slice(0, 4) },
                        club.kits
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-display text-sm font-bold uppercase text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400">Est. Year</label>
                  <input
                    type="number"
                    min={1850}
                    max={2030}
                    value={club.crest.founded}
                    onChange={(e) =>
                      onUpdateCrestAndKits(
                        { ...club.crest, founded: Math.max(1850, Math.min(2030, Number(e.target.value) || 1900)) },
                        club.kits
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono-num text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400">Stars ({club.crest.stars})</label>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    value={club.crest.stars}
                    onChange={(e) =>
                      onUpdateCrestAndKits({ ...club.crest, stars: Number(e.target.value) }, club.kits)
                    }
                    className="mt-3 w-full accent-amber-400"
                  />
                </div>
              </div>
              {onUpdateStadiumName && (
                <div>
                  <label className="text-slate-400">Home Stadium Name</label>
                  <input
                    type="text"
                    maxLength={48}
                    value={stadium.name}
                    onChange={(e) => onUpdateStadiumName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-semibold text-white"
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400">Primary</label>
                  <input
                    type="color"
                    value={club.crest.primary}
                    onChange={(e) => onUpdateCrestAndKits({ ...club.crest, primary: e.target.value }, club.kits)}
                    className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                  />
                </div>
                <div>
                  <label className="text-slate-400">Secondary</label>
                  <input
                    type="color"
                    value={club.crest.secondary}
                    onChange={(e) => onUpdateCrestAndKits({ ...club.crest, secondary: e.target.value }, club.kits)}
                    className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                  />
                </div>
                <div>
                  <label className="text-slate-400">Trim Gold/Accent</label>
                  <input
                    type="color"
                    value={club.crest.accent}
                    onChange={(e) => onUpdateCrestAndKits({ ...club.crest, accent: e.target.value }, club.kits)}
                    className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Home / Away / Third Kit Customizer */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">Home / Away / Third Kits</h3>
              <div className="flex gap-1 rounded-lg bg-[#0B0F17] p-1">
                {(['home', 'away', 'third'] as const).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveKitSlot(slot)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                      activeKitSlot === slot ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="my-5 flex items-center justify-around">
              <ClubKitSvg kit={club.kits[activeKitSlot]} size={136} sponsorText={state.activeSponsor?.name || 'APEX'} />
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-400">Jersey Pattern</label>
                  <div className="mt-1 grid grid-cols-3 gap-1.5">
                    {(['solid', 'stripes', 'hoops', 'sash', 'half', 'chevron', 'retro'] as KitPattern[]).map((pat) => {
                      const locked = pat === 'retro' && !unlocked.includes('RetroKit');
                      return (
                        <button
                          key={pat}
                          type="button"
                          disabled={locked}
                          onClick={() =>
                            onUpdateCrestAndKits(club.crest, {
                              ...club.kits,
                              [activeKitSlot]: { ...club.kits[activeKitSlot], pattern: pat },
                            })
                          }
                          className={`rounded-lg px-2.5 py-1.5 capitalize ${
                            club.kits[activeKitSlot].pattern === pat
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0B0F17] text-slate-300 disabled:opacity-40'
                          }`}
                        >
                          {pat} {locked ? '(Shop)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-slate-400">Base</label>
                    <input
                      type="color"
                      value={club.kits[activeKitSlot].primary}
                      onChange={(e) =>
                        onUpdateCrestAndKits(club.crest, {
                          ...club.kits,
                          [activeKitSlot]: { ...club.kits[activeKitSlot], primary: e.target.value },
                        })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400">Pattern</label>
                    <input
                      type="color"
                      value={club.kits[activeKitSlot].secondary}
                      onChange={(e) =>
                        onUpdateCrestAndKits(club.crest, {
                          ...club.kits,
                          [activeKitSlot]: { ...club.kits[activeKitSlot], secondary: e.target.value },
                        })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400">Collar</label>
                    <input
                      type="color"
                      value={club.kits[activeKitSlot].accent}
                      onChange={(e) =>
                        onUpdateCrestAndKits(club.crest, {
                          ...club.kits,
                          [activeKitSlot]: { ...club.kits[activeKitSlot], accent: e.target.value },
                        })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded bg-[#0B0F17]"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#0B0F17] p-3 text-xs text-slate-400">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Kit colors immediately update player portraits, special cards, and 3D/2D matchday kits.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
