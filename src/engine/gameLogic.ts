import { ALL_PLAYER_CARDS, RETRO_CLUBS } from '../data/retroDatabase';
import {
  FormationName,
  KeyBindings,
  MarketListing,
  OwnedPlayer,
  PackDefinition,
  PackType,
  PlayerCard,
  RetroClub,
  SkillMoveType,
  SpecificPosition,
  TournamentMatch,
  TournamentState,
  UltimateTeamState,
} from '../types/game';

export const PITCH_LENGTH = 104; // X: -52 to +52
export const PITCH_WIDTH = 68; // Z: -34 to +34
export const HALF_LENGTH = PITCH_LENGTH / 2; // 52
export const HALF_WIDTH = PITCH_WIDTH / 2; // 34
export const GOAL_WIDTH = 7.6; // slightly generous for crisp arcade-sim satisfaction
export const HALF_GOAL_WIDTH = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.6;
export const GOAL_DEPTH = 2.4;
export const BALL_RADIUS = 0.23;

export const DEFAULT_KEYBINDINGS: KeyBindings = {
  moveUp: 'ArrowUp',
  moveDown: 'ArrowDown',
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  sprint: 'ShiftLeft',
  pass: 'KeyJ',
  throughBall: 'KeyW',
  shoot: 'KeyK',
  lobCross: 'KeyQ',
  tackle: 'Space',
  switchPlayer: 'KeyE',
  finesseMod: 'KeyF',
  powerShotMod: 'KeyR',
  skillBallRoll: 'Digit1',
  skillStepover: 'Digit2',
  skillRoulette: 'Digit3',
  skillElastico: 'Digit4',
  mouseMoveEnabled: true,
  mouseAimEnabled: true,
  mouseClickPassShoot: true,
};

export interface FormationSlot {
  role: SpecificPosition;
  xNorm: number; // -1 (own goal) to +1 (opponent goal)
  zNorm: number; // -1 (left wing) to +1 (right wing)
}

export const FORMATION_SLOTS: Record<FormationName, FormationSlot[]> = {
  '4-3-3': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.62, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.26 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.26 },
    { role: 'RB', xNorm: -0.62, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.34, zNorm: 0 },
    { role: 'CM', xNorm: -0.14, zNorm: -0.45 },
    { role: 'CM', xNorm: -0.14, zNorm: 0.45 },
    { role: 'LW', xNorm: 0.32, zNorm: -0.68 },
    { role: 'ST', xNorm: 0.42, zNorm: 0 },
    { role: 'RW', xNorm: 0.32, zNorm: 0.68 },
  ],
  '4-2-3-1': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.64, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.7, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.7, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.64, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.36, zNorm: -0.28 },
    { role: 'CDM', xNorm: -0.36, zNorm: 0.28 },
    { role: 'CAM', xNorm: 0.05, zNorm: 0 },
    { role: 'LW', xNorm: 0.14, zNorm: -0.68 },
    { role: 'RW', xNorm: 0.14, zNorm: 0.68 },
    { role: 'ST', xNorm: 0.44, zNorm: 0 },
  ],
  '4-4-2': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.64, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.64, zNorm: 0.72 },
    { role: 'LW', xNorm: -0.08, zNorm: -0.72 },
    { role: 'CM', xNorm: -0.2, zNorm: -0.24 },
    { role: 'CM', xNorm: -0.2, zNorm: 0.24 },
    { role: 'RW', xNorm: -0.08, zNorm: 0.72 },
    { role: 'ST', xNorm: 0.36, zNorm: -0.24 },
    { role: 'ST', xNorm: 0.36, zNorm: 0.24 },
  ],
  '4-1-2-1-2': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.62, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.62, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.38, zNorm: 0 },
    { role: 'CM', xNorm: -0.14, zNorm: -0.46 },
    { role: 'CM', xNorm: -0.14, zNorm: 0.46 },
    { role: 'CAM', xNorm: 0.12, zNorm: 0 },
    { role: 'ST', xNorm: 0.38, zNorm: -0.24 },
    { role: 'ST', xNorm: 0.38, zNorm: 0.24 },
  ],
};

export const PACK_CATALOG: PackDefinition[] = [
  {
    id: 'bronze',
    name: 'Classic Bronze Pack',
    subtitle: '3 Players · Mix of Bronze & Silver Retro Squad Depth',
    cost: 400,
    cardCount: 3,
    guaranteedMinOvr: 62,
    accentColor: '#b45309',
  },
  {
    id: 'silver',
    name: 'Premier Silver Pack',
    subtitle: '4 Players · Guaranteed 70+ OVR Top-5 League Talent',
    cost: 2500,
    cardCount: 4,
    guaranteedMinOvr: 70,
    accentColor: '#94a3b8',
  },
  {
    id: 'gold',
    name: 'Premium Gold Pack',
    subtitle: '5 Players · Guaranteed 80+ OVR Golden Era Star',
    cost: 7500,
    cardCount: 5,
    guaranteedMinOvr: 80,
    accentColor: '#eab308',
  },
  {
    id: 'mega',
    name: 'Rare Mega Pack',
    subtitle: '6 Players · Guaranteed 85+ OVR & High TOTW Odds',
    cost: 25000,
    cardCount: 6,
    guaranteedMinOvr: 85,
    accentColor: '#0ea5e9',
  },
  {
    id: 'legend',
    name: 'Golden Era Icon Pack',
    subtitle: '5 Players · Guaranteed 88+ OVR Icon / TOTW Walkout',
    cost: 50000,
    cardCount: 5,
    guaranteedMinOvr: 88,
    accentColor: '#f59e0b',
  },
];

