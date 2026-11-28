import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  FlaskConical,
  Gem,
  Lock,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  X,
  Zap,
} from 'lucide-react';
import {
  SHOP_ITEMS,
  type ReleaseFeatureFlags,
} from '../shared/shopCatalog';

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  releaseFlags: ReleaseFeatureFlags;
  adminPreviewMode: boolean;
  onToggleAdminPreviewMode: () => void;
  onSaveFlags: (next: ReleaseFeatureFlags) => Promise<void>;
  onGrantTestCurrency: (addCoins: number, addGems: number) => Promise<void>;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  onClose,
  releaseFlags,
  adminPreviewMode,
  onToggleAdminPreviewMode,
  onSaveFlags,
  onGrantTestCurrency,
}) => {
  const [announcementDraft, setAnnouncementDraft] = useState(releaseFlags.announcement);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setAnnouncementDraft(releaseFlags.announcement);
  }, [releaseFlags.announcement]);

  if (!open) return null;

  const commitFlags = async (next: ReleaseFeatureFlags, label: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSaveFlags({ ...next, updatedAtMs: Date.now() });
      setStatusMsg(label);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save release flags.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItem = (itemId: string) => {
    const exists = releaseFlags.disabledItemIds.includes(itemId);
    const nextDisabled = exists
      ? releaseFlags.disabledItemIds.filter((id) => id !== itemId)
      : [...releaseFlags.disabledItemIds, itemId];
    void commitFlags(
      { ...releaseFlags, disabledItemIds: nextDisabled },
      exists ? `Enabled catalog item "${itemId}".` : `Disabled catalog item "${itemId}".`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/92 p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#0c0f16] border border-[#735622] shadow-2xl p-5 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2a2f3d] pb-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#f0c259]" />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#f2ede4]">
                Administrator Control Panel
              </h2>
              <p className="text-xs text-[#9ba4b8]">
                Publishing System, Feature Flags, Catalog Governance &amp; Pre-Launch QA Testing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="flex items-center gap-1 px-3 py-1.5 bg-[#181e2c] hover:bg-[#242d40] border border-[#354056] text-xs font-semibold uppercase tracking-wider text-[#dcd5c8] cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        {statusMsg && (
          <div className="px-4 py-2.5 bg-[#10261b] border border-[#2f855a] text-xs text-[#86efac] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusMsg}
          </div>
        )}

        {/* Official Launch Master Banner */}
        <div className="bg-[#141824] border border-[#4a3b1f] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono-hud uppercase tracking-[0.2em] text-[#f0c259]">
              Release State:{' '}
              {releaseFlags.publicLaunched ? 'OFFICIAL PUBLIC LAUNCH LIVE' : 'PRE-LAUNCH STAGING'}
            </div>
            <p className="text-xs text-[#b3bccd] mt-1">
              {releaseFlags.publicLaunched
                ? 'Shop, Character Powers, and all approved cosmetics are live for public players.'
                : 'Shop and Character Powers are currently hidden/locked for normal public players until you trigger Official Launch.'}
            </p>
          </div>
          {releaseFlags.publicLaunched ? (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void commitFlags(
                  {
                    ...releaseFlags,
                    shopEnabled: false,
                    characterPowersEnabled: false,
                    publicLaunched: false,
                    announcement: 'Pre-launch maintenance: Shop & Character Powers paused by admin.',
                  },
                  'Returned to Pre-Launch Staging (Shop & Powers locked for public).'
                )
              }
              className="px-4 py-2.5 bg-[#2d1618] hover:bg-[#3f1e21] border border-[#9e2a2b] text-[#fca5a5] font-mono-hud text-xs font-bold uppercase tracking-wider shrink-0 flex items-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              Revert to Pre-Launch
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void commitFlags(
                  {
                    ...releaseFlags,
                    shopEnabled: true,
                    characterPowersEnabled: true,
                    publicLaunched: true,
                    announcement: 'Official Launch Live! Shop, Characters & Special Powers are now open!',
                  },
                  'Official Launch Activated! Shop & Character Powers are now live for all players.'
                )
              }
              className="px-5 py-2.5 bg-[#1b6e44] hover:bg-[#238854] border border-[#4ade80] text-white font-display font-bold uppercase tracking-widest text-xs shrink-0 flex items-center gap-2 cursor-pointer"
            >
              <Rocket className="w-4 h-4" />
              Enable Official Launch
            </button>
          )}
        </div>

        {/* Feature Flag Toggles + Admin Pre-Launch QA Mode */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Shop Toggle */}
          <div className="bg-[#111520] border border-[#2a3346] p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono-hud uppercase text-[#f2ede4] font-bold">
                <ShoppingBag className="w-4 h-4 text-[#d4a559]" />
                Public In-Game Shop
              </div>
              <p className="text-[11px] text-[#949db0] mt-1">
                Controls whether normal players can open the Shop and spend Coins/Gems.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void commitFlags(
                  { ...releaseFlags, shopEnabled: !releaseFlags.shopEnabled },
                  releaseFlags.shopEnabled ? 'Public Shop disabled.' : 'Public Shop enabled.'
                )
              }
              className={`w-full py-2 text-xs font-mono-hud font-bold uppercase border cursor-pointer ${
                releaseFlags.shopEnabled
                  ? 'bg-[#122e20] border-[#38a169] text-[#6ee7b7]'
                  : 'bg-[#2a1416] border-[#9e2a2b] text-[#fca5a5]'
              }`}
            >
              {releaseFlags.shopEnabled ? 'ENABLED (PUBLIC)' : 'DISABLED (LOCKED)'}
            </button>
          </div>

          {/* Character Powers Toggle */}
          <div className="bg-[#111520] border border-[#2a3346] p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono-hud uppercase text-[#f2ede4] font-bold">
                <Zap className="w-4 h-4 text-[#f0c259]" />
                Public Character Powers
              </div>
              <p className="text-[11px] text-[#949db0] mt-1">
                Server-authoritative switch enabling/disabling [R] special powers in matches.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void commitFlags(
                  {
                    ...releaseFlags,
                    characterPowersEnabled: !releaseFlags.characterPowersEnabled,
                  },
                  releaseFlags.characterPowersEnabled
                    ? 'Public Character Powers disabled.'
                    : 'Public Character Powers enabled.'
                )
              }
              className={`w-full py-2 text-xs font-mono-hud font-bold uppercase border cursor-pointer ${
                releaseFlags.characterPowersEnabled
                  ? 'bg-[#122e20] border-[#38a169] text-[#6ee7b7]'
                  : 'bg-[#2a1416] border-[#9e2a2b] text-[#fca5a5]'
              }`}
            >
              {releaseFlags.characterPowersEnabled ? 'ENABLED (PUBLIC)' : 'DISABLED (LOCKED)'}
            </button>
          </div>

          {/* Local Admin QA Testing Override */}
          <div className="bg-[#171522] border border-[#4c3a6e] p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono-hud uppercase text-[#e9d5ff] font-bold">
                <FlaskConical className="w-4 h-4 text-[#c084fc]" />
                Admin QA Test Mode
              </div>
              <p className="text-[11px] text-[#b4a9c9] mt-1">
                Unlock Shop &amp; Powers ONLY for your admin session so you can QA before public launch.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleAdminPreviewMode}
              className={`w-full py-2 text-xs font-mono-hud font-bold uppercase border cursor-pointer ${
                adminPreviewMode
                  ? 'bg-[#2c194a] border-[#c084fc] text-[#f3e8ff]'
                  : 'bg-[#131622] border-[#3d465c] text-[#9ba5b8]'
              }`}
            >
              {adminPreviewMode ? 'QA MODE: ACTIVE' : 'ENABLE QA TEST MODE'}
            </button>
          </div>
        </div>

        {/* QA Test Wallet & Announcement */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#111520] border border-[#2a3346] p-4 space-y-3">
            <div className="text-xs font-mono-hud uppercase tracking-wider text-[#d4a559]">
              Pre-Launch QA Currency Testing (Admin Wallet Only)
            </div>
            <p className="text-[11px] text-[#949db0]">
              Grant test Coins or Gems to your admin profile to verify purchases and Firestore saving before launch.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setSaving(true);
                  void onGrantTestCurrency(500, 0)
                    .then(() => setStatusMsg('Granted +500 QA Coins to admin profile.'))
                    .finally(() => setSaving(false));
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#231b0e] hover:bg-[#322613] border border-[#7c5d27] text-xs font-mono-hud font-bold text-[#f5d08a] cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" /> +500 Coins
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setSaving(true);
                  void onGrantTestCurrency(0, 50)
                    .then(() => setStatusMsg('Granted +50 QA Gems to admin profile.'))
                    .finally(() => setSaving(false));
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#201433] hover:bg-[#2d1c48] border border-[#6e42ab] text-xs font-mono-hud font-bold text-[#e9d5ff] cursor-pointer"
              >
                <Gem className="w-3.5 h-3.5" /> +50 Gems
              </button>
            </div>
          </div>

          <div className="bg-[#111520] border border-[#2a3346] p-4 space-y-2.5">
            <label
              htmlFor="admin-announcement"
              className="block text-xs font-mono-hud uppercase tracking-wider text-[#d4a559]"
            >
              Release Banner Notice
            </label>
            <input
              id="admin-announcement"
              type="text"
              maxLength={160}
              value={announcementDraft}
              onChange={(e) => setAnnouncementDraft(e.target.value)}
              className="w-full bg-[#090c12] border border-[#364054] px-3 py-2 text-xs text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void commitFlags(
                  { ...releaseFlags, announcement: announcementDraft.trim() },
                  'Updated release announcement notice.'
                )
              }
              className="px-4 py-1.5 bg-[#1b2333] hover:bg-[#263248] border border-[#44526e] text-xs font-mono-hud uppercase text-[#f2ede4] cursor-pointer"
            >
              Save Notice
            </button>
          </div>
        </div>

        {/* Catalog Item Governance */}
        <div className="bg-[#111520] border border-[#2a3346] p-4">
          <div className="text-xs font-mono-hud uppercase tracking-wider text-[#d4a559] mb-3">
            Approved Catalog Items ({SHOP_ITEMS.length - releaseFlags.disabledItemIds.length}/{SHOP_ITEMS.length} Enabled)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
            {SHOP_ITEMS.map((item) => {
              const disabled = releaseFlags.disabledItemIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleItem(item.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 border text-left text-[11px] cursor-pointer ${
                    disabled
                      ? 'bg-[#221214] border-[#782628] text-[#fca5a5]'
                      : 'bg-[#0b0e16] border-[#252e40] hover:border-[#42506d] text-[#dce2ee]'
                  }`}
                >
                  <span className="truncate">
                    <span className="text-[9px] font-mono-hud uppercase text-[#8f99ad] block">
                      {item.category.replace('_', ' ')}
                    </span>
                    {item.name}
                  </span>
                  <span className="font-mono-hud text-[9px] uppercase shrink-0">
                    {disabled ? 'OFF' : 'ON'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
