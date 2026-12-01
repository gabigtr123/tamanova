import { describe, expect, it } from 'vitest';
import { NEIGHBOR_FRIENDS } from '../src/engine/playdate';
import {
  addDailyGoalAction,
  advanceSimulation,
  answerStoryChoice,
  canClaimDailyGift,
  claimDailyGift,
  cleanCompanion,
  craftAndFeedRecipe,
  createInitialState,
  derivePersonalityTraits,
  feedCompanion,
  getEvolutionProgress,
  getMood,
  getThoughtPrompt,
  healCompanion,
  launchExpedition,
  logUserMoodAction,
  petCompanion,
  recordBallPlay,
  recordFocusCompletion,
  recordMiniGameResult,
  recordPlaydateVisit,
  redeemSecretCode,
  sanitizeName,
  selectOrBuyAccessory,
  selectOrBuyRoom,
  startNewEggPreservingCodex,
  tapEgg,
  toggleDailyGoalAction,
  toggleOrBuyProp,
  toggleSleep,
} from '../src/engine/simulation';

describe('TamaNova Simulation Engine', () => {
  it('initializes a valid Solar Egg state and sanitizes names', () => {
    const t0 = 1_700_000_000_000;
    const state = createInitialState('   Mochi   Fox   ExtraLongName  ', t0);
    expect(state.stage).toBe('egg');
    expect(state.species).toBe('egg');
    expect(state.name).toBe('Mochi Fox Extr');
    expect(sanitizeName('   ')).toBe('Nova');
    expect(getThoughtPrompt(state)).toBe('Tap to warm me');
  });

  it('hatches the Solar Egg after warm taps and grants first_hatch achievement', () => {
    let state = createInitialState('Kibo', 1000);
    let lastFeedback = tapEgg(state, 1500).feedback;
    for (let i = 0; i < 5; i += 1) {
      const res = tapEgg(state, 2000 + i * 500);
      state = res.state;
      lastFeedback = res.feedback;
    }

    expect(state.stage).toBe('baby');
    expect(state.species).toBe('sproutling');
    expect(state.achievements).toContain('first_hatch');
    expect(lastFeedback.animation).toBe('hatch');
  });

  it('feeds, cleans, sleeps, and heals companion properly', () => {
    const t0 = 10_000;
    let state = createInitialState('Kibo', t0);
    // Hatch via offline passive warmth (30s)
    state = advanceSimulation(state, t0 + 30_000).state;
    expect(state.stage).toBe('baby');

    state.vitals.hunger = 40;
    state.vitals.hygiene = 40;
    state.vitals.health = 50;
    state.isSick = true;
    state.messes = [{ id: 'm1', xRatio: 0.3, createdAt: t0 + 31_000 }];

    const fed = feedCompanion(state, 'berry', t0 + 32_000);
    expect(fed.feedback.ok).toBe(true);
    expect(fed.state.vitals.hunger).toBe(60);
    expect(fed.state.achievements).toContain('first_feed');

    const cleaned = cleanCompanion(fed.state, t0 + 33_000);
    expect(cleaned.feedback.ok).toBe(true);
    expect(cleaned.state.messes).toHaveLength(0);
    expect(cleaned.state.vitals.hygiene).toBeGreaterThan(70);

    const healed = healCompanion(cleaned.state, t0 + 34_000);
    expect(healed.feedback.ok).toBe(true);
    expect(healed.state.isSick).toBe(false);
    expect(healed.state.vitals.health).toBeGreaterThan(90);

    const asleep = toggleSleep(healed.state, t0 + 35_000);
    expect(asleep.state.isSleeping).toBe(true);
    expect(getMood(asleep.state)).toBe('sleeping');

    // Cannot feed while sleeping
    const blockedFeed = feedCompanion(asleep.state, 'berry', t0 + 36_000);
    expect(blockedFeed.feedback.ok).toBe(false);
  });

  it('simulates multi-hour offline catch-up gracefully and restores energy when sleeping', () => {
    const t0 = 100_000;
    let state = createInitialState('Nova', t0);
    state = advanceSimulation(state, t0 + 35_000).state;
    state.vitals.energy = 25;
    state = toggleSleep(state, t0 + 36_000).state;

    // Advance 2 hours while asleep
    const res = advanceSimulation(state, t0 + 36_000 + 2 * 60 * 60 * 1000);
    expect(res.awaySummary).toBeDefined();
    expect(res.state.vitals.energy).toBeGreaterThan(90);
    expect(res.state.isSleeping).toBe(false); // Wakes up automatically when fully rested
  });

  it('evolves from Baby -> Teen -> Adult based on play care style', () => {
    const t0 = 50_000;
    let state = createInitialState('Volt', t0);
    state = advanceSimulation(state, t0 + 35_000).state;

    // Play mini-games to earn XP and build playScore
    for (let i = 0; i < 3; i += 1) {
      const res = recordMiniGameResult(state, 'starCatch', 14, t0 + 40_000 + i * 5000);
      state = res.state;
    }
    expect(state.stage).toBe('teen');
    expect(state.species).toBe('spark');
    expect(state.achievements).toContain('teen_evolution');
    expect(state.achievements).toContain('star_catcher');

    for (let i = 0; i < 4; i += 1) {
      const res = recordMiniGameResult(state, 'memoryPulse', 6, t0 + 80_000 + i * 5000);
      state = res.state;
    }
    expect(state.stage).toBe('adult');
    expect(state.species).toBe('volt');
    expect(state.achievements).toContain('adult_evolution');
    expect(state.achievements).toContain('rhythm_master');
    expect(getEvolutionProgress(state).percent).toBe(100);
  });

  it('unlocks and equips rooms and accessories when affordable', () => {
    const state = createInitialState('Lumi', 1000);
    state.coins = 200;

    const roomBuy = selectOrBuyRoom(state, 'sakura', 2000);
    expect(roomBuy.feedback.ok).toBe(true);
    expect(roomBuy.state.activeRoom).toBe('sakura');
    expect(roomBuy.state.unlockedRooms).toContain('sakura');
    expect(roomBuy.state.achievements).toContain('interior_designer');

    const accBuy = selectOrBuyAccessory(roomBuy.state, 'crown', 3000);
    expect(accBuy.feedback.ok).toBe(true);
    expect(accBuy.state.activeAccessory).toBe('crown');
    expect(accBuy.state.achievements).toContain('fashion_icon');

    // Insufficient coins rejected
    accBuy.state.coins = 5;
    const failedBuy = selectOrBuyRoom(accBuy.state, 'terrarium', 4000);
    expect(failedBuy.feedback.ok).toBe(false);
  });

  it('tracks petting count and awards Warm Bond achievement at 10 pets', () => {
    let state = createInitialState('Mochi', 1000);
    state = advanceSimulation(state, 40_000).state;
    for (let i = 0; i < 10; i += 1) {
      state = petCompanion(state, 41_000 + i * 1000).state;
    }
    expect(state.totalPets).toBe(10);
    expect(state.achievements).toContain('gentle_touch');
  });

  it('triggers sickness under prolonged neglect and supports balanced Solis & Moss evolution', () => {
    const t0 = 10_000;
    let neglected = createInitialState('Poko', t0);
    neglected = advanceSimulation(neglected, t0 + 35_000).state;
    neglected.vitals.hunger = 10;
    neglected.vitals.hygiene = 10;
    neglected.vitals.health = 58;

    const afterNeglect = advanceSimulation(neglected, t0 + 35_000 + 30 * 60_000).state;
    expect(afterNeglect.isSick).toBe(true);
    expect(getMood(afterNeglect)).toBe('sick');
    expect(getThoughtPrompt(afterNeglect)).toBe('Feeling dizzy...');

    // Clean-focused Moss adult evolution
    let mossCandidate = createInitialState('Fern', t0);
    mossCandidate = advanceSimulation(mossCandidate, t0 + 35_000).state;
    mossCandidate.stage = 'teen';
    mossCandidate.species = 'cloud';
    mossCandidate.xp = 135;
    mossCandidate.careStyle = { playScore: 5, restScore: 5, cleanScore: 60, treatScore: 5 };
    const mossRes = cleanCompanion(mossCandidate, t0 + 40_000);
    expect(mossRes.state.stage).toBe('adult');
    expect(mossRes.state.species).toBe('moss');

    // Balanced Solis adult evolution
    let solisCandidate = createInitialState('Sol', t0);
    solisCandidate = advanceSimulation(solisCandidate, t0 + 35_000).state;
    solisCandidate.stage = 'teen';
    solisCandidate.species = 'spark';
    solisCandidate.xp = 135;
    solisCandidate.vitals.health = 95;
    solisCandidate.careStyle = { playScore: 30, restScore: 15, cleanScore: 30, treatScore: 15 };
    const solisRes = feedCompanion(solisCandidate, 'berry', t0 + 42_000);
    expect(solisRes.state.stage).toBe('adult');
    expect(solisRes.state.species).toBe('solis');
  });

  it('guards actions cleanly during egg stage and checks evolution progress for baby/teen', () => {
    const egg = createInitialState('Pip', 1000);
    expect(feedCompanion(egg, 'berry', 1500).feedback.ok).toBe(false);
    expect(cleanCompanion(egg, 1500).feedback.ok).toBe(false);
    expect(toggleSleep(egg, 1500).feedback.ok).toBe(false);
    expect(healCompanion(egg, 1500).feedback.ok).toBe(false);
    expect(getEvolutionProgress(egg).nextLabel).toBe('Hatch');

    const baby = advanceSimulation(egg, 40_000).state;
    expect(getEvolutionProgress(baby).nextLabel).toBe('Teen Evolution');
    baby.stage = 'teen';
    baby.xp = 90;
    expect(getEvolutionProgress(baby).nextLabel).toBe('Nova Evolution');
  });

  it('handles daily streak gifts, focus completion rewards, ball play, and personality traits', () => {
    const day1 = new Date(2026, 5, 10, 14, 0).getTime();
    const day2 = new Date(2026, 5, 11, 14, 0).getTime();
    let state = createInitialState('Lumi', day1);
    state = advanceSimulation(state, day1 + 40_000).state;

    expect(canClaimDailyGift(state, day1 + 45_000)).toBe(true);
    const gift1 = claimDailyGift(state, day1 + 45_000);
    expect(gift1.feedback.ok).toBe(true);
    expect(gift1.state.streak.current).toBe(1);
    expect(canClaimDailyGift(gift1.state, day1 + 50_000)).toBe(false);

    // Next day increments streak
    const gift2 = claimDailyGift(gift1.state, day2);
    expect(gift2.state.streak.current).toBe(2);
    expect(gift2.state.streak.best).toBe(2);

    // Focus completion unlocks Flow State achievement and Focused trait
    const focused = recordFocusCompletion(gift2.state, 25, day2 + 10_000);
    expect(focused.state.focus.totalSessions).toBe(1);
    expect(focused.state.achievements).toContain('deep_focus');
    expect(derivePersonalityTraits(focused.state)).toContain('Focused');

    // Ball play rewards coins and happiness
    const ball = recordBallPlay(focused.state, day2 + 20_000);
    expect(ball.feedback.ok).toBe(true);
    expect(ball.state.coins).toBe(focused.state.coins + 2);
  });

  it('completes timed Nova Expeditions offline and resolves interactive story choices', () => {
    const t0 = 500_000;
    let state = createInitialState('Mochi', t0);
    state = advanceSimulation(state, t0 + 35_000).state;

    const launched = launchExpedition(state, 'cedar_woods', 30, t0 + 36_000);
    expect(launched.feedback.ok).toBe(true);
    expect(launched.state.expedition).not.toBeNull();

    // Advance 45 seconds so expedition finishes offline
    const returned = advanceSimulation(launched.state, t0 + 81_000);
    expect(returned.expeditionReturned).toBe(true);
    expect(returned.state.expedition).toBeNull();
    expect(returned.state.pendingStory).not.toBeNull();

    const resolved = answerStoryChoice(returned.state, 0, t0 + 82_000);
    expect(resolved.feedback.ok).toBe(true);
    expect(resolved.state.pendingStory).toBeNull();
    expect(resolved.state.codex.totalExpeditions).toBe(1);
    expect(resolved.state.codex.discoveredSouvenirs).toHaveLength(1);
    expect(resolved.state.ingredients.truffle).toBe(1);
    expect(resolved.state.achievements).toContain('first_expedition');
  });

  it('crafts DIY gourmet recipes, places up to 2 interactive props, and redeems secret codes', () => {
    const t0 = 900_000;
    let state = createInitialState('Chef', t0);
    state = advanceSimulation(state, t0 + 35_000).state;

    // Initial state starts with 1 starberry + 1 matchaleaf -> parfait craftable
    const crafted = craftAndFeedRecipe(state, 'parfait', t0 + 36_000);
    expect(crafted.feedback.ok).toBe(true);
    expect(crafted.state.ingredients.starberry).toBe(0);
    expect(crafted.state.ingredients.matchaleaf).toBe(0);
    expect(crafted.state.codex.totalCrafts).toBe(1);
    expect(crafted.state.achievements).toContain('master_chef');

    // Second craft without ingredients fails cleanly
    const failedCraft = craftAndFeedRecipe(crafted.state, 'parfait', t0 + 37_000);
    expect(failedCraft.feedback.ok).toBe(false);

    // Redeem secret code once, reject duplicate & invalid
    const redeemed = redeemSecretCode(crafted.state, 'nova2026', t0 + 38_000);
    expect(redeemed.feedback.ok).toBe(true);
    expect(redeemed.state.coins).toBe(crafted.state.coins + 50);
    expect(redeemed.state.ingredients.starberry).toBe(1);
    expect(redeemed.state.codex.redeemedCodes).toContain('NOVA2026');
    expect(redeemSecretCode(redeemed.state, 'NOVA2026', t0 + 39_000).feedback.ok).toBe(false);
    expect(redeemSecretCode(redeemed.state, 'BADCODE', t0 + 39_000).feedback.ok).toBe(false);

    // Buy & place 3 props -> enforces 2 active props max and toggles storage
    redeemed.state.coins = 200;
    const p1 = toggleOrBuyProp(redeemed.state, 'turntable', t0 + 40_000);
    const p2 = toggleOrBuyProp(p1.state, 'teaset', t0 + 41_000);
    const p3 = toggleOrBuyProp(p2.state, 'lantern', t0 + 42_000);
    expect(p3.state.unlockedProps).toEqual(['turntable', 'teaset', 'lantern']);
    expect(p3.state.activeProps).toEqual(['teaset', 'lantern']);

    const stored = toggleOrBuyProp(p3.state, 'teaset', t0 + 43_000);
    expect(stored.state.activeProps).toEqual(['lantern']);
  });

  it('tracks daily goals, mood check-ins, playdates, and preserves Codex on New Egg reset', () => {
    const t0 = new Date(2026, 6, 15, 10, 0).getTime();
    let state = createInitialState('Kiki', t0);
    state = advanceSimulation(state, t0 + 35_000).state;

    // Daily goal completion & custom goal
    const firstGoalId = state.dailyGoals[0]!.id;
    const toggled = toggleDailyGoalAction(state, firstGoalId, t0 + 36_000);
    expect(toggled.feedback.ok).toBe(true);
    expect(toggled.state.dailyGoals[0]?.completed).toBe(true);
    expect(toggled.state.coins).toBe(state.coins + 8);

    const withGoal = addDailyGoalAction(toggled.state, 'Walk outside', t0 + 37_000);
    expect(withGoal.dailyGoals).toHaveLength(4);

    // Mood check-in awards coins once per day
    const mood1 = logUserMoodAction(withGoal, 'calm', t0 + 38_000);
    expect(mood1.state.moodHistory).toHaveLength(1);
    expect(mood1.state.coins).toBe(withGoal.coins + 6);
    const mood2 = logUserMoodAction(mood1.state, 'radiant', t0 + 39_000);
    expect(mood2.state.coins).toBe(mood1.state.coins);

    // Playdate unlocks Warm Welcome achievement
    const playdate = recordPlaydateVisit(mood2.state, NEIGHBOR_FRIENDS[0]!, t0 + 40_000);
    expect(playdate.state.codex.totalPlaydates).toBe(1);
    expect(playdate.state.achievements).toContain('social_butterfly');

    // New Egg preserves Codex, coins, unlocks, and archives Kiki in Hall of Memories
    const nextGen = startNewEggPreservingCodex(playdate.state, 'Sora', t0 + 50_000);
    expect(nextGen.stage).toBe('egg');
    expect(nextGen.name).toBe('Sora');
    expect(nextGen.coins).toBe(playdate.state.coins);
    expect(nextGen.codex.discoveredSpecies).toContain('sproutling');
    expect(nextGen.codex.pastCompanions).toHaveLength(1);
    expect(nextGen.codex.pastCompanions[0]?.name).toBe('Kiki');
  });
});