// ================= BALL & FOOTBALL PHYSICS =================

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinY: number; // Magnus lateral curve spin
  lastTouchTeam: 'home' | 'away' | null;
  lastTouchPlayerName: string;
}

export interface BallStepResult {
  goalScored: 'home' | 'away' | null;
  outOfBounds: 'touchline' | 'corner_home' | 'corner_away' | null;
  hitPost: boolean;
}

export function stepBallPhysics(ball: BallState, dt: number): BallStepResult {
  const gravity = -19.6; // slightly crisp 2008-2017 arcade-sim gravity
  let hitPost = false;

  // Apply Magnus lateral curve proportional to spinY when airborne or fast
  if (Math.abs(ball.spinY) > 0.01) {
    const speedXZ = Math.hypot(ball.vx, ball.vz);
    if (speedXZ > 2) {
      const curveAccel = ball.spinY * 0.42;
      const nx = -ball.vz / speedXZ;
      const nz = ball.vx / speedXZ;
      ball.vx += nx * curveAccel * dt;
      ball.vz += nz * curveAccel * dt;
    }
    ball.spinY *= Math.exp(-0.9 * dt);
  }

  // Gravity & air drag
  ball.vy += gravity * dt;
  const airDrag = Math.exp(-0.28 * dt);
  ball.vx *= airDrag;
  ball.vz *= airDrag;

  // Integrate
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Turf bounce & rolling friction
  if (ball.y <= BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    if (ball.vy < -1.8) {
      ball.vy = -ball.vy * 0.56;
    } else {
      ball.vy = 0;
    }
    const turfFriction = Math.exp(-2.15 * dt);
    ball.vx *= turfFriction;
    ball.vz *= turfFriction;
    if (Math.hypot(ball.vx, ball.vz) < 0.08 && ball.vy === 0) {
      ball.vx = 0;
      ball.vz = 0;
    }
  }

  // Goalpost & crossbar collisions at both ends (+/- HALF_LENGTH)
  for (const goalSign of [-1, 1]) {
    const goalX = goalSign * HALF_LENGTH;
    // Left and right vertical posts
    for (const postZ of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
      const dx = ball.x - goalX;
      const dz = ball.z - postZ;
      const dist = Math.hypot(dx, dz);
      const minDist = BALL_RADIUS + 0.12;
      if (dist < minDist && ball.y < GOAL_HEIGHT + 0.12 && dist > 0.0001) {
        const nx = dx / dist;
        const nz = dz / dist;
        ball.x = goalX + nx * minDist;
        ball.z = postZ + nz * minDist;
        const dot = ball.vx * nx + ball.vz * nz;
        if (dot < 0) {
          ball.vx -= 1.7 * dot * nx;
          ball.vz -= 1.7 * dot * nz;
          hitPost = true;
        }
      }
    }
    // Crossbar
    if (Math.abs(ball.z) <= HALF_GOAL_WIDTH + 0.12) {
      const dx = ball.x - goalX;
      const dy = ball.y - GOAL_HEIGHT;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_RADIUS + 0.12;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = goalX + nx * minDist;
        ball.y = GOAL_HEIGHT + ny * minDist;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.65 * dot * nx;
          ball.vy -= 1.65 * dot * ny;
          hitPost = true;
        }
      }
    }
  }

  // Goal detection: ball crosses goal line inside goal mouth
  if (Math.abs(ball.z) < HALF_GOAL_WIDTH - 0.04 && ball.y < GOAL_HEIGHT + 0.08) {
    if (ball.x > HALF_LENGTH + BALL_RADIUS) {
      // Catch inside net and keep bounded so it cannot clip out of bounds during celebration
      ball.vx *= 0.22;
      ball.vz *= 0.3;
      if (ball.x > HALF_LENGTH + GOAL_DEPTH - BALL_RADIUS) {
        ball.x = HALF_LENGTH + GOAL_DEPTH - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx) * 0.15;
      }
      ball.z = Math.max(
        -HALF_GOAL_WIDTH + BALL_RADIUS + 0.06,
        Math.min(HALF_GOAL_WIDTH - BALL_RADIUS - 0.06, ball.z),
      );
      if (ball.y > GOAL_HEIGHT - BALL_RADIUS) {
        ball.y = GOAL_HEIGHT - BALL_RADIUS;
        ball.vy = Math.min(0, ball.vy);
      }
      return { goalScored: 'home', outOfBounds: null, hitPost };
    }
    if (ball.x < -HALF_LENGTH - BALL_RADIUS) {
      ball.vx *= 0.22;
      ball.vz *= 0.3;
      if (ball.x < -HALF_LENGTH - GOAL_DEPTH + BALL_RADIUS) {
        ball.x = -HALF_LENGTH - GOAL_DEPTH + BALL_RADIUS;
        ball.vx = Math.abs(ball.vx) * 0.15;
      }
      ball.z = Math.max(
        -HALF_GOAL_WIDTH + BALL_RADIUS + 0.06,
        Math.min(HALF_GOAL_WIDTH - BALL_RADIUS - 0.06, ball.z),
      );
      if (ball.y > GOAL_HEIGHT - BALL_RADIUS) {
        ball.y = GOAL_HEIGHT - BALL_RADIUS;
        ball.vy = Math.min(0, ball.vy);
      }
      return { goalScored: 'away', outOfBounds: null, hitPost };
    }
  }

  // Out of bounds checks
  if (Math.abs(ball.z) > HALF_WIDTH + 0.6) {
    return { goalScored: null, outOfBounds: 'touchline', hitPost };
  }
  if (ball.x > HALF_LENGTH + 0.6) {
    return { goalScored: null, outOfBounds: 'corner_home', hitPost };
  }
  if (ball.x < -HALF_LENGTH - 0.6) {
    return { goalScored: null, outOfBounds: 'corner_away', hitPost };
  }

  return { goalScored: null, outOfBounds: null, hitPost };
}

