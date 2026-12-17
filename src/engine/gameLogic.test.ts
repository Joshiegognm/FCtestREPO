import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTournamentRound,
  calculateQuickSellValue,
  calculateTeamChemistry,
  calculateTeamRating,
  computeAiTacticalAction,
  computeBestSwitchTarget,
  computeDribbleTouch,
  computeGkTarget,
  computePassTarget,
  computeShotVelocity,
  createStarterUltimateTeam,
  createTournamentBracket,
  generatePackCards,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  resolveTackleContest,
  stepBallPhysics,
  stepGoalCelebrationTimer,
  type BallState,
} from './gameLogic';
import { ALL_PLAYER_CARDS, RETRO_CLUBS } from '../data/retroDatabase';

test('stepBallPhysics applies turf friction and detects home goal without clipping outOfBounds', () => {
  const ball: BallState = {
    x: HALF_LENGTH + 2.8,
    y: 0.8,
    z: HALF_GOAL_WIDTH - 0.1,
    vx: 24,
    vy: 0,
    vz: 1.5,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Messi',
  };
  const res = stepBallPhysics(ball, 0.04);
  assert.equal(res.goalScored, 'home');
  assert.equal(res.outOfBounds, null);
  assert.ok(ball.x <= HALF_LENGTH + 2.4);
});

test('stepBallPhysics bounces off ground and slows down on turf', () => {
  const ball: BallState = {
    x: 0,
    y: 0.23,
    z: 0,
    vx: 20,
    vy: 0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Rooney',
  };
  const res = stepBallPhysics(ball, 0.05);
  assert.equal(res.goalScored, null);
  assert.ok(ball.vx < 20, 'ball should decelerate on turf');
  assert.ok(ball.x > 0, 'ball should advance along +X');
});

test('computeDribbleTouch pushes ball via velocity rather than teleporting and respects sprint lead', () => {
  const slowTouch = computeDribbleTouch({
    playerX: 0,
    playerZ: 0,
    playerVx: 4,
    playerVz: 0,
    facing: 0,
    ballX: 0.2,
    ballZ: 0,
    ballVx: 1,
    ballVz: 0,
    driStat: 92,
    isSprinting: false,
    lateralOffset: 0,
    dt: 0.02,
  });
  const sprintTouch = computeDribbleTouch({
    playerX: 0,
    playerZ: 0,
    playerVx: 9.5,
    playerVz: 0,
    facing: 0,
    ballX: 0.2,
    ballZ: 0,
    ballVx: 1,
    ballVz: 0,
    driStat: 92,
    isSprinting: true,
    lateralOffset: 0,
    dt: 0.02,
  });
  assert.ok(slowTouch.vx > 1, 'Dribble touch accelerates ball forward');
  assert.ok(sprintTouch.vx > slowTouch.vx, 'Sprint dribble gives a longer knock-on touch');
});

test('resolveTackleContest protects against behind-back steals and knocks ball loose on clean frontal tackle', () => {
  // Defender lunging from behind carrier facing +X -> within reach, but shielded!
  const behindRes = resolveTackleContest(
    { x: 10, z: 0, facing: 0, dri: 88, phy: 80, isShielding: false },
    { x: 9.2, z: 0, vx: 6, vz: 0, def: 85, phy: 84, isLunging: true },
    10.6,
    0,
    () => 0.5,
  );
  assert.equal(behindRes.outcome, 'shielded');
  assert.ok(behindRes.tacklerStumble > 0);

  // Clean frontal stand-tackle lunge right at the ball -> wins ball and knocks it free with carrier stumble!
  const frontRes = resolveTackleContest(
    { x: 10, z: 0, facing: 0, dri: 76, phy: 72, isShielding: false },
    { x: 11.4, z: 0.2, vx: -6, vz: 0, def: 88, phy: 86, isLunging: true },
    10.7,
    0,
    () => 0.5,
  );
  assert.equal(frontRes.outcome, 'won');
  assert.ok(frontRes.knockVx < -4, 'Ball should be knocked away in tackler direction');
  assert.ok(frontRes.carrierStumble > 0.3, 'Dispossessed player briefly stumbles');
});

