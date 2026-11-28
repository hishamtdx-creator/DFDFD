import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Eye,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Zap,
  Crosshair,
  Wifi,
  WifiOff,
  Sparkles,
  Lock,
  Smile,
  Radar,
  AlertTriangle,
} from 'lucide-react';
import type { GraphicsQuality, HudSnapshot } from '../game/GameEngine';
import type { ConnectionState } from '../network/multiplayerClient';
import { getCharacterConfig } from '../shared/characters';
import { getLevelConfig } from '../shared/levels';
import { getGunConfig } from '../shared/weapons';
import type { GameEventMessage, RoomSnapshot } from '../shared/types';

interface GameHUDProps {
  room: RoomSnapshot;
  hud: HudSnapshot;
  localPlayerId: string | null;
  powersEnabled: boolean;
  muted: boolean;
  connectionState: ConnectionState;
  latencyMs: number | null;
  graphicsQuality: GraphicsQuality;
  onCycleGraphicsQuality: () => void;
  latestEvent: GameEventMessage | null;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRequestPointerLock: () => void;
  onCycleSpectator: (delta: number) => void;
  onActivatePower: () => void;
  onTriggerEmote: () => void;
  onFireGun: () => void;
  onMobileMove: (dx: number, dz: number) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMobileSprint: (active: boolean) => void;
  onMobileJump: () => void;
  onMobileCrouch: () => void;
  onToggleFlashlight: () => void;
  onMobileInteract: (held: boolean) => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  room,
  hud,
  localPlayerId,
  powersEnabled,
  muted,
  connectionState,
  latencyMs,
  graphicsQuality,
  onCycleGraphicsQuality,
  latestEvent,
  onToggleMute,
  onTogglePause,
  onRequestPointerLock,
  onCycleSpectator,
  onActivatePower,
  onTriggerEmote,
  onFireGun,
  onMobileMove,
  onMobileLook,
  onMobileSprint,
  onMobileJump,
  onMobileCrouch,
  onToggleFlashlight,
  onMobileInteract,
}) => {
  const level = getLevelConfig(room.levelId);
  const character = getCharacterConfig(hud.characterId);
  const equippedGun = getGunConfig(hud.gunType);
  const [ghostHealth, setGhostHealth] = useState(hud.health);
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900
      : false
  );

  // Delayed trailing damage ghost bar
  useEffect(() => {
    if (hud.health < ghostHealth) {
      const id = window.setTimeout(() => setGhostHealth(hud.health), 420);
      return () => clearTimeout(id);
    }
    setGhostHealth(hud.health);
  }, [hud.health, ghostHealth]);

  // Responsive touch controls auto-detect on resize
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 900) setShowTouchPad(true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Touch joystick refs
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ x: number; y: number } | null>(null);

  const threatIntensity =
    hud.monsterDist < 16 ? Math.min(0.85, (1 - hud.monsterDist / 16) * (hud.monsterChasing ? 1.15 : 0.65)) : 0;
  const vignetteOpacity = Math.max(threatIntensity, hud.damageFlash * 0.85);
  const isCriticalTime = room.timeRemaining <= 60;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Peripheral Threat & Damage Vignette (zero backdrop-filter!) */}
      {vignetteOpacity > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: vignetteOpacity,
            boxShadow: 'inset 0 0 130px 42px rgba(175, 18, 24, 0.88)',
          }}
        />
      )}

      {/* Power Activation Peripheral VFX Surge (zero backdrop-filter!) */}
      {hud.powerFlash > 0.03 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: hud.powerFlash * 0.65,
            boxShadow: `inset 0 0 110px 28px ${hud.powerFlashColor}`,
          }}
        />
      )}

      {/* Exhaustion / Active Weakness Border Warning */}
      {hud.weaknessDebuffTimer > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: 0.42,
            boxShadow: 'inset 0 0 90px 22px rgba(217, 70, 56, 0.65)',
          }}
        />
      )}

      {/* Hiding-in-Locker Slatted Steel Door Overlay */}
      {hud.hiding && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'repeating-linear-gradient(180deg, rgba(6,8,12,0.92) 0px, rgba(6,8,12,0.92) 26px, rgba(6,8,12,0.12) 26px, rgba(6,8,12,0.12) 44px)',
          }}
        >
          <div className="absolute top-16 left-1/2 -translate-x-1/2 bg-[#0c0f15]/95 border border-[#4a5568] px-4 py-1.5 text-xs font-mono-hud uppercase tracking-[0.2em] text-[#d4a559]">
            HIDING IN LOCKER — BREATH HELD · PRESS [E] TO EXIT
          </div>
        </div>
      )}

      {/* TOP-LEFT CLUSTER: Level, Zone, Objectives, Compact Radar */}
      <div className="absolute top-2 left-2 sm:top-4 sm:left-4 flex flex-col gap-2 w-[134px] sm:w-auto sm:max-w-[235px]">
        <div className="bg-[#0a0d14]/88 border border-[#2d3546] px-2 py-1.5 sm:px-3 sm:py-2">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="font-display text-[10px] sm:text-xs font-bold tracking-wider text-[#f2ede4] truncate">
              S{level.stageId} · Lvl {level.id}/50
            </span>
            <span className="hidden sm:inline-block font-mono-hud text-[10px] uppercase px-1.5 py-0.5 bg-[#191f2d] text-[#d4a559]">
              {room.roomCode}
            </span>
          </div>
          <div className="hidden sm:block text-[10px] font-mono-hud uppercase tracking-widest text-[#8f99ad] mt-0.5 truncate">
            {level.stageName} · {hud.zone}
          </div>

          {/* Objective Counters with custom inline SVG icons */}
          <div className="mt-1.5 pt-1.5 sm:mt-2 sm:pt-2 border-t border-[#1e2432] space-y-1 sm:space-y-1.5 text-[10px] sm:text-xs font-mono-hud">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#e6d6b5]">
                <svg viewBox="0 0 24 24" className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true">
                  <circle cx="8" cy="12" r="4.5" fill="none" stroke="#f0c259" strokeWidth="2.2" />
                  <path d="M12.5 12h9M18 12v3.5M21 12v2.5" stroke="#f0c259" strokeWidth="2.2" strokeLinecap="square" />
                </svg>
                KEYS
              </span>
              <span className={room.keysCollected >= room.totalKeys ? 'text-[#4ade80] font-bold' : 'text-[#f2ede4] font-bold'}>
                {room.keysCollected}/{room.totalKeys}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#cdd6e3]">
                <svg viewBox="0 0 24 24" className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true">
                  <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill="#e69e42" stroke="#111" strokeWidth="1" />
                </svg>
                <span className="sm:hidden">GENS</span>
                <span className="hidden sm:inline">GENERATORS</span>
              </span>
              <span className={room.generatorsActivated >= room.totalGenerators ? 'text-[#4ade80] font-bold' : 'text-[#f2ede4] font-bold'}>
                {room.generatorsActivated}/{room.totalGenerators}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#fda4af]">
                <svg viewBox="0 0 24 24" className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" fill="#e5e7eb" stroke="#111" strokeWidth="1.4" />
                  <path d="M12 8.5v7M8.5 12h7" stroke="#dc2626" strokeWidth="2.6" strokeLinecap="square" />
                </svg>
                <span className="sm:hidden">MEDS</span>
                <span className="hidden sm:inline">MEDKITS</span>
              </span>
              <span className="text-[#f2ede4] font-bold">
                {(room.medkits ?? []).filter((m) => !m.collected).length}/{(room.medkits ?? []).length}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#7dd3fc]">
                <Crosshair className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-[#38bdf8]" />
                <span>GUNS</span>
              </span>
              <span className="text-[#f2ede4] font-bold">
                {(room.guns ?? []).filter((g) => !g.collected).length}/{(room.guns ?? []).length}
              </span>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-[#9ba4b8]">
                <span className="sm:hidden">EXIT</span>
                <span className="hidden sm:inline">MAIN EXIT</span>
              </span>
              <span
                className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${
                  room.exitUnlocked ? 'text-[#4ade80]' : 'text-[#f87171]'
                }`}
              >
                {room.exitUnlocked ? 'OPEN!' : 'LOCKED'}
              </span>
            </div>
          </div>
        </div>

        {/* Compact School Floorplan Radar (real navigable geometry + teammates + unlocked exit) */}
        <div className="hidden sm:block bg-[#080b11]/88 border border-[#2a3140] p-1.5 w-[132px]">
          <svg
            viewBox={`0 0 ${level.width} ${level.height}`}
            className="w-full h-auto block"
            aria-label="School Radar"
          >
            {level.grid.map((row, gz) =>
              row.map((cell, gx) =>
                cell === 'wall' ? null : (
                  <rect
                    key={`${gx}-${gz}`}
                    x={gx}
                    y={gz}
                    width={1}
                    height={1}
                    fill={cell === 'exit_gate' ? (room.exitUnlocked ? '#22c55e' : '#b91c1c') : '#232c3d'}
                  />
                )
              )
            )}
            {/* Unpowered generators */}
            {room.generators.map((g) => (
              <circle
                key={g.id}
                cx={g.x / level.tileSize}
                cy={g.z / level.tileSize}
                r={0.42}
                fill={g.activated ? '#22c55e' : '#f59e0b'}
              />
            ))}
            {/* Available Medkits */}
            {(room.medkits ?? []).map((m) =>
              m.collected ? null : (
                <rect
                  key={m.id}
                  x={m.x / level.tileSize - 0.32}
                  y={m.z / level.tileSize - 0.32}
                  width={0.64}
                  height={0.64}
                  fill="#fb7185"
                />
              )
            )}
            {/* Available Stage Guns (5 per full stage) */}
            {(room.guns ?? []).map((g) =>
              g.collected ? null : (
                <circle
                  key={g.id}
                  cx={g.x / level.tileSize}
                  cy={g.z / level.tileSize}
                  r={0.38}
                  fill="#38bdf8"
                />
              )
            )}
            {/* Scout Recon Pulse: Reveal Uncollected Keys on Radar */}
            {hud.scoutPulseActive &&
              room.keys.map((k) =>
                k.collected ? null : (
                  <g key={k.id}>
                    <circle
                      cx={k.x / level.tileSize}
                      cy={k.z / level.tileSize}
                      r={0.85}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={0.22}
                    />
                    <circle
                      cx={k.x / level.tileSize}
                      cy={k.z / level.tileSize}
                      r={0.38}
                      fill="#facc15"
                    />
                  </g>
                )
              )}
            {/* Teammates */}
            {room.players.map((p) =>
              !p.alive || p.escaped ? null : (
                <circle
                  key={p.id}
                  cx={p.x / level.tileSize}
                  cy={p.z / level.tileSize}
                  r={p.id === localPlayerId ? 0.52 : 0.42}
                  fill={p.id === localPlayerId ? '#ffffff' : p.color}
                />
              )
            )}
          </svg>
          {hud.scoutPulseActive && (
            <div className="mt-1 flex items-center justify-center gap-1 text-[9px] font-mono-hud uppercase text-[#38bdf8]">
              <Radar className="w-3 h-3" />
              Recon Active
            </div>
          )}
        </div>
      </div>

      {/* TOP-CENTER: Countdown Timer, Reconnect Warning & Live Event Feed */}
      <div className="absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div
          className={`px-2.5 py-1 sm:px-4 sm:py-1.5 bg-[#0a0d14]/90 border ${
            isCriticalTime ? 'border-[#dc2626] text-[#f87171]' : 'border-[#2f384a] text-[#f2ede4]'
          }`}
        >
          <span className="font-mono-hud text-base sm:text-2xl font-bold tracking-widest hud-text-shadow">
            {formatTimer(room.timeRemaining)}
          </span>
        </div>

        {connectionState !== 'connected' && (
          <div className="px-3 py-1 bg-[#2e1012]/95 border border-[#dc2626] text-[10px] sm:text-xs font-mono-hud uppercase tracking-wider text-[#fca5a5] flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" />
            Connection Lost — Reconnecting to Match...
          </div>
        )}

        {latestEvent && (
          <div className="px-2.5 py-0.5 sm:px-3.5 sm:py-1 bg-[#121621]/92 border border-[#49546b] text-[10px] sm:text-[11px] font-medium text-[#f2ede4] text-center max-w-[160px] sm:max-w-md truncate">
            {latestEvent.message}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Connection Latency, Utility Buttons & Teammate Survival Roster */}
      <div className="absolute top-2 right-2 sm:top-4 sm:right-4 flex flex-col items-end gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 bg-[#0a0d14]/90 border text-[10px] font-mono-hud uppercase ${
              connectionState === 'connected'
                ? 'border-[#274a38] text-[#6ee7b7]'
                : 'border-[#7f1d1d] text-[#fca5a5]'
            }`}
          >
            {connectionState === 'connected' ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            {connectionState === 'connected' ? (latencyMs !== null ? `${latencyMs}ms` : 'OK') : 'OFF'}
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleGraphicsQuality();
            }}
            aria-label="Cycle Graphics Quality"
            title={`Graphics: ${graphicsQuality.toUpperCase()}`}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 bg-[#0a0d14]/90 hover:bg-[#19202e] border border-[#2d3546] text-[10px] font-mono-hud uppercase text-[#d4a559] cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            {graphicsQuality === 'performance' ? 'PERF' : graphicsQuality.toUpperCase()}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setShowTouchPad((v) => !v);
            }}
            aria-label="Toggle Touch Controls"
            title="Toggle Touch Controls"
            className={`p-1.5 sm:p-2 bg-[#0a0d14]/90 hover:bg-[#19202e] border ${
              showTouchPad ? 'border-[#d4a559] text-[#f0c259]' : 'border-[#2d3546] text-[#cbd5e1]'
            } cursor-pointer`}
          >
            <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
            className="p-1.5 sm:p-2 bg-[#0a0d14]/90 hover:bg-[#19202e] border border-[#2d3546] text-[#cbd5e1] cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f87171]" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause Game [P]"
            className="p-1.5 sm:p-2 bg-[#0a0d14]/90 hover:bg-[#19202e] border border-[#2d3546] text-[#cbd5e1] cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Teammate Survival Status Roster */}
        <div className="bg-[#0a0d14]/86 border border-[#2a3140] px-2 py-1.5 sm:px-2.5 sm:py-2 space-y-1 w-[124px] sm:w-auto sm:min-w-[152px]">
          {room.players.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-1.5 sm:gap-3 text-[10px] sm:text-[11px]">
              <span className="flex items-center gap-1 sm:gap-1.5 truncate max-w-[76px] sm:max-w-[106px] text-[#e8e3d9]">
                <span className="w-2 h-2 shrink-0" style={{ backgroundColor: p.color }} />
                <span className="truncate">{p.name}</span>
                {p.powerActiveTimer > 0 && (
                  <Zap className="w-2.5 h-2.5 shrink-0 text-[#f0c259]" aria-label="Power Active" />
                )}
                {(p.weaknessDebuffTimer ?? 0) > 0 && (
                  <AlertTriangle className="w-2.5 h-2.5 shrink-0 text-[#f87171]" aria-label="Exhausted" />
                )}
              </span>
              <span
                className={`font-mono-hud text-[9px] sm:text-[10px] uppercase shrink-0 ${
                  p.connected === false
                    ? 'text-[#fb923c]'
                    : p.escaped
                      ? 'text-[#4ade80]'
                      : !p.alive
                        ? 'text-[#f87171]'
                        : p.hidingLockerId
                          ? 'text-[#fbbf24]'
                          : (p.weaknessDebuffTimer ?? 0) > 0
                            ? 'text-[#fca5a5]'
                            : 'text-[#9ba4b8]'
                }`}
              >
                {p.connected === false
                  ? 'RECON'
                  : p.escaped
                    ? 'SAFE'
                    : !p.alive
                      ? 'OUT'
                      : p.hidingLockerId
                        ? 'HIDE'
                        : `${Math.round(p.health)}%`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* CENTER CROSSHAIR & INTERACTION PROMPT */}
      {hud.alive && !hud.escaped && (
        <>
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div className="w-1.5 h-1.5 rounded-full bg-[#f2ede4]/80 shadow-[0_0_4px_rgba(0,0,0,0.95)]" />
          </div>

          {/* Desktop Weapon & 7-Bullet Ammo Panel (bottom-right) */}
          {!showTouchPad && (
            <div className="fixed bottom-4 right-4 flex flex-col items-end gap-2 pointer-events-auto">
              <div className="bg-[#0a0d14]/90 border border-[#2d3546] px-3 py-2 w-[232px]">
                <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider mb-1.5">
                  <span className="flex items-center gap-1.5 font-bold" style={{ color: equippedGun.accentHex }}>
                    <Crosshair className="w-3 h-3 shrink-0" />
                    {equippedGun.shortName}
                  </span>
                  <span className={hud.ammo === 0 ? 'text-[#f87171] font-bold' : 'text-[#f2ede4] font-bold'}>
                    {hud.ammo}/{hud.maxAmmo}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {Array.from({ length: hud.maxAmmo }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 border ${
                        i < hud.ammo
                          ? 'bg-[#f0c259] border-[#fde68a]'
                          : 'bg-[#141822] border-[#2c3445]'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={hud.ammo <= 0 || hud.hiding}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onFireGun();
                  }}
                  className={`w-full py-1 text-[10px] font-mono-hud font-bold uppercase tracking-wider border cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                    hud.ammo > 0
                      ? 'bg-[#8c2323]/95 hover:bg-[#a82b2b] border-[#df5a56] text-white'
                      : 'bg-[#141822] border-[#2f384a] text-[#94a3b8]'
                  }`}
                >
                  {hud.ammo > 0 ? 'FIRE [CLICK / G]' : 'EMPTY — FIND STAGE GUN'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={hud.hiding}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTriggerEmote();
                  }}
                  className="px-2.5 py-1.5 bg-[#0a0d14]/88 hover:bg-[#171d2b] border border-[#3a4459] text-[10px] font-mono-hud uppercase text-[#d8cfc0] flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Smile className="w-3 h-3 text-[#f0c259]" />
                  Emote [B]
                </button>
                {!hud.pointerLocked && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onRequestPointerLock();
                    }}
                    className="px-3 py-1.5 bg-[#0a0d14]/88 hover:bg-[#171d2b] border border-[#3a4459] text-[10px] font-mono-hud text-[#cbd5e1] cursor-pointer"
                  >
                    Click Viewport for Mouse Look
                  </button>
                )}
              </div>
            </div>
          )}

          {hud.prompt && (
            <div className="fixed bottom-24 sm:bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => onMobileInteract(true)}
                onMouseUp={() => onMobileInteract(false)}
                onMouseLeave={() => onMobileInteract(false)}
                className="px-4 py-2 bg-[#0e121b]/94 border border-[#d4a559] text-xs sm:text-sm font-semibold tracking-wide text-[#fff7e6] shadow-lg cursor-pointer"
              >
                <span className="font-mono-hud text-[#f0c259] mr-2">[E]</span>
                {hud.prompt.label}
              </button>
              {hud.prompt.progress !== undefined && (
                <div className="w-52 h-2 bg-[#161b26] border border-[#3c465c] overflow-hidden">
                  <div
                    className="h-full bg-[#e69e42] transition-all duration-100"
                    style={{ width: `${Math.min(100, Math.round(hud.prompt.progress))}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* SPECTATOR MODE OVERLAY (when eliminated or already escaped while teammates survive) */}
      {(!hud.alive || hud.escaped) && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#0c0f17]/94 border border-[#4b566e] px-5 py-3 flex items-center gap-4 pointer-events-auto">
          <Eye className="w-4 h-4 text-[#d4a559]" />
          <div>
            <div className="text-xs font-mono-hud uppercase tracking-widest text-[#f87171]">
              {hud.escaped ? 'ESCAPED — SPECTATING TEAMMATES' : 'ELIMINATED — SPECTATOR MODE'}
            </div>
            <div className="text-sm font-semibold text-[#f2ede4]">
              Watching: {hud.spectatingName ?? 'The Warden'}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCycleSpectator(-1)}
              aria-label="Previous Survivor"
              className="p-1.5 bg-[#181e2c] hover:bg-[#252e42] border border-[#3a455c] text-[#e8e3d9] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onCycleSpectator(1)}
              aria-label="Next Survivor"
              className="p-1.5 bg-[#181e2c] hover:bg-[#252e42] border border-[#3a455c] text-[#e8e3d9] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT CLUSTER: Health, Stamina, Flashlight Battery, Active Character Power [R] */}
      {hud.alive && !hud.escaped && (() => {
        const hpPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
        const ghostHpPct = Math.max(0, Math.min(100, (ghostHealth / Math.max(1, hud.maxHealth)) * 100));
        const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
        const powerActive = hud.powerActiveTimer > 0;
        const exhausted = hud.weaknessDebuffTimer > 0;
        const powerReady = !powerActive && !exhausted && hud.powerCooldownTimer <= 0 && !hud.hiding;
        const powerBarPct = powerActive
          ? Math.max(0, Math.min(100, (hud.powerActiveTimer / Math.max(0.1, hud.powerDurationSec)) * 100))
          : exhausted
            ? 0
            : powerReady
              ? 100
              : Math.max(
                  0,
                  Math.min(100, (1 - hud.powerCooldownTimer / Math.max(0.1, hud.powerCooldownSec)) * 100)
                );

        return (
          <div className="absolute bottom-2 left-2 sm:bottom-4 sm:left-4 bg-[#0a0d14]/88 border border-[#2d3546] px-2.5 py-2 sm:px-3.5 sm:py-2.5 w-[184px] sm:w-[254px] space-y-1.5 sm:space-y-2">
            {/* Character Tag */}
            <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-mono-hud uppercase tracking-wider border-b border-[#1c2333] pb-1">
              <span className="flex items-center gap-1.5 text-[#f2ede4] truncate">
                <span className="w-2 h-2 shrink-0" style={{ backgroundColor: character.color }} />
                {character.name.split(' ')[0]}
              </span>
              <span className="text-[#94a3b8] truncate ml-1">{character.role}</span>
            </div>

            {/* Health Bar + Trailing Ghost Bar */}
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider mb-0.5 sm:mb-1">
                <span className="text-[#fca5a5]">HEALTH</span>
                <span className="text-[#f2ede4] font-bold">
                  {hud.health}/{hud.maxHealth}
                </span>
              </div>
              <div className="relative h-2.5 bg-[#1c1317] border border-[#452429] overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#f59e0b]/70 transition-all duration-300"
                  style={{ width: `${ghostHpPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#cc2b2f]"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* Stamina Bar */}
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider mb-0.5 sm:mb-1">
                <span className={powerActive && character.powerKind === 'stamina_surge' ? 'text-[#4ade80]' : 'text-[#93c5fd]'}>
                  STAMINA {hud.crouching ? '· CROUCH' : ''}
                </span>
                <span className="text-[#f2ede4] font-bold">
                  {hud.stamina}/{hud.maxStamina}
                </span>
              </div>
              <div className="h-2 bg-[#121926] border border-[#293852] overflow-hidden">
                <div
                  className={`h-full ${
                    powerActive && character.powerKind === 'stamina_surge' ? 'bg-[#34d399]' : 'bg-[#4ea1e8]'
                  }`}
                  style={{ width: `${stamPct}%` }}
                />
              </div>
            </div>

            {/* Flashlight Battery Bar */}
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider mb-0.5 sm:mb-1">
                <span className="text-[#fcd34d]">
                  LIGHT [F] {hud.flashlightOn ? 'ON' : 'OFF'}
                </span>
                <span className="text-[#f2ede4] font-bold">{hud.battery}%</span>
              </div>
              <div className="h-2 bg-[#1d1a11] border border-[#473f24] overflow-hidden">
                <div
                  className={`h-full ${hud.battery < 20 ? 'bg-[#ef4444]' : 'bg-[#e6b94c]'}`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.battery))}%` }}
                />
              </div>
            </div>

            {/* Character Active Power Button [R] */}
            <button
              type="button"
              tabIndex={-1}
              disabled={!powersEnabled || !powerReady}
              onClick={(e) => {
                e.currentTarget.blur();
                onActivatePower();
              }}
              className={`w-full text-left pt-1 pointer-events-auto cursor-pointer disabled:cursor-default ${
                powersEnabled && powerReady ? 'opacity-100' : 'opacity-85'
              }`}
            >
              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-mono-hud uppercase tracking-wider mb-0.5">
                <span className="flex items-center gap-1 text-[#f0c259] truncate">
                  {powersEnabled ? (
                    <Zap className="w-3 h-3 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 shrink-0 text-[#8f99ad]" />
                  )}
                  {character.powerName} [R]
                </span>
                <span
                  className={`font-bold shrink-0 ml-1 ${
                    !powersEnabled
                      ? 'text-[#8f99ad]'
                      : powerActive
                        ? 'text-[#4ade80]'
                        : exhausted
                          ? 'text-[#f87171]'
                          : powerReady
                            ? 'text-[#38bdf8]'
                            : 'text-[#94a3b8]'
                  }`}
                >
                  {!powersEnabled
                    ? 'PAUSED'
                    : powerActive
                      ? `${hud.powerActiveTimer.toFixed(1)}s`
                      : exhausted
                        ? `EXH ${hud.weaknessDebuffTimer.toFixed(1)}s`
                        : powerReady
                          ? 'READY'
                          : `${Math.ceil(hud.powerCooldownTimer)}s`}
                </span>
              </div>
              <div className="h-2 bg-[#131824] border border-[#3a455c] overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    !powersEnabled
                      ? 'bg-[#333c4d]'
                      : powerActive
                        ? 'bg-[#34d399]'
                        : exhausted
                          ? 'bg-[#dc2626]'
                          : powerReady
                            ? 'bg-[#d4a559]'
                            : 'bg-[#64748b]'
                  }`}
                  style={{ width: `${powersEnabled ? powerBarPct : 0}%` }}
                />
              </div>
            </button>

            {/* Clear Character Weakness Indicator */}
            <div
              className={`flex items-center justify-between gap-1.5 px-2 py-1 border text-[9px] font-mono-hud uppercase ${
                hud.weaknessActiveReason
                  ? 'bg-[#2c1115] border-[#dc2626] text-[#fecaca]'
                  : 'bg-[#120d11] border-[#3d232a] text-[#d6a3a9]'
              }`}
              title={`${character.weaknessName}: ${character.weaknessDescription}`}
            >
              <span className="flex items-center gap-1 truncate">
                <AlertTriangle className="w-3 h-3 shrink-0 text-[#f87171]" />
                <span className="truncate">
                  {hud.weaknessActiveReason ?? character.weaknessName}
                </span>
              </span>
              {!hud.weaknessActiveReason && (
                <span className="hidden sm:inline text-[8px] text-[#b8868d] shrink-0">
                  {character.weaknessShort.split(',')[0]}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* MOBILE / TOUCH CONTROLS */}
      {showTouchPad && hud.alive && !hud.escaped && (
        <>
          {/* Right-half invisible touch-drag look pad */}
          <div
            className="fixed top-20 right-0 bottom-36 w-1/2 pointer-events-auto"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              lookTouchRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const t = e.changedTouches[0];
              if (!lookTouchRef.current) return;
              const dx = t.clientX - lookTouchRef.current.x;
              const dy = t.clientY - lookTouchRef.current.y;
              lookTouchRef.current = { x: t.clientX, y: t.clientY };
              onMobileLook(dx, dy);
            }}
            onTouchEnd={() => {
              lookTouchRef.current = null;
            }}
          />

          {/* Left Virtual Movement Joystick (positioned cleanly above bottom-left vitals + Power panel) */}
          <div
            className="fixed bottom-[198px] left-4 w-24 h-24 rounded-full bg-[#0c1018]/75 border-2 border-[#465269] flex items-center justify-center pointer-events-auto"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              joyOrigin.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const t = e.changedTouches[0];
              if (!joyOrigin.current) return;
              const maxR = 34;
              const rawX = t.clientX - joyOrigin.current.x;
              const rawY = t.clientY - joyOrigin.current.y;
              const len = Math.hypot(rawX, rawY);
              const clamped = Math.min(len, maxR);
              const nx = len > 0 ? (rawX / len) * clamped : 0;
              const ny = len > 0 ? (rawY / len) * clamped : 0;
              setJoyKnob({ x: nx, y: ny });
              onMobileMove(nx / maxR, ny / maxR);
            }}
            onTouchEnd={() => {
              joyOrigin.current = null;
              setJoyKnob({ x: 0, y: 0 });
              onMobileMove(0, 0);
            }}
          >
            <div
              className="w-9 h-9 rounded-full bg-[#d4a559]/85 border border-[#fff2d6]"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          {/* Right Action Pad + Compact Weapon/7-Bullet Bar */}
          <div className="fixed bottom-2 right-2 w-[170px] flex flex-col gap-1.5 pointer-events-auto">
            {/* Compact Mobile Gun + 7-Bullet Strip */}
            <div className="bg-[#0a0d14]/92 border border-[#2d3546] px-2 py-1">
              <div className="flex items-center justify-between text-[9px] font-mono-hud uppercase">
                <span className="font-bold truncate" style={{ color: equippedGun.accentHex }}>
                  {equippedGun.shortName}
                </span>
                <span className={hud.ammo === 0 ? 'text-[#f87171] font-bold' : 'text-[#f2ede4] font-bold'}>
                  {hud.ammo}/{hud.maxAmmo}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-0.5 mt-1">
                {Array.from({ length: hud.maxAmmo }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 ${i < hud.ammo ? 'bg-[#f0c259]' : 'bg-[#1c2230]'}`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onTouchStart={() => onMobileSprint(true)}
                onTouchEnd={() => onMobileSprint(false)}
                onMouseDown={() => onMobileSprint(true)}
                onMouseUp={() => onMobileSprint(false)}
                className="px-2 py-2 bg-[#111622]/90 border border-[#3d4a63] text-[10px] font-mono-hud font-bold uppercase text-[#93c5fd]"
              >
                Sprint
              </button>
              <button
                type="button"
                onClick={onMobileCrouch}
                className="px-2 py-2 bg-[#111622]/90 border border-[#3d4a63] text-[10px] font-mono-hud font-bold uppercase text-[#cbd5e1]"
              >
                Crouch
              </button>
              <button
                type="button"
                onClick={onMobileJump}
                className="px-2 py-2 bg-[#111622]/90 border border-[#3d4a63] text-[10px] font-mono-hud font-bold uppercase text-[#cbd5e1]"
              >
                Jump
              </button>
              <button
                type="button"
                onClick={onToggleFlashlight}
                className="px-2 py-2 bg-[#1c1810]/90 border border-[#735c2a] text-[10px] font-mono-hud font-bold uppercase text-[#fcd34d]"
              >
                Light
              </button>
              <button
                type="button"
                onClick={onActivatePower}
                disabled={
                  !powersEnabled ||
                  hud.powerActiveTimer > 0 ||
                  hud.powerCooldownTimer > 0 ||
                  hud.weaknessDebuffTimer > 0
                }
                className={`px-2 py-2 border text-[10px] font-mono-hud font-bold uppercase ${
                  !powersEnabled
                    ? 'bg-[#11151f]/80 border-[#2d3546] text-[#64748b]'
                    : hud.powerActiveTimer > 0
                      ? 'bg-[#123828]/95 border-[#34d399] text-[#6ee7b7]'
                      : hud.weaknessDebuffTimer > 0
                        ? 'bg-[#2c1115]/95 border-[#dc2626] text-[#fca5a5]'
                        : hud.powerCooldownTimer <= 0
                          ? 'bg-[#2b2010]/95 border-[#d4a559] text-[#f5d08a]'
                          : 'bg-[#11151f]/80 border-[#2d3546] text-[#64748b]'
                }`}
              >
                {!powersEnabled
                  ? 'Paused'
                  : hud.powerActiveTimer > 0
                    ? `${hud.powerActiveTimer.toFixed(1)}s`
                    : hud.weaknessDebuffTimer > 0
                      ? `EXH ${Math.ceil(hud.weaknessDebuffTimer)}s`
                      : hud.powerCooldownTimer > 0
                        ? `CD ${Math.ceil(hud.powerCooldownTimer)}s`
                        : 'Power'}
              </button>
              <button
                type="button"
                onTouchStart={() => onMobileInteract(true)}
                onTouchEnd={() => onMobileInteract(false)}
                onMouseDown={() => onMobileInteract(true)}
                onMouseUp={() => onMobileInteract(false)}
                className="px-2 py-2 bg-[#1e293b]/95 border border-[#64748b] text-[10px] font-mono-hud font-bold uppercase text-white"
              >
                Use [E]
              </button>
              <button
                type="button"
                disabled={hud.ammo <= 0 || hud.hiding}
                onClick={onFireGun}
                className="col-span-2 py-2 bg-[#9c2424]/95 border border-[#ef5a56] text-[11px] font-mono-hud font-bold uppercase tracking-wider text-white disabled:opacity-45"
              >
                {hud.ammo > 0 ? `FIRE (${hud.ammo}/7)` : 'NO AMMO'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
