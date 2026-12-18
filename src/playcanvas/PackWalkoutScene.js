import * as pc from 'playcanvas';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

function colour(hex) {
  const value = String(hex || '#ffffff').replace('#', '');
  return new pc.Color(
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255
  );
}

function makeMaterial(hex, emissive = false, opacity = 1) {
  const material = new pc.StandardMaterial();
  material.diffuse = colour(hex);
  if (emissive) material.emissive = colour(hex);
  material.opacity = opacity;
  if (opacity < 1) {
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
  }
  material.metalness = 0.28;
  material.gloss = 72;
  material.update();
  return material;
}

const RARITY_COLOURS = {
  bronze: ['#b97843', '#f2c08b'],
  silver: ['#a8b5c7', '#eef4ff'],
  gold: ['#d69b28', '#fff0a3'],
  totw: ['#bb202d', '#ff9b76'],
  icon: ['#c69b39', '#fff1b5'],
  tots: ['#2c9dd2', '#b5f5ff'],
  ucl_hero: ['#7955c8', '#d6c5ff'],
  record_breaker: ['#d53d36', '#ffc09a'],
  fut_birthday: ['#d755a5', '#ffc1e5']
};

const FLAG_COLOURS = {
  ARG: ['#75c9f2', '#ffffff', '#75c9f2'],
  POR: ['#08783b', '#d92c36', '#d8b43c'],
  BRA: ['#13934b', '#e5c52a', '#1c52a3'],
  FRA: ['#244caa', '#ffffff', '#d52d3f'],
  ESP: ['#c92b32', '#eac84b', '#c92b32'],
  ENG: ['#ffffff', '#cf2638', '#ffffff'],
  GER: ['#151515', '#d42c35', '#e9c238'],
  ITA: ['#17965b', '#ffffff', '#d52d3f'],
  NED: ['#d52a38', '#ffffff', '#254f9f'],
  BEL: ['#171717', '#e6c12f', '#d52a38'],
  URU: ['#68c9e9', '#ffffff', '#68c9e9'],
  CRO: ['#d12d38', '#ffffff', '#22519c'],
  POL: ['#ffffff', '#d82d43', '#ffffff'],
  WAL: ['#cf2c39', '#ffffff', '#238a55'],
  SWE: ['#2455a5', '#e8c63d', '#2455a5']
};

export class PlayCanvasPackWalkoutScene {
  constructor(container, card, tier = 'standard') {
    this.container = container;
    this.card = card;
    this.tier = tier;
    this.stage = 'tunnel';
    this.elapsed = 0;
    this.stageElapsed = 0;
    this.disposed = false;
    this.ready = false;
    this.app = null;
    this.device = null;
    this.camera = null;
    this.player = null;
    this.infoBoard = null;
    this.cardRoot = null;
    this.cardFace = null;
    this.infoTexture = null;
    this.cardTexture = null;
    this.infoCanvas = null;
    this.cardCanvas = null;
    this.infoMaterial = null;
    this.cardMaterial = null;
    this.sparkles = [];
    this.beams = [];
    this.onResize = () => {
      if (this.app && !this.disposed) this.app.resizeCanvas();
    };
    this.onUpdate = (dt) => this.update(dt);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pc-pack-walkout-canvas';
    this.canvas.setAttribute('aria-label', 'Three-dimensional player pack walkout');
    Object.assign(this.canvas.style, {
      display: 'block',
      width: '100%',
      height: '100%',
      position: 'absolute',
      inset: '0',
      outline: 'none'
    });
    this.container.style.position = 'relative';
    this.container.appendChild(this.canvas);
    window.addEventListener('resize', this.onResize);
    this.initialise().catch((error) => {
      if (!this.disposed) {
        console.error('PlayCanvas pack walkout failed to initialise:', error);
        this.container.dataset.walkoutError = 'true';
      }
    });
  }

