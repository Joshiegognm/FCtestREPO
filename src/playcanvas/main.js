import * as pc from 'playcanvas';
import { animatePlayerUnit, buildStadium } from './stadium-generator.js';
import { ACTION_LABELS, DEFAULT_BINDINGS, actionForCode, formatCode, loadBindings, saveBindings } from './controls.js';
import { CLUBS, LEAGUES, SEASONS, TOURNAMENTS, clubsForLeague } from './football-data.js';
import { addToSquad, awardMatch, buyMarketPlayer, getMarketListings, listCardForSale, loadProfile, openPack, removeFromSquad } from './ultimate-team.js';
import './styles.css';

const canvas = document.querySelector('#game-canvas');
const loading = document.querySelector('#loading');
const errorPanel = document.querySelector('#error-panel');
const statusLabel = document.querySelector('#render-status');
const fpsLabel = document.querySelector('#fps-value');
const profile = loadProfile();
let bindings = loadBindings();
let captureAction = null;
let selectedSeason = '2023/24';
let selectedTournament = 'continental-cup';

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
        const homeNameLabel = document.querySelector('#home-team-name');
        const awayNameLabel = document.querySelector('#away-team-name');
        const gameHub = document.querySelector('#game-hub');
        const hubMessage = document.querySelector('#hub-message');
        const utMessage = document.querySelector('#ut-message');
        let homeClubName = 'Manchester United';
        let awayClubName = 'Liverpool';
        let rewardGranted = false;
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
        let passKind = 'ground';
        let skillPressed = null;
        let skillCooldown = 0;
        let skillActive = 0;
        let goalTimer = 0;
        let followPlayer = true;
        let matchFinished = false;
        let ballControlled = true;
        let awayHasBall = false;
        let possessionTime = 0;
        let previousBallX = -2.8;
        let powerShotPressed = false;
        let tackleCooldown = 0;
        let dribbleTouchTimer = 0;
        const mouseDirection = new pc.Vec3();
        let mouseActive = false;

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
            awayHasBall = false;
            powerShotPressed = false;
            tackleCooldown = 0;
            dribbleTouchTimer = 0;
            goalTimer = 0;
            goalBanner.classList.remove('is-visible');
            previousBallX = -2.8;
        }

        function showGoal(message) {
            goalText.textContent = message;
            goalBanner.classList.add('is-visible');
            goalTimer = 2.4;
            ballControlled = false;
            awayHasBall = false;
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

        function isPressed(action) {
            const code = bindings[action];
            const touchFallback = {
                moveUp: 'KeyW', moveDown: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD'
            }[action];
            return Boolean(code && (keys.has(code) || touchKeys.has(code)))
                || Boolean(touchFallback && touchKeys.has(touchFallback));
        }

        function keyDown(event) {
            if (captureAction) {
                event.preventDefault();
                if (event.code !== 'Escape' || captureAction === 'pause') {
                    const conflicting = Object.keys(bindings).find((action) => action !== captureAction && bindings[action] === event.code);
                    if (conflicting) bindings[conflicting] = 'Unbound';
                    bindings[captureAction] = event.code;
                    saveBindings(bindings);
                }
                captureAction = null;
                renderControlBindings();
                return;
            }

            const action = actionForCode(event.code, bindings);
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)
                || ['shoot', 'pass', 'throughPass', 'lobPass'].includes(action)) {
                event.preventDefault();
            }
            if (event.repeat) return;
            keys.add(event.code);
            if (action === 'shoot') kickPressed = true;
            if (action === 'powerShot') { kickPressed = true; powerShotPressed = true; }
            if (action === 'pass') { passPressed = true; passKind = 'ground'; }
            if (action === 'throughPass') { passPressed = true; passKind = 'through'; }
            if (action === 'lobPass') { passPressed = true; passKind = 'lob'; }
            if (action === 'skillLeft' || action === 'skillRight') skillPressed = action;
            if (action === 'gameplayCamera') selectCamera('gameplay');
            if (action === 'pause') {
                paused = !paused;
                const pauseButton = document.querySelector('#pause-scene');
                pauseButton.classList.toggle('is-active', paused);
                pauseButton.textContent = paused ? '▶ RESUME' : 'Ⅱ PAUSE';
            }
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
        canvas.addEventListener('contextmenu', (event) => event.preventDefault());
        canvas.addEventListener('pointerdown', (event) => {
            if (event.pointerType === 'mouse' && followPlayer && event.button === 0) {
                passPressed = true;
                passKind = 'ground';
                return;
            }
            if (event.pointerType === 'mouse' && followPlayer && event.button === 2) {
                kickPressed = true;
                return;
            }
            if (event.pointerType === 'mouse' && followPlayer && event.button === 1) {
                passPressed = true;
                passKind = 'through';
                return;
            }
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            orbitPointer = true;
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
            if (event.pointerType === 'mouse') canvas.setPointerCapture(event.pointerId);
        });

        canvas.addEventListener('pointermove', (event) => {
            if (event.pointerType === 'mouse' && followPlayer) {
                const rect = canvas.getBoundingClientRect();
                const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
                const ny = 1 - ((event.clientY - rect.top) / rect.height) * 2;
                const cameraRightX = facing.z;
                const cameraRightZ = -facing.x;
                mouseDirection.set(
                    cameraRightX * nx + facing.x * ny,
                    0,
                    cameraRightZ * nx + facing.z * ny
                );
                mouseActive = Math.hypot(nx, ny) > 0.13;
                if (mouseActive) mouseDirection.normalize();
            }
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
        canvas.addEventListener('pointerleave', () => {
            mouseActive = false;
            mouseDirection.set(0, 0, 0);
        });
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
            rewardGranted = false;
            updateScoreboard();
            resetKickoff();
        });


        function setHubView(view) {
            document.querySelectorAll('[data-hub-view]').forEach((button) => {
                button.classList.toggle('is-active', button.dataset.hubView === view);
            });
            document.querySelectorAll('.hub-view').forEach((panel) => {
                panel.classList.toggle('is-active', panel.id === `hub-${view}`);
            });
            if (view === 'ultimate-team') renderUltimateTeam();
            if (view === 'settings') renderControlBindings();
        }

        function populateClubSelect(select, leagueId, preferred) {
            const clubs = clubsForLeague(leagueId);
            select.innerHTML = clubs.map((club) => `<option value="${club.id}">${club.name}</option>`).join('');
            const selected = clubs.find((club) => club.name === preferred) || clubs[0];
            if (selected) select.value = selected.id;
        }

        function renderControlBindings() {
            const container = document.querySelector('#control-bindings');
            if (!container) return;
            container.innerHTML = Object.entries(ACTION_LABELS).map(([action, label]) => `
                <div class="binding-row">
                    <span>${label}</span>
                    <button type="button" data-bind-action="${action}">${formatCode(bindings[action])}</button>
                </div>
            `).join('');
            container.querySelectorAll('[data-bind-action]').forEach((button) => {
                button.addEventListener('click', () => {
                    captureAction = button.dataset.bindAction;
                    button.textContent = 'PRESS A KEY…';
                    button.classList.add('is-listening');
                });
            });
        }

        function escapeHtml(value) {
            return String(value).replace(/[&<>"']/g, (character) => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[character]);
        }

        function renderUltimateTeam() {
            document.querySelector('#ut-coins').textContent = String(profile.coins);
            document.querySelector('#ut-record').textContent = `${profile.wins} W · ${profile.matchesPlayed} MATCHES`;
            document.querySelector('#ut-collection-count').textContent = String(profile.collection.length);
            document.querySelector('#claim-starter-pack').disabled = profile.starterPackClaimed;

            document.querySelector('#ut-collection').innerHTML = profile.collection.length ? profile.collection.map((card) => {
                const inSquad = profile.squad.includes(card.id);
                return `<article class="ut-card ${escapeHtml(card.cardType || 'gold')}">
                    <div class="ut-card-top"><b>${card.rating}</b><span>${escapeHtml(card.position)}</span></div>
                    <strong>${escapeHtml(card.name)}</strong>
                    <small>${escapeHtml(card.cardType || 'PLAYER')} · DEMO CARD</small>
                    <div class="ut-stats"><span>PAC ${card.pace}</span><span>SHO ${card.shooting}</span><span>PAS ${card.passing}</span></div>
                    <div class="ut-card-actions">
                        <button data-squad-action="${inSquad ? 'remove' : 'add'}" data-card-id="${card.id}">${inSquad ? 'REMOVE XI' : 'ADD TO XI'}</button>
                        <button data-list-card="${card.id}">LIST</button>
                    </div>
                </article>`;
            }).join('') : '<p class="hub-empty">Your club is empty. Claim the starter pack to sign your first players.</p>';

            document.querySelector('#ut-squad').innerHTML = profile.squad.length
                ? profile.squad.map((id) => {
                    const card = profile.collection.find((item) => item.id === id);
                    return card ? `<div class="squad-row"><b>${card.rating}</b><span>${escapeHtml(card.position)}</span><strong>${escapeHtml(card.name)}</strong><small>STARTING XI</small></div>` : '';
                }).join('')
                : '<p class="hub-empty">No players selected yet. Add cards from your club collection.</p>';

            document.querySelector('#ut-market').innerHTML = getMarketListings().map((listing) => `
                <div class="market-row">
                    <div><b>${listing.rating}</b><strong>${escapeHtml(listing.name)}</strong><small>${listing.position} · DEMO TRANSFER MARKET</small></div>
                    <button data-market-buy="${listing.id}">${listing.price.toLocaleString()} COINS</button>
                </div>`
            ).join('') + (profile.listings.length ? profile.listings.map((listing) => `
                <div class="market-row your-listing"><div><b>${listing.rating}</b><strong>${escapeHtml(listing.name)}</strong><small>YOUR LISTING · ${listing.price.toLocaleString()} COINS</small></div><span>LISTED</span></div>`
            ).join('') : '');
        }

        function startSelectedMatch(mode) {
            const leagueId = document.querySelector('#league-select').value;
            const homeClub = CLUBS.find((club) => club.id === document.querySelector('#home-club-select').value);
            const awayClub = CLUBS.find((club) => club.id === document.querySelector('#away-club-select').value);
            homeClubName = homeClub?.name || 'HOME FC';
            awayClubName = awayClub?.name || 'AWAY FC';
            selectedSeason = document.querySelector('#era-select').value;
            homeNameLabel.textContent = homeClubName.toUpperCase();
            awayNameLabel.textContent = awayClubName.toUpperCase();
            document.querySelector('.scene-heading .eyebrow').textContent =
                `${mode.toUpperCase()} / ${leagueId.replace('-', ' ').toUpperCase()} / ${selectedSeason}`;
            gameHub.classList.add('is-hidden');
            paused = false;
            homeScore = 0;
            awayScore = 0;
            matchSeconds = 0;
            matchFinished = false;
            rewardGranted = false;
            updateScoreboard();
            resetKickoff();
            selectCamera('gameplay');
            if (hubMessage) hubMessage.textContent = `${homeClubName} vs ${awayClubName} · ${selectedSeason}`;
        }

        const leagueSelect = document.querySelector('#league-select');
        const homeSelect = document.querySelector('#home-club-select');
        const awaySelect = document.querySelector('#away-club-select');
        document.querySelector('#era-select').innerHTML = SEASONS.map((season) => `<option value="${season}">${season}</option>`).join('');
        leagueSelect.innerHTML = LEAGUES.map((league) => `<option value="${league.id}">${league.name}</option>`).join('');
        populateClubSelect(homeSelect, 'premier-league', 'Manchester United');
        populateClubSelect(awaySelect, 'premier-league', 'Liverpool');
        homeSelect.value = 'manchester-united';
        awaySelect.value = 'liverpool';
        document.querySelector('#tournament-select').innerHTML = TOURNAMENTS.map((tournament) =>
            `<option value="${tournament.id}">${tournament.name}</option>`).join('');
        document.querySelector('#tournament-select').addEventListener('change', (event) => {
            const tournament = TOURNAMENTS.find((item) => item.id === event.target.value);
            document.querySelector('#tournament-description').textContent = tournament?.description || '';
        });
        leagueSelect.addEventListener('change', () => {
            populateClubSelect(homeSelect, leagueSelect.value);
            populateClubSelect(awaySelect, leagueSelect.value);
            if (homeSelect.options.length > 1) awaySelect.selectedIndex = 1;
        });
        document.querySelectorAll('[data-hub-view]').forEach((button) => {
            button.addEventListener('click', () => setHubView(button.dataset.hubView));
        });
        document.querySelector('#quick-match').addEventListener('click', () => startSelectedMatch('QUICK MATCH'));
        document.querySelector('#classic-kickoff').addEventListener('click', () => {
            selectedTournament = document.querySelector('#tournament-select').value;
            const tournament = TOURNAMENTS.find((item) => item.id === selectedTournament);
            startSelectedMatch(tournament?.name || 'CLASSIC CUP');
        });
        document.querySelector('#open-game-hub').addEventListener('click', () => {
            gameHub.classList.remove('is-hidden');
            paused = true;
            setHubView('home');
        });
        document.querySelector('#claim-starter-pack').addEventListener('click', () => {
            const result = openPack(profile, 'starter');
            utMessage.textContent = result.message;
            renderUltimateTeam();
        });
        document.querySelector('#open-premium-pack').addEventListener('click', () => {
            const result = openPack(profile, 'premium');
            utMessage.textContent = result.message;
            renderUltimateTeam();
        });
        document.querySelector('#ut-collection').addEventListener('click', (event) => {
            const action = event.target.closest('[data-squad-action], [data-list-card]');
            if (!action) return;
            let result;
            if (action.dataset.squadAction === 'add') result = addToSquad(profile, action.dataset.cardId);
            else if (action.dataset.squadAction === 'remove') {
                removeFromSquad(profile, action.dataset.cardId);
                result = { ok: true, message: 'Player removed from your matchday squad.' };
            } else result = listCardForSale(profile, action.dataset.listCard);
            utMessage.textContent = result.message;
            renderUltimateTeam();
        });
        document.querySelector('#ut-market').addEventListener('click', (event) => {
            const button = event.target.closest('[data-market-buy]');
            if (!button) return;
            const result = buyMarketPlayer(profile, button.dataset.marketBuy);
            utMessage.textContent = result.message;
            renderUltimateTeam();
        });
        document.querySelector('#reset-bindings').addEventListener('click', () => {
            bindings = { ...DEFAULT_BINDINGS };
            saveBindings(bindings);
            captureAction = null;
            renderControlBindings();
        });
        renderControlBindings();
        renderUltimateTeam();
        setHubView('home');
        paused = true;

        updateCamera();
        updateScoreboard();

        app.on('update', (dt) => {
            if (!paused && !matchFinished) {
                elapsed += dt;
                matchSeconds = Math.min(5400, matchSeconds + dt * 30);
                updateScoreboard();

                const keyboardX = (isPressed('moveUp') || keys.has('ArrowUp') ? 1 : 0)
                    - (isPressed('moveDown') || keys.has('ArrowDown') ? 1 : 0);
                const keyboardZ = (isPressed('moveRight') || keys.has('ArrowRight') ? 1 : 0)
                    - (isPressed('moveLeft') || keys.has('ArrowLeft') ? 1 : 0);
                const movement = mouseActive
                    ? mouseDirection.clone()
                    : new pc.Vec3(keyboardX, 0, keyboardZ);
                const moveX = movement.x;
                const moveZ = movement.z;

                player.getPosition(playerPosition);
                const sprinting = isPressed('sprint');
                if (Math.hypot(moveX, moveZ) > 0) {
                    movement.normalize();
                    facing.copy(movement);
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

                if (skillCooldown > 0) skillCooldown -= dt;
                if (skillActive > 0) skillActive -= dt;
                if (skillPressed && skillCooldown <= 0 && distanceToBall <= 2.7 && ballControlled) {
                    const side = skillPressed === 'skillLeft' ? -1 : 1;
                    const lateralX = -facing.z * side;
                    const lateralZ = facing.x * side;
                    playerPosition.x = clamp(playerPosition.x + lateralX * 1.12 + facing.x * 0.28, -50.8, 50.8);
                    playerPosition.z = clamp(playerPosition.z + lateralZ * 1.12 + facing.z * 0.28, -32.5, 32.5);
                    player.setPosition(playerPosition.x, playerPosition.y, playerPosition.z);
                    facing.set(facing.x * 0.82 + lateralX * 0.18, 0, facing.z * 0.82 + lateralZ * 0.18).normalize();
                    skillCooldown = 0.95;
                    skillActive = 0.48;
                    possessionTime = 0;
                }
                skillPressed = null;

                if ((kickPressed || passPressed) && distanceToBall <= 2.35 && ballControlled) {
                    const finesse = isPressed('finesse');
                    const powerShot = powerShotPressed;
                    let aimX = facing.x;
                    let aimZ = facing.z;
                    if (passPressed) {
                        let bestScore = Infinity;
                        for (const teammate of stadium.homePlayers) {
                            const teammatePosition = teammate.getPosition();
                            const tx = teammatePosition.x - playerPosition.x;
                            const tz = teammatePosition.z - playerPosition.z;
                            const distance = Math.hypot(tx, tz);
                            if (distance < 3.5 || distance > 24) continue;
                            const forward = (tx * facing.x + tz * facing.z) / distance;
                            if (forward < 0.18) continue;
                            const score = distance - forward * 5;
                            if (score < bestScore) {
                                bestScore = score;
                                aimX = tx / distance;
                                aimZ = tz / distance;
                            }
                        }
                    }
                    const power = kickPressed
                        ? powerShot ? 39 : finesse ? 24 : 31
                        : passKind === 'through' ? 23 : passKind === 'lob' ? 20 : 16;
                    const lift = kickPressed
                        ? powerShot ? 5.8 : finesse ? 3.1 : 4.2
                        : passKind === 'lob' ? 5.4 : passKind === 'through' ? 1.6 : 0.8;
                    ballVelocity.set(aimX * power, lift, aimZ * power);
                    ballControlled = false;
                    possessionTime = 0;
                    dribbleTouchTimer = 0;
                }
                kickPressed = false;
                passPressed = false;
                powerShotPressed = false;
                passKind = 'ground';

                tackleCooldown = Math.max(0, tackleCooldown - dt);
                if (ballControlled) {
                    const playerSpeed = Math.hypot(moveX, moveZ) * (sprinting ? 10.2 : 6.5);
                    if (playerSpeed > 0.35) {
                        dribbleTouchTimer -= dt;
                        if (dribbleTouchTimer <= 0) {
                            const touchDistance = 0.78 + Math.min(0.42, playerSpeed * 0.035);
                            const touchX = playerPosition.x + facing.x * touchDistance;
                            const touchZ = playerPosition.z + facing.z * touchDistance;
                            const toTouchX = touchX - ballPosition.x;
                            const toTouchZ = touchZ - ballPosition.z;
                            ballVelocity.x += toTouchX * 4.4 + facing.x * playerSpeed * 0.28;
                            ballVelocity.z += toTouchZ * 4.4 + facing.z * playerSpeed * 0.28;
                            dribbleTouchTimer = sprinting ? 0.13 : 0.19;
                        }
                    } else {
                        ballVelocity.x *= Math.exp(-5.5 * dt);
                        ballVelocity.z *= Math.exp(-5.5 * dt);
                    }
                    ballVelocity.y -= 9.81 * dt;
                    ballPosition.x += ballVelocity.x * dt;
                    ballPosition.y += ballVelocity.y * dt;
                    ballPosition.z += ballVelocity.z * dt;
                    if (ballPosition.y < 0.58) {
                        ballPosition.y = 0.58;
                        if (ballVelocity.y < -1.2) ballVelocity.y = -ballVelocity.y * 0.22;
                        else ballVelocity.y = 0;
                        const friction = Math.exp(-2.15 * dt);
                        ballVelocity.x *= friction;
                        ballVelocity.z *= friction;
                    }
                    ballPosition.x = clamp(ballPosition.x, -57, 57);
                    ballPosition.z = clamp(ballPosition.z, -39, 39);
                    ball.setPosition(ballPosition);
                    ball.rotate(ballVelocity.z * dt * 8, 0, -ballVelocity.x * dt * 8);
                    const playerBallGap = Math.hypot(ballPosition.x - playerPosition.x, ballPosition.z - playerPosition.z);
                    if (playerBallGap > 2.65) ballControlled = false;
                    possessionTime += dt;
                } else if (awayHasBall) {
                    const carrier = stadium.opponents[6];
                    const carrierPosition = carrier.getPosition();
                    const attackZ = clamp(-carrierPosition.z * 0.18, -1.1, 1.1);
                    carrierPosition.x = Math.max(-51.5, carrierPosition.x - 2.05 * dt);
                    carrierPosition.z = clamp(carrierPosition.z + attackZ * dt, -31, 31);
                    carrier.setPosition(carrierPosition);
                    ballPosition.set(carrierPosition.x - 0.92, 0.58, carrierPosition.z);
                    ball.setPosition(ballPosition);
                    ballVelocity.set(0, 0, 0);
                    const userChallengeDistance = Math.hypot(
                        playerPosition.x - ballPosition.x,
                        playerPosition.z - ballPosition.z
                    );
                    if (userChallengeDistance < 1.22 && tackleCooldown <= 0) {
                        awayHasBall = false;
                        ballControlled = true;
                        tackleCooldown = 1.1;
                        dribbleTouchTimer = 0;
                    }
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
                    if (speed < 3.2 && nearPlayer < 1.05) {
                        ballControlled = true;
                        ballVelocity.set(0, 0, 0);
                        dribbleTouchTimer = 0;
                    }
                }

                // A simple keeper reads the ball when it enters the penalty area.
                const keeper = stadium.opponents[0];
                const keeperPosition = keeper.getPosition();
                const keeperTargetZ = ballPosition.x > 32 ? clamp(ballPosition.z * 0.62, -2.7, 2.7) : 0;
                keeper.setPosition(48, 0, keeperPosition.z + clamp(keeperTargetZ - keeperPosition.z, -3.2 * dt, 3.2 * dt));

                if (!awayHasBall) {
                const defender = stadium.opponents[6];
                const defenderPosition = defender.getPosition();
                const toPlayerX = playerPosition.x - defenderPosition.x;
                const toPlayerZ = playerPosition.z - defenderPosition.z;
                const defenderDistance = Math.hypot(toPlayerX, toPlayerZ);
                if (defenderDistance > 1.08 && defenderDistance < 38) {
                    const pressSpeed = ballControlled ? 2.7 : 2.2;
                    defender.setPosition(
                        defenderPosition.x + (toPlayerX / defenderDistance) * pressSpeed * dt,
                        0,
                        defenderPosition.z + (toPlayerZ / defenderDistance) * pressSpeed * dt
                    );
                } else if (ballControlled && defenderDistance <= 1.08 && tackleCooldown <= 0) {
                    const tackleX = ballPosition.x - defenderPosition.x;
                    const tackleZ = ballPosition.z - defenderPosition.z;
                    const tackleLength = Math.max(0.001, Math.hypot(tackleX, tackleZ));
                    ballControlled = false;
                    awayHasBall = true;
                    ballVelocity.set(0, 0, 0);
                    tackleCooldown = 1.65;
                    possessionTime = 0;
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
                    if (!rewardGranted) {
                        const outcome = homeScore > awayScore ? 'win' : homeScore === awayScore ? 'draw' : 'loss';
                        const reward = awardMatch(profile, outcome);
                        rewardGranted = true;
                        if (utMessage) utMessage.textContent = `Full-time reward: +${reward} coins. Open Ultimate Team from the main hub.`;
                    }
                }

                animatePlayerUnit(player, elapsed * (sprinting ? 17 : 12),
                    Math.hypot(moveX, moveZ) > 0 ? (sprinting ? 1 : 0.68) : (skillActive > 0 ? 1 : 0.04));
                stadium.players.forEach((unit, index) => {
                    if (unit !== player) animatePlayerUnit(unit, elapsed * 2.1 + index * 0.37, 0.035);
                });
                if (followPlayer) updateCamera();
                possessionLabel.textContent = ballControlled
                    ? 'POSSESSION: HOME'
                    : awayHasBall ? 'POSSESSION: AWAY' : 'BALL LOOSE';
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