test('computePassTarget picks teammate aligned with aim direction', () => {
  const mates = [
    { index: 0, x: -45, z: 0, vx: 0, vz: 0 },
    { index: 5, x: 0, z: 0, vx: 0, vz: 0 },
    { index: 8, x: 18, z: -14, vx: 0, vz: 0 },
    { index: 9, x: 22, z: 12, vx: 0, vz: 0 },
  ];
  // Aiming forward and left (-Z)
  const target = computePassTarget(0, 0, 1, -0.8, mates, 5);
  assert.ok(target !== null);
  assert.equal(target.targetIndex, 8);
});

test('computeBestSwitchTarget favors goal-side defender and respects directional input', () => {
  const candidates = [
    { index: 0, x: -50, z: 0 }, // GK (ignored)
    { index: 9, x: 10, z: 0 }, // Current striker (upfield of ball)
    { index: 2, x: -16, z: 2 }, // Goal-side CB between ball and own goal (-52)
    { index: 8, x: -8, z: -12 }, // Left winger
  ];
  // Defending ball at x=-10 moving toward own goal (-52), no directional input -> pick CB #2 goal-side
  const defSwitch = computeBestSwitchTarget(9, 10, 0, -10, 1, -8, 0, -HALF_LENGTH, 0, 0, candidates);
  assert.equal(defSwitch, 2);

  // Explicit directional switch toward left wing (-Z) -> pick LW #8
  const dirSwitch = computeBestSwitchTarget(9, 10, 0, -10, 1, 0, 0, -HALF_LENGTH, -0.7, -0.7, candidates);
  assert.equal(dirSwitch, 8);
});

test('computeAiTacticalAction drives toward opponent goal, evades defenders, and shoots into open corner', () => {
  // Away AI dribbling near midfield with defender directly ahead -> must dribble toward -HALF_LENGTH & evade
  const dribbleDecision = computeAiTacticalAction(
    {
      playerX: 0,
      playerZ: 0,
      attackSign: -1,
      hasBall: true,
      teamHasBall: true,
      isChaser: true,
      baseX: 0,
      baseZ: 0,
      ballX: -0.7,
      ballZ: 0,
      ballVx: -5,
      ballVz: 0,
      nearestOpponentDist: 3.5,
      nearestOpponentDx: -3.2,
      nearestOpponentDz: 0.4,
      opposingGkZ: 1.2,
      hasForwardPassOption: false,
      difficulty: 'professional',
    },
    () => 0.99,
  );
  assert.equal(dribbleDecision.action, 'dribble');
  assert.ok(dribbleDecision.moveTargetX < -4, 'AI carrier must advance toward opponent goal (-X)');
  assert.ok(dribbleDecision.moveTargetZ < -1, 'AI carrier should evade laterally away from defender');

  // Away AI inside shooting range -> shoots toward open corner away from GK
  const shootDecision = computeAiTacticalAction(
    {
      playerX: -39,
      playerZ: 2,
      attackSign: -1,
      hasBall: true,
      teamHasBall: true,
      isChaser: true,
      baseX: -20,
      baseZ: 0,
      ballX: -39.5,
      ballZ: 2,
      ballVx: -6,
      ballVz: 0,
      nearestOpponentDist: 5,
      nearestOpponentDx: -2,
      nearestOpponentDz: 2,
      opposingGkZ: 1.1,
      hasForwardPassOption: false,
      difficulty: 'world-class',
    },
    () => 0.1,
  );
  assert.equal(shootDecision.action, 'shoot');
  assert.ok(shootDecision.aimCornerZ < 0, 'Shot aims for open corner opposite GK');

  // GK steps out slightly in 1v1
  const gkPos = computeGkTarget('home', -43, 3, -5, 1);
  assert.ok(gkPos.x > -HALF_LENGTH + 2.5, 'GK narrows 1v1 angle when ball enters box');
});

