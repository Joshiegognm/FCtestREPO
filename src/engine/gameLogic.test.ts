import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTournamentRound,
  applyBotOverdriveClub,
  calculateQuickSellValue,
  calculateTeamChemistry,
  calculateTeamRating,
  computeAcceleratedVelocity,
  computeAdaptiveRenderScale,
  computePlayerGait,
  shouldUseHighDetailPlayer,
  computeAiTacticalAction,
  computeBestSwitchTarget,
  computeBrakingLimitedSpeed,
  computeDribbleTouch,
  computeGkTarget,
  computePassTarget,
  computePassAimPoint,
  computePassVelocity,
  computePressureInterceptTarget,
  computeMouseMoveIntent,
  chooseStrikeFoot,
  computeShotVelocity,
  getMatchLoopPolicy,
  computeSmoothCameraTarget,
  createStarterOwnedPlayer,
  createStarterUltimateTeam,
  createTournamentBracket,
  generatePackCards,
  getEffectiveCard,
  getMatchTrainingPoints,
  getWeatherProfile,
  sanitizePlayerCard,
  sanitizePlayerName,
  getPackRevealTier,
  BALL_RADIUS,
  GOAL_FRAME_RADIUS,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  MAX_OVR_RATING,
  MAX_PLAYER_LEVEL,
  MAX_STAT_RATING,
  openTpPack,
  PLAYSTYLE_LIST,
  PLAYSTYLE_UNLOCK_LEVEL,
  WEATHER_OPTIONS,
  resolveGkSaveContest,
  resolveTackleContest,
  stepBallPhysics,
  stepGoalCelebrationTimer,
  trainOwnedPlayerLevel,
  trainOwnedPlayerPlayStyle,
  type BallState,
} from './gameLogic';
import { ALL_PLAYER_CARDS, ICONICS_EVENT_CARDS, RETRO_CLUBS, RETRO_EVENT_CARDS, TROPICAL_SPLASH_EVENT_CARDS } from '../data/retroDatabase';
import { BALLON_DOR_MASTERCLASS_CARDS } from '../data/ballonDorMasterclass';
import { findTeamKit, getClubKit, getTeamKit } from '../data/teamKits';
import { WALKOUT_THEMES, WALKOUT_THEME_ORDER, resolveWalkoutTheme, resolveWalkoutThemeId } from '../playcanvas/walkoutThemes.js';