export interface CelebrationStepResult {
  nextTimer: number;
  shouldResetToKickoff: boolean;
  shouldRunMatchBallPhysics: boolean;
}

export function stepGoalCelebrationTimer(
  timerSec: number,
  elapsedSec: number,
  dt: number,
  maxFallbackSec = 2.8,
): CelebrationStepResult {
  const nextTimer = timerSec - dt;
  const expired = nextTimer <= 0 || elapsedSec + dt >= maxFallbackSec;
  return {
    nextTimer: expired ? 0 : nextTimer,
    shouldResetToKickoff: expired,
    shouldRunMatchBallPhysics: false,
  };
}

// ================= PASSING, SHOOTING, SWITCHING & TACTICAL AI =================

export interface PassCandidate {
  index: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export function computePassTarget(
  passerX: number,
  passerZ: number,
  aimDirX: number,
  aimDirZ: number,
  teammates: PassCandidate[],
  passerIndex: number,
): { targetIndex: number; targetX: number; targetZ: number } | null {
  const aimLen = Math.hypot(aimDirX, aimDirZ);
  const ax = aimLen > 0.01 ? aimDirX / aimLen : 1;
  const az = aimLen > 0.01 ? aimDirZ / aimLen : 0;

  let bestScore = -Infinity;
  let best: PassCandidate | null = null;

  for (const mate of teammates) {
    if (mate.index === passerIndex) continue;
    const dx = mate.x - passerX;
    const dz = mate.z - passerZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.5 || dist > 62) continue;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const alignment = dirX * ax + dirZ * az; // -1..1
    if (alignment < -0.15) continue;

    // Classic FIFA pass assist weights directional alignment heavily + moderate distance preference
    const distPenalty = dist * 0.012;
    const score = alignment * 2.4 - distPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  if (!best) return null;
  return {
    targetIndex: best.index,
    targetX: best.x,
    targetZ: best.z,
  };
}

export interface SwitchCandidate {
  index: number;
  x: number;
  z: number;
}

export function computeBestSwitchTarget(
  currentIdx: number,
  currentX: number,
  currentZ: number,
  ballX: number,
  ballZ: number,
  ballVx: number,
  ballVz: number,
  ownGoalX: number,
  inputDirX: number,
  inputDirZ: number,
  candidates: SwitchCandidate[],
): number {
  const predX = ballX + ballVx * 0.36;
  const predZ = ballZ + ballVz * 0.36;
  const inputLen = Math.hypot(inputDirX, inputDirZ);
  const hasDirInput = inputLen > 0.25;
  const dirX = hasDirInput ? inputDirX / inputLen : 0;
  const dirZ = hasDirInput ? inputDirZ / inputLen : 0;

  let bestIdx = currentIdx;
  let bestCost = Infinity;

  for (const c of candidates) {
    if (c.index === currentIdx || c.index === 0) continue;

    const distToBallPred = Math.hypot(c.x - predX, c.z - predZ);
    let cost = distToBallPred * (hasDirInput ? 0.5 : 1.0);

    // Defensive goal-side priority: favor players positioned between ball and own goal
    const candGoalDist = Math.abs(c.x - ownGoalX);
    const ballGoalDist = Math.abs(predX - ownGoalX);
    const goalSideWeight = hasDirInput ? 1.5 : 4.5;
    const behindBallPenalty = hasDirInput ? 0.8 : 2.5;
    if (candGoalDist <= ballGoalDist + 1.5) {
      cost -= goalSideWeight;
    } else {
      cost += behindBallPenalty;
    }

    // Directional switch weighting (FIFA movement/stick-directed switching)
    if (hasDirInput) {
      const toCandX = c.x - currentX;
      const toCandZ = c.z - currentZ;
      const toCandLen = Math.hypot(toCandX, toCandZ);
      if (toCandLen > 0.5) {
        const align = (toCandX / toCandLen) * dirX + (toCandZ / toCandLen) * dirZ;
        if (align > 0.3) {
          cost -= align * 26.0;
        } else if (align < -0.1) {
          cost += 16.0;
        }
      }
    }

    if (cost < bestCost) {
      bestCost = cost;
      bestIdx = c.index;
    }
  }

  return bestIdx;
}

export interface AiTacticalContext {
  playerX: number;
  playerZ: number;
  attackSign: 1 | -1;
  hasBall: boolean;
  teamHasBall: boolean;
  isChaser: boolean;
  baseX: number;
  baseZ: number;
  ballX: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  nearestOpponentDist: number;
  nearestOpponentDx: number;
  nearestOpponentDz: number;
  opposingGkZ: number;
  hasForwardPassOption: boolean;
  difficulty: 'semi-pro' | 'professional' | 'world-class';
}

export interface AiTacticalDecision {
  moveTargetX: number;
  moveTargetZ: number;
  sprint: boolean;
  action: 'dribble' | 'shoot' | 'pass' | 'clear' | 'tackle' | 'position';
  aimCornerZ: number;
}

export function computeAiTacticalAction(
  ctx: AiTacticalContext,
  rng: () => number = Math.random,
): AiTacticalDecision {
  const goalX = ctx.attackSign * HALF_LENGTH;
  const ownGoalX = -ctx.attackSign * HALF_LENGTH;
  const distToGoal = Math.hypot(goalX - ctx.playerX, ctx.playerZ);
  const distToOwnGoal = Math.hypot(ownGoalX - ctx.playerX, ctx.playerZ);
  const aimCornerZ = ctx.opposingGkZ >= 0 ? -HALF_GOAL_WIDTH * 0.68 : HALF_GOAL_WIDTH * 0.68;

  // 1. AI has possession of the ball
  if (ctx.hasBall) {
    // Urgent clearance if heavily pressured inside own defensive penalty box
    if (distToOwnGoal < 19 && ctx.nearestOpponentDist < 4.0) {
      return {
        moveTargetX: goalX,
        moveTargetZ: ctx.playerZ * 0.6,
        sprint: true,
        action: 'clear',
        aimCornerZ,
      };
    }

    // Shooting opportunity inside realistic range & angle
    if (distToGoal < 25 && Math.abs(ctx.playerZ) < 20) {
      const diffBoost = ctx.difficulty === 'world-class' ? 0.14 : ctx.difficulty === 'professional' ? 0.08 : 0.03;
      const closeBoost = distToGoal < 15 ? 0.28 : 0.06;
      if (rng() < diffBoost + closeBoost) {
        return {
          moveTargetX: goalX,
          moveTargetZ: aimCornerZ,
          sprint: true,
          action: 'shoot',
          aimCornerZ,
        };
      }
    }

    // Tactical forward pass when pressed or when an open runner is ahead
    const pressThreshold = ctx.difficulty === 'world-class' ? 4.8 : 3.8;
    const passChance = ctx.difficulty === 'world-class' ? 0.14 : ctx.difficulty === 'professional' ? 0.09 : 0.05;
    if (
      ctx.hasForwardPassOption &&
      ((ctx.nearestOpponentDist < pressThreshold && distToGoal > 13) || (distToGoal > 24 && rng() < passChance))
    ) {
      return {
        moveTargetX: goalX,
        moveTargetZ: ctx.playerZ,
        sprint: false,
        action: 'pass',
        aimCornerZ,
      };
    }

    // Drive forward toward opponent goal, steering laterally around closing defender
    let targetX = goalX - ctx.attackSign * 5.5;
    let targetZ = ctx.playerZ * 0.72; // gradually tuck toward central shooting lane
    if (ctx.nearestOpponentDist < 6.2 && ctx.nearestOpponentDx * ctx.attackSign > -0.5) {
      const evadeSign = ctx.nearestOpponentDz >= 0 ? -1 : 1;
      targetZ = Math.max(-HALF_WIDTH + 4, Math.min(HALF_WIDTH - 4, ctx.playerZ + evadeSign * 5.5));
      targetX = ctx.playerX + ctx.attackSign * 8;
    }

    return {
      moveTargetX: targetX,
      moveTargetZ: targetZ,
      sprint: distToGoal > 16 || ctx.nearestOpponentDist < 6.5,
      action: 'dribble',
      aimCornerZ,
    };
  }

  // 2. Primary chaser without the ball (press / intercept / tackle)
  if (ctx.isChaser) {
    const predBallX = ctx.ballX + ctx.ballVx * 0.24;
    const predBallZ = ctx.ballZ + ctx.ballVz * 0.24;
    const distToBall = Math.hypot(ctx.ballX - ctx.playerX, ctx.ballZ - ctx.playerZ);

    // If opponent has the ball and chaser is in tackle reach, attempt active tackle
    if (!ctx.teamHasBall && distToBall < 1.95) {
      const tackleRate = ctx.difficulty === 'world-class' ? 0.34 : ctx.difficulty === 'professional' ? 0.22 : 0.12;
      if (rng() < tackleRate) {
        return {
          moveTargetX: ctx.ballX,
          moveTargetZ: ctx.ballZ,
          sprint: true,
          action: 'tackle',
          aimCornerZ,
        };
      }
    }

    // Approach slightly goal-side of predicted ball spot
    const goalSideOffset = -ctx.attackSign * 0.65;
    return {
      moveTargetX: Math.max(-HALF_LENGTH + 1, Math.min(HALF_LENGTH - 1, predBallX + goalSideOffset)),
      moveTargetZ: Math.max(-HALF_WIDTH + 1, Math.min(HALF_WIDTH - 1, predBallZ)),
      sprint: !ctx.teamHasBall || distToBall > 8,
      action: 'position',
      aimCornerZ,
    };
  }

  // 3. Supporting teammates off the ball
  if (ctx.teamHasBall) {
    // Make forward attacking support runs
    const pushBias = ctx.attackSign * 11;
    const targetX = Math.max(-HALF_LENGTH + 5, Math.min(HALF_LENGTH - 5, ctx.baseX + ctx.ballX * 0.42 + pushBias));
    const targetZ = Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, ctx.baseZ * 0.92 + ctx.ballZ * 0.18));
    return {
      moveTargetX: targetX,
      moveTargetZ: targetZ,
      sprint: Math.abs(targetX - ctx.playerX) > 10,
      action: 'position',
      aimCornerZ,
    };
  }

  // Defending shape: drop goal-side and stay compact
  const defendPull = -ctx.attackSign * 7.5;
  const targetX = Math.max(-HALF_LENGTH + 4, Math.min(HALF_LENGTH - 4, ctx.baseX * 0.65 + ctx.ballX * 0.35 + defendPull));
  const targetZ = Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, ctx.baseZ * 0.68 + ctx.ballZ * 0.32));
  return {
    moveTargetX: targetX,
    moveTargetZ: targetZ,
    sprint: Math.hypot(targetX - ctx.playerX, targetZ - ctx.playerZ) > 12,
    action: 'position',
    aimCornerZ,
  };
}

