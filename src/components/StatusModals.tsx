import React from 'react';
import { Award, Coins, Gem, Sparkles } from 'lucide-react';
import { LEVELS } from '../shared/levels';
import { ACHIEVEMENTS } from '../shared/shopCatalog';
import type { RoomSnapshot } from '../shared/types';

export interface MatchRewardDisplay {
  coinsEarned: number;
  gemsEarned: number;
  xpEarned: number;
  newAchievements: string[];
}

interface StatusModalsProps {
  mode: 'playing' | 'paused' | 'victory' | 'gameover';
  room: RoomSnapshot | null;
  isHost: boolean;
  matchRewards: MatchRewardDisplay | null;
  onResume: () => void;
  onRestart: (levelId?: number) => void;
  onReturnLobby: () => void;
  onReturnTitle: () => void;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  mode,
  room,
  isHost,
  matchRewards,
  onResume,
  onRestart,
  onReturnLobby,
  onReturnTitle,
}) => {
  if (mode === 'playing' || !room) return null;

  const level = LEVELS[room.levelId - 1] ?? LEVELS[0];
  const hasNextLevel = room.levelId < LEVELS.length;
  const elapsedSec = Math.round(room.elapsedTime);
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  if (mode === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060a]/82 p-4">
        <div className="w-full max-w-md bg-[#0e1118] border border-[#3a4357] p-6 shadow-2xl">
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#f2ede4] mb-1">
            Game Paused
          </h2>
          <p className="text-xs text-[#949db0] mb-5">
            Stage {level.stageId}: {level.stageName} · Level {level.id}/50 · Room {room.roomCode}
          </p>

          <div className="grid grid-cols-3 gap-2.5 mb-6 text-center">
            <div className="bg-[#141925] border border-[#272f40] p-2.5">
              <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Keys</div>
              <div className="font-mono-hud text-lg font-bold text-[#f0c259]">
                {room.keysCollected}/{room.totalKeys}
              </div>
            </div>
            <div className="bg-[#141925] border border-[#272f40] p-2.5">
              <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Generators</div>
              <div className="font-mono-hud text-lg font-bold text-[#e69e42]">
                {room.generatorsActivated}/{room.totalGenerators}
              </div>
            </div>
            <div className="bg-[#141925] border border-[#272f40] p-2.5">
              <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Elapsed</div>
              <div className="font-mono-hud text-lg font-bold text-[#f2ede4]">{formattedTime}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-white font-display font-bold uppercase tracking-widest text-xs cursor-pointer"
            >
              Resume Survival
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => onRestart(room.levelId)}
                className="w-full py-2.5 bg-[#171d2a] hover:bg-[#232b3e] border border-[#3a455c] text-[#ece6dc] text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Restart Level
              </button>
            )}
            <button
              type="button"
              onClick={onReturnLobby}
              className="w-full py-2.5 bg-[#121620] hover:bg-[#1c2333] border border-[#2e3647] text-[#c5ccd9] text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Multiplayer Lobby
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2 text-[#8f99ad] hover:text-white text-xs uppercase tracking-wider cursor-pointer"
            >
              Exit to Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isVictory = mode === 'victory';
  const escapedCount = room.players.filter((p) => p.escaped).length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060a]/86 p-4">
      <div
        className={`w-full max-w-lg bg-[#0d1017] border p-7 shadow-2xl ${
          isVictory ? 'border-[#2f855a]' : 'border-[#9e2a2b]'
        }`}
      >
        <div className="text-[11px] font-mono-hud uppercase tracking-[0.22em] mb-1 text-[#9aa3b5]">
          Stage {level.stageId}: {level.stageName} · Level {level.id}/50
        </div>
        <h2
          className={`font-display text-3xl sm:text-4xl font-black tracking-wider mb-2 ${
            isVictory ? 'text-[#4ade80]' : 'text-[#e2554f]'
          }`}
        >
          {isVictory ? 'YOU ESCAPED!' : room.outcome === 'timeout' ? 'TIME EXPIRED' : 'YOU GOT CAUGHT'}
        </h2>
        <p className="text-sm text-[#a6aebd] mb-6">
          {isVictory
            ? `${escapedCount} of ${room.players.length} survivor${room.players.length > 1 ? 's' : ''} broke out of the abandoned school before The Warden sealed the doors.`
            : room.outcome === 'timeout'
              ? 'Midnight passed and the school gates locked permanently.'
              : 'The Warden hunted down every survivor in the dark.'}
        </p>

        {/* Mastery / Progress Metrics */}
        <div className="grid grid-cols-3 gap-3 mb-6 text-center">
          <div className="bg-[#141925] border border-[#272f40] p-3">
            <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Clear Time</div>
            <div className="font-mono-hud text-xl font-bold text-[#f2ede4] mt-0.5">{formattedTime}</div>
          </div>
          <div className="bg-[#141925] border border-[#272f40] p-3">
            <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Keys Found</div>
            <div className="font-mono-hud text-xl font-bold text-[#f0c259] mt-0.5">
              {room.keysCollected}/{room.totalKeys}
            </div>
          </div>
          <div className="bg-[#141925] border border-[#272f40] p-3">
            <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Generators</div>
            <div className="font-mono-hud text-xl font-bold text-[#e69e42] mt-0.5">
              {room.generatorsActivated}/{room.totalGenerators}
            </div>
          </div>
        </div>

        {/* Earned Currencies, XP & Achievements */}
        {matchRewards && (
          <div className="bg-[#111622] border border-[#3a3222] p-3.5 mb-5 space-y-2">
            <div className="text-[10px] font-mono-hud uppercase tracking-widest text-[#d4a559]">
              Match Rewards Saved to Profile
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono-hud">
              <span className="inline-flex items-center gap-1.5 text-[#f5d08a] font-bold">
                <Coins className="w-3.5 h-3.5" /> +{matchRewards.coinsEarned} Coins
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#93c5fd] font-bold">
                <Sparkles className="w-3.5 h-3.5" /> +{matchRewards.xpEarned} XP
              </span>
              {matchRewards.gemsEarned > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[#d8b4fe] font-bold">
                  <Gem className="w-3.5 h-3.5" /> +{matchRewards.gemsEarned} Gems
                </span>
              )}
            </div>
            {matchRewards.newAchievements.length > 0 && (
              <div className="pt-1.5 border-t border-[#242c3d] flex flex-wrap gap-2">
                {matchRewards.newAchievements.map((id) => {
                  const def = ACHIEVEMENTS.find((a) => a.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#142b1f] border border-[#2f855a] text-[10px] font-mono-hud text-[#86efac]"
                    >
                      <Award className="w-3 h-3" /> {def?.title ?? id}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          {isVictory && hasNextLevel && isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={() => onRestart(room.levelId + 1)}
              className="flex-1 py-3 bg-[#1d6e46] hover:bg-[#248757] border border-[#4ade80] text-white font-display font-bold uppercase tracking-widest text-xs cursor-pointer"
            >
              Next: Level {room.levelId + 1}
            </button>
          ) : isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={() => onRestart(room.levelId)}
              className="flex-1 py-3 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-white font-display font-bold uppercase tracking-widest text-xs cursor-pointer"
            >
              {isVictory ? 'Play Again' : 'Try Again'}
            </button>
          ) : (
            <div className="flex-1 py-3 px-4 bg-[#141925] border border-[#2c3446] text-center text-xs font-mono-hud text-[#9aa3b5]">
              Waiting for Host to Restart...
            </div>
          )}

          <button
            type="button"
            onClick={onReturnLobby}
            className="px-5 py-3 bg-[#171d2a] hover:bg-[#232b3e] border border-[#3a455c] text-[#ece6dc] text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Lobby
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="px-4 py-3 bg-[#11151e] hover:bg-[#1a2030] border border-[#2b3344] text-[#9aa3b5] text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
