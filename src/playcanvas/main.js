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

        const camera = new pc.Entity('Broadcast camera');
        camera.addComponent('camera', {
            fov: 48,
            nearClip: 0.1,
            farClip: 500,
            clearColor: new pc.Color(0.035, 0.055, 0.075)
        });
        app.root.addChild(camera);

        const stadium = buildStadium(app);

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
        let fps = 0;
        let elapsed = 0;

        const target = new pc.Vec3(0, 7, 0);
        const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

        function updateCamera() {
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

        updateCamera();

        canvas.addEventListener('pointerdown', (event) => {
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
            canvas.setPointerCapture(event.pointerId);
        });

        canvas.addEventListener('pointermove', (event) => {
            if (!dragging) return;
            azimuth -= (event.clientX - lastX) * 0.22;
            elevation = clamp(elevation + (event.clientY - lastY) * 0.16, 8, 78);
            lastX = event.clientX;
            lastY = event.clientY;
            updateCamera();
        });

        const stopDragging = () => { dragging = false; };
        canvas.addEventListener('pointerup', stopDragging);
        canvas.addEventListener('pointercancel', stopDragging);
        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            radius = clamp(radius + event.deltaY * 0.08, 95, 270);
            updateCamera();
        }, { passive: false });

        function selectCamera(mode) {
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
            updateCamera();
            document.querySelectorAll('[data-camera]').forEach((button) => {
                button.classList.toggle('is-active', button.dataset.camera === mode);
            });
        }

        document.querySelectorAll('[data-camera]').forEach((button) => {
            button.addEventListener('click', () => selectCamera(button.dataset.camera));
        });

        document.querySelectorAll('[data-quality]').forEach((button) => {
            button.addEventListener('click', () => {
                const quality = button.dataset.quality;
                const pixelRatio = quality === 'low' ? 1 : quality === 'high' ? 1.75 : 1.35;
                app.graphicsDevice.maxPixelRatio = pixelRatio;
                app.resizeCanvas();
                document.querySelectorAll('[data-quality]').forEach((item) => {
                    item.classList.toggle('is-active', item === button);
                });
                statusLabel.textContent = \`RENDER: \${quality.toUpperCase()}\`;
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
            app.timeScale = paused ? 0 : 1;
            event.currentTarget.classList.toggle('is-active', paused);
            event.currentTarget.textContent = paused ? '▶ RESUME' : 'Ⅱ PAUSE';
        });

        document.querySelector('#reset-camera').addEventListener('click', () => selectCamera('broadcast'));

        app.on('update', (dt) => {
            if (!paused) {
                elapsed += dt;
                stadium.ball.setPosition(0, 0.64 + Math.sin(elapsed * 1.7) * 0.09, 0);
                stadium.ball.rotate(0, dt * 28, 0);
            }

            frameCounter += 1;
            fpsElapsed += dt;
            if (fpsElapsed >= 0.5) {
                fps = Math.round(frameCounter / fpsElapsed);
                fpsLabel.textContent = String(fps);
                frameCounter = 0;
                fpsElapsed = 0;
            }
        });

        window.addEventListener('resize', () => app.resizeCanvas());
        app.start();

        statusLabel.textContent = device.isWebGPU ? 'WEBGPU ACTIVE' : 'WEBGL2 ACTIVE';
        loading.classList.add('is-hidden');
        document.querySelector('#scene-ready').textContent = 'STADIUM SCENE READY';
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