export function computeGkTarget(
  team: 'home' | 'away',
  ballX: number,
  ballZ: number,
  ballVx: number,
  ballVz: number,
): { x: number; z: number } {
  const sign = team === 'home' ? 1 : -1;
  const ownGoalX = team === 'home' ? -HALF_LENGTH : HALF_LENGTH;
  const distFromGoal = Math.abs(ballX - ownGoalX);

  // Rush slightly off the line to cut down 1v1 angle when ball enters penalty box
  const stepOut = distFromGoal < 16 && Math.abs(ballZ) < 13
    ? Math.min(6.5, Math.max(2.0, (16 - distFromGoal) * 0.45 + 1.8))
    : 2.1;
  const targetX = ownGoalX + sign * stepOut;

  // Anticipate lateral ball trajectory
  const predZ = ballZ + ballVz * (Math.abs(ballVx) > 4 ? 0.18 : 0.08);
  const targetZ = Math.max(-HALF_GOAL_WIDTH + 0.45, Math.min(HALF_GOAL_WIDTH - 0.45, predZ * 0.58));
  return { x: targetX, z: targetZ };
}

export type ShotMode = 'normal' | 'finesse' | 'power';

export interface DribbleTouchInput {
  playerX: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  facing: number;
  ballX: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  driStat: number;
  isSprinting: boolean;
  lateralOffset: number;
  dt: number;
}

