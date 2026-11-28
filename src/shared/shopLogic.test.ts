import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPlayerState,
  createRoomState,
  handleActivatePower,
  handleTriggerEmote,
  stepRoomSimulation,
} from './gameRules';
import {
  calculateMatchRewards,
  computeLevelFromXp,
  DEFAULT_OWNED_ITEMS,
  DEFAULT_RELEASE_FLAGS,
  evaluateNewAchievements,
  isCharacterUnlocked,
  SHOP_ITEMS,
  validatePurchase,
} from './shopCatalog';

test('default release flags keep Shop disabled before launch while balanced Character Powers are active', () => {
  assert.equal(DEFAULT_RELEASE_FLAGS.shopEnabled, false);
  assert.equal(DEFAULT_RELEASE_FLAGS.characterPowersEnabled, true);
  assert.equal(DEFAULT_RELEASE_FLAGS.publicLaunched, false);
});

test('validatePurchase enforces sufficient coins/gems, prevents duplicates, and blocks disabled items', () => {
  // Sufficient coins purchase succeeds (unlocking specialist char_julian, price 450)
  const okCoins = validatePurchase({
    itemId: 'char_julian',
    coins: 500,
    gems: 0,
    ownedItemIds: [...DEFAULT_OWNED_ITEMS],
  });
  assert.equal(okCoins.ok, true);
  if (okCoins.ok) {
    assert.equal(okCoins.nextCoins, 50);
    assert.ok(okCoins.nextOwned.includes('char_julian'));
  }

  // Insufficient coins rejected cleanly
  const failCoins = validatePurchase({
    itemId: 'char_julian',
    coins: 120,
    gems: 100,
    ownedItemIds: [...DEFAULT_OWNED_ITEMS],
  });
  assert.equal(failCoins.ok, false);

  // Insufficient gems rejected cleanly
  const failGems = validatePurchase({
    itemId: 'char_sora',
    coins: 9999,
    gems: 10,
    ownedItemIds: [...DEFAULT_OWNED_ITEMS],
  });
  assert.equal(failGems.ok, false);

  // Duplicate purchase rejected
  const dup = validatePurchase({
    itemId: 'char_julian',
    coins: 999,
    gems: 99,
    ownedItemIds: [...DEFAULT_OWNED_ITEMS, 'char_julian'],
  });
  assert.equal(dup.ok, false);

  // Admin-disabled item rejected
  const disabled = validatePurchase({
    itemId: 'skin_hazmat',
    coins: 999,
    gems: 99,
    ownedItemIds: [...DEFAULT_OWNED_ITEMS],
    disabledItemIds: ['skin_hazmat'],
  });
  assert.equal(disabled.ok, false);
});

test('shop catalog includes all 5 required categories and all 6 core classes unlocked by default', () => {
  const categories = new Set(SHOP_ITEMS.map((i) => i.category));
  assert.ok(categories.has('characters'));
  assert.ok(categories.has('skins'));
  assert.ok(categories.has('flashlights'));
  assert.ok(categories.has('emotes'));
  assert.ok(categories.has('power_cosmetics'));

  assert.equal(isCharacterUnlocked('viktor', DEFAULT_OWNED_ITEMS), true);
  assert.equal(isCharacterUnlocked('elena', DEFAULT_OWNED_ITEMS), true);
  assert.equal(isCharacterUnlocked('marcus', DEFAULT_OWNED_ITEMS), true);
  assert.equal(isCharacterUnlocked('nadia', DEFAULT_OWNED_ITEMS), true);
  assert.equal(isCharacterUnlocked('kenji', DEFAULT_OWNED_ITEMS), true);
  assert.equal(isCharacterUnlocked('maya', DEFAULT_OWNED_ITEMS), true);
  // Specialists remain unlockable in the Shop
  assert.equal(isCharacterUnlocked('julian', DEFAULT_OWNED_ITEMS), false);
  assert.equal(isCharacterUnlocked('sora', DEFAULT_OWNED_ITEMS), false);
});