test('stepBallPhysics applies turf friction and detects home goal without clipping outOfBounds', () => {
  const ball: BallState = {
    x: HALF_LENGTH + 2.8,
    y: 0.8,
    z: HALF_GOAL_WIDTH - 0.42,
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
    y: BALL_RADIUS,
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

test('regulation goal and ball dimensions use full-ball frame clearance', () => {
  assert.equal(GOAL_WIDTH, 7.32);
  assert.equal(GOAL_HEIGHT, 2.44);
  assert.equal(GOAL_FRAME_RADIUS, 0.06);
  assert.equal(BALL_RADIUS, 0.125);

  const outsidePostClearance: BallState = {
    x: HALF_LENGTH + 0.2,
    y: 0.65,
    z: HALF_GOAL_WIDTH - 0.04,
    vx: 4,
    vy: 0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Test',
  };
  assert.equal(stepBallPhysics(outsidePostClearance, 0.01).goalScored, null);

  const postStrike: BallState = {
    x: HALF_LENGTH - 0.6,
    y: 1.0,
    z: HALF_GOAL_WIDTH - 0.04,
    vx: 12,
    vy: 0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Test',
  };
  const postResult = stepBallPhysics(postStrike, 0.05);
  assert.equal(postResult.goalScored, null);
  assert.equal(postResult.hitPost, true);

  const crossbarStrike: BallState = {
    x: HALF_LENGTH - 0.6,
    y: GOAL_HEIGHT + GOAL_FRAME_RADIUS + 0.12,
    z: 0,
    vx: 12,
    vy: 0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Test',
  };
  const barResult = stepBallPhysics(crossbarStrike, 0.05);
  assert.equal(barResult.goalScored, null);
  assert.equal(barResult.hitPost, true);
});

test('ball flight uses earth gravity and a restrained Magnus curve', () => {
  const straight: BallState = {
    x: 0, y: 2, z: 0, vx: 15, vy: 0, vz: 0, spinY: 0,
    lastTouchTeam: 'home', lastTouchPlayerName: 'Straight',
  };
  const leftCurve: BallState = {
    x: 0, y: 2, z: 0, vx: 15, vy: 0, vz: 0, spinY: 10,
    lastTouchTeam: 'home', lastTouchPlayerName: 'Curve',
  };
  const rollingCurve: BallState = {
    x: 0, y: BALL_RADIUS, z: 0, vx: 12, vy: 0, vz: 0, spinY: 10,
    lastTouchTeam: 'home', lastTouchPlayerName: 'Rolling curve',
  };
  stepBallPhysics(straight, 0.1);
  stepBallPhysics(leftCurve, 0.1);
  stepBallPhysics(rollingCurve, 0.1);
  assert.ok(straight.vy < -0.85 && straight.vy > -1.1, 'Gravity should be close to 9.81 m/s²');
  assert.ok(Math.abs(straight.vz) < 0.001, 'A spin-free ball should not swerve');
  assert.ok(leftCurve.vz > 0 && leftCurve.vz < 0.2, 'A normal amount of side spin should create a modest airborne bend');
  assert.ok(rollingCurve.vz > 0 && rollingCurve.vz < 0.06, 'Grounded side spin should make a much subtler curve');
});

test('rain, snow and sunny presets have distinct stadium atmospheres and surface properties', () => {
  const sunny = getWeatherProfile('sunny');
  const rain = getWeatherProfile('rain');
  const snow = getWeatherProfile('snow');

  assert.notEqual(rain.skyHex, snow.skyHex);
  assert.notEqual(rain.fogHex, snow.fogHex);
  assert.notEqual(rain.pitchTintHex, snow.pitchTintHex);
  assert.notEqual(rain.pitchRoughness, snow.pitchRoughness);
  assert.ok(rain.fogDensity > sunny.fogDensity);
  assert.ok(snow.fogDensity > sunny.fogDensity);
  assert.equal(rain.particleMode, 'rain');
  assert.equal(snow.particleMode, 'snow');
  assert.equal(sunny.particleMode, 'none');
});

test('paused match loop keeps the stadium rendered without simulating', () => {
  assert.deepEqual(getMatchLoopPolicy('playing'), { simulation: true, render: true });
  assert.deepEqual(getMatchLoopPolicy('walkout'), { simulation: true, render: true });
  assert.deepEqual(getMatchLoopPolicy('paused'), { simulation: false, render: true });
  assert.deepEqual(getMatchLoopPolicy('gameover'), { simulation: false, render: false });
  assert.deepEqual(getMatchLoopPolicy('title'), { simulation: false, render: false });
});

test('Blitz Curler is a separate PlayStyle and requires 50% finesse charge within 35 metres', () => {
  const style = [{ id: 'blitz_curler' as const, tier: 'silver' as const }];
  const finesseOnly = [{ id: 'finesse' as const, tier: 'gold_plus' as const }];
  const blitz = computeShotVelocity(30, 8, HALF_LENGTH, 1, -0.3, 0.5, 92, 'finesse', () => 0.5, style, 'right');
  const centerAimedBlitz = computeShotVelocity(30, 0, HALF_LENGTH, 1, 0, 0.65, 95, 'finesse', () => 0.5, style, 'right');
  const regularFinesse = computeShotVelocity(30, 8, HALF_LENGTH, 1, -0.3, 0.9, 92, 'finesse', () => 0.5, finesseOnly, 'right');
  const underpowered = computeShotVelocity(30, 8, HALF_LENGTH, 1, -0.3, 0.49, 92, 'finesse', () => 0.5, style, 'right');
  const tooFar = computeShotVelocity(0, 8, HALF_LENGTH, 1, -0.3, 0.9, 92, 'finesse', () => 0.5, style, 'right');
  assert.equal(blitz.blitzCurler, true);
  assert.equal(centerAimedBlitz.blitzCurler, true, 'an accurately aimed central target must still activate Blitz Curler');
  assert.ok(Math.abs(blitz.spinY) > 75, 'signature side-spin should be far stronger than a standard finesse shot');
  assert.ok(blitz.topSpin > 60, 'signature shot should include forward topspin');
  assert.equal(regularFinesse.blitzCurler, false, 'Finesse alone must not unlock Blitz Curler');
  assert.equal(regularFinesse.topSpin, 0, 'standard finesse does not receive signature topspin');
  assert.equal(underpowered.blitzCurler, false);
  assert.equal(tooFar.blitzCurler, false);
});

test('Blitz Curler produces a clear lateral bend and a stronger downward dip', () => {
  const straight: BallState = {
    x: 0, y: 3, z: 0, vx: 20, vy: 10, vz: 0, spinY: 0, topSpin: 0,
    lastTouchTeam: 'home', lastTouchPlayerName: 'Straight',
  };
  const blitz: BallState = {
    x: 0, y: 3, z: 0, vx: 20, vy: 10, vz: 0, spinY: 90, topSpin: 80,
    lastTouchTeam: 'home', lastTouchPlayerName: 'Blitz Curler',
  };
  for (let frame = 0; frame < 60; frame += 1) {
    stepBallPhysics(straight, 1 / 60);
    stepBallPhysics(blitz, 1 / 60);
  }
  assert.ok(blitz.z > 2.5, 'side-spin should create a visible lateral bend');
  assert.ok(blitz.y < straight.y - 1, 'topspin should pull the ball down more sharply');
});

test('lofted pass rebounds visibly and keeps enough momentum to roll toward its target', () => {
  const velocity = computePassVelocity(30, 0, 0.75, 90, 'lob');
  const ball: BallState = {
    x: 0,
    y: BALL_RADIUS,
    z: 0,
    vx: velocity.vx,
    vy: velocity.vy,
    vz: velocity.vz,
    spinY: velocity.spinY,
    rollingDeceleration: velocity.rollingDeceleration,
    landingRetention: velocity.landingRetention,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Passer',
  };

  let firstBounceSeen = false;
  let firstBounceHorizontalSpeed = 0;
  let reboundApex = BALL_RADIUS;
  for (let frame = 0; frame < 600; frame += 1) {
    const previousVy = ball.vy;
    stepBallPhysics(ball, 1 / 60);
    if (!firstBounceSeen && previousVy < -1.25 && ball.vy > 0.1) {
      firstBounceSeen = true;
      firstBounceHorizontalSpeed = Math.hypot(ball.vx, ball.vz);
    }
    if (firstBounceSeen) reboundApex = Math.max(reboundApex, ball.y);
  }

  assert.equal(firstBounceSeen, true, 'A lob must rebound instead of being clamped flat to the turf');
  assert.ok(firstBounceHorizontalSpeed > 5.5, 'The first turf contact must preserve meaningful forward speed');
  assert.ok(reboundApex > BALL_RADIUS + 0.16, 'The first rebound must rise visibly above the grass');
  assert.ok(Math.abs(ball.x - 30) < 1.5, 'Flight, bounces and roll should carry the pass into the intended area');
  assert.ok(Math.abs(ball.vx) < 0.05, 'The ball should eventually settle rather than rolling forever');
});

test('pass trajectories distinguish ground, through and lofted deliveries', () => {
  const ground = computePassVelocity(30, 0, 0.75, 90, 'pass');
  const through = computePassVelocity(30, 0, 0.75, 90, 'through');
  const lob = computePassVelocity(30, 0, 0.75, 90, 'lob');
  const curledGround = computePassVelocity(30, 0, 0.75, 90, 'pass', 8);
  const curled = computePassVelocity(30, 0, 0.75, 90, 'lob', 8);
  const longLob = computePassVelocity(65, 0, 0.75, 90, 'lob');
  const longLobApex = (longLob.vy * longLob.vy) / (2 * 9.81);

  assert.ok(ground.vy < 0.1, 'Ground pass should stay on the turf');
  assert.ok(ground.vx > 8 && ground.vx < 22, 'Ground pass speed should stay within a football range');
  assert.ok(through.vx > ground.vx, 'Through balls should be driven more firmly');
  assert.equal(through.vy, 0, 'Driven through balls should stay low instead of floating past the receiver');
  assert.ok(lob.vy > 5 && lob.vy < 14, 'Lob should have a controlled ballistic arc');
  assert.ok(lob.flightTime > 1 && lob.flightTime < 2.5);
  assert.ok(longLobApex < 6.5, 'long lobs should stay below the high stadium roof line');
  assert.ok(longLob.vx <= 35, 'long lobs should remain within a controlled launch speed');
  assert.ok(curledGround.spinY > 0 && curledGround.vz < 0, 'Ground finesse pass should pre-bias for a controlled turf curve');
  assert.ok(curled.spinY > 0 && curled.vz < 0, 'Lofted curve should pre-bias against the expected Magnus bend');
});

test('ground and lofted passes decelerate into the intended receiving area', () => {
  const ground = computePassVelocity(30, 0, 0.75, 90, 'pass');
  const through = computePassVelocity(30, 0, 0.75, 90, 'through');
  const lob = computePassVelocity(30, 0, 0.75, 90, 'lob');

  const simulate = (velocity: ReturnType<typeof computePassVelocity>) => {
    const ball: BallState = {
      x: 0,
      y: BALL_RADIUS,
      z: 0,
      vx: velocity.vx,
      vy: velocity.vy,
      vz: velocity.vz,
      spinY: velocity.spinY,
      rollingDeceleration: velocity.rollingDeceleration,
      landingRetention: velocity.landingRetention,
      lastTouchTeam: 'home',
      lastTouchPlayerName: 'Passer',
    };
    for (let i = 0; i < 900; i += 1) {
      stepBallPhysics(ball, 1 / 60);
      if (Math.hypot(ball.vx, ball.vz) < 0.05 && ball.y <= BALL_RADIUS + 0.01) break;
    }
    return ball;
  };

  const groundEnd = simulate(ground);
  const throughEnd = simulate(through);
  const lobEnd = simulate(lob);
  assert.ok(Math.abs(groundEnd.x - 30) < 1.5, 'Ground pass should roll out close to its target');
  assert.ok(Math.abs(throughEnd.x - 30) < 2.0, 'Through pass should not keep travelling after the target');
  assert.ok(Math.abs(lobEnd.x - 30) < 5.5, 'Lob should lose speed on landing and settle near the target zone');
  assert.ok(through.vx > ground.vx, 'Through ball should have a clearly firmer launch');
  assert.ok(lob.landingRetention < ground.landingRetention, 'Aerial pass should lose more speed on landing');
});

test('finesse curl strength scales distinctly by PlayStyle tier', () => {
  const shot = (tier?: 'silver' | 'gold' | 'gold_plus') => computeShotVelocity(
    30, 8, HALF_LENGTH, 1, -0.15, 0.82, 92, 'finesse', () => 0.5,
    tier ? [{ id: 'finesse', tier }] : [],
    'left',
  );
  const noStyle = shot();
  const silver = shot('silver');
  const gold = shot('gold');
  const plusPlus = shot('gold_plus');
  assert.ok(Math.abs(noStyle.spinY) < Math.abs(silver.spinY), 'No PlayStyle means only a subtle bend');
  assert.ok(Math.abs(silver.spinY) < Math.abs(gold.spinY), 'Gold should bend more than Silver');
  assert.ok(Math.abs(gold.spinY) < Math.abs(plusPlus.spinY), 'PlayStyle++ should produce the strongest bend');

  const powerShot = computeShotVelocity(
    30, 8, HALF_LENGTH, 1, -0.15, 0.9, 92, 'power', () => 0.5, [], 'left',
  );
  assert.ok(powerShot.vy > 3.4, 'Power shots must have a visible airborne trajectory');
  assert.ok(powerShot.vy < 8.9, 'Power shots should not be launched into an unrealistic sky-high arc');
});

test('preferred-foot data is present on player cards and controls the strike foot', () => {
  const messi = RETRO_EVENT_CARDS.find((card) => card.name === 'Lionel Messi');
  const ronaldo = RETRO_EVENT_CARDS.find((card) => card.name === 'Cristiano Ronaldo');
  assert.equal(messi?.preferredFoot, 'left');
  assert.equal(ronaldo?.preferredFoot, 'right');
  assert.equal(chooseStrikeFoot(1, 8, 'left'), 'left');
  assert.equal(chooseStrikeFoot(1, 8, 'right'), 'right');
  assert.equal(chooseStrikeFoot(1, 8, 'both'), 'left');
  assert.equal(chooseStrikeFoot(1, -8, 'both'), 'right');
});

test('cursor through-pass destinations stay in open space and lead receivers when directly targeted', () => {
  const aimedIntoSpace = computePassAimPoint(
    0, 0, 31, 12,
    { x: 19, z: 2, vx: 4.5, vz: 0.8 },
    'through', 1, true,
  );
  assert.deepEqual(aimedIntoSpace, { x: 31, z: 12, usedReceiver: false });

  const aimedAtRunner = computePassAimPoint(
    0, 0, 20, 2,
    { x: 20, z: 2, vx: 4.5, vz: 0.8 },
    'through', 1, true,
  );
  assert.equal(aimedAtRunner.usedReceiver, true);
  assert.ok(aimedAtRunner.x > 22, 'Through ball should lead a forward-running receiver');
  assert.ok(aimedAtRunner.z > 2, 'Pass should account for the receiver moving laterally');
});

test('strike-foot selection and finesse curve reverse correctly across either attacking flank', () => {
  assert.equal(chooseStrikeFoot(1, 8), 'left');
  assert.equal(chooseStrikeFoot(1, -8), 'right');
  assert.equal(chooseStrikeFoot(-1, -8), 'left');
  assert.equal(chooseStrikeFoot(-1, 8), 'right');

  const leftFootRightFlank = computeShotVelocity(
    30, 8, HALF_LENGTH, 1, -0.2, 0.8, 90, 'finesse', () => 0.5, [], 'left',
  );
  const rightFootLeftFlank = computeShotVelocity(
    30, -8, HALF_LENGTH, 1, 0.2, 0.8, 90, 'finesse', () => 0.5, [], 'right',
  );
  const leftFootForLeftGoal = computeShotVelocity(
    -30, -8, -HALF_LENGTH, -1, 0.2, 0.8, 90, 'finesse', () => 0.5, [], 'left',
  );
  const rightFootForLeftGoal = computeShotVelocity(
    -30, 8, -HALF_LENGTH, -1, -0.2, 0.8, 90, 'finesse', () => 0.5, [], 'right',
  );
  assert.ok(leftFootRightFlank.spinY < 0, 'Left-footed strike from right flank curves inward');
  assert.ok(rightFootLeftFlank.spinY > 0, 'Right-footed strike from left flank curves inward');
  assert.ok(leftFootForLeftGoal.spinY < 0, 'Left-foot curl keeps its world-space bend when attacking the left goal');
  assert.ok(rightFootForLeftGoal.spinY > 0, 'Right-foot curl keeps the opposite world-space bend on the left-goal attack');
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

test('dribble touch carries the ball across the inside foot on hard turns and cut-ins', () => {
  const base = {
    playerX: 0,
    playerZ: 0,
    playerVx: 5.5,
    playerVz: 0,
    facing: 0,
    ballX: 0.42,
    ballZ: 0,
    ballVx: 4.5,
    ballVz: 0,
    driStat: 94,
    isSprinting: true,
    lateralOffset: 0,
    dt: 1 / 60,
  };
  const straight = computeDribbleTouch({ ...base, turnRate: 0 });
  const hardCut = computeDribbleTouch({ ...base, turnRate: 2.6 });
  assert.ok(hardCut.vz > straight.vz + 1.0, 'left cut must move the next touch onto the inside foot');
  assert.ok(hardCut.vx < straight.vx, 'hard cut must shorten the forward touch rather than knock the ball away');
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

  // A lunge can be close to the ball while the defender is still too far
  // from the carrier to make physical contact. It must not dispossess here.
  const noContactRes = resolveTackleContest(
    { x: 10, z: 0, facing: 0, dri: 60, phy: 60, isShielding: false },
    { x: 11.6, z: 0, vx: -6, vz: 0, def: 120, phy: 120, isLunging: true },
    10.7,
    0,
    () => 0.99,
  );
  assert.equal(noContactRes.outcome, 'missed');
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

test('computePassTarget follows the mouse-selected teammate when cursor intent is clear', () => {
  const mates = [
    { index: 5, x: 0, z: 0, vx: 0, vz: 0 },
    { index: 8, x: 18, z: -14, vx: 0, vz: 0 },
    { index: 9, x: 22, z: 12, vx: 0, vz: 0 },
  ];
  const target = computePassTarget(0, 0, 1, 0, mates, 5, { x: 15, z: 14 });
  assert.ok(target !== null);
  assert.equal(target.targetIndex, 9);
});

test('computePassTarget prioritizes a teammate directly under the cursor over a stronger lane angle', () => {
  const mates = [
    { index: 5, x: 0, z: 0, vx: 0, vz: 0 },
    { index: 8, x: 18, z: 8, vx: 0, vz: 0 },
    { index: 9, x: 24, z: 0, vx: 0, vz: 0 },
  ];
  const target = computePassTarget(0, 0, 1, 0, mates, 5, { x: 18.5, z: 8.2 });
  assert.ok(target !== null);
  assert.equal(target.targetIndex, 8);
});

test('computePassTarget allows a deliberate cursor-selected backward teammate pass', () => {
  const mates = [
    { index: 5, x: 0, z: 0, vx: 0, vz: 0 },
    { index: 4, x: -12, z: 0, vx: 0, vz: 0 },
    { index: 9, x: 18, z: 0, vx: 0, vz: 0 },
  ];
  const target = computePassTarget(0, 0, 1, 0, mates, 5, { x: -12.3, z: 0.2 });
  assert.ok(target !== null);
  assert.equal(target.targetIndex, 4);
});

test('computePassAimPoint recognizes a clearly intended receiver within the wider cursor-assist zone', () => {
  const destination = computePassAimPoint(
    0, 0, 18, 8,
    { x: 12, z: 8, vx: 2.5, vz: 0.2 },
    'pass', 1, true,
  );
  assert.equal(destination.usedReceiver, true);
});

test('player acceleration is bounded and braking speed respects stopping distance', () => {
  const firstStep = computeAcceleratedVelocity(0, 0, 8, 0, 4.5, 0.02);
  assert.ok(Math.hypot(firstStep.vx, firstStep.vz) <= 0.091);
  assert.ok(firstStep.vx > 0 && firstStep.vx < 0.1, 'A footballer builds speed over time');

  const turningStep = computeAcceleratedVelocity(4, 0, 0, 4, 5, 0.02);
  assert.ok(Math.hypot(turningStep.vx - 4, turningStep.vz) <= 0.101,
    'A sharp turn cannot instantly redirect the full velocity vector');

  const brakingStep = computeAcceleratedVelocity(8, 0, 0, 0, 7.2, 0.02);
  assert.ok(brakingStep.vx < 8 && brakingStep.vx > 7.85,
    'Braking reduces speed progressively without reversing it');

  const stoppingEnvelope = computeBrakingLimitedSpeed(8, 1, 6);
  assert.ok(Math.abs(stoppingEnvelope - Math.sqrt(12)) < 0.0001);
  assert.equal(computeBrakingLimitedSpeed(8, 0, 6), 0);
});

test('computeBestSwitchTarget favors goal-side defenders and applies directional input within a credible range', () => {
  const candidates = [
    { index: 0, x: -50, z: 0 }, // GK (ignored)
    { index: 9, x: 10, z: 0 }, // Current striker (upfield of ball)
    { index: 2, x: -16, z: 2 }, // Goal-side CB between ball and own goal (-52)
    { index: 8, x: -8, z: -12 }, // Left winger
  ];
  // Defending ball at x=-10 moving toward own goal (-52), no directional input -> pick CB #2 goal-side.
  const defSwitch = computeBestSwitchTarget(9, 10, 0, -10, 1, -8, 0, -HALF_LENGTH, 0, 0, candidates);
  assert.equal(defSwitch, 2);

  // An explicit direction can select a nearby option on that side of the pitch.
  const dirSwitch = computeBestSwitchTarget(9, 10, 0, -10, 1, 0, 0, -HALF_LENGTH, -0.7, -0.7, candidates);
  assert.equal(dirSwitch, 8);

  // A far-away player must not beat both nearer options just because they align with input.
  const withRemotePlayer = [...candidates, { index: 7, x: 30, z: -28 }];
  const boundedSwitch = computeBestSwitchTarget(
    9, 10, 0, -10, 1, 0, 0, -HALF_LENGTH, 0.7, -0.7, withRemotePlayer,
  );
  assert.notEqual(boundedSwitch, 7);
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
  const gkPos = computeGkTarget('home', -HALF_LENGTH + 9, 3, -5, 1);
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

test('computeShotVelocity respects corner aim and resolveGkSaveContest lets power/finesse/corner shots beat GKs', () => {
  // Aiming toward upper-right corner from (35, 0) must produce meaningful +Z corner trajectory
  const cornerAim = computeShotVelocity(35, 0, HALF_LENGTH, 17, 3.2, 0.8, 90, 'normal', () => 0.5);
  assert.ok(cornerAim.vz / cornerAim.vx > 0.14, 'Corner aim should retain a clear far-post angle even at the reduced, more realistic shot speed');

  // Corner Power Shot 1.05m wide of GK should beat GK reliably
  const powerRes = resolveGkSaveContest(
    {
      gkX: 50,
      gkZ: 0,
      gkOvr: 88,
      ballX: 50,
      ballY: 1.5,
      ballZ: 1.05,
      ballVx: 40,
      ballVy: 2,
      ballVz: 3,
      ballSpinY: 0,
      attackSign: -1,
      difficulty: 'professional',
    },
    () => 0.5,
  );
  assert.equal(powerRes.outcome, 'beaten');

  // Bending Finesse Shot with high spin 0.95m off center should beat GK reliably
  const finesseRes = resolveGkSaveContest(
    {
      gkX: 50,
      gkZ: 0,
      gkOvr: 88,
      ballX: 50,
      ballY: 1.6,
      ballZ: 0.95,
      ballVx: 29,
      ballVy: 3,
      ballVz: 2,
      ballSpinY: 17,
      attackSign: -1,
      difficulty: 'professional',
    },
    () => 0.5,
  );
  assert.equal(finesseRes.outcome, 'beaten');

  // Slow routine pass right at GK still gets caught
  const routineRes = resolveGkSaveContest(
    {
      gkX: 50,
      gkZ: 0,
      gkOvr: 82,
      ballX: 50,
      ballY: 0.4,
      ballZ: 0.3,
      ballVx: 8,
      ballVy: 0,
      ballVz: 0,
      ballSpinY: 0,
      attackSign: -1,
      difficulty: 'professional',
    },
    () => 0.5,
  );
  assert.equal(routineRes.outcome, 'caught');
});

test('stepBallPhysics applies aerodynamic topspin dip on fast driven airborne shots', () => {
  const fastDriven: BallState = {
    x: 20,
    y: 1.5,
    z: 0,
    vx: 34,
    vy: 2.0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Ronaldo',
  };
  const slowLoft: BallState = {
    x: 20,
    y: 1.5,
    z: 0,
    vx: 10,
    vy: 2.0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Iniesta',
  };
  stepBallPhysics(fastDriven, 0.05);
  stepBallPhysics(slowLoft, 0.05);
  assert.ok(fastDriven.vy < slowLoft.vy, 'Fast airborne strike should experience stronger topspin dip');
});

test('computeAiTacticalAction creates attacking depth by role, compact defensive line, and anti-bunching spacing', () => {
  // Attacking: striker pushes deep ahead while CB holds rest defense around halfway
  const strikerRun = computeAiTacticalAction({
    playerX: 15,
    playerZ: 0,
    attackSign: 1,
    hasBall: false,
    teamHasBall: true,
    isChaser: false,
    baseX: 22,
    baseZ: 0,
    ballX: 10,
    ballZ: -8,
    ballVx: 6,
    ballVz: 0,
    nearestOpponentDist: 8,
    nearestOpponentDx: 4,
    nearestOpponentDz: 0,
    nearestTeammateDist: 12,
    nearestTeammateDx: -5,
    nearestTeammateDz: -8,
    opposingGkZ: 0,
    hasForwardPassOption: false,
    difficulty: 'professional',
  });
  const cbHold = computeAiTacticalAction({
    playerX: -12,
    playerZ: 6,
    attackSign: 1,
    hasBall: false,
    teamHasBall: true,
    isChaser: false,
    baseX: -32,
    baseZ: 8,
    ballX: 10,
    ballZ: -8,
    ballVx: 6,
    ballVz: 0,
    nearestOpponentDist: 14,
    nearestOpponentDx: 10,
    nearestOpponentDz: 0,
    nearestTeammateDist: 10,
    nearestTeammateDx: 0,
    nearestTeammateDz: -12,
    opposingGkZ: 0,
    hasForwardPassOption: false,
    difficulty: 'professional',
  });
  assert.ok(strikerRun.moveTargetX > 24, 'Striker pushes deep ahead of the ball');
  assert.ok(cbHold.moveTargetX < 6, 'CB holds rest defense near halfway rather than bombing into opp box');

  // Defending: weak-side fullback (baseZ=+24 when ball is at -25) tucks inside toward goal center
  const weakSideFb = computeAiTacticalAction({
    playerX: -20,
    playerZ: 24,
    attackSign: 1,
    hasBall: false,
    teamHasBall: false,
    isChaser: false,
    baseX: -30,
    baseZ: 24,
    ballX: -14,
    ballZ: -25,
    ballVx: -4,
    ballVz: 0,
    nearestOpponentDist: 12,
    nearestOpponentDx: -6,
    nearestOpponentDz: -8,
    nearestTeammateDist: 14,
    nearestTeammateDx: 0,
    nearestTeammateDz: -14,
    opposingGkZ: 0,
    hasForwardPassOption: false,
    difficulty: 'professional',
  });
  assert.ok(weakSideFb.moveTargetZ < 10, 'Weak-side fullback tucks inside to compact back four');
  assert.ok(weakSideFb.moveTargetX < -15, 'Defending fullback stays goal-side');
});

test('computeSmoothCameraTarget dampens focus jump on player switch and leads ball velocity', () => {
  const cam = computeSmoothCameraTarget({
    ballX: 12,
    ballZ: 4,
    ballVx: 20,
    ballVz: 0,
    userX: -18, // sudden player switch far from ball
    userZ: -10,
    curFocusX: 11,
    curFocusZ: 4,
    curLookX: 11,
    curLookZ: 3,
    preset: 'tele',
    dt: 0.016,
  });
  // Single frame must glide smoothly instead of snapping straight to raw target (12*0.68 - 18*0.32 = 2.4)
  assert.ok(cam.focusX > 9.5, 'Camera focus glides smoothly without single-frame whip on switch');
  assert.ok(cam.desiredX > cam.focusX * 0.82, 'Fast ball adds subtle forward velocity lead');
});

test('getMatchTrainingPoints awards TP on wins & draws and zero on losses', () => {
  assert.equal(getMatchTrainingPoints(0, 2, 'kickoff'), 0);
  assert.equal(getMatchTrainingPoints(1, 3, 'ultimate_team'), 0);
  assert.ok(getMatchTrainingPoints(1, 1, 'kickoff') >= 4);
  assert.ok(getMatchTrainingPoints(2, 2, 'ultimate_team') >= 5);
  assert.ok(getMatchTrainingPoints(3, 1, 'ultimate_team') >= 10);
});

test('Player leveling trains stats & OVR past 100 up to Lv 40 and increases OVR by +1 every 5 levels', () => {
  const baseCard = ALL_PLAYER_CARDS.find((c) => c.ovr === 78) ?? ALL_PLAYER_CARDS[0];
  let owned = createStarterOwnedPlayer(baseCard, 'test_train_1');
  let tp = 120;

  // Train 5 levels focused on SHO -> stats increase and OVR goes up by +1
  for (let i = 0; i < 5; i++) {
    const res = trainOwnedPlayerLevel(owned, 'sho', tp);
    assert.ok(res !== null);
    owned = res.updated;
    tp = res.remainingTp;
  }
  const lv5Card = getEffectiveCard(owned);
  assert.equal(owned.level, 5);
  assert.equal(lv5Card.ovr, Math.min(MAX_OVR_RATING, baseCard.ovr + 1));
  assert.ok(lv5Card.stats.sho > baseCard.stats.sho);

  // Train all the way to MAX_PLAYER_LEVEL (40) -> +8 OVR and caps at Lv 40
  for (let i = 5; i < MAX_PLAYER_LEVEL; i++) {
    const res = trainOwnedPlayerLevel(owned, 'balanced', tp);
    assert.ok(res !== null);
    owned = res.updated;
    tp = res.remainingTp;
  }
  const lv40Card = getEffectiveCard(owned);
  assert.equal(owned.level, MAX_PLAYER_LEVEL);
  assert.equal(lv40Card.ovr, Math.min(MAX_OVR_RATING, baseCard.ovr + 8));
  assert.equal(trainOwnedPlayerLevel(owned, 'balanced', tp), null, 'Cannot train past Lv 40');

  // High-rated 95+ card surpasses 100 OVR & 100+ stats when trained!
  const eliteCard = ALL_PLAYER_CARDS.find((c) => c.ovr >= 94) ?? RETRO_EVENT_CARDS[0];
  let eliteOwned = createStarterOwnedPlayer(eliteCard, 'test_over100');
  let eliteTp = 60;
  for (let i = 0; i < MAX_PLAYER_LEVEL; i++) {
    const res = trainOwnedPlayerLevel(eliteOwned, 'sho', eliteTp);
    if (!res) break;
    eliteOwned = res.updated;
    eliteTp = res.remainingTp;
  }
  const maxedElite = getEffectiveCard(eliteOwned);
  assert.ok(maxedElite.ovr >= 101 && maxedElite.ovr <= MAX_OVR_RATING, 'Trained star breaks 100 OVR');
  assert.ok(maxedElite.stats.sho >= 100 && maxedElite.stats.sho <= MAX_STAT_RATING, 'Stats break 100');
});

test('22 PlayStyles unlock at Lv 15+ and upgrade Silver -> Gold+ -> PlayStyle++ (gold_plus)', () => {
  assert.equal(PLAYSTYLE_LIST.length, 22, 'Catalog includes the established styles, event styles and Shadow Hunt');

  const plainCard = { ...ALL_PLAYER_CARDS[0], playstyles: [] };
  let owned = createStarterOwnedPlayer(plainCard, 'test_ps_1');
  let tp = 60;

  // Below Lv 15 cannot unlock any PlayStyle.
  assert.equal(trainOwnedPlayerPlayStyle(owned, 'trivela', tp), null);
  assert.equal(trainOwnedPlayerPlayStyle(owned, 'blitz_curler', tp), null);
  assert.equal(trainOwnedPlayerPlayStyle(owned, 'shadow_hunt', tp), null);

  for (let i = 0; i < PLAYSTYLE_UNLOCK_LEVEL; i++) {
    const res = trainOwnedPlayerLevel(owned, 'balanced', tp)!;
    owned = res.updated;
    tp = res.remainingTp;
  }

  // Blitz Curler is outfield-only. A trained goalkeeper cannot learn it.
  const keeperCard = ALL_PLAYER_CARDS.find((card) => card.position === 'GK')!;
  const keeperOwned = { ...createStarterOwnedPlayer(keeperCard, 'test_ps_gk'), level: PLAYSTYLE_UNLOCK_LEVEL };
  assert.equal(trainOwnedPlayerPlayStyle(keeperOwned, 'blitz_curler', tp), null);
  assert.equal(trainOwnedPlayerPlayStyle(keeperOwned, 'shadow_hunt', tp), null);
  const outfieldOwned = {
    ...owned,
    card: { ...owned.card, position: 'ST' as const, posGroup: 'FWD' as const },
  };
  const shadowHuntRes = trainOwnedPlayerPlayStyle(outfieldOwned, 'shadow_hunt', tp);
  assert.ok(shadowHuntRes !== null, 'An eligible outfield player can learn Shadow Hunt');
  assert.equal(shadowHuntRes.grantedTier, 'silver');
  assert.ok(shadowHuntRes.updated.playstyles.some((style) => style.id === 'shadow_hunt' && style.tier === 'silver'));
  owned = shadowHuntRes.updated;
  tp = shadowHuntRes.remainingTp;

  const blitzRes = trainOwnedPlayerPlayStyle(owned, 'blitz_curler', tp);
  assert.ok(blitzRes !== null);
  assert.equal(blitzRes.grantedTier, 'silver');
  owned = blitzRes.updated;
  tp = blitzRes.remainingTp;

  // Unlock Silver Trivela
  const silverRes = trainOwnedPlayerPlayStyle(owned, 'trivela', tp);
  assert.ok(silverRes !== null);
  assert.equal(silverRes.grantedTier, 'silver');
  owned = silverRes.updated;
  tp = silverRes.remainingTp;

  // Unlock Silver Quickstep too
  const qsRes = trainOwnedPlayerPlayStyle(owned, 'quickstep', tp);
  assert.ok(qsRes !== null);
  owned = qsRes.updated;
  tp = qsRes.remainingTp;

  // Upgrade Trivela Silver -> Gold
  const goldRes = trainOwnedPlayerPlayStyle(owned, 'trivela', tp);
  assert.ok(goldRes !== null);
  assert.equal(goldRes.grantedTier, 'gold');
  owned = goldRes.updated;
  tp = goldRes.remainingTp;

  // Upgrade Trivela Gold -> PlayStyle++ (gold_plus)
  const plusPlusRes = trainOwnedPlayerPlayStyle(owned, 'trivela', tp);
  assert.ok(plusPlusRes !== null);
  assert.equal(plusPlusRes.grantedTier, 'gold_plus');
  owned = plusPlusRes.updated;
  tp = plusPlusRes.remainingTp;

  // Cannot upgrade beyond PlayStyle++
  assert.equal(trainOwnedPlayerPlayStyle(owned, 'trivela', tp), null);
  const eff = getEffectiveCard(owned);
  assert.equal(eff.playstyles?.find((p) => p.id === 'trivela')?.tier, 'gold_plus');
  assert.equal(eff.playstyles?.find((p) => p.id === 'quickstep')?.tier, 'silver');
});

test('Event cards (90-97 OVR) come with innate PlayStyles at Lv 0 and Event packs pull them', () => {
  assert.ok(RETRO_EVENT_CARDS.length >= 4, 'At least 4 bespoke Event cards exist');
  for (const ev of RETRO_EVENT_CARDS) {
    assert.ok(ev.ovr >= 90 && ev.ovr <= 97, `Event card ${ev.name} OVR ${ev.ovr} in 90-97`);
    assert.ok((ev.playstyles?.length ?? 0) >= 2, `Event card ${ev.name} carries innate PlayStyles`);
  }

  for (const packType of ['event_tots', 'event_ucl', 'event_festival'] as const) {
    const packCards = generatePackCards(packType, () => 0.15);
    assert.ok(packCards[0].ovr >= 90 && packCards[0].ovr <= 97);
    assert.ok((packCards[0].playstyles?.length ?? 0) >= 2);
  }
});

test('Finesse++, Trivela, and Over-100 shooting scale smoothly without inverted spread', () => {
  const baseline = computeShotVelocity(20, 6, HALF_LENGTH, 1, 0, 0.85, 88, 'finesse', () => 0.5, []);
  const goldPlusFinesse = computeShotVelocity(
    20,
    6,
    HALF_LENGTH,
    1,
    0,
    0.85,
    112,
    'finesse',
    () => 0.5,
    [{ id: 'finesse', tier: 'gold_plus' }],
  );
  assert.ok(Math.abs(goldPlusFinesse.spinY) > Math.abs(baseline.spinY) * 2.0);
  assert.ok(
    Math.hypot(goldPlusFinesse.vx, goldPlusFinesse.vz) > Math.hypot(baseline.vx, baseline.vz),
    '112 SHO + Finesse++ drives faster than baseline',
  );

  // Step both balls over 0.4s of airborne curve (still in flight before goal net) and compare lateral bend
  const b1: BallState = {
    x: 20,
    y: 1.0,
    z: 6,
    vx: baseline.vx,
    vy: baseline.vy,
    vz: baseline.vz,
    spinY: baseline.spinY,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'Base',
  };
  const b2: BallState = {
    x: 20,
    y: 1.0,
    z: 6,
    vx: goldPlusFinesse.vx,
    vy: goldPlusFinesse.vy,
    vz: goldPlusFinesse.vz,
    spinY: goldPlusFinesse.spinY,
    lastTouchTeam: 'home',
    lastTouchPlayerName: 'FinessePlusPlus',
  };
  for (let i = 0; i < 10; i++) {
    const r1 = stepBallPhysics(b1, 0.04);
    const r2 = stepBallPhysics(b2, 0.04);
    assert.equal(r1.goalScored, null);
    assert.equal(r2.goalScored, null);
  }
  const lateralB1 = b1.vz - baseline.vz;
  const lateralB2 = b2.vz - goldPlusFinesse.vz;
  assert.ok(Math.abs(lateralB2) > Math.abs(lateralB1) * 1.8, 'Finesse++ creates dramatic in-flight bend');
});

test('TP Packs calculate rewards cleanly, Bot Overdrive exceeds 100 OVR, and Walkout tiers map accurately', () => {
  const bought = openTpPack('tp_champions', () => 0.5);
  assert.ok(bought.awardedTp >= 34 && bought.awardedTp <= 44);
  assert.ok(bought.pack.cost > 0);

  // Bot Overdrive boosts any club over 100 OVR & 100+ stats + Overdrive preset clubs exist
  const boosted = applyBotOverdriveClub(RETRO_CLUBS[0], 104);
  assert.ok(boosted.ovr >= 102, 'Overdrive club OVR is above 100');
  assert.ok(boosted.players.some((p) => p.stats.sho >= 102), 'Overdrive stats exceed 100');
  const presetOver100 = RETRO_CLUBS.find((c) => c.ovr >= 100);
  assert.ok(presetOver100 !== undefined, 'Preset Overdrive 100+ Bot club exists in RETRO_CLUBS');

  // 3-Tier Pack Walkout staging
  const rareLow = { ...ALL_PLAYER_CARDS[0], ovr: 79, rarity: 'gold' as const };
  const boardCard = { ...ALL_PLAYER_CARDS[0], ovr: 84, rarity: 'gold' as const };
  const walkoutCard = { ...ALL_PLAYER_CARDS[0], ovr: 89, rarity: 'gold' as const };
  const eventWalkout = RETRO_EVENT_CARDS[0];
  assert.equal(getPackRevealTier(rareLow), 'standard');
  assert.equal(getPackRevealTier(boardCard), 'board');
  assert.equal(getPackRevealTier(walkoutCard), 'walkout');
  assert.equal(getPackRevealTier(eventWalkout), 'walkout');
});





test('MMB pressure interception sends a trailing defender across and in front of the carrier', () => {
  const target = computePressureInterceptTarget(
    6, 5,        // defender trails the carrier
    10, 0,       // carrier location
    5.5, 0,      // carrier running forward along +X
    0,
  );
  assert.equal(target.behind, true);
  assert.ok(target.x > 11.05, 'interception point must be ahead of the predicted carrier position');
  assert.ok(Math.abs(target.z) > 0.2, 'defender takes a crossing lane rather than tailgating directly behind');
  const alreadyGoalSide = computePressureInterceptTarget(16, 0, 10, 0, 4, 0, 0);
  assert.equal(alreadyGoalSide.behind, false);
  assert.ok(alreadyGoalSide.x < 11.2, 'goal-side defender should stay close rather than overrun the carrier');
});

test('goalkeeper PlayStyles change angle coverage, reflex contests and deflections', () => {
  const plainTarget = computeGkTarget('home', -50, 8, 0, 0);
  const rushTarget = computeGkTarget('home', -50, 8, 0, 0, 'gold_plus');
  assert.ok(rushTarget.x > plainTarget.x, 'Rush Out steps farther from the goal line');

  const shot = {
    gkX: 57.5, gkZ: 0, gkOvr: 90,
    ballX: 57.5, ballY: 1.2, ballZ: 1.55,
    ballVx: -20, ballVy: 0, ballVz: 0, ballSpinY: 7,
    attackSign: 1 as const, difficulty: 'professional' as const,
  };
  const plain = resolveGkSaveContest(shot, () => 0);
  const reach = resolveGkSaveContest({
    ...shot,
    gkPlayStyles: [{ id: 'far_reach', tier: 'gold_plus' }],
  }, () => 0);
  assert.equal(plain.outcome, 'beaten');
  assert.notEqual(reach.outcome, 'beaten');
  assert.equal(reach.triggeredPlayStyle?.id, 'far_reach');

  const deflector = resolveGkSaveContest({
    ...shot,
    ballZ: 0.55,
    gkPlayStyles: [{ id: 'deflector', tier: 'gold_plus' }],
  }, () => 0);
  assert.equal(deflector.outcome, 'caught');
  assert.equal(deflector.triggeredPlayStyle?.id, 'deflector');
});

test('Blitz Curler converts 98.9% of goalkeeper contacts, with a 1.1% save window', () => {
  const shot = {
    gkX: 57.5, gkZ: 0, gkOvr: 99,
    ballX: 57.5, ballY: 1.1, ballZ: 0.7,
    ballVx: -29, ballVy: 0, ballVz: 1, ballSpinY: 92,
    attackSign: 1 as const,
    difficulty: 'world-class' as const,
    gkPlayStyles: [{ id: 'far_reach' as const, tier: 'gold_plus' as const },
      { id: 'footwork' as const, tier: 'gold_plus' as const }],
    blitzCurler: true,
  };
  const converted = resolveGkSaveContest(shot, () => 0.9889);
  const saved = resolveGkSaveContest(shot, () => 0.9891);
  assert.equal(converted.outcome, 'beaten', 'a roll inside the 98.9% conversion window beats the keeper');
  assert.equal(saved.outcome, 'parried', 'only the 1.1% save window lets the keeper intervene');
});

test('legacy player names and persisted cards are restored to authentic footballer names', () => {
  assert.equal(sanitizePlayerName('Lionel Messi 107'), 'Lionel Messi');
  assert.equal(sanitizePlayerName('Prime Cristiano Ronaldo'), 'Cristiano Ronaldo');
  assert.equal(sanitizePlayerName('Luka Modric Overdrive'), 'Luka Modric');
  assert.equal(sanitizePlayerName('Era Boss Zinedine Zidane'), 'Zinedine Zidane');
  assert.equal(sanitizePlayerName('European All-Stars 104 (100+)'), 'European All-Stars');
  assert.equal(sanitizePlayerName('David Beckham'), 'David Beckham');

  const legacy = {
    ...ALL_PLAYER_CARDS[0],
    id: 'legacy_sanitization_test',
    name: 'Lionel Messi 107',
    shortName: '107',
    clubName: 'European All-Stars 104 (100+)',
  };
  const clean = sanitizePlayerCard(legacy);
  assert.equal(clean.name, 'Lionel Messi');
  assert.equal(clean.shortName, 'Messi');
  assert.equal(clean.clubName, 'European All-Stars');
});

test('weather profiles and pitch friction vary correctly for sunny, rain and snow', () => {
  assert.deepEqual(WEATHER_OPTIONS.map((option) => option.id), ['sunny', 'rain', 'snow']);
  assert.equal(getWeatherProfile('sunny').particleMode, 'none');
  assert.equal(getWeatherProfile('rain').particleMode, 'rain');
  assert.equal(getWeatherProfile('snow').particleMode, 'snow');
  assert.equal(getWeatherProfile('rain').turfDragMult, 0.78);
  assert.equal(getWeatherProfile('snow').turfDragMult, 1.28);

  const run = (weather: 'sunny' | 'rain' | 'snow') => {
    const ball: BallState = {
      x: 0, y: BALL_RADIUS, z: 0,
      vx: 8, vy: 0, vz: 0, spinY: 0,
      rollingDeceleration: 3,
      landingRetention: 0.48,
      lastTouchTeam: 'home',
      lastTouchPlayerName: 'Tester',
    };
    for (let step = 0; step < 40; step += 1) stepBallPhysics(ball, 0.05, weather);
    return ball.x;
  };
  const sunnyDistance = run('sunny');
  const rainDistance = run('rain');
  const snowDistance = run('snow');
  assert.ok(rainDistance > sunnyDistance, 'wet turf should let the ball travel farther');
  assert.ok(sunnyDistance > snowDistance, 'snowy turf should slow the ball sooner');
});


test('mouse movement steers toward the pitch cursor with a dead-zone and progressive throttle', () => {
  const stopped = computeMouseMoveIntent(4, 2, 4.4, 2.2, true, true);
  assert.deepEqual(stopped, { ix: 0, iz: 0, len: 0, throttle: 0 });

  const halfThrottle = computeMouseMoveIntent(0, 0, 1.68, 0, true, true);
  assert.equal(halfThrottle.ix, 1);
  assert.equal(halfThrottle.iz, 0);
  assert.equal(halfThrottle.len, 1);
  assert.ok(Math.abs(halfThrottle.throttle - 0.5) < 0.001);

  const fullThrottle = computeMouseMoveIntent(0, 0, 8, 6, true, true);
  assert.ok(Math.abs(Math.hypot(fullThrottle.ix, fullThrottle.iz) - 1) < 0.001);
  assert.equal(fullThrottle.throttle, 1);

  assert.deepEqual(
    computeMouseMoveIntent(0, 0, 10, 0, false, true),
    { ix: 0, iz: 0, len: 0, throttle: 0 },
  );
  assert.deepEqual(
    computeMouseMoveIntent(0, 0, 10, 0, true, false),
    { ix: 0, iz: 0, len: 0, throttle: 0 },
  );
});


test('adaptive render scale reduces resolution quickly and restores it only after stable FPS', () => {
  assert.equal(computeAdaptiveRenderScale(1, 34, 0), 0.9);
  assert.ok(Math.abs(computeAdaptiveRenderScale(1, 42, 0) - 0.94) < 0.0001);
  assert.equal(computeAdaptiveRenderScale(0.72, 30, 0), 0.7);
  assert.equal(computeAdaptiveRenderScale(1, 60, 2), 1);
  assert.ok(Math.abs(computeAdaptiveRenderScale(1, 60, 3) - 1.025) < 0.0001);
  assert.equal(computeAdaptiveRenderScale(1, 50, 5), 0.97);
});


test('player gait scales stride to actual speed like the Three.js reference', () => {
  const standing = computePlayerGait(0, Math.PI / 2);
  assert.equal(standing.swingRadians, 0);
  assert.equal(standing.strideLift, 0);
  assert.equal(standing.torsoLeanRadians, 0);

  const jogging = computePlayerGait(3.5, Math.PI / 2);
  assert.ok(Math.abs(jogging.swingRadians - 0.294) < 0.001);
  assert.ok(jogging.swingRadians < 0.4, 'jogging stride should not use a full-sprint swing');
  assert.ok(jogging.leftKneeRadians > 0);
  assert.ok(jogging.rightKneeRadians > 0);

  const sprinting = computePlayerGait(8.5, Math.PI / 2);
  assert.ok(sprinting.swingRadians > jogging.swingRadians);
  assert.ok(sprinting.strideLift > 0);
  assert.ok(sprinting.sprintFactor > 0.7);
  assert.ok(sprinting.torsoLeanRadians > jogging.torsoLeanRadians);
});

test('player detail LOD prioritises the selected player and ball carrier', () => {
  assert.equal(shouldUseHighDetailPlayer(90, true, false), true);
  assert.equal(shouldUseHighDetailPlayer(90, false, true), true);
  assert.equal(shouldUseHighDetailPlayer(33, false, false), true);
  assert.equal(shouldUseHighDetailPlayer(35, false, false), false);
  assert.equal(shouldUseHighDetailPlayer(Number.NaN, false, false), false);
});


test('Iconics event pack guarantees ATT, MID and DEF and stays in the 101–106 OVR range', () => {
  const cards = generatePackCards('event_iconics', () => 0);
  assert.equal(cards.length, 5);
  assert.ok(cards.every((card) => card.eventId === 'iconics'));
  assert.ok(cards.every((card) => card.ovr >= 101 && card.ovr <= 106));
  assert.ok(cards.some((card) => card.eventCategory === 'ATT'));
  assert.ok(cards.some((card) => card.eventCategory === 'MID'));
  assert.ok(cards.some((card) => card.eventCategory === 'DEF'));
  assert.equal(new Set(cards.map((card) => card.id)).size, cards.length);
  assert.equal(ICONICS_EVENT_CARDS.length, 56);
  const youngEditions = ICONICS_EVENT_CARDS.filter((card) => card.eventEdition === 'young');
  assert.equal(youngEditions.length, 13);
  assert.ok(youngEditions.every((card) => card.ovr >= 101 && card.ovr <= 103));
  assert.ok(ICONICS_EVENT_CARDS.every((card) => card.rarity === 'iconics'));
});

test('Tropical Splash pack is sealed to non-Argentine 2020/21–2025/26 cards at 99–105 OVR', () => {
  const cards = generatePackCards('event_tropical_splash', () => 0.37);
  assert.equal(cards.length, 5);
  assert.ok(cards.every((card) => card.eventId === 'tropical_splash'));
  assert.ok(cards.every((card) => card.rarity === 'tropical_splash'));
  assert.ok(cards.every((card) => card.ovr >= 99 && card.ovr <= 105));
  assert.ok(cards.every((card) => card.nationCode !== 'ARG'));
  assert.ok(cards.every((card) => /^202[0-5]\//.test(card.eraSeason)));
  assert.equal(new Set(cards.map((card) => card.id)).size, cards.length);
  assert.equal(TROPICAL_SPLASH_EVENT_CARDS.length, 46);
  assert.ok(TROPICAL_SPLASH_EVENT_CARDS.some((card) => card.eraSeason === '2025/26'));
  assert.ok(TROPICAL_SPLASH_EVENT_CARDS.every((card) => card.nationCode !== 'ARG'));
});

test('regular packs cannot contain the two new event-exclusive player pools', () => {
  const regular = generatePackCards('gold', () => 0.41);
  assert.ok(regular.length > 0);
  assert.ok(regular.every((card) => card.eventId !== 'iconics' && card.eventId !== 'tropical_splash'));
});

test('Iconics styles can be trained generally but Tropical Splash styles stay event-exclusive', () => {
  const ordinaryCard = ALL_PLAYER_CARDS.find((card) => !card.eventId && card.position !== 'GK');
  const tropicalCard = TROPICAL_SPLASH_EVENT_CARDS.find((card) =>
    card.position !== 'GK' && card.playstyles?.some((style) => style.id === 'joga_bonito' && style.tier === 'gold'),
  );
  assert.ok(ordinaryCard);
  assert.ok(tropicalCard);

  const ordinaryOwned = { ...createStarterOwnedPlayer(ordinaryCard, 'test_silk_owner'), level: PLAYSTYLE_UNLOCK_LEVEL };
  const tropicalOwned = { ...createStarterOwnedPlayer(tropicalCard, 'test_joga_owner'), level: PLAYSTYLE_UNLOCK_LEVEL };

  assert.ok(trainOwnedPlayerPlayStyle(ordinaryOwned, 'silk_touch', 100));
  assert.equal(trainOwnedPlayerPlayStyle(ordinaryOwned, 'joga_bonito', 100), null);
  const upgradedExclusive = trainOwnedPlayerPlayStyle(tropicalOwned, 'joga_bonito', 100);
  assert.ok(upgradedExclusive);
  assert.equal(upgradedExclusive.grantedTier, 'gold_plus');
  assert.equal(trainOwnedPlayerPlayStyle(tropicalOwned, 'island_engine', 100), null);
});


test('Ballon d’Or Masterclass cards stay in the 103–109 OVR range', () => {
  assert.ok(BALLON_DOR_MASTERCLASS_CARDS.length >= 40);
  for (const card of BALLON_DOR_MASTERCLASS_CARDS) {
    assert.ok(card.ovr >= 103 && card.ovr <= 109, card.name + ' is outside the event OVR range');
    assert.ok(card.awardYears?.length, card.name + ' is missing an award year');
    assert.equal(card.rarity, 'ballon_dor');
  }
  const expected = [
    ['ballon_dor_messi_2012', 109, ['finesse', 'technical']],
    ['ballon_dor_messi_2015', 108, ['blitz_curler', 'tikitaka']],
    ['ballon_dor_ronaldo_2014', 109, ['powershot', 'aerial_threat']],
    ['ballon_dor_ronaldo_2017', 108, ['rapid', 'quickstep']],
  ] as const;
  for (const [id, rating, styles] of expected) {
    const card = BALLON_DOR_MASTERCLASS_CARDS.find((entry) => entry.id === id);
    assert.ok(card, 'Missing signature edition ' + id);
    assert.equal(card.ovr, rating);
    assert.deepEqual(card.playstyles?.map((style) => style.id), styles);
  }
  const pack = generatePackCards('event_ballon_dor', () => 0);
  assert.equal(pack.length, 3);
  assert.ok(pack.every((card) => card.rarity === 'ballon_dor' && card.ovr >= 103 && card.ovr <= 109));
  assert.equal(new Set(pack.map((card) => card.id)).size, pack.length);
});

test('every team in the game has an authored kit with shirt, shorts, socks and trim', () => {
  const allCards = [...ALL_PLAYER_CARDS, ...BALLON_DOR_MASTERCLASS_CARDS];
  const missing: string[] = [];
  for (const card of allCards) {
    const kit = findTeamKit(card.clubName, card.clubShort);
    if (!kit) { missing.push(card.clubName + ' [' + card.clubShort + '] (' + card.name + ')'); continue; }
    const expected = getTeamKit(card.clubName, card.clubShort);
    assert.equal(kit, expected, card.clubName + ' should resolve to its registry kit');
    for (const field of ['shirt', 'trim', 'shorts', 'socks'] as const) {
      assert.match(kit[field], /^#[0-9a-f]{6}$/i, kit.name + ' has an invalid ' + field + ' colour');
    }
    assert.ok(['plain', 'stripes', 'sash', 'chest', 'shoulder', 'side'].includes(kit.pattern), kit.name + ' has an invalid pattern');
  }
  assert.deepEqual(missing, [], 'Teams without an authored kit: ' + missing.slice(0, 8).join('; '));
});

test('every retro club kit matches the colours stored on the club', () => {
  for (const club of RETRO_CLUBS) {
    assert.ok(findTeamKit(club.name, club.shortCode), club.name + ' is missing a kit');
    const kit = getClubKit(club);
    assert.equal(kit.shirt, club.primaryColor, club.name + ' shirt colour');
    assert.equal(kit.trim, club.secondaryColor, club.name + ' trim colour');
    assert.equal(kit.shorts, club.shortsColor || club.secondaryColor, club.name + ' shorts colour');
    assert.equal(kit.socks, club.socksColor || club.secondaryColor, club.name + ' socks colour');
  }
});

test('club kit lookup handles season, boost and custom-club names, and never returns empty colours', () => {
  assert.equal(findTeamKit('Manchester Utd 08/09', 'MUN')?.id, 'mun');
  assert.equal(findTeamKit('Bayern Munich 15/16 (100+)', 'BAY')?.id, 'bay');
  assert.equal(findTeamKit('FC Barcelona 14/15', 'BAR')?.id, 'bar');
  assert.equal(findTeamKit('Barcelona', 'FCB')?.id, 'bar');
  assert.equal(findTeamKit('Bayern München', 'FCB')?.id, 'bay');
  assert.equal(findTeamKit('Dynamo Kyiv', 'DYN')?.id, 'dyn_kyiv');
  assert.equal(findTeamKit('Dynamo Moscow', 'DYN')?.id, 'dyn_moscow');
  assert.equal(findTeamKit('Atletico Madrid', 'ATM')?.id, 'atm');
  assert.equal(findTeamKit('Sunderland 11/12', 'SUN')?.id, 'sun');
  assert.equal(findTeamKit('Not A Real Club FC', 'NAR'), null);

  const customClub = { id: 'fut_user_club', name: 'My Ultimate Club', shortCode: 'MYU', primaryColor: '#d4af37', secondaryColor: '#0f172a', shortsColor: '#0f172a', socksColor: '#d4af37' };
  const customKit = getClubKit(customClub as never);
  assert.equal(customKit.shirt, '#d4af37');
  assert.equal(customKit.shorts, '#0f172a');

  const generated = getTeamKit('Brand New Team', 'BNT');
  assert.match(generated.shirt, /^#[0-9a-f]{6}$/i);
  assert.equal(getTeamKit('Brand New Team', 'BNT'), generated, 'generated kits are stable');
});


test('walkout theme registry defines all 7 event themes with complete palettes and card art', () => {
  assert.equal(WALKOUT_THEME_ORDER.length, 7);
  for (const id of WALKOUT_THEME_ORDER) {
    const theme = WALKOUT_THEMES[id];
    assert.ok(theme, 'Missing walkout theme ' + id);
    assert.equal(theme.id, id);
    for (const field of ['sky', 'floor', 'runway', 'primary', 'secondary', 'accent', 'fogColor']) {
      assert.match(theme[field], /^#[0-9a-f]{6}$/i, id + ' has an invalid ' + field);
    }
    for (const field of ['rim', 'rim2', 'inner', 'glow']) {
      assert.match(theme.card[field], /^#[0-9a-f]{6}$/i, id + ' card.' + field);
    }
    assert.ok(theme.arch.kind && theme.arch.glow && theme.card.backdrop && theme.card.emblem, id + ' is incomplete');
    assert.ok(theme.particles.kind && theme.particles.colors.length >= 2 && theme.particles.count > 0, id + ' particle rig');
    assert.ok(theme.arch.glowIntensity > 0 && theme.ambient.length === 3, id + ' lighting');
  }
  assert.equal(WALKOUT_THEME_ORDER.filter((id) => WALKOUT_THEMES[id].vaultDoor).length, 1, 'only TOTS has a vault door');
  assert.equal(WALKOUT_THEMES.TOTS_CHAMPIONS_VAULT.vaultDoor, true);
});

test('walkout theme resolution maps every pack event, card event and rarity to a theme', () => {
  assert.equal(resolveWalkoutThemeId('ucl_hero'), 'UCL_HERO');
  assert.equal(resolveWalkoutThemeId('UCL_HERO'), 'UCL_HERO');
  assert.equal(resolveWalkoutThemeId('fut_birthday'), 'FUT_BIRTHDAY');
  assert.equal(resolveWalkoutThemeId('festival'), 'FUT_BIRTHDAY');
  assert.equal(resolveWalkoutThemeId('tots'), 'TOTS_CHAMPIONS_VAULT');
  assert.equal(resolveWalkoutThemeId(null, 'tots'), 'TOTS_CHAMPIONS_VAULT');
  assert.equal(resolveWalkoutThemeId('iconics'), 'ICONICS_THREE_GENERATIONS');
  assert.equal(resolveWalkoutThemeId(null, 'icon'), 'ICONICS_THREE_GENERATIONS');
  assert.equal(resolveWalkoutThemeId('tropical_splash'), 'TROPICAL_SPLASH_JOGA_BONITO');
  assert.equal(resolveWalkoutThemeId('ballon_dor'), 'BALLON_DOR_MASTERCLASS');
  assert.equal(resolveWalkoutThemeId(null, 'ballon_dor'), 'BALLON_DOR_MASTERCLASS');
  assert.equal(resolveWalkoutThemeId('unknown_event', 'gold'), 'DEFAULT_STANDARD');
  assert.equal(resolveWalkoutThemeId(null, null), 'DEFAULT_STANDARD');
  assert.equal(resolveWalkoutTheme('tots'), WALKOUT_THEMES.TOTS_CHAMPIONS_VAULT);
});