export function computeDribbleTouch(input: DribbleTouchInput): { vx: number; vz: number } {
  const fX = Math.cos(input.facing);
  const fZ = Math.sin(input.facing);
  const pX = -fZ;
  const pZ = fX;

  // Close control keeps ball tighter to boots; sprinting pushes slightly ahead for realistic knock-on space
  const driNorm = Math.max(0.4, Math.min(1, input.driStat / 100));
  const playerSpeed = Math.hypot(input.playerVx, input.playerVz);
  const leadDist = input.isSprinting
    ? 0.92 + (1 - driNorm) * 0.22
    : Math.min(0.68, 0.48 + playerSpeed * 0.025);

  const targetX = input.playerX + fX * leadDist + pX * input.lateralOffset;
  const targetZ = input.playerZ + fZ * leadDist + pZ * input.lateralOffset;

  const errX = targetX - input.ballX;
  const errZ = targetZ - input.ballZ;

  // Responsive touch spring (velocity-driven so ball rolls naturally across turf instead of teleporting)
  const stiffness = 10 + driNorm * 9;
  const desiredVx = input.playerVx * 1.03 + errX * stiffness;
  const desiredVz = input.playerVz * 1.03 + errZ * stiffness;

  const maxTouchSpeed = Math.max(8, playerSpeed * 1.45 + 6);
  const desiredSpd = Math.hypot(desiredVx, desiredVz);
  const clampScale = desiredSpd > maxTouchSpeed ? maxTouchSpeed / desiredSpd : 1;

  const blend = 1 - Math.exp(-(14 + driNorm * 10) * input.dt);
  return {
    vx: input.ballVx + (desiredVx * clampScale - input.ballVx) * blend,
    vz: input.ballVz + (desiredVz * clampScale - input.ballVz) * blend,
  };
}

export interface TackleContestCarrier {
  x: number;
  z: number;
  facing: number;
  dri: number;
  phy: number;
  isShielding: boolean;
}

export interface TackleContestTackler {
  x: number;
  z: number;
  vx: number;
  vz: number;
  def: number;
  phy: number;
  isLunging: boolean;
}

export interface TackleContestResult {
  outcome: 'won' | 'shielded' | 'missed';
  knockVx: number;
  knockVz: number;
  carrierStumble: number;
  tacklerStumble: number;
}

export function resolveTackleContest(
  carrier: TackleContestCarrier,
  tackler: TackleContestTackler,
  ballX: number,
  ballZ: number,
  rng: () => number = Math.random,
): TackleContestResult {
  const tacklerBallDist = Math.hypot(ballX - tackler.x, ballZ - tackler.z);
  const reach = tackler.isLunging ? 1.62 : 1.08;
  if (tacklerBallDist > reach) {
    return {
      outcome: 'missed',
      knockVx: 0,
      knockVz: 0,
      carrierStumble: 0,
      tacklerStumble: tackler.isLunging ? 0.28 : 0,
    };
  }

  // Check if tackler is trying to tackle directly through the carrier's shielded back
  const fX = Math.cos(carrier.facing);
  const fZ = Math.sin(carrier.facing);
  const toCarrierX = carrier.x - tackler.x;
  const toCarrierZ = carrier.z - tackler.z;
  const toCarrierLen = Math.hypot(toCarrierX, toCarrierZ) || 1;
  // Positive dot means tackler is behind carrier pushing toward carrier's back
  const behindDot = (toCarrierX / toCarrierLen) * fX + (toCarrierZ / toCarrierLen) * fZ;
  if (behindDot > 0.55 && tacklerBallDist > 0.72) {
    return {
      outcome: 'shielded',
      knockVx: fX * 3.2,
      knockVz: fZ * 3.2,
      carrierStumble: 0,
      tacklerStumble: 0.3,
    };
  }

  const carrierBallDist = Math.hypot(ballX - carrier.x, ballZ - carrier.z);
  const closerBonus = tacklerBallDist < carrierBallDist ? 16 : 0;

  const holdScore =
    carrier.dri * 0.52 +
    carrier.phy * 0.48 +
    (carrier.isShielding ? 20 : 0);
  const tackleScore =
    tackler.def * 0.58 +
    tackler.phy * 0.42 +
    (tackler.isLunging ? 18 : 6) +
    closerBonus;

  const roll = (rng() - 0.5) * 20;
  if (tackleScore + roll >= holdScore) {
    // Dispossession! Knock the ball physically into open space in the tackle direction
    const tvLen = Math.hypot(tackler.vx, tackler.vz);
    let dirX = tvLen > 0.4 ? tackler.vx / tvLen : (ballX - tackler.x) / (tacklerBallDist || 1);
    let dirZ = tvLen > 0.4 ? tackler.vz / tvLen : (ballZ - tackler.z) / (tacklerBallDist || 1);
    const norm = Math.hypot(dirX, dirZ) || 1;
    dirX /= norm;
    dirZ /= norm;

    const knockSpeed = tackler.isLunging ? 8.2 : 4.8;
    return {
      outcome: 'won',
      knockVx: dirX * knockSpeed,
      knockVz: dirZ * knockSpeed,
      carrierStumble: 0.46,
      tacklerStumble: 0.08,
    };
  }

  return {
    outcome: 'shielded',
    knockVx: fX * 2.8,
    knockVz: fZ * 2.8,
    carrierStumble: 0,
    tacklerStumble: tackler.isLunging ? 0.38 : 0.24,
  };
}