  async initialise() {
    const device = await pc.createGraphicsDevice(this.canvas, {
      deviceTypes: [pc.DEVICETYPE_WEBGL2, pc.DEVICETYPE_WEBGPU],
      antialias: false,
      powerPreference: 'high-performance'
    });
    if (this.disposed) {
      device.destroy();
      return;
    }

    this.device = device;
    const options = new pc.AppOptions();
    options.graphicsDevice = device;
    options.componentSystems = [
      pc.RenderComponentSystem,
      pc.CameraComponentSystem,
      pc.LightComponentSystem
    ];
    options.resourceHandlers = [pc.TextureHandler];
    this.app = new pc.AppBase(this.canvas);
    this.app.init(options);
    device.maxPixelRatio = Math.min(1, window.devicePixelRatio || 1);
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.maxDeltaTime = 0.05;
    this.app.resizeCanvas();
    this.app.scene.ambientLight = new pc.Color(0.23, 0.26, 0.34);

    this.buildScene();
    this.updateHandle = this.app.on('update', this.onUpdate);
    this.app.start();
    this.ready = true;
    this.container.dataset.walkoutRenderer = device.isWebGPU ? 'webgpu' : 'webgl2';
    this.container.dataset.walkoutError = '';
    this.setStage(this.stage);
  }