test('computeShotVelocity scales with shooting stat, finesse curve, and power shot pace', () => {
  const lowShot = computeShotVelocity(30, 5, HALF_LENGTH, 1, 0, 0.8, 60, 'normal', () => 0.5);
  const finesseShot = computeShotVelocity(30, 5, HALF_LENGTH, 1, 0, 0.8, 94, 'finesse', () => 0.5);
  const powerShot = computeShotVelocity(30, 5, HALF_LENGTH, 1, 0, 0.8, 94, 'power', () => 0.5);
  assert.ok(Math.hypot(finesseShot.vx, finesseShot.vz) > Math.hypot(lowShot.vx, lowShot.vz));
  assert.ok(Math.abs(finesseShot.spinY) > Math.abs(lowShot.spinY));
  assert.ok(Math.hypot(powerShot.vx, powerShot.vz) > Math.hypot(finesseShot.vx, finesseShot.vz));
  assert.ok(powerShot.vy < finesseShot.vy);
});

test('Ultimate Team starter squad, pack opening, and chemistry work deterministically', () => {
  const ut = createStarterUltimateTeam(() => 0.5);
  assert.equal(ut.activeSquad.length, 11);
  assert.ok(ut.coins >= 10000);
  assert.ok(ut.transferMarket.length >= 20);

  const cards = generatePackCards('legend', () => 0.2);
  assert.equal(cards.length, 5);
  assert.ok(cards[0].ovr >= 88, 'Legend pack guarantees 88+ walkout');

  const squadCards = RETRO_CLUBS[0].players;
  const ovr = calculateTeamRating(squadCards);
  const chem = calculateTeamChemistry(squadCards, RETRO_CLUBS[0].formation);
  assert.ok(ovr >= 80);
  assert.ok(chem >= 70 && chem <= 100);
  assert.ok(calculateQuickSellValue(ALL_PLAYER_CARDS[0]) > 0);
});

test('Tournament bracket creates 4 quarterfinals and advances to semifinals', () => {
  const userClub = RETRO_CLUBS[0];
  const t = createTournamentBracket('Champions Retro Cup', userClub.id, () => 0.5);
  assert.equal(t.matches.length, 4);
  const userMatch = t.matches.find(
    (m) => m.homeClubId === userClub.id || m.awayClubId === userClub.id,
  );
  assert.ok(userMatch);

  const isHome = userMatch.homeClubId === userClub.id;
  const next = advanceTournamentRound(
    t,
    userMatch.id,
    isHome ? 3 : 1,
    isHome ? 1 : 3,
    () => 0.5,
  );
  assert.equal(next.currentRound, 1);
  assert.equal(next.eliminated, false);
  const sfMatches = next.matches.filter((m) => m.round === 1);
  assert.equal(sfMatches.length, 2);
});

test('stepGoalCelebrationTimer expires straight to kickoff without running net goal detection', () => {
  const mid = stepGoalCelebrationTimer(1.2, 0.35, 0.05);
  assert.equal(mid.shouldResetToKickoff, false);
  assert.equal(mid.shouldRunMatchBallPhysics, false);
  assert.ok(mid.nextTimer > 1.1 && mid.nextTimer < 1.2);

  // Final frame where timer crosses <= 0 must signal reset and skip match ball physics
  const end = stepGoalCelebrationTimer(0.02, 2.33, 0.04);
  assert.equal(end.nextTimer, 0);
  assert.equal(end.shouldResetToKickoff, true);
  assert.equal(end.shouldRunMatchBallPhysics, false);

  // Fallback cap also triggers reset if elapsed exceeds limit
  const fallback = stepGoalCelebrationTimer(0.5, 2.78, 0.03, 2.8);
  assert.equal(fallback.nextTimer, 0);
  assert.equal(fallback.shouldResetToKickoff, true);
});