export function computeShotVelocity(
  shooterX: number,
  shooterZ: number,
  targetGoalX: number,
  aimDirX: number,
  aimDirZ: number,
  power01: number,
  shootingStat: number,
  shotModeOrFinesse: ShotMode | boolean,
  rng: () => number = Math.random,
): { vx: number; vy: number; vz: number; spinY: number } {
  const mode: ShotMode =
    typeof shotModeOrFinesse === 'boolean'
      ? shotModeOrFinesse
        ? 'finesse'
        : 'normal'
      : shotModeOrFinesse;

  const clampedPower = Math.max(0.15, Math.min(1, power01));
  const statFactor = 0.84 + (shootingStat / 100) * 0.28; // 80 SHO -> 1.064, 94 SHO -> 1.103
  const modeSpeedMult = mode === 'power' ? 1.28 : mode === 'finesse' ? 0.96 : 1.0;
  const baseSpeed = (18 + clampedPower * 21) * statFactor * modeSpeedMult;

  // Blend player aim with automatic goal mouth target (FIFA Semi-Assisted shooting)
  const toGoalX = targetGoalX - shooterX;
  const toGoalZ = (Math.max(-HALF_GOAL_WIDTH * 0.88, Math.min(HALF_GOAL_WIDTH * 0.88, aimDirZ * 4.8))) - shooterZ;
  const goalDist = Math.hypot(toGoalX, toGoalZ) || 1;
  const gx = toGoalX / goalDist;
  const gz = toGoalZ / goalDist;

  const aimLen = Math.hypot(aimDirX, aimDirZ) || 1;
  const ax = aimDirX / aimLen;
  const az = aimDirZ / aimLen;

  // Use 72% goal-directed vector + 28% raw aim when facing roughly toward goal
  const facingGoal = gx * ax + gz * az > 0.2;
  let dirX = facingGoal ? gx * 0.72 + ax * 0.28 : ax;
  let dirZ = facingGoal ? gz * 0.72 + az * 0.28 : az;

  // Slight human variance reduced by shooting stat
  const spread = ((100 - shootingStat) / 100) * 0.08 * (rng() - 0.5);
  dirZ += spread;
  const norm = Math.hypot(dirX, dirZ) || 1;
  dirX /= norm;
  dirZ /= norm;

  const loft =
    mode === 'finesse'
      ? 4.2 + clampedPower * 4.8
      : mode === 'power'
        ? 1.9 + clampedPower * 4.1
        : 2.4 + clampedPower * 6.4;

  // Finesse curves inward toward far post; Power Shot drives straight & heavy
  const spinY =
    mode === 'finesse'
      ? (shooterZ > 0 ? -1 : 1) * (targetGoalX > 0 ? 1 : -1) * (12 + clampedPower * 7)
      : mode === 'power'
        ? (rng() - 0.5) * 1.4
        : (rng() - 0.5) * 3.5;

  return {
    vx: dirX * baseSpeed,
    vy: loft,
    vz: dirZ * baseSpeed,
    spinY,
  };
}

export interface SkillMoveProfile {
  type: SkillMoveType;
  label: string;
  duration: number;
  speedBoost: number;
  lateralShift: number;
  minSkillRating: number;
}

export const SKILL_MOVE_PROFILES: Record<SkillMoveType, SkillMoveProfile> = {
  ballroll: {
    type: 'ballroll',
    label: 'Ball Roll',
    duration: 0.34,
    speedBoost: 1.08,
    lateralShift: 1.15,
    minSkillRating: 1,
  },
  stepover: {
    type: 'stepover',
    label: 'Stepover Burst',
    duration: 0.44,
    speedBoost: 1.32,
    lateralShift: 0.65,
    minSkillRating: 2,
  },
  roulette: {
    type: 'roulette',
    label: '360 Roulette',
    duration: 0.52,
    speedBoost: 1.24,
    lateralShift: 0.9,
    minSkillRating: 3,
  },
  elastico: {
    type: 'elastico',
    label: 'Elastico Whip',
    duration: 0.48,
    speedBoost: 1.38,
    lateralShift: 1.45,
    minSkillRating: 4,
  },
};

export function getSkillMoveProfile(type: SkillMoveType): SkillMoveProfile {
  return SKILL_MOVE_PROFILES[type];
}

// ================= ULTIMATE TEAM & MARKET LOGIC =================

export function calculateQuickSellValue(card: PlayerCard): number {
  if (card.rarity === 'icon') return 15000;
  if (card.rarity === 'totw') return 6500;
  if (card.ovr >= 86) return 2400;
  if (card.rarity === 'gold') return Math.max(300, Math.round(card.ovr * 8));
  if (card.rarity === 'silver') return Math.max(150, Math.round(card.ovr * 3));
  return 65;
}

export function calculateTeamRating(cards: PlayerCard[]): number {
  if (cards.length === 0) return 0;
  const avg = cards.reduce((sum, c) => sum + c.ovr, 0) / cards.length;
  return Math.round(avg);
}

