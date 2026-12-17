import * as pc from 'playcanvas';
import { buildStadium } from './stadium-generator.js';
import './styles.css';

const canvas = document.querySelector('#game-canvas');
const loading = document.querySelector('#loading');
const errorPanel = document.querySelector('#error-panel');
const statusLabel = document.querySelector('#render-status');
const fpsLabel = document.querySelector('#fps-value');

if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The PlayCanvas canvas element was not found.');
}

async function startGame() {
    try {
        const device = await pc.createGraphicsDevice(canvas, {
            deviceTypes: [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2],
            antialias: true,
            powerPreference: 'high-performance'
        });

        const options = new pc.AppOptions();
        options.graphicsDevice = device;
        options.componentSystems = [
            pc.RenderComponentSystem,
            pc.CameraComponentSystem,
            pc.LightComponentSystem
        ];

        const app = new pc.AppBase(canvas);
        app.init(options);
        app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
        app.setCanvasResolution(pc.RESOLUTION_AUTO);
        app.maxDeltaTime = 0.1;

        const camera = new pc.Entity('Gameplay camera');
        camera.addComponent('camera', {
            fov: 58,
            nearClip: 0.1,
            farClip: 500,
            clearColor: new pc.Color(0.035, 0.055, 0.075)
        });
        app.root.addChild(camera);

        const stadium = buildStadium(app);
        const player = stadium.player;
        const ball = stadium.ball;
        const ballVelocity = new pc.Vec3();
        const facing = new pc.Vec3(1, 0, 0);
        const keys = new Set();
        const touchKeys = new Set();
        const target = new pc.Vec3();
        const cameraPosition = new pc.Vec3();
        const ballPosition = new pc.Vec3();
        const playerPosition = new pc.Vec3();

        const homeScoreLabel = document.querySelector('#home-score');
        const awayScoreLabel = document.querySelector('#away-score');
        const clockLabel = document.querySelector('#match-clock');
        const goalBanner = document.querySelector('#goal-banner');
        const goalText = document.querySelector('#goal-text');
        const possessionLabel = document.querySelector('#possession-label');
        const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

        let homeScore = 0;
        let awayScore = 0;
        let matchSeconds = 0;
        let azimuth = 42;
        let elevation = 28;
        let radius = 190;
        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        let nightMode = false;
        let paused = false;
        let frameCounter = 0;
        let fpsElapsed = 0;
        let elapsed = 0;
        let kickPressed = false;
        let passPressed = false;
        let goalTimer = 0;
        let followPlayer = true;
        let matchFinished = false;
        let ballControlled = true;
        let possessionTime = 0;
        let previousBallX = -2.8;

        player.setPosition(-4, 0, 0);
        ball.setPosition(-2.8, 0.58, 0);

        function formatClock(seconds) {
            const whole = Math.floor(seconds);
            const minutes = Math.floor(whole / 60);
            const secs = whole % 60;
            return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
        }

        function updateScoreboard() {
            homeScoreLabel.textContent = String(homeScore);
            awayScoreLabel.textContent = String(awayScore);
            clockLabel.textContent = formatClock(matchSeconds);
        }

        function resetKickoff() {
            player.setPosition(-4, 0, 0);
            facing.set(1, 0, 0);
            player.setEulerAngles(0, 0, 0);
            ball.setPosition(-2.8, 0.58, 0);
            ballVelocity.set(0, 0, 0);
            ballControlled = true;
            goalTimer = 0;
            goalBanner.classList.remove('is-visible');
            previousBallX = -2.8;
        }

        function showGoal(message) {
            goalText.textContent = message;
            goalBanner.classList.add('is-visible');
            goalTimer = 2.4;
            ballControlled = false;
            ballVelocity.set(0, 0, 0);
        }

        function registerGoal(team) {
            if (team === 'home') {
                homeScore += 1;
                showGoal('GOAL! HOME FC');
            } else {
                awayScore += 1;
                showGoal('GOAL! AWAY FC');
            }
            updateScoreboard();
        }

        function updateCamera() {
            if (followPlayer) {
                playerPosition.copy(player.getPosition());
                cameraPosition.set(
                    playerPosition.x - facing.x * 22 + facing.z * 7,
                    13.5,
                    playerPosition.z - facing.z * 22 - facing.x * 7
                );
                camera.setPosition(cameraPosition.x, cameraPosition.y, cameraPosition.z);
                target.set(
                    playerPosition.x + facing.x * 7,
                    2.1,
                    playerPosition.z + facing.z * 7
                );
                camera.lookAt(target);
                return;
            }

            const az = azimuth * Math.PI / 180;
            const el = elevation * Math.PI / 180;
            const horizontal = Math.cos(el) * radius;
            camera.setPosition(
                target.x + Math.sin(az) * horizontal,
                target.y + Math.sin(el) * radius,
                target.z + Math.cos(az) * horizontal
            );
            camera.lookAt(target);
        }

        function selectCamera(mode) {
            if (mode === 'gameplay') {
                followPlayer = true;
            } else {
                followPlayer = false;
                if (mode === 'broadcast') {
                    azimuth = 42; elevation = 28; radius = 190;
                    target.set(0, 7, 0);
                } else if (mode === 'aerial') {
                    azimuth = 0; elevation = 69; radius = 205;
                    target.set(0, 0, 0);
                } else if (mode === 'touchline') {
                    azimuth = 72; elevation = 15; radius = 168;
                    target.set(0, 5, 0);
                }
            }
            updateCamera();
            document.querySelectorAll('[data-camera]').forEach((button) => {
                button.classList.toggle('is-active', button.dataset.camera === mode);
            });
        }

        function isPressed(code) {
            return keys.has(code) || touchKeys.has(code);
        }

        function keyDown(event) {
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
                event.preventDefault();
            }
            if (event.repeat) return;
            keys.add(event.code);
            if (event.code === 'Space') kickPressed = true;
            if (event.code === 'KeyF') passPressed = true;
            if (event.code === 'KeyC') selectCamera('gameplay');
        }

        function keyUp(event) {
            keys.delete(event.code);
        }

        window.addEventListener('keydown', keyDown);
        window.addEventListener('keyup', keyUp);
        window.addEventListener('blur', () => {
            keys.clear();
            touchKeys.clear();
        });

        document.querySelectorAll('[data-move]').forEach((button) => {
            const code = button.dataset.move;
            const start = (event) => {
                event.preventDefault();
                touchKeys.add(code);
                button.classList.add('is-pressed');
                button.setPointerCapture?.(event.pointerId);
            };
            const stop = () => {
                touchKeys.delete(code);
                button.classList.remove('is-pressed');
            };
            button.addEventListener('pointerdown', start);
            button.addEventListener('pointerup', stop);
            button.addEventListener('pointercancel', stop);
            button.addEventListener('lostpointercapture', stop);
        });

        const shootButton = document.querySelector('#shoot-button');
        shootButton.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            kickPressed = true;
            shootButton.classList.add('is-pressed');
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
            shootButton.addEventListener(type, () => shootButton.classList.remove('is-pressed'));
        });

        let orbitPointer = false;
        canvas.addEventListener('pointerdown', (event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            orbitPointer = true;
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
            if (event.pointerType === 'mouse') canvas.setPointerCapture(event.pointerId);
        });

        canvas.addEventListener('pointermove', (event) => {
            if (!dragging || !orbitPointer || followPlayer) return;
            azimuth -= (event.clientX - lastX) * 0.22;
            elevation = clamp(elevation + (event.clientY - lastY) * 0.16, 8, 78);
            lastX = event.clientX;
            lastY = event.clientY;
            updateCamera();
        });

        const stopDragging = () => {
            dragging = false;
            orbitPointer = false;
        };
        canvas.addEventListener('pointerup', stopDragging);
        canvas.addEventListener('pointercancel', stopDragging);
        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            if (followPlayer) return;
            radius = clamp(radius + event.deltaY * 0.08, 95, 270);
            updateCamera();
        }, { passive: false });

        document.querySelectorAll('[data-camera]').forEach((button) => {
            button.addEventListener('click', () => selectCamera(button.dataset.camera));
        });

        document.querySelectorAll('[data-quality]').forEach((button) => {
            button.addEventListener('click', () => {
                const quality = button.dataset.quality;
                const pixelRatio = quality === 'low' ? 1 : quality === 'high' ? 1.5 : 1.15;
                app.graphicsDevice.maxPixelRatio = pixelRatio;
                app.resizeCanvas();
                document.querySelectorAll('[data-quality]').forEach((item) => {
                    item.classList.toggle('is-active', item === button);
                });
                statusLabel.textContent = `RENDER: ${quality.toUpperCase()}`;
            });
        });

        document.querySelector('#day-night').addEventListener('click', (event) => {
            nightMode = !nightMode;
            stadium.sun.light.intensity = nightMode ? 0.22 : 1.55;
            stadium.sun.light.color = nightMode
                ? new pc.Color(0.42, 0.56, 0.82)
                : new pc.Color(1.0, 0.92, 0.78);
            app.scene.ambientLight = nightMode
                ? new pc.Color(0.07, 0.10, 0.17)
                : new pc.Color(0.38, 0.43, 0.48);
            event.currentTarget.classList.toggle('is-active', nightMode);
            event.currentTarget.textContent = nightMode ? '☾ NIGHT' : '☀ DAY';
        });

        document.querySelector('#pause-scene').addEventListener('click', (event) => {
            paused = !paused;
            event.currentTarget.classList.toggle('is-active', paused);
            event.currentTarget.textContent = paused ? '▶ RESUME' : 'Ⅱ PAUSE';
        });

        document.querySelector('#reset-camera').addEventListener('click', () => selectCamera('gameplay'));
        document.querySelector('#restart-match').addEventListener('click', () => {
            homeScore = 0;
            awayScore = 0;
            matchSeconds = 0;
            matchFinished = false;
            updateScoreboard();
            resetKickoff();
        });

        updateCamera();
        updateScoreboard();

        app.on('update', (dt) => {
            if (!paused && !matchFinished) {
                elapsed += dt;
                matchSeconds = Math.min(5400, matchSeconds + dt * 30);
                updateScoreboard();

                const moveX = (isPressed('KeyW') || isPressed('ArrowUp') ? 1 : 0)
                    - (isPressed('KeyS') || isPressed('ArrowDown') ? 1 : 0);
                const moveZ = (isPressed('KeyD') || isPressed('ArrowRight') ? 1 : 0)
                    - (isPressed('KeyA') || isPressed('ArrowLeft') ? 1 : 0);
                const movement = new pc.Vec3(moveX, 0, moveZ);

                player.getPosition(playerPosition);
                if (Math.hypot(moveX, moveZ) > 0) {
                    movement.normalize();
                    facing.copy(movement);
                    const sprinting = isPressed('ShiftLeft') || isPressed('ShiftRight');
                    const speed = sprinting ? 10.2 : 6.5;
                    playerPosition.x = clamp(playerPosition.x + movement.x * speed * dt, -50.8, 50.8);
                    playerPosition.z = clamp(playerPosition.z + movement.z * speed * dt, -32.5, 32.5);
                    player.setPosition(playerPosition.x, playerPosition.y, playerPosition.z);
                    player.setEulerAngles(0, Math.atan2(-facing.z, facing.x) * 180 / Math.PI, 0);
                }

                ballPosition.copy(ball.getPosition());
                const dx = ballPosition.x - playerPosition.x;
                const dz = ballPosition.z - playerPosition.z;
                const distanceToBall = Math.hypot(dx, dz);

                if ((kickPressed || passPressed) && distanceToBall <= 2.7 && ballControlled) {
                    const power = kickPressed ? 29 : 17;
                    ballVelocity.set(facing.x * power, kickPressed ? 4.4 : 1.3, facing.z * power);
                    ballControlled = false;
                    possessionTime = 0;
                }
                kickPressed = false;
                passPressed = false;

                if (ballControlled) {
                    const controlDistance = 1.12;
                    ball.setPosition(
                        playerPosition.x + facing.x * controlDistance,
                        0.58,
                        playerPosition.z + facing.z * controlDistance
                    );
                    ball.rotate(0, dt * 95, 0);
                    possessionTime += dt;
                } else {
                    ballVelocity.y -= 9.81 * dt;
                    ballPosition.x += ballVelocity.x * dt;
                    ballPosition.y += ballVelocity.y * dt;
                    ballPosition.z += ballVelocity.z * dt;

                    if (ballPosition.y < 0.58) {
                        ballPosition.y = 0.58;
                        if (ballVelocity.y < -1.2) ballVelocity.y = -ballVelocity.y * 0.28;
                        else ballVelocity.y = 0;
                        const friction = Math.exp(-1.45 * dt);
                        ballVelocity.x *= friction;
                        ballVelocity.z *= friction;
                    }
                    ballPosition.x = clamp(ballPosition.x, -57, 57);
                    ballPosition.z = clamp(ballPosition.z, -39, 39);
                    ball.setPosition(ballPosition);
                    ball.rotate(ballVelocity.z * dt * 8, 0, -ballVelocity.x * dt * 8);

                    const speed = Math.hypot(ballVelocity.x, ballVelocity.z);
                    const nearPlayer = Math.hypot(ballPosition.x - playerPosition.x, ballPosition.z - playerPosition.z);
                    if (speed < 3.6 && nearPlayer < 1.8) {
                        ballControlled = true;
                        ballVelocity.set(0, 0, 0);
                    }
                }

                // A simple keeper reads the ball when it enters the penalty area.
                const keeper = stadium.opponents[0];
                const keeperPosition = keeper.getPosition();
                const keeperTargetZ = ballPosition.x > 32 ? clamp(ballPosition.z * 0.62, -2.7, 2.7) : 0;
                keeper.setPosition(48, 0, keeperPosition.z + clamp(keeperTargetZ - keeperPosition.z, -3.2 * dt, 3.2 * dt));

                if (!ballControlled) {
                    const defender = stadium.opponents[6];
                    const defenderPosition = defender.getPosition();
                    const toPlayerX = playerPosition.x - defenderPosition.x;
                    const toPlayerZ = playerPosition.z - defenderPosition.z;
                    const defenderDistance = Math.hypot(toPlayerX, toPlayerZ);
                    if (defenderDistance > 2.7 && defenderDistance < 34) {
                        const speed = 3.1;
                        defender.setPosition(
                            defenderPosition.x + (toPlayerX / defenderDistance) * speed * dt,
                            0,
                            defenderPosition.z + (toPlayerZ / defenderDistance) * speed * dt
                        );
                    }
                }

                if (goalTimer <= 0 && ballPosition.x >= 52.8 && Math.abs(ballPosition.z) <= 3.65 && ballPosition.y <= 2.55) {
                    registerGoal('home');
                } else if (goalTimer <= 0 && ballPosition.x <= -52.8 && Math.abs(ballPosition.z) <= 3.65 && ballPosition.y <= 2.55) {
                    registerGoal('away');
                }

                if (goalTimer > 0) {
                    goalTimer -= dt;
                    if (goalTimer <= 0) resetKickoff();
                }

                if (matchSeconds >= 5400) {
                    matchFinished = true;
                    showGoal('FULL TIME');
                    goalText.textContent = `FULL TIME · ${homeScore} — ${awayScore}`;
                }

                if (followPlayer) updateCamera();
                possessionLabel.textContent = ballControlled ? 'POSSESSION: HOME' : 'BALL IN PLAY';
                document.querySelector('#match-clock').textContent = formatClock(matchSeconds);
            }

            frameCounter += 1;
            fpsElapsed += dt;
            if (fpsElapsed >= 0.5) {
                fpsLabel.textContent = String(Math.round(frameCounter / fpsElapsed));
                frameCounter = 0;
                fpsElapsed = 0;
            }
        });

        window.addEventListener('resize', () => app.resizeCanvas());
        app.start();

        statusLabel.textContent = device.isWebGPU ? 'WEBGPU ACTIVE' : 'WEBGL2 ACTIVE';
        loading.classList.add('is-hidden');
        document.querySelector('#scene-ready').textContent = 'MATCH ENGINE READY';
        document.querySelector('#scene-ready').classList.add('is-ready');
    } catch (error) {
        console.error(error);
        loading.classList.add('is-hidden');
        errorPanel.classList.add('is-visible');
        errorPanel.querySelector('[data-error-message]').textContent =
            error instanceof Error ? error.message : 'Unknown graphics initialization error';
    }
}

startGame();