test('match rewards, XP leveling, and achievements compute deterministically', () => {
  const win = calculateMatchRewards({
    outcome: 'escaped',
    keysCollected: 5,
    generatorsActivated: 3,
    levelId: 6,
  });
  assert.ok(win.coinsEarned > 200);
  assert.ok(win.xpEarned > 200);

  const loss = calculateMatchRewards({
    outcome: 'caught',
    keysCollected: 2,
    generatorsActivated: 1,
    levelId: 1,
  });
  assert.ok(loss.coinsEarned > 0 && loss.coinsEarned < win.coinsEarned);

  const lvl1 = computeLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  const lvlUp = computeLevelFromXp(500);
  assert.ok(lvlUp.level >= 3);

  const ach = evaluateNewAchievements({
    gamesPlayed: 1,
    escapes: 1,
    keysFound: 10,
    generatorsFixed: 6,
    highestLevel: 10,
    existingAchievements: [],
  });
  assert.ok(ach.unlockedIds.includes('first_escape'));
  assert.ok(ach.unlockedIds.includes('key_hunter'));
  assert.ok(ach.unlockedIds.includes('grid_engineer'));
  assert.ok(ach.unlockedIds.includes('stage_climber'));
  assert.ok(ach.bonusGems >= 60);
  assert.ok(ach.bonusCoins >= 400);
});

test('Medic power heals self and nearby injured teammate within 7.5m, Scout activates Recon Pulse', () => {
  const medic = createPlayerState('host1', null, 'Dr. Marcus', 0, 1, true, 'marcus');
  const room = createRoomState('TEST01', medic, 1, 8);
  room.phase = 'playing';
  medic.health = 70;

  // Add nearby injured ally (3m away) and far injured ally (25m away)
  const nearAlly = createPlayerState('p2', null, 'Elena', 1, 1, false, 'elena');
  nearAlly.x = medic.x + 3.0;
  nearAlly.z = medic.z;
  nearAlly.health = 50;

  const farAlly = createPlayerState('p3', null, 'Viktor', 2, 1, false, 'viktor');
  farAlly.x = medic.x + 25.0;
  farAlly.z = medic.z;
  farAlly.health = 50;

  room.players.push(nearAlly, farAlly);

  const medicEvents = handleActivatePower(room, medic.id, 10_000);
  assert.ok(medicEvents.some((e) => e.type === 'power_activated'));
  assert.equal(medic.health, 96); // 70 + 26 HP
  assert.equal(nearAlly.health, 74); // 50 + 24 HP
  assert.equal(farAlly.health, 50); // Too far away

  // Scout Recon Pulse
  const scout = createPlayerState('p4', null, 'Maya', 3, 1, false, 'maya');
  scout.stamina = 40;
  room.players.push(scout);
  const scoutEvents = handleActivatePower(room, scout.id, 10_100);
  assert.ok(scoutEvents.some((e) => e.type === 'power_activated'));
  assert.equal(scout.powerActiveTimer, 7.0);
  assert.equal(scout.stamina, 65);
});

test('Emote activation sets activeEmote and ticks down cleanly in simulation', () => {
  const host = createPlayerState('host1', null, 'Elena', 0, 1, true, 'elena', {
    emoteId: 'emote_victory',
  });
  const room = createRoomState('EMOTE1', host, 1, 8);
  room.phase = 'playing';
  const emoteEvents = handleTriggerEmote(room, 'host1', 'emote_victory');
  assert.ok(emoteEvents.some((e) => e.type === 'emote_used'));
  assert.equal(room.players[0].activeEmote, 'emote_victory');
  assert.ok(room.players[0].emoteTimer > 2.5);

  // Advance simulation 4 seconds -> emote clears automatically
  for (let i = 0; i < 40; i++) {
    stepRoomSimulation(room, 0.1);
  }
  assert.equal(room.players[0].activeEmote, null);
  assert.equal(room.players[0].emoteTimer, 0);
});