export function calculateTeamChemistry(
  squadCards: PlayerCard[],
  formation: FormationName,
): number {
  if (squadCards.length === 0) return 0;
  const slots = FORMATION_SLOTS[formation];
  let chem = 0;

  squadCards.forEach((card, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    // Position match bonus (0-4 points per player)
    if (card.position === slot.role) {
      chem += 4;
    } else if (
      (card.posGroup === 'DEF' && (slot.role === 'LB' || slot.role === 'CB' || slot.role === 'RB')) ||
      (card.posGroup === 'MID' && (slot.role === 'CDM' || slot.role === 'CM' || slot.role === 'CAM')) ||
      (card.posGroup === 'FWD' && (slot.role === 'LW' || slot.role === 'ST' || slot.role === 'RW'))
    ) {
      chem += 2.5;
    } else {
      chem += 1;
    }

    // League & nation links with squad mates
    const leagueLinks = squadCards.filter((other) => other.id !== card.id && other.league === card.league).length;
    const nationLinks = squadCards.filter((other) => other.id !== card.id && other.nationality === card.nationality).length;
    const iconBonus = card.rarity === 'icon' ? 5 : 0;
    chem += Math.min(5, leagueLinks * 1.1 + nationLinks * 1.4 + iconBonus);
  });

  return Math.min(100, Math.round(chem));
}

export function generatePackCards(
  packType: PackType,
  rng: () => number = Math.random,
): PlayerCard[] {
  const packDef = PACK_CATALOG.find((p) => p.id === packType) ?? PACK_CATALOG[0];
  const guaranteedPool = ALL_PLAYER_CARDS.filter((c) => {
    if (packType === 'legend') return c.ovr >= 88 || c.rarity === 'icon' || c.rarity === 'totw';
    if (packType === 'mega') return c.ovr >= 85;
    if (packType === 'gold') return c.ovr >= 80;
    if (packType === 'silver') return c.ovr >= 70 && c.ovr <= 82;
    return c.ovr >= 62 && c.ovr <= 74;
  });

  const secondaryPool = ALL_PLAYER_CARDS.filter((c) => {
    if (packType === 'legend') return c.ovr >= 82;
    if (packType === 'mega') return c.ovr >= 78;
    if (packType === 'gold') return c.ovr >= 74;
    if (packType === 'silver') return c.ovr >= 64 && c.ovr <= 78;
    return c.ovr <= 73;
  });

  const picked: PlayerCard[] = [];
  const usedIds = new Set<string>();

  // First card is the walkout / guaranteed highlight
  const firstPool = guaranteedPool.length > 0 ? guaranteedPool : ALL_PLAYER_CARDS;
  const firstCard = firstPool[Math.floor(rng() * firstPool.length)];
  picked.push(firstCard);
  usedIds.add(firstCard.id);

  const pool = secondaryPool.length > 0 ? secondaryPool : ALL_PLAYER_CARDS;
  let guard = 0;
  while (picked.length < packDef.cardCount && guard < 100) {
    guard++;
    const candidate = pool[Math.floor(rng() * pool.length)];
    if (!usedIds.has(candidate.id) || guard > 60) {
      picked.push(candidate);
      usedIds.add(candidate.id);
    }
  }

  // Sort highest OVR first for dramatic walkout presentation
  return picked.sort((a, b) => b.ovr - a.ovr);
}

export function generateInitialMarket(rng: () => number = Math.random): MarketListing[] {
  const uniqueCards = new Map<string, PlayerCard>();
  for (const c of ALL_PLAYER_CARDS) {
    if (!uniqueCards.has(c.id)) uniqueCards.set(c.id, c);
  }
  const list = Array.from(uniqueCards.values());
  const shuffled = [...list].sort(() => rng() - 0.5).slice(0, 36);

  return shuffled.map((card, i) => {
    const variance = 0.88 + rng() * 0.28;
    const buyNowPrice = Math.max(250, Math.round((card.basePrice * variance) / 50) * 50);
    const currentBid = Math.max(150, Math.round((buyNowPrice * 0.78) / 50) * 50);
    return {
      listingId: `mkt_${card.id}_${i}`,
      card,
      buyNowPrice,
      currentBid,
      sellerName: ['RetroFC', 'Galactico09', 'HighburyXI', 'SanSiroKings', 'BavariaClub'][i % 5],
      expiresInMin: 12 + Math.floor(rng() * 48),
    };
  });
}

export function createStarterUltimateTeam(rng: () => number = Math.random): UltimateTeamState {
  // Give a balanced starter XI (1 GK, 4 DEF, 3 MID, 3 FWD) with 1 gold captain & silver/bronze gems
  const starterIds = [
    'brz_2', // GK
    'sil_6', // LB
    'sil_7', // CB
    'brz_3', // CB
    'sil_1', // RB
    'sil_8', // CDM
    'sil_5', // CM
    'sil_3', // CAM
    'sil_4', // LW
    'sil_9', // ST
    'sil_2', // ST/RW
  ];

  const byId = new Map(ALL_PLAYER_CARDS.map((c) => [c.id, c]));
  const clubPlayers: OwnedPlayer[] = starterIds.map((id, idx) => {
    const card = byId.get(id) ?? ALL_PLAYER_CARDS[idx];
    return {
      instanceId: `own_starter_${idx}_${id}`,
      card,
      acquiredAt: Date.now(),
      goalsScored: 0,
      matchesPlayed: 0,
    };
  });

  // Add one marquee 85+ retro loan/captain gift to club so player starts excited!
  const marquee = ALL_PLAYER_CARDS.find((c) => c.name === 'Fernando Torres') ?? ALL_PLAYER_CARDS[0];
  const marqueeOwned: OwnedPlayer = {
    instanceId: 'own_starter_marquee',
    card: marquee,
    acquiredAt: Date.now(),
    goalsScored: 0,
    matchesPlayed: 0,
  };
  clubPlayers.push(marqueeOwned);

  // Swap marquee into ST slot (index 9)
  const activeSquad = clubPlayers.slice(0, 11).map((p) => p.instanceId);
  activeSquad[9] = marqueeOwned.instanceId;

  return {
    clubName: 'Golden Era XI',
    coins: 12500, // Enough to buy a Gold Pack or bid on the Transfer Market right away!
    formation: '4-3-3',
    clubPlayers,
    activeSquad,
    unopenedPacks: ['gold', 'silver'],
    transferMarket: generateInitialMarket(rng),
    futWins: 0,
    futLosses: 0,
    futDraws: 0,
  };
}

