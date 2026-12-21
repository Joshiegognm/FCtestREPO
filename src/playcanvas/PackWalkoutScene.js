import * as pc from 'playcanvas';
import { getTeamKit } from '../data/teamKits';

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
  fut_birthday: ['#d755a5', '#ffc1e5'],
  iconics: ['#111114', '#e4d1a0'],
  tropical_splash: ['#087f83', '#f5d879']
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
    this.confetti = [];
    this.fireworks = [];
    this.eventTheme = this.card.eventId || null;
    this.theme = RARITY_COLOURS[this.eventTheme] || RARITY_COLOURS[this.card.rarity] || RARITY_COLOURS.gold;
    this.beams = [];
    this.onResize = () => {
      if (this.app && !this.disposed) this.app.resizeCanvas();
    };
    this.onUpdate = (dt) => this.update(dt);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pc-pack-walkout-canvas';
    this.canvas.setAttribute('aria-label', 'Event-themed 3D pack walkout tunnel');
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
    const accentHex = this.theme[1];
    const baseHex = this.theme[0];
    const turf = makeMaterial(baseHex, true);
    const gold = makeMaterial(accentHex, true);
    const cyan = makeMaterial(baseHex, true);
    const blue = makeMaterial(accentHex, true);
    const magenta = makeMaterial(baseHex, true);
    const seatA = makeMaterial('#17283a');
    const seatB = makeMaterial('#233951');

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
    this.leftLight = this.addLight('Event primary spotlight', 'spot', accentHex, 4.8, [-7, 7, 1], [-38, 0, 0], 38);
    this.rightLight = this.addLight('Event secondary spotlight', 'spot', baseHex, 5.1, [7, 7, 1], [-38, 0, 0], 38);
    this.addLight('Tunnel event backlight', 'omni', baseHex, 2.4, [0, 4.1, -8.8], null, 14);
    this.addLight('Card reveal key light', 'omni', accentHex, 2.8, [0, 5.2, 4], null, 18);
    this.addLight('Soft front fill', 'directional', '#dceaff', 0.72, [0, 5, 5], [25, 20, 0], 30);

    // No avatar is rendered in this walkout: the tunnel, event lighting and
    // staged information panels create the suspense before the card reveal.
    this.addPrimitive('Event crest light', 'box', gold, this.app.root,
      [0, 5.25, -8.1], [2.3, 0.12, 0.12]);
    this.addPrimitive('Event tunnel floor inlay', 'box', cyan, this.app.root,
      [0, 0.085, -5.4], [0.06, 0.035, 5.2]);

    // A floating information slab changes to Country, Position, League and Club in that order.
    const infoCanvas = this.createTextureCanvas(1024, 512);
    this.infoCanvas = infoCanvas;
    this.infoTexture = this.makeCanvasTexture(infoCanvas);
    this.infoMaterial = this.makeCanvasMaterial(this.infoTexture);
    this.infoBoard = this.addPrimitive('3D player information slab', 'box', this.infoMaterial,
      this.app.root, [0, 3.55, -0.25], [4.8, 2.35, 0.13]);
    this.infoBoard.enabled = false;

    // The player card is a thin, textured 3D object that turns into the camera at reveal.
    const cardCanvas = this.createTextureCanvas(1024, 1536);
    this.cardCanvas = cardCanvas;
    this.cardTexture = this.makeCanvasTexture(cardCanvas);
    this.cardMaterial = this.makeCanvasMaterial(this.cardTexture);
    this.cardRoot = new pc.Entity('3D player card');
    this.app.root.addChild(this.cardRoot);
    this.cardRoot.setPosition(0, 2.1, 0.8);
    this.cardBack = this.addPrimitive('Player card backing', 'box', makeMaterial('#111827', true),
      this.cardRoot, [0, 0, -0.045], [2.5, 3.75, 0.09]);
    this.cardFace = this.addPrimitive('Player card front face', 'box', this.cardMaterial,
      this.cardRoot, [0, 0, 0.012], [2.46, 3.7, 0.035]);
    this.cardRoot.enabled = false;

    for (let index = 0; index < 18; index += 1) {
      const x = Math.sin(index * 12.989) * 8.2;
      const y = 0.8 + ((index * 7) % 19) * 0.28;
      const z = -8 + ((index * 13) % 21) * 0.82;
      const particle = this.addPrimitive('Tunnel sparkle ' + index, 'sphere',
        index % 2 ? cyan : gold, this.app.root, [x, y, z], [0.05, 0.05, 0.05]);
      this.sparkles.push({ entity: particle, baseX: x, baseY: y, baseZ: z, phase: index * 0.73 });
    }

    const eventMaterials = [gold, cyan, blue, magenta];
    for (let index = 0; index < 24; index += 1) {
      const entity = this.addPrimitive('Event confetti ' + index, 'box',
        eventMaterials[index % eventMaterials.length], this.app.root,
        [0, 4.8, 0], [0.07, 0.13, 0.025]);
      entity.enabled = false;
      this.confetti.push({ entity, phase: index / 24, sway: (index % 5) * 0.24, spin: index * 37 });
    }
    const burstOrigins = [[-3.8, 4.3, -2.3], [3.8, 4.8, -3.2], [0, 6.2, -6.5]];
    burstOrigins.forEach((origin, burstIndex) => {
      for (let particleIndex = 0; particleIndex < 9; particleIndex += 1) {
        const angle = (particleIndex / 9) * Math.PI * 2 + burstIndex * 0.18;
        const entity = this.addPrimitive('Event firework ' + burstIndex + ' ' + particleIndex,
          'sphere', eventMaterials[(particleIndex + burstIndex) % eventMaterials.length],
          this.app.root, origin, [0.14, 0.14, 0.14]);
        entity.enabled = false;
        this.fireworks.push({ entity, origin, angle, burstStart: burstIndex * 0.92 + 0.12 });
      }
    });

    this.camera = new pc.Entity('Pack walkout cinematic camera');
    this.camera.addComponent('camera', {
      fov: 42,
      nearClip: 0.1,
      farClip: 120,
      clearColor: new pc.Color(0.012, 0.022, 0.045)
    });
    this.app.root.addChild(this.camera);
    this.camera.setPosition(0, 4.7, 19.5);
    this.camera.lookAt(0, 2.1, -7);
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
    ctx.strokeStyle = this.theme[1];
    ctx.lineWidth = 12;
    ctx.strokeRect(20, 20, 984, 472);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(48, 54, 928, 5);
    ctx.fillStyle = this.theme[1];
    ctx.font = 'bold 40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('ULTIMATE TEAM  •  EVENT REVEAL', 512, 124);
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
    const [base, accent] = this.theme;
    const skin = this.card.appearance?.skinTone || '#b77a52';
    const hair = this.card.appearance?.hairColor || '#17191d';
    const hairStyle = this.card.appearance?.hairStyle || 'short';
    // The portrait wears the player's real team kit: shirt, shorts, trim and pattern.
    const kit = getTeamKit(this.card.clubName, this.card.clubShort);
    const jersey = kit.shirt;

    const gradient = ctx.createLinearGradient(60, 0, 964, 1536);
    gradient.addColorStop(0, '#091222');
    gradient.addColorStop(0.48, base);
    gradient.addColorStop(1, '#07101d');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 1536);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    for (let ring = 0; ring < 5; ring += 1) {
      ctx.beginPath();
      ctx.roundRect(92 + ring * 28, 330 + ring * 25, 840 - ring * 56, 650 - ring * 50, 34);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 20;
    ctx.strokeRect(22, 22, 980, 1492);
    ctx.lineWidth = 5;
    ctx.strokeRect(48, 48, 928, 1440);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.moveTo(65, 300); ctx.lineTo(955, 145); ctx.lineTo(955, 390); ctx.lineTo(65, 545);
    ctx.closePath(); ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = '900 132px Arial';
    ctx.fillText(String(this.card.ovr), 82, 178);
    ctx.font = 'bold 52px Arial';
    ctx.fillText(String(this.card.position || ''), 92, 246);

    const flag = FLAG_COLOURS[this.card.nationCode] || ['#2462ae', '#ffffff', '#cf3440'];
    const flagX = 804, flagY = 86, flagW = 142, flagH = 72;
    flag.forEach((hex, index) => {
      ctx.fillStyle = hex;
      ctx.fillRect(flagX + (flagW / 3) * index, flagY, flagW / 3, flagH);
    });
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.strokeRect(flagX, flagY, flagW, flagH);

    // Illustrated portrait using the same appearance metadata as PlayerCardGraphic.
    ctx.save();
    ctx.translate(512, 0);
    ctx.fillStyle = 'rgba(2,6,18,0.42)';
    ctx.beginPath(); ctx.ellipse(0, 786, 255, 250, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = skin; ctx.fillRect(-54, 640, 108, 150);
    const torsoPath = () => {
      ctx.beginPath();
      ctx.moveTo(-265, 970);
      ctx.quadraticCurveTo(-250, 805, -118, 758);
      ctx.lineTo(-65, 735); ctx.lineTo(-50, 785); ctx.lineTo(0, 810);
      ctx.lineTo(50, 785); ctx.lineTo(65, 735); ctx.lineTo(118, 758);
      ctx.quadraticCurveTo(250, 805, 265, 970); ctx.closePath();
    };
    ctx.fillStyle = jersey;
    torsoPath(); ctx.fill();
    // Kit pattern printed on the shirt, clipped to the torso shape.
    ctx.save();
    torsoPath(); ctx.clip();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = kit.trim;
    if (kit.pattern === 'stripes') {
      [-150, 0, 150].forEach((x) => ctx.fillRect(x - 40, 700, 80, 290));
    } else if (kit.pattern === 'sash') {
      ctx.save(); ctx.translate(0, 860); ctx.rotate(-0.5); ctx.fillRect(-320, -42, 640, 84); ctx.restore();
    } else if (kit.pattern === 'chest') {
      ctx.fillRect(-270, 880, 540, 66);
      ctx.fillRect(-270, 730, 118, 240); ctx.fillRect(152, 730, 118, 240);
    } else if (kit.pattern === 'shoulder') {
      ctx.beginPath();
      ctx.moveTo(-270, 990); ctx.quadraticCurveTo(-250, 805, -118, 758); ctx.lineTo(-60, 740); ctx.lineTo(-126, 990); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(270, 990); ctx.quadraticCurveTo(250, 805, 118, 758); ctx.lineTo(60, 740); ctx.lineTo(126, 990); ctx.closePath(); ctx.fill();
    } else if (kit.pattern === 'side') {
      ctx.fillRect(-270, 700, 58, 290); ctx.fillRect(212, 700, 58, 290);
    }
    ctx.restore();
    // Trim collar, sleeve cuffs and the shorts waistband hint.
    ctx.strokeStyle = kit.trim; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-72, 773); ctx.lineTo(0, 838); ctx.lineTo(72, 773); ctx.stroke();
    ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(-204, 906); ctx.lineTo(-188, 976); ctx.moveTo(204, 906); ctx.lineTo(188, 976); ctx.stroke();
    ctx.fillStyle = kit.shorts; ctx.fillRect(-150, 976, 300, 40);
    ctx.fillStyle = kit.socks; ctx.fillRect(-270, 958, 22, 40); ctx.fillRect(248, 958, 22, 40);

    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(0, 560, 133, 178, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-132, 574, 23, 45, 0, 0, Math.PI * 2);
    ctx.ellipse(132, 574, 23, 45, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = hair;
    if (hairStyle === 'afro') {
      ctx.beginPath(); ctx.ellipse(0, 414, 160, 118, 0, Math.PI, Math.PI * 2); ctx.fill();
      for (let curl = 0; curl < 13; curl += 1) {
        const angle = Math.PI + (curl / 12) * Math.PI;
        ctx.beginPath(); ctx.arc(Math.cos(angle) * 142, 430 + Math.sin(angle) * 70, 29, 0, Math.PI * 2); ctx.fill();
      }
    } else if (hairStyle === 'long') {
      ctx.beginPath();
      ctx.moveTo(-138, 574); ctx.quadraticCurveTo(-168, 360, 0, 360);
      ctx.quadraticCurveTo(170, 360, 138, 574); ctx.lineTo(148, 780); ctx.lineTo(102, 716);
      ctx.lineTo(105, 520); ctx.quadraticCurveTo(0, 440, -105, 520);
      ctx.lineTo(-102, 716); ctx.lineTo(-148, 780); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, hairStyle === 'buzz' ? 427 : 430, 137, hairStyle === 'buzz' ? 46 : 83,
        0, Math.PI, Math.PI * 2); ctx.fill();
      if (hairStyle === 'slick') {
        ctx.beginPath(); ctx.moveTo(-130, 424); ctx.quadraticCurveTo(-15, 330, 118, 404);
        ctx.quadraticCurveTo(36, 390, -130, 460); ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(36,24,22,0.92)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-82, 548); ctx.lineTo(-30, 548); ctx.moveTo(30, 548); ctx.lineTo(82, 548); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(-55, 570, 22, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(55, 570, 22, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#172033';
    ctx.beginPath(); ctx.arc(-55, 570, 9, 0, Math.PI * 2); ctx.arc(55, 570, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(70,35,25,0.68)'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, 580); ctx.lineTo(-10, 625); ctx.lineTo(8, 630);
    ctx.moveTo(-38, 674); ctx.quadraticCurveTo(0, 697, 38, 674); ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = '900 88px Arial';
    const name = String(this.card.shortName || this.card.name || 'PLAYER').toUpperCase();
    ctx.fillText(name.length > 18 ? name.slice(0, 18) : name, 512, 1114);
    ctx.fillStyle = accent; ctx.font = 'bold 38px Arial';
    ctx.fillText(String(this.card.clubShort || this.card.clubName || '').toUpperCase(), 512, 1180);
    ctx.fillStyle = '#e6edf7'; ctx.font = '30px Arial';
    ctx.fillText(String(this.card.league || '').toUpperCase(), 512, 1230);

    const statKeys = ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'];
    const statValues = [this.card.stats?.pac, this.card.stats?.sho, this.card.stats?.pas,
      this.card.stats?.dri, this.card.stats?.def, this.card.stats?.phy];
    statKeys.forEach((key, index) => {
      const col = index % 3, row = Math.floor(index / 3);
      const x = 245 + col * 267, y = 1355 + row * 68;
      ctx.fillStyle = accent; ctx.font = 'bold 28px Arial'; ctx.fillText(key, x - 40, y);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 38px Arial'; ctx.fillText(String(statValues[index] ?? '--'), x + 34, y);
    });
    ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.font = 'bold 25px Arial';
    ctx.fillText(String(this.card.rarity || '').replaceAll('_', ' ').toUpperCase(), 512, 1460);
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
      // The exact React card component is overlaid centrally during this stage.
      this.infoBoard.enabled = false;
      this.cardRoot.enabled = false;
    } else {
      this.infoBoard.enabled = false;
      this.cardRoot.enabled = false;
    }
  }

  update(dt) {
    if (!this.ready || this.disposed) return;
    this.elapsed += Math.min(dt, 0.05);
    this.stageElapsed += Math.min(dt, 0.05);

    // Travel down the event tunnel rather than following a footballer.
    const approach = smoothstep(this.elapsed / 5.8);
    const reveal = this.stage === 'card' ? smoothstep(this.stageElapsed / 1.15) : 0;
    if (this.stage === 'card') {
      this.camera.setPosition(0, 3.95, 9.5 - reveal * 0.65);
      this.camera.lookAt(0, 2.05, 0.8);
    } else {
      this.camera.setPosition(0, 4.7 - approach * 0.75, 19.5 - approach * 11.8);
      this.camera.lookAt(0, 2.05, -7 + approach * 7.1);
    }

    if (this.infoBoard?.enabled) {
      const rise = smoothstep(this.stageElapsed / 0.48);
      this.infoBoard.setLocalPosition(0, 3.3 + rise * 0.16, -0.25);
      this.infoBoard.setLocalScale(4.8 * (0.82 + rise * 0.18), 2.35 * (0.82 + rise * 0.18), 0.13);
    }
    if (this.cardRoot?.enabled) {
      const reveal = smoothstep(this.stageElapsed / 1.15);
      this.cardRoot.setEulerAngles(0, 178 - reveal * 178, Math.sin(this.stageElapsed * 1.7) * 2.4);
      const scale = 0.52 + reveal * 0.48;
      this.cardRoot.setLocalScale(scale, scale, scale);
      this.cardRoot.setPosition(0, 2.1 + reveal * 0.16, 0.8);
    }

    const fireworksActive = this.stage === 'card';
    this.confetti.forEach((piece) => {
      piece.entity.enabled = fireworksActive;
      if (!fireworksActive) return;
      const fall = (this.stageElapsed * 0.62 + piece.phase) % 1;
      const drift = Math.sin(this.stageElapsed * 2.4 + piece.sway) * 0.45;
      piece.entity.setPosition(Math.sin(piece.phase * Math.PI * 2) * 4.4 + drift,
        5.5 - fall * 5.6, -3.5 + Math.cos(piece.phase * Math.PI * 2) * 5);
      piece.entity.setEulerAngles(this.stageElapsed * 90 + piece.spin,
        this.stageElapsed * 130 + piece.spin, this.stageElapsed * 170);
    });
    this.fireworks.forEach((spark) => {
      const age = this.stageElapsed - spark.burstStart;
      const active = fireworksActive && age >= 0 && age <= 0.86;
      spark.entity.enabled = active;
      if (!active) return;
      const progress = clamp(age / 0.86, 0, 1);
      const radius = 0.35 + progress * 3.05;
      const lift = Math.sin(progress * Math.PI) * 0.55;
      spark.entity.setPosition(spark.origin[0] + Math.cos(spark.angle) * radius,
        spark.origin[1] + lift + Math.sin(spark.angle * 2) * radius * 0.22,
        spark.origin[2] + Math.sin(spark.angle) * radius * 0.35);
      const size = 0.16 * (1 - progress * 0.72);
      spark.entity.setLocalScale(size, size, size);
    });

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