  addPrimitive(name, type, material, parent, position, scale) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', {
      type,
      material,
      castShadows: false,
      receiveShadows: false
    });
    (parent || this.app.root).addChild(entity);
    if (position) entity.setLocalPosition(position[0], position[1], position[2]);
    if (scale) entity.setLocalScale(scale[0], scale[1], scale[2]);
    return entity;
  }

  addLight(name, type, hex, intensity, position, angles, range = 35) {
    const light = new pc.Entity(name);
    light.addComponent('light', {
      type,
      color: colour(hex),
      intensity,
      range,
      castShadows: false,
      innerConeAngle: 24,
      outerConeAngle: 58
    });
    this.app.root.addChild(light);
    light.setPosition(position[0], position[1], position[2]);
    if (angles) light.setEulerAngles(angles[0], angles[1], angles[2]);
    return light;
  }

  createTextureCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  makeCanvasTexture(canvas) {
    const texture = new pc.Texture(this.device, {
      width: canvas.width,
      height: canvas.height,
      format: pc.PIXELFORMAT_R8_G8_B8_A8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE
    });
    texture.setSource(canvas);
    return texture;
  }

  makeCanvasMaterial(texture) {
    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color(1, 1, 1);
    material.emissive = new pc.Color(0.92, 0.92, 0.92);
    material.diffuseMap = texture;
    material.emissiveMap = texture;
    material.gloss = 85;
    material.update();
    return material;
  }

  buildScene() {
    const floor = makeMaterial('#07121e');
    const darkMetal = makeMaterial('#101d2d', true);
    const black = makeMaterial('#050a12');
    const turf = makeMaterial('#0a3d28');
    const gold = makeMaterial('#f1bd51', true);
    const cyan = makeMaterial('#39d9ef', true);
    const blue = makeMaterial('#2865d8', true);
    const magenta = makeMaterial('#d14aa9', true);
    const seatA = makeMaterial('#17283a');
    const seatB = makeMaterial('#233951');
    const skin = makeMaterial(this.card.appearance?.skinTone || '#b77a52');
    const hair = makeMaterial(this.card.appearance?.hairColor || '#17191d');
    const kitHex = this.card.rarity === 'icon' ? '#d1ad56'
      : this.card.rarity === 'tots' ? '#176eaa'
      : this.card.rarity === 'record_breaker' ? '#7f2026'
      : '#172f52';
    const kit = makeMaterial(kitHex, true);
    const shorts = makeMaterial('#101724');
    const boots = makeMaterial(this.card.appearance?.bootColor || '#f4f4f4', true);

    this.addPrimitive('Walkout arena floor', 'box', floor, this.app.root, [0, -0.28, -1], [40, 0.5, 34]);
    this.addPrimitive('Central walkout carpet', 'box', turf, this.app.root, [0, 0.015, -3.8], [4.1, 0.08, 22]);
    this.addPrimitive('Player reveal dais', 'cylinder', darkMetal, this.app.root, [0, 0.12, 0.15], [5.7, 0.32, 5.7]);
    this.addPrimitive('Dais luminous rim', 'torus', gold, this.app.root, [0, 0.3, 0.15], [5.85, 0.10, 5.85]);

    // A tunnel portal, runway rails and overhead truss are all real scene geometry.
    this.addPrimitive('Tunnel left frame', 'box', darkMetal, this.app.root, [-3.1, 2.8, -8], [0.42, 5.6, 0.5]);
    this.addPrimitive('Tunnel right frame', 'box', darkMetal, this.app.root, [3.1, 2.8, -8], [0.42, 5.6, 0.5]);
    this.addPrimitive('Tunnel header', 'box', darkMetal, this.app.root, [0, 5.55, -8], [6.5, 0.42, 0.5]);
    this.addPrimitive('Tunnel inner light', 'box', cyan, this.app.root, [0, 4.95, -7.68], [4.7, 0.07, 0.08]);
    this.addPrimitive('Left runway LED', 'box', cyan, this.app.root, [-2.12, 0.11, -3.8], [0.07, 0.06, 21]);
    this.addPrimitive('Right runway LED', 'box', gold, this.app.root, [2.12, 0.11, -3.8], [0.07, 0.06, 21]);

    // Stadium seating banks and roof beams frame the walkout without a costly crowd mesh.
    for (let side = -1; side <= 1; side += 2) {
      for (let row = 0; row < 4; row += 1) {
        const material = row % 2 ? seatA : seatB;
        this.addPrimitive('Stand tier ' + side + ' ' + row, 'box', material, this.app.root,
          [side * (8.4 + row * 0.95), 1.5 + row * 0.55, -1.5],
          [0.62, 0.35, 24]);
      }
      this.addPrimitive('Grandstand fascia ' + side, 'box', darkMetal, this.app.root,
        [side * 11.9, 3.1, -1.5], [0.35, 6.4, 26]);
      this.addPrimitive('Roof truss ' + side, 'box', darkMetal, this.app.root,
        [side * 8.8, 7.2, -1.5], [0.2, 0.2, 27]);
      for (let row = 0; row < 8; row += 1) {
        const lightMat = row % 2 ? blue : gold;
        this.addPrimitive('Stand light ' + side + ' ' + row, 'box', lightMat, this.app.root,
          [side * (7.9 + row * 0.14), 4.2 + (row % 2) * 0.06, -11 + row * 2.8],
          [0.09, 0.08, 0.82]);
      }
    }
    this.addPrimitive('Roof cross truss', 'box', darkMetal, this.app.root, [0, 7.35, -2], [19, 0.22, 0.32]);
    this.addPrimitive('Back LED ribbon', 'box', blue, this.app.root, [0, 3.1, -12.7], [18, 0.36, 0.18]);
    this.addPrimitive('Front stage edge', 'box', gold, this.app.root, [0, 0.2, 2.85], [10, 0.18, 0.22]);

    // A few large moving spotlights provide a cinematic sweep with a Chromebook-friendly entity count.
    this.leftLight = this.addLight('Blue moving spotlight', 'spot', '#4d8dff', 4.8, [-7, 7, 1], [-38, 0, 0], 38);
    this.rightLight = this.addLight('Gold moving spotlight', 'spot', '#ffc65d', 5.1, [7, 7, 1], [-38, 0, 0], 38);
    this.addLight('Tunnel backlight', 'omni', '#4fdcf1', 2.4, [0, 4.1, -8.8], null, 14);
    this.addLight('Card reveal key light', 'omni', '#ffd27c', 2.8, [1.8, 5.2, 4], null, 18);
    this.addLight('Soft front fill', 'directional', '#dceaff', 0.72, [0, 5, 5], [25, 20, 0], 30);

    // The player is a small articulated 3D rig. Its limbs animate in a continuous walk cycle.
    this.player = new pc.Entity('Walkout player');
    this.app.root.addChild(this.player);
    this.player.setPosition(-1.35, 0, -9);
    this.player.parts = {};
    this.player.parts.torso = this.addPrimitive('Player torso', 'box', kit, this.player, [0, 1.28, 0], [0.72, 0.78, 0.36]);
    this.player.parts.shorts = this.addPrimitive('Player shorts', 'box', shorts, this.player, [0, 0.79, 0], [0.62, 0.38, 0.34]);
    this.player.parts.head = this.addPrimitive('Player head', 'sphere', skin, this.player, [0, 1.91, 0], [0.27, 0.32, 0.27]);
    this.player.parts.hair = this.addPrimitive('Player hair', 'sphere', hair, this.player, [0, 2.08, -0.015], [0.285, 0.19, 0.29]);
    this.player.parts.leftArm = this.addPrimitive('Player left arm', 'cylinder', skin, this.player, [-0.49, 1.31, 0], [0.15, 0.55, 0.15]);
    this.player.parts.rightArm = this.addPrimitive('Player right arm', 'cylinder', skin, this.player, [0.49, 1.31, 0], [0.15, 0.55, 0.15]);
    this.player.parts.leftLeg = this.addPrimitive('Player left leg', 'cylinder', shorts, this.player, [-0.2, 0.48, 0], [0.18, 0.62, 0.18]);
    this.player.parts.rightLeg = this.addPrimitive('Player right leg', 'cylinder', shorts, this.player, [0.2, 0.48, 0], [0.18, 0.62, 0.18]);
    this.player.parts.leftBoot = this.addPrimitive('Player left boot', 'box', boots, this.player, [-0.2, 0.13, 0.12], [0.22, 0.13, 0.39]);
    this.player.parts.rightBoot = this.addPrimitive('Player right boot', 'box', boots, this.player, [0.2, 0.13, 0.12], [0.22, 0.13, 0.39]);

    // A floating information slab changes to Country, Position, League and Club in that order.
    const infoCanvas = this.createTextureCanvas(1024, 512);
    this.infoCanvas = infoCanvas;
    this.infoTexture = this.makeCanvasTexture(infoCanvas);
    this.infoMaterial = this.makeCanvasMaterial(this.infoTexture);
    this.infoBoard = this.addPrimitive('3D player information slab', 'box', this.infoMaterial,
      this.app.root, [1.35, 3.55, -0.25], [4.8, 2.35, 0.13]);
    this.infoBoard.enabled = false;

    // The player card is a thin, textured 3D object that turns into the camera at reveal.
    const cardCanvas = this.createTextureCanvas(1024, 1536);
    this.cardCanvas = cardCanvas;
    this.cardTexture = this.makeCanvasTexture(cardCanvas);
    this.cardMaterial = this.makeCanvasMaterial(this.cardTexture);
    this.cardRoot = new pc.Entity('3D player card');
    this.app.root.addChild(this.cardRoot);
    this.cardRoot.setPosition(1.3, 2.1, 1.2);
    this.cardBack = this.addPrimitive('Player card backing', 'box', makeMaterial('#111827', true),
      this.cardRoot, [0, 0, -0.045], [2.5, 3.75, 0.09]);
    this.cardFace = this.addPrimitive('Player card front face', 'box', this.cardMaterial,
      this.cardRoot, [0, 0, 0.012], [2.46, 3.7, 0.035]);
    this.cardRoot.enabled = false;

    // Lightweight animated sparkles sit in the air around the reveal platform.
    for (let index = 0; index < 22; index += 1) {
      const x = Math.sin(index * 12.989) * 8.2;
      const y = 0.8 + ((index * 7) % 19) * 0.28;
      const z = -8 + ((index * 13) % 21) * 0.82;
      const particle = this.addPrimitive('Walkout sparkle ' + index, 'sphere',
        index % 2 ? cyan : gold, this.app.root, [x, y, z], [0.055, 0.055, 0.055]);
      this.sparkles.push({ entity: particle, baseX: x, baseY: y, baseZ: z, phase: index * 0.73 });
    }

    this.camera = new pc.Entity('Pack walkout cinematic camera');
    this.camera.addComponent('camera', {
      fov: 42,
      nearClip: 0.1,
      farClip: 120,
      clearColor: new pc.Color(0.012, 0.022, 0.045)
    });
    this.app.root.addChild(this.camera);
    this.camera.setPosition(0, 4.5, 16.5);
    this.camera.lookAt(0, 2.1, -2.1);
  }

  drawInfoPanel(label, value, countryCode = '') {
    const canvas = this.infoCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 1024, 512);
    gradient.addColorStop(0, '#101e39');
    gradient.addColorStop(0.55, '#081426');
    gradient.addColorStop(1, '#121c30');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#f0c45e';
    ctx.lineWidth = 12;
    ctx.strokeRect(20, 20, 984, 472);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(48, 54, 928, 5);
    ctx.fillStyle = '#e9bd62';
    ctx.font = 'bold 40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('ULTIMATE TEAM  •  PLAYER IDENTIFIED', 512, 124);
    ctx.fillStyle = '#a8c4df';
    ctx.font = 'bold 48px Arial';
    ctx.fillText(String(label || '').toUpperCase(), 512, 218);

    if (countryCode) {
      const colours = FLAG_COLOURS[countryCode] || ['#2462ae', '#ffffff', '#cf3440'];
      const flagX = 397, flagY = 250, flagW = 230, flagH = 108;
      colours.forEach((hex, index) => {
        ctx.fillStyle = hex;
        ctx.fillRect(flagX + (flagW / 3) * index, flagY, flagW / 3, flagH);
      });
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(flagX, flagY, flagW, flagH);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 25px Arial';
      ctx.fillText(countryCode, 512, 397);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 66px Arial';
      ctx.fillText(String(value || '').toUpperCase(), 512, 348);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '22px Arial';
    ctx.fillText('SCOUTING REPORT  /  PLAYER REVEAL', 512, 455);
    this.infoTexture.setSource(canvas);
    this.infoMaterial.update();
  }

  drawCardFace() {
    const canvas = this.cardCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const palette = RARITY_COLOURS[this.card.rarity] || RARITY_COLOURS.gold;
    const base = palette[0], accent = palette[1];
    const gradient = ctx.createLinearGradient(80, 0, 950, 1536);
    gradient.addColorStop(0, '#080e1d');
    gradient.addColorStop(0.48, base);
    gradient.addColorStop(1, '#090d18');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 1536);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 22;
    ctx.strokeRect(22, 22, 980, 1492);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(70, 550);
    ctx.lineTo(950, 320);
    ctx.lineTo(950, 720);
    ctx.lineTo(70, 940);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = 'bold 128px Arial';
    ctx.fillText(String(this.card.ovr), 82, 180);
    ctx.font = 'bold 54px Arial';
    ctx.fillText(String(this.card.position), 91, 250);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px Arial';
    const name = String(this.card.name || 'PLAYER').toUpperCase();
    ctx.fillText(name.length > 17 ? name.slice(0, 17) : name, 512, 1060);

    // A clean player silhouette keeps the card face fully 3D without relying on a flat DOM portrait.
    ctx.fillStyle = 'rgba(4,9,18,0.75)';
    ctx.beginPath();
    ctx.arc(512, 555, 126, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(365, 675, 294, 300);
    ctx.fillStyle = this.card.appearance?.skinTone || '#b77a52';
    ctx.beginPath();
    ctx.arc(512, 555, 91, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.card.appearance?.hairColor || '#17191d';
    ctx.beginPath();
    ctx.arc(512, 520, 92, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette[0];
    ctx.fillRect(365, 692, 294, 280);

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px Arial';
    ctx.fillText(String(this.card.clubShort || this.card.clubName || '').toUpperCase(), 512, 1160);
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px Arial';
    ctx.fillText(String(this.card.nationality || this.card.nationCode || ''), 512, 1212);
    ctx.fillText(String(this.card.league || ''), 512, 1260);

    const statKeys = ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'];
    const statValues = [this.card.stats?.pac, this.card.stats?.sho, this.card.stats?.pas,
      this.card.stats?.dri, this.card.stats?.def, this.card.stats?.phy];
    statKeys.forEach((key, index) => {
      const x = index % 2 === 0 ? 260 : 750;
      const y = 1350 + Math.floor(index / 2) * 56;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px Arial';
      ctx.fillText(key + '  ' + String(statValues[index] ?? '--'), x, y);
    });
    this.cardTexture.setSource(canvas);
    this.cardMaterial.update();
  }

  setStage(stage) {
    this.stage = stage;
    this.stageElapsed = 0;
    if (!this.ready) return;

    const fields = {
      country: ['COUNTRY', this.card.nationality || this.card.nationCode, this.card.nationCode],
      position: ['POSITION', this.card.position, ''],
      league: ['LEAGUE', this.card.league, ''],
      club: ['CLUB', this.card.clubName, '']
    };
    if (fields[stage]) {
      this.drawInfoPanel(fields[stage][0], fields[stage][1], fields[stage][2]);
      this.infoBoard.enabled = true;
      this.cardRoot.enabled = false;
    } else if (stage === 'card') {
      this.drawCardFace();
      this.infoBoard.enabled = false;
      this.cardRoot.enabled = true;
      this.cardRoot.setEulerAngles(0, 178, 0);
      this.cardRoot.setLocalScale(0.52, 0.52, 0.52);
    } else {
      this.infoBoard.enabled = false;
      this.cardRoot.enabled = false;
    }
  }

  update(dt) {
    if (!this.ready || this.disposed) return;
    this.elapsed += Math.min(dt, 0.05);
    this.stageElapsed += Math.min(dt, 0.05);

    const walk = smoothstep(this.elapsed / 5.7);
    const gait = this.elapsed * 8.8;
    this.player.setPosition(-1.65 + walk * 0.22, Math.abs(Math.sin(gait)) * 0.035, -9 + walk * 6.1);
    this.player.setEulerAngles(0, 180, 0);
    const swing = Math.sin(gait) * (1 - walk * 0.75) * 31;
    this.player.parts.leftLeg.setLocalEulerAngles(swing, 0, 0);
    this.player.parts.rightLeg.setLocalEulerAngles(-swing, 0, 0);
    this.player.parts.leftArm.setLocalEulerAngles(-swing * 0.72, 0, 0);
    this.player.parts.rightArm.setLocalEulerAngles(swing * 0.72, 0, 0);

    if (this.infoBoard?.enabled) {
      const rise = smoothstep(this.stageElapsed / 0.48);
      this.infoBoard.setLocalPosition(1.55, 3.3 + rise * 0.16, -0.25);
      this.infoBoard.setLocalScale(4.8 * (0.82 + rise * 0.18), 2.35 * (0.82 + rise * 0.18), 0.13);
    }
    if (this.cardRoot?.enabled) {
      const reveal = smoothstep(this.stageElapsed / 1.15);
      this.cardRoot.setEulerAngles(0, 178 - reveal * 178, Math.sin(this.stageElapsed * 1.7) * 2.4);
      const scale = 0.52 + reveal * 0.48;
      this.cardRoot.setLocalScale(scale, scale, scale);
      this.cardRoot.setPosition(1.15, 2.1 + reveal * 0.16, 1.15);
    }

    const cameraPush = this.stage === 'card' ? smoothstep(this.stageElapsed / 1.25) * 2.4 : 0;
    this.camera.setPosition(0, 4.35, 16.5 - cameraPush);
    this.camera.lookAt(0.15, 2.05, -1.8);

    this.leftLight.setEulerAngles(-34, Math.sin(this.elapsed * 0.72) * 32, 0);
    this.rightLight.setEulerAngles(-34, Math.sin(this.elapsed * 0.72 + Math.PI) * 32, 0);
    this.sparkles.forEach((sparkle) => {
      const phase = this.elapsed * 1.35 + sparkle.phase;
      sparkle.entity.setPosition(
        sparkle.baseX + Math.sin(phase) * 0.18,
        sparkle.baseY + Math.sin(phase * 0.72) * 0.22,
        sparkle.baseZ + Math.cos(phase * 0.55) * 0.22
      );
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    this.updateHandle?.off();
    this.updateHandle = null;

    // Release owned GPU resources while the graphics device is still active.
    // AppBase.destroy() tears down the device, so destroying textures afterward
    // can throw inside React's cleanup and leave the screen blank.
    for (const resource of [
      this.infoMaterial,
      this.cardMaterial,
      this.infoTexture,
      this.cardTexture
    ]) {
      try {
        resource?.destroy();
      } catch (error) {
        console.warn('Pack walkout resource cleanup failed:', error);
      }
    }
    this.infoMaterial = null;
    this.cardMaterial = null;
    this.infoTexture = null;
    this.cardTexture = null;

    if (this.app) {
      try {
        this.app.destroy();
      } catch (error) {
        console.warn('Pack walkout app cleanup failed:', error);
      }
      this.app = null;
      this.device = null;
    } else if (this.device) {
      try {
        this.device.destroy();
      } catch (error) {
        console.warn('Pack walkout device cleanup failed:', error);
      }
      this.device = null;
    }
    this.canvas.remove();
  }
}