export function buildClubFromUltimateTeam(ut: UltimateTeamState): RetroClub {
  const playerMap = new Map(ut.clubPlayers.map((p) => [p.instanceId, p.card]));
  const lineup: PlayerCard[] = ut.activeSquad.map(
    (id, idx) => playerMap.get(id) ?? ALL_PLAYER_CARDS[idx],
  );
  const ovr = calculateTeamRating(lineup);
  const att = calculateTeamRating(lineup.slice(8, 11));
  const mid = calculateTeamRating(lineup.slice(5, 8));
  const def = calculateTeamRating(lineup.slice(0, 5));

  return {
    id: 'fut_user_club',
    name: ut.clubName || 'Golden Era XI',
    shortCode: (ut.clubName || 'FUT').slice(0, 3).toUpperCase(),
    league: 'Premier League',
    eraSeason: '2014/15',
    ovr,
    att,
    mid,
    def,
    primaryColor: '#d4af37',
    secondaryColor: '#0f172a',
    shortsColor: '#0f172a',
    socksColor: '#d4af37',
    formation: ut.formation,
    players: lineup,
  };
}

// ================= TOURNAMENT BRACKET LOGIC =================

export function createTournamentBracket(
  name: string,
  userClubId: string,
  rng: () => number = Math.random,
): TournamentState {
  const others = RETRO_CLUBS.filter((c) => c.id !== userClubId).sort(() => rng() - 0.5).slice(0, 7);
  const participants = [userClubId, ...others.map((c) => c.id)];

  // 4 Quarterfinal matches (round 0)
  const matches: TournamentMatch[] = [];
  for (let i = 0; i < 4; i++) {
    matches.push({
      id: `qf_${i}`,
      round: 0,
      homeClubId: participants[i * 2],
      awayClubId: participants[i * 2 + 1],
      played: false,
    });
  }

  return {
    id: `tourn_${Date.now()}`,
    name,
    userClubId,
    currentRound: 0,
    eliminated: false,
    matches,
  };
}

export function advanceTournamentRound(
  tournament: TournamentState,
  userMatchId: string,
  userHomeGoals: number,
  userAwayGoals: number,
  rng: () => number = Math.random,
): TournamentState {
  const clubMap = new Map(RETRO_CLUBS.map((c) => [c.id, c]));
  const updatedMatches = tournament.matches.map((m) => ({ ...m }));

  // Resolve all matches in currentRound
  const roundMatches = updatedMatches.filter((m) => m.round === tournament.currentRound);
  const roundWinners: string[] = [];
  let userEliminated = tournament.eliminated;

  for (const m of roundMatches) {
    if (m.id === userMatchId) {
      let hg = userHomeGoals;
      let ag = userAwayGoals;
      // Tiebreaker simulation (penalties) if knockout draw
      if (hg === ag) {
        if (rng() > 0.45) hg += 1;
        else ag += 1;
      }
      m.homeGoals = hg;
      m.awayGoals = ag;
      m.winnerId = hg > ag ? m.homeClubId : m.awayClubId;
      m.played = true;
      if (m.winnerId !== tournament.userClubId) {
        userEliminated = true;
      }
      roundWinners.push(m.winnerId);
    } else if (!m.played) {
      const homeOvr = clubMap.get(m.homeClubId)?.ovr ?? 84;
      const awayOvr = clubMap.get(m.awayClubId)?.ovr ?? 84;
      const homeEdge = (homeOvr - awayOvr) * 0.06;
      let hg = Math.max(0, Math.round(1.2 + homeEdge + (rng() - 0.35) * 2.2));
      let ag = Math.max(0, Math.round(1.1 - homeEdge + (rng() - 0.35) * 2.2));
      if (hg === ag) {
        if (rng() + homeEdge * 0.2 > 0.5) hg += 1;
        else ag += 1;
      }
      m.homeGoals = hg;
      m.awayGoals = ag;
      m.winnerId = hg > ag ? m.homeClubId : m.awayClubId;
      m.played = true;
      roundWinners.push(m.winnerId);
    } else if (m.winnerId) {
      roundWinners.push(m.winnerId);
    }
  }

  const nextRound = tournament.currentRound + 1;
  let championId = tournament.championId;

  if (nextRound <= 2 && roundWinners.length >= 2) {
    const prefix = nextRound === 1 ? 'sf' : 'final';
    for (let i = 0; i < roundWinners.length; i += 2) {
      updatedMatches.push({
        id: `${prefix}_${i / 2}`,
        round: nextRound,
        homeClubId: roundWinners[i],
        awayClubId: roundWinners[i + 1],
        played: false,
      });
    }
  } else if (nextRound === 3 && roundWinners.length === 1) {
    championId = roundWinners[0];
  }

  return {
    ...tournament,
    currentRound: nextRound,
    eliminated: userEliminated,
    championId,
    matches: updatedMatches,
  };
}
