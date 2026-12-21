import * as pc from 'playcanvas';
import { PlayCanvasPackWalkoutScene as BaseWalkoutScene } from './PackWalkoutScene.js';
import { getTeamKit } from '../data/teamKits';
import { WALKOUT_THEMES, WALKOUT_THEME_ORDER, resolveWalkoutThemeId } from './walkoutThemes.js';

// ------------------------------------------------------------------ constants
// FC Mobile style beats, in seconds from triggerWalkout(): pack crack, tunnel
// sprint, gate opens with a player silhouette, camera goes straight through the
// gate and the card materialises on the stage behind it.
export const WALKOUT_TIMELINE = Object.freeze({
  PACK_END: 1.8,
  TUNNEL_END: 3.4,
  DOOR_END: 4.8,
  CARD_END: 6.8,
});
export { WALKOUT_THEMES, WALKOUT_THEME_ORDER, resolveWalkoutThemeId };

const DEG = Math.PI / 180;
const ARCH_COUNT = 12;
const ARCH_GAP = 1.5;
const ARCH_START_Z = -2.0;
const DOOR_Z = -19.6;
const PACK_POS = [0, 0, 0.9];
// The reveal stage sits behind the blast door. The camera never swings back
// from a side angle: it flies through the open gate to the reveal mark.
const REVEAL_Z = -31.0;
const CARD_POS = [0, 2.45, REVEAL_Z];
const CAM_START_Z = 9.8;
const CAM_TUNNEL_END_Z = -8.6;
const CAM_DOOR_END_Z = -15.0;
const CAM_REVEAL_Z = REVEAL_Z + 7.4;
const archZ = (index) => ARCH_START_Z - index * ARCH_GAP;

// --------------------------------------------------------------------- easing
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const span = (value, from, to) => clamp01((value - from) / (to - from));
const smooth = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
const easeInOutCubic = (t) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutBack = (t) => { const x = clamp01(t); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------- colour
const hexToRgb = (hex) => {
  const value = String(hex || '#ffffff').replace('#', '');
  return [parseInt(value.slice(0, 2), 16) / 255, parseInt(value.slice(2, 4), 16) / 255, parseInt(value.slice(4, 6), 16) / 255];
};
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
const mixHex = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => lerp(v, hexToRgb(b)[i], t)));
const pcColour = (hex) => { const [r, g, b] = hexToRgb(hex); return new pc.Color(r, g, b); };

/** Canvas value for the UI theme chip colour (used by the HUD buttons). */
export const themeSwatch = (themeId) => WALKOUT_THEMES[themeId]?.primary || '#ffffff';

/** Short caption for the current timeline beat, for HUD text. */
export function phaseCaption(phase) {
  if (phase === 1) return 'The pack is dropping';
  if (phase === 2) return 'Sprint down the tunnel';
  if (phase === 3) return 'The gate is opening';
  if (phase === 4) return 'Through the gate — the card is revealed';
  return 'Tap to continue — drag the card to inspect it';
}

/**
 * 7-theme pack walkout and tunnel sequence.
 * Extends the existing PackWalkoutScene (WebGL setup, texture helpers, cleanup)
 * and replaces the scene, timeline and card with the procedural 5-phase build.
 */
export class PlayCanvasThemeWalkoutScene extends BaseWalkoutScene {
  constructor(container, card, tier = 'standard', options = {}) {
    super(container, card, tier);
    this.initialThemeId = resolveWalkoutThemeId(options.theme || card?.eventId, card?.rarity);
    this.currentThemeId = this.initialThemeId;
    this.onPhaseChange = options.onPhaseChange || null;
    this.onReady = options.onReady || null;
    this.ownedTextures = [];
    this.ownedMaterials = [];
    this.themeGroups = new Map();
    this.emblemGroups = {};
    this.particles = [];
    this.embers = [];
    this.jets = [];
    this.lasers = [];
    this.spinners = [];
    this.timeline = 0;
    this.wallTime = 0;
    this.phase = 1;
    this.shake = 0;
    this.fired = new Set();
    this.morph = null;
    this.archState = { twist: 0, scale: 1, bend: 0 };
    this.orbit = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, dragging: false, lastX: 0, lastY: 0 };
    this.archAnchors = [];
    this.pointerHandlers = null;
  }

  // ------------------------------------------------------------ small helpers
  mat(hex, opts = {}) {
    const material = new pc.StandardMaterial();
    material.diffuse = pcColour(hex);
    if (opts.emissive !== undefined) {
      material.emissive = pcColour(opts.emissive);
      material.emissiveIntensity = opts.emissiveIntensity ?? 1;
    }
    material.metalness = opts.metalness ?? 0.25;
    material.gloss = opts.gloss ?? 60;
    if (opts.opacity !== undefined && opts.opacity < 1) {
      material.opacity = opts.opacity;
      material.blendType = pc.BLEND_NORMAL;
      material.depthWrite = false;
    }
    material.update();
    this.ownedMaterials.push(material);
    return material;
  }

  emissiveMat(hex, intensity = 1.6) {
    return this.mat(hex, { emissive: hex, emissiveIntensity: intensity, metalness: 0.1, gloss: 40 });
  }

  prim(name, type, material, parent, pos, scale, euler) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type, material, castShadows: false, receiveShadows: false });
    (parent || this.app.root).addChild(entity);
    if (pos) entity.setLocalPosition(pos[0], pos[1], pos[2]);
    if (scale) entity.setLocalScale(scale[0], scale[1], scale[2]);
    if (euler) entity.setLocalEulerAngles(euler[0], euler[1], euler[2]);
    return entity;
  }

  /** Textured, self-lit material for card artwork, emblems and floor prints. */
  texturedMaterial(canvas, opts = {}) {
    const texture = new pc.Texture(this.device, {
      width: canvas.width,
      height: canvas.height,
      format: pc.PIXELFORMAT_R8_G8_B8_A8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    texture.setSource(canvas);
    this.ownedTextures.push(texture);
    const material = new pc.StandardMaterial();
    const glow = opts.emissive ?? 0.85;
    material.diffuse = new pc.Color(1, 1, 1);
    material.emissive = new pc.Color(glow, glow, glow);
    material.diffuseMap = texture;
    material.emissiveMap = texture;
    material.metalness = opts.metalness ?? 0.1;
    material.gloss = opts.gloss ?? 70;
    material.update();
    this.ownedMaterials.push(material);
    return { texture, material };
  }

  newCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  // ------------------------------------------------------------------- scene
  buildScene() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    this.app.scene.ambientLight = new pc.Color(theme.ambient[0], theme.ambient[1], theme.ambient[2]);
    this.applyPostProcessing();

    // Shared, morphed materials: floor, runway, neon edge, trim, white flash, glass.
    this.shared = {
      floor: this.mat(theme.floor, { gloss: 0.92 * 100, metalness: 0.35 }),
      runway: this.mat(theme.runway, { gloss: 62, metalness: 0.2 }),
      edge: this.emissiveMat(theme.primary, 1.8),
      trim: this.emissiveMat(theme.secondary, 1.2),
      white: this.emissiveMat('#ffffff', 2.0),
      glass: this.mat('#cfe9ff', { gloss: 96, metalness: 0.05, opacity: 0.22 }),
      shock: this.mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 1.5, opacity: 0.8 }),
    };

    // Reflective obsidian stage floor, runway and glowing edge strips. The floor
    // and runway continue behind the blast door to the reveal stage.
    this.prim('Walkout stage floor', 'box', this.shared.floor, this.app.root, [0, -0.3, -13.5], [46, 0.6, 63]);
    this.prim('Walkout runway', 'box', this.shared.runway, this.app.root, [0, 0.02, -11], [4.4, 0.06, 38]);
    for (const side of [-1, 1]) {
      this.prim('Runway neon edge ' + side, 'box', this.shared.edge, this.app.root, [side * 2.16, 0.07, -11], [0.06, 0.035, 37.4]);
      this.prim('Runway outer rail ' + side, 'box', this.shared.trim, this.app.root, [side * 2.4, 0.13, -11], [0.1, 0.16, 37]);
    }

    // Reveal stage behind the blast door: a lit dais, halo ring, light bars and
    // side pylons that frame the card once the camera is through the gate.
    const stageDark = this.mat(mixHex(theme.card.rim2, '#080b11', 0.7), { metalness: 0.7, gloss: 72 });
    this.prim('Reveal stage dais', 'box', stageDark, this.app.root, [0, 0.18, REVEAL_Z], [11.5, 0.36, 7.2]);
    this.prim('Reveal stage top', 'box', this.shared.runway, this.app.root, [0, 0.37, REVEAL_Z], [8.8, 0.04, 4.9]);
    this.prim('Reveal stage front edge', 'box', this.shared.edge, this.app.root, [0, 0.385, REVEAL_Z + 2.42], [8.8, 0.05, 0.09]);
    this.prim('Reveal stage step upper', 'box', stageDark, this.app.root, [0, 0.13, REVEAL_Z + 3.62], [6.6, 0.26, 1.1]);
    this.prim('Reveal stage step lower', 'box', stageDark, this.app.root, [0, 0.07, REVEAL_Z + 4.44], [8.4, 0.14, 0.9]);
    this.prim('Reveal stage back wall', 'box', stageDark, this.app.root, [0, 3.6, REVEAL_Z - 3.6], [22, 7.6, 0.5]);
    this.prim('Reveal stage halo ring', 'torus', this.shared.edge, this.app.root, [0, 2.6, REVEAL_Z - 2.9], [8.2, 0.55, 8.2], [90, 0, 0]);
    this.prim('Reveal stage halo core', 'torus', this.shared.trim, this.app.root, [0, 2.6, REVEAL_Z - 2.8], [6.3, 0.22, 6.3], [90, 0, 0]);
    for (let bar = -2; bar <= 2; bar += 1) {
      this.prim('Reveal stage light bar ' + bar, 'box', bar % 2 === 0 ? this.shared.white : this.shared.edge, this.app.root,
        [bar * 1.15, 4.9, REVEAL_Z - 3.2], [0.14, 2.9 - Math.abs(bar) * 0.45, 0.08]);
    }
    for (const side of [-1, 1]) {
      this.prim('Reveal stage pylon ' + side, 'box', this.shared.trim, this.app.root, [side * 5.2, 2.7, REVEAL_Z + 0.4], [0.6, 5.4, 0.6]);
      this.prim('Reveal stage pylon glow ' + side, 'box', this.shared.edge, this.app.root, [side * 4.86, 2.7, REVEAL_Z + 0.4], [0.08, 5.0, 0.08]);
    }

    this.buildLights(theme);
    this.buildPack();
    this.buildBlastDoor();
    this.buildAthlete();
    this.buildCard();
    this.buildParticles();
    this.buildCamera();
    this.setFog(theme);
    this.ensureThemeGroup(this.currentThemeId);
    this.applyTheme(this.currentThemeId, true);
    this.bindPointerOrbit();
    this.onPhaseChange?.(1);
    // A theme click can arrive before WebGL is ready; replay it now.
    if (this.pendingThemeId) {
      const pendingId = this.pendingThemeId;
      const pendingCard = this.pendingPlayer;
      this.pendingThemeId = null;
      this.pendingPlayer = null;
      this.triggerWalkout(pendingId, pendingCard || undefined);
    }
  }

  applyPostProcessing() {
    try {
      if (pc.TONEMAP_ACES !== undefined) this.app.scene.toneMapping = pc.TONEMAP_ACES;
    } catch (error) { /* tone mapping is optional polish */ }
  }

  setFog(theme) {
    try {
      const scene = this.app.scene;
      if (!scene.fog && pc.Fog) scene.fog = new pc.Fog();
      const fog = scene.fog;
      if (!fog) return;
      if (pc.FOG_LINEAR !== undefined) {
        fog.type = pc.FOG_LINEAR;
        fog.start = 12;
        fog.end = 48;
      }
      fog.color = pcColour(theme.fogColor);
      fog.density = theme.fogDensity;
      scene.ambientLight = new pc.Color(theme.ambient[0], theme.ambient[1], theme.ambient[2]);
    } catch (error) { /* fog is optional polish */ }
  }

  buildLights(theme) {
    this.keyLight = this.addLight('Walkout key spot', 'spot', theme.primary, 4.6, [0, 8.4, 6.2], [-52, 0, 0], 44);
    this.sideLightLeft = this.addLight('Walkout side spot left', 'spot', theme.secondary, 2.4, [-7.2, 7.0, 3.4], [-40, 34, 0], 40);
    this.sideLightRight = this.addLight('Walkout side spot right', 'spot', theme.secondary, 2.4, [7.2, 7.0, 3.4], [-40, -34, 0], 40);
    this.backLight = this.addLight('Walkout tunnel backlight', 'omni', theme.primary, 2.6, [0, 4.2, -18.2], null, 18);
    this.cardLight = this.addLight('Walkout card fill', 'omni', theme.accent, 2.0, [0, 3.4, REVEAL_Z + 2.6], null, 18);
    this.revealLight = this.addLight('Walkout reveal key spot', 'spot', theme.primary, 5.0, [0, 8.8, REVEAL_Z + 4.8], [-56, 0, 0], 48);
    this.dirLight = this.addLight('Walkout rim directional', 'directional', theme.directional.color, theme.directional.intensity, [0, 6, 4], [28, 18, 0], 40);
    this.cameraLight = this.addLight('Walkout camera travelling light', 'omni', theme.primary, 1.8, [0, 4, 10], null, 16);
    this.lightTargets = {
      key: { color: theme.primary, intensity: 4.6 },
      sideLeft: { color: theme.secondary, intensity: 2.4 },
      sideRight: { color: theme.secondary, intensity: 2.4 },
      back: { color: theme.primary, intensity: 2.6 },
      card: { color: theme.accent, intensity: 2.0 },
      reveal: { color: theme.primary, intensity: 5.0 },
      dir: { color: theme.directional.color, intensity: theme.directional.intensity },
      camera: { color: theme.primary, intensity: 1.8 },
    };
  }

  buildCamera() {
    this.camera = new pc.Entity('Theme walkout camera');
    this.camera.addComponent('camera', {
      fov: 45,
      nearClip: 0.1,
      farClip: 130,
      clearColor: pcColour(WALKOUT_THEMES[this.currentThemeId].sky),
    });
    this.app.root.addChild(this.camera);
    this.camera.setPosition(0, 3.3, CAM_START_Z);
    this.camera.lookAt(0, 2.0, 0.9);
    try {
      if (pc.TONEMAP_ACES !== undefined) {
        if (this.camera.camera && 'toneMapping' in this.camera.camera) this.camera.camera.toneMapping = pc.TONEMAP_ACES;
        if (this.app.scene && 'toneMapping' in this.app.scene) this.app.scene.toneMapping = pc.TONEMAP_ACES;
      }
    } catch (error) { /* tone mapping is optional polish */ }
  }

  // ------------------------------------------------------------ sealed pack
  drawPackFace(canvas, half, theme) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const [primary, secondary, accent] = [theme.primary, theme.secondary, theme.accent];
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, mixHex(theme.card.rim2, '#000000', 0.25));
    gradient.addColorStop(0.45, primary);
    gradient.addColorStop(0.7, secondary);
    gradient.addColorStop(1, mixHex(theme.card.rim2, '#000000', 0.45));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    // Foil crinkle streaks.
    ctx.save();
    ctx.globalAlpha = 0.32;
    for (let i = 0; i < 26; i += 1) {
      const x = ((i * 197) % w);
      ctx.strokeStyle = i % 2 ? '#ffffff' : '#000000';
      ctx.lineWidth = 2 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (half === 0 ? 90 : -90) + ((i * 37) % 60 - 30), h);
      ctx.stroke();
    }
    ctx.restore();
    // Embossed event emblem.
    const cx = half === 0 ? w * 0.72 : w * 0.28;
    const cy = h * 0.44;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = accent;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 10;
    for (let ring = 0; ring < 3; ring += 1) {
      ctx.beginPath();
      for (let point = 0; point < 16; point += 1) {
        const radius = (point % 2 ? 70 : 132) * (1 - ring * 0.24);
        const angle = (point / 16) * Math.PI * 2;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (point === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    // Crimped, serrated top and bottom seals.
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 26; i += 1) {
      const x = (i / 26) * w;
      ctx.fillRect(x, 0, w / 52, 26);
      ctx.fillRect(x, h - 26, w / 52, 26);
    }
    ctx.globalAlpha = 1;
    // Event title.
    ctx.fillStyle = accent;
    ctx.font = '900 58px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(theme.chip.slice(0, 12), w / 2, h * 0.82);
    ctx.font = 'bold 30px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('BOOSTER PACK', w / 2, h * 0.88);
  }

  buildPack() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    this.packRoot = new pc.Entity('Sealed 3D booster pack');
    this.app.root.addChild(this.packRoot);
    this.packRoot.setPosition(PACK_POS[0], 0, PACK_POS[2]);
    this.packHalves = [];
    for (const half of [0, 1]) {
      const canvas = this.newCanvas(512, 768);
      this.drawPackFace(canvas, half, theme);
      const { material } = this.texturedMaterial(canvas, { emissive: 0.35, metalness: 0.85, gloss: 88 });
      this.packFaceMaterial = this.packFaceMaterial || [];
      this.packFaceMaterial[half] = material;
      const halfRoot = new pc.Entity('Pack half ' + half);
      this.packRoot.addChild(halfRoot);
      const side = half === 0 ? -1 : 1;
      halfRoot.setLocalPosition(side * 0.35, 1.05, 0);
      this.prim('Pack foil half ' + half, 'box', material, halfRoot, [0, 0, 0], [0.7, 2.1, 0.18]);
      // Raised crimped seals and a foil ridge.
      this.prim('Pack crimp top ' + half, 'box', this.shared.trim, halfRoot, [0, 1.02, 0.0], [0.7, 0.09, 0.2]);
      this.prim('Pack crimp bottom ' + half, 'box', this.shared.trim, halfRoot, [0, -1.02, 0.0], [0.7, 0.09, 0.2]);
      this.prim('Pack foil ridge ' + half, 'box', this.shared.white, halfRoot, [0, 0, 0.095], [0.05, 1.86, 0.02]);
      this.packHalves.push(halfRoot);
    }
    // Energy seam that glows before the pack tears open.
    this.seamGlow = this.prim('Pack energy seam', 'box', this.shared.white, this.packRoot, [0, 1.05, 0.1], [0.05, 1.8, 0.06]);
    this.seamGlow.enabled = false;

    // Radial shockwave ring blasted across the floor when the pack bursts.
    this.shockwave = this.prim('Pack shockwave ring', 'torus', this.shared.shock, this.app.root, [PACK_POS[0], 0.06, PACK_POS[2]], [0.5, 0.05, 0.5]);
    this.shockwave.enabled = false;

    // Glowing embers / confetti that the torn halves dissolve into.
    const emberMats = [this.emissiveMat(theme.primary, 2.4), this.emissiveMat(theme.accent, 2.4), this.emissiveMat(theme.secondary, 2.2)];
    this.emberDirs = [];
    for (let i = 0; i < 18; i += 1) {
      const ember = this.prim('Pack ember ' + i, 'box', emberMats[i % 3], this.app.root, PACK_POS, [0.09, 0.09, 0.03]);
      ember.enabled = false;
      this.embers.push(ember);
      const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.2;
      this.emberDirs.push([Math.cos(angle) * (1.6 + (i % 5) * 0.35), 1.2 + (i % 4) * 0.45, Math.sin(angle) * (1.6 + (i % 5) * 0.35)]);
    }
  }

  updatePack(t, delta) {
    void delta;
    if (!this.packRoot) return;
    if (t > WALKOUT_TIMELINE.PACK_END + 0.1) {
      this.packRoot.enabled = false;
      this.seamGlow.enabled = false;
      this.shockwave.enabled = false;
      this.embers.forEach((ember) => { ember.enabled = false; });
      return;
    }
    this.packRoot.enabled = true;
    // Drop 0.0-0.45 s, settling bounce to 0.7 s.
    const drop = easeOutCubic(span(t, 0, 0.45));
    const bounce = t > 0.45 ? Math.sin(span(t, 0.45, 0.75) * Math.PI) * 0.11 : 0;
    this.packRoot.setLocalPosition(PACK_POS[0], lerp(7.6, 0, drop) + bounce, PACK_POS[2]);
    this.packRoot.setLocalEulerAngles(0, (1 - drop) * -70 + Math.sin(t * 0.9) * 2, 0);
    // Swell with internal pressure 0.6-1.15 s, then tear 1.15-1.75 s.
    const swell = 1 + smooth(span(t, 0.6, 1.15)) * 0.08;
    const tear = span(t, 1.12, 1.72);
    const tearEase = easeOutCubic(tear);
    this.packRoot.setLocalScale(swell * (1 - smooth(span(t, 1.45, 1.75)) * 0.92), swell * (1 - smooth(span(t, 1.45, 1.75)) * 0.92), swell);
    this.seamGlow.enabled = t > 0.5 && tear < 1;
    if (this.seamGlow.enabled) {
      const pulse = 0.5 + smooth(span(t, 0.5, 1.15)) * 1.6 + Math.sin(t * 40) * 0.12;
      this.seamGlow.setLocalScale(0.04 + pulse * 0.05, 1.85, 0.08);
      this.seamGlow.setLocalPosition(0, 1.05, 0.1 + pulse * 0.03);
    }
    this.packHalves.forEach((half, index) => {
      const side = index === 0 ? -1 : 1;
      half.setLocalPosition(side * (0.35 + tearEase * 1.5), 1.05 + tearEase * 0.85 - tearEase * tearEase * 1.2, tearEase * 0.35);
      half.setLocalEulerAngles(tearEase * -22, tearEase * side * 48, tearEase * side * 34);
    });
    // Shockwave ring.
    const shock = span(t, 1.32, 2.05);
    this.shockwave.enabled = shock > 0 && shock < 1;
    if (this.shockwave.enabled) {
      const radius = 0.4 + easeOutCubic(shock) * 12;
      this.shockwave.setLocalScale(radius, 0.04, radius);
      this.shared.shock.opacity = 0.85 * (1 - shock);
    }
    // Embers.
    const emberAge = span(t, 1.12, 1.95);
    this.embers.forEach((ember, index) => {
      const active = emberAge > 0 && emberAge < 1;
      ember.enabled = active;
      if (!active) return;
      const dir = this.emberDirs[index];
      const e = easeOutCubic(emberAge);
      ember.setLocalPosition(PACK_POS[0] + dir[0] * e, 1.05 + dir[1] * e + emberAge * 0.7, PACK_POS[2] + dir[2] * e);
      ember.setLocalEulerAngles(t * 260 + index * 40, t * 200 + index * 25, t * 170);
      const size = 0.1 * (1 - emberAge * 0.85);
      ember.setLocalScale(size, size, size * 0.4);
    });
  }

  // ---------------------------------------------------------- blast door / jets
  buildBlastDoor() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    this.doorRoot = new pc.Entity('Pneumatic blast door');
    this.app.root.addChild(this.doorRoot);
    const steel = this.mat(mixHex(theme.card.rim2, '#0b0d12', 0.55), { metalness: 0.85, gloss: 70 });
    const plate = this.mat(mixHex(theme.card.rim2, '#ffffff', 0.12), { metalness: 0.8, gloss: 64 });
    const glow = this.emissiveMat(theme.primary, 1.7);
    this.doorHalves = [];
    for (const side of [-1, 1]) {
      const half = new pc.Entity('Blast door half ' + side);
      this.doorRoot.addChild(half);
      half.setLocalPosition(side * 1.125, 2.6, DOOR_Z);
      this.prim('Blast door slab ' + side, 'box', steel, half, [0, 0, 0], [2.25, 5.2, 0.3]);
      for (let chevron = 0; chevron < 3; chevron += 1) {
        this.prim('Blast door chevron ' + side + ' ' + chevron, 'box', plate, half, [0, 1.55 - chevron * 1.55, 0.17], [1.7, 0.36, 0.08], [0, 0, side * 24]);
      }
      this.prim('Blast door glow strip ' + side, 'box', glow, half, [-side * 1.05, 0, 0.17], [0.07, 4.8, 0.08]);
      this.doorHalves.push(half);
    }
    this.prim('Blast door frame left', 'box', steel, this.doorRoot, [-2.5, 2.9, DOOR_Z], [0.5, 5.8, 0.7]);
    this.prim('Blast door frame right', 'box', steel, this.doorRoot, [2.5, 2.9, DOOR_Z], [0.5, 5.8, 0.7]);
    this.prim('Blast door frame top', 'box', steel, this.doorRoot, [0, 5.6, DOOR_Z], [5.5, 0.5, 0.7]);

    // Pressurised CO2 cryo-jets from floor nozzles.
    const jetMat = this.mat('#ffffff', { emissive: '#e6f4ff', emissiveIntensity: 1.4, opacity: 0.5, gloss: 10 });
    for (const side of [-1, 1]) {
      for (let index = 0; index < 5; index += 1) {
        const jet = this.prim('CO2 jet ' + side + ' ' + index, 'sphere', jetMat, this.app.root,
          [side * 2.6, 0.2, DOOR_Z + 1.0 + index * 0.55], [0.3, 0.3, 0.3]);
        jet.enabled = false;
        this.jets.push({ entity: jet, side, index });
      }
    }
  }

  updateDoor(t) {
    const open = easeOutCubic(span(t, 3.45, 4.3));
    this.doorHalves.forEach((half, index) => {
      const side = index === 0 ? -1 : 1;
      half.setLocalPosition(side * (1.125 + open * 2.35), 2.6, DOOR_Z);
    });
    const jetAge = span(t, 3.5, 4.85);
    this.jets.forEach((jet) => {
      const active = jetAge > 0 && jetAge < 1;
      jet.entity.enabled = active;
      if (!active) return;
      const k = easeOutCubic(jetAge);
      const angle = 45 * DEG;
      const travel = k * 3.4;
      jet.entity.setLocalPosition(
        jet.side * (2.55 + Math.cos(angle) * travel * (0.4 + (jet.index % 2) * 0.2)),
        0.15 + Math.sin(angle) * travel,
        DOOR_Z + 1.0 + jet.index * 0.5 + (jet.index % 2 ? 0.2 : -0.2),
      );
      const puff = (0.28 + k * 1.15) * (1 - smooth(span(jetAge, 0.55, 1)));
      jet.entity.setLocalScale(puff, puff, puff);
    });

    // Vault theme: spinning wheel, sliding bolts, then the circular door swings open.
    const vault = this.themeGroups.get('TOTS_CHAMPIONS_VAULT');
    if (vault?.vaultDoor) {
      const vaultOpen = easeInOutCubic(span(t, 4.15, 4.95));
      const unlatch = smooth(span(t, 3.4, 4.15));
      vault.vaultWheel?.setLocalEulerAngles(0, 0, -unlatch * 360);
      vault.vaultBolts.forEach((bolt, index) => {
        const angle = (index / 8) * Math.PI * 2;
        bolt.setLocalPosition(Math.cos(angle) * (1.55 + unlatch * 0.42), Math.sin(angle) * (1.55 + unlatch * 0.42), 0.3);
      });
      if (vault.vaultDoor) {
        vault.vaultDoor.setLocalPosition(-vaultOpen * 5.6, 2.65, DOOR_Z + 0.15 + vaultOpen * 0.6);
        vault.vaultDoor.setLocalEulerAngles(0, -vaultOpen * 62, 0);
      }
    }
  }

  // -------------------------------------------------- holographic athlete figure
  buildAthlete() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    const mat = this.mat('#0a1224', { emissive: theme.primary, emissiveIntensity: 1.15, opacity: 0.9, metalness: 0.2, gloss: 40 });
    this.athleteMat = mat;
    this.athleteRoot = new pc.Entity('Holographic athlete silhouette');
    this.app.root.addChild(this.athleteRoot);
    this.athleteRoot.enabled = false;
    const part = (name, pos, scale, euler) => this.prim('Athlete ' + name, 'capsule', mat, this.athleteRoot, pos, scale, euler);
    const ball = (name, pos, scale) => this.prim('Athlete ' + name, 'sphere', mat, this.athleteRoot, pos, scale);
    // Knee-slide celebration: torso leaning back, arms flung wide, one leg bent under.
    part('torso', [0, 0.98, -0.05], [0.52, 0.62, 0.34], [-16, 0, 0]);
    part('hips', [0, 0.58, 0.02], [0.42, 0.3, 0.32], [0, 0, 0]);
    ball('head', [0, 1.46, 0.06], [0.25, 0.29, 0.25]);
    part('neck', [0, 1.27, 0.02], [0.17, 0.16, 0.17], [-10, 0, 0]);
    for (const side of [-1, 1]) {
      part('upper arm ' + side, [side * 0.42, 1.2, 0.02], [0.15, 0.52, 0.15], [0, 0, side * -68]);
      part('forearm ' + side, [side * 0.78, 1.34, 0.1], [0.13, 0.48, 0.13], [-18, 0, side * -62]);
      ball('fist ' + side, [side * 0.98, 1.52, 0.2], [0.15, 0.15, 0.15]);
      part('thigh ' + side, [side * 0.16, 0.42, 0.18 + side * 0.06], [0.19, 0.52, 0.19], [side > 0 ? 68 : 24, 0, side * 8]);
      part('shin ' + side, [side * 0.19, 0.17, 0.46 + side * 0.26], [0.15, 0.52, 0.15], [84, 0, 0]);
      part('boot ' + side, [side * 0.19, 0.1, 0.7 + side * 0.3], [0.14, 0.26, 0.12], [70, 0, 0]);
    }
    this.athleteBaseZ = DOOR_Z - 0.1;
    this.athleteRoot.setLocalPosition(0, 0, this.athleteBaseZ);
  }

  updateAthlete(t) {
    if (!this.athleteRoot) return;
    // The silhouette dashes out of the open gate toward the camera, then the
    // camera keeps going through the gate to the card reveal.
    const start = 3.85;
    const fade = span(t, 4.35, 4.75);
    const active = t > start && fade < 1;
    this.athleteRoot.enabled = active;
    if (!active) return;
    const run = easeOutCubic(span(t, start, 4.75));
    this.athleteRoot.setLocalPosition(0, Math.abs(Math.sin(t * 11)) * 0.06 * (1 - run * 0.5), lerp(this.athleteBaseZ, DOOR_Z + 2.8, run));
    this.athleteRoot.setLocalEulerAngles(0, 0, Math.sin(t * 8) * 4);
    const scale = (0.95 + run * 0.1) * (1 - smooth(fade));
    this.athleteRoot.setLocalScale(scale, scale, scale);
  }

  // ---------------------------------------------------------------- 3D card
  buildCard() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    this.cardRimMat = this.mat(theme.card.rim, { metalness: 0.95, gloss: 90 });
    this.cardRim2Mat = this.mat(theme.card.rim2, { metalness: 0.85, gloss: 80 });
    this.cardGlowMat = this.emissiveMat(theme.card.glow, 1.8);
    this.cardRoot = new pc.Entity('3D player card');
    this.app.root.addChild(this.cardRoot);
    this.cardRoot.setPosition(CARD_POS[0], CARD_POS[1], CARD_POS[2]);
    this.cardRoot.enabled = false;

    // 1. Beveled outer metallic rim, 0.08 m wide, with filigree cut-outs.
    const rim = (name, pos, scale, euler) => this.prim(name, 'box', this.cardRimMat, this.cardRoot, pos, scale, euler);
    rim('Card rim top', [0, 1.135, 0], [1.6, 0.08, 0.14]);
    rim('Card rim bottom', [0, -1.135, 0], [1.6, 0.08, 0.14]);
    rim('Card rim left', [-0.76, 0, 0], [0.08, 2.19, 0.14]);
    rim('Card rim right', [0.76, 0, 0], [0.08, 2.19, 0.14]);
    // Filigree is a second, slightly inset metallic material.
    const filigree = (name, pos, scale, euler) => this.prim(name, 'box', this.cardRim2Mat, this.cardRoot, pos, scale, euler);
    for (const cx of [-0.76, 0.76]) {
      for (const cy of [-1.135, 1.135]) filigree('Card rim corner jewel', [cx, cy, 0.045], [0.15, 0.15, 0.12], [0, 0, 45]);
      filigree('Card rim filigree upper', [cx, 0.55, 0.055], [0.04, 0.5, 0.07]);
      filigree('Card rim filigree lower', [cx, -0.42, 0.055], [0.04, 0.34, 0.07]);
      filigree('Card rim filigree mid', [cx, 0.14, 0.055], [0.055, 0.07, 0.075]);
    }
    for (const cy of [-1.07, 1.07]) {
      for (const cx of [-0.42, -0.2, 0.2, 0.42]) filigree('Card rim filigree notch', [cx, cy, 0.055], [0.12, 0.03, 0.07]);
    }

    // 2. Recessed parallax chamber: backdrop at the back, portrait closer to the viewer.
    this.backdropCanvas = this.newCanvas(512, 768);
    const backdrop = this.texturedMaterial(this.backdropCanvas, { emissive: 0.95, metalness: 0.05, gloss: 20 });
    this.backdropMat = backdrop.material;
    this.backdropTex = backdrop.texture;
    this.prim('Card parallax backdrop', 'box', this.backdropMat, this.cardRoot, [0, 0, -0.055], [1.46, 2.2, 0.02]);

    // Inner chamber walls give the 0.06 m recess real depth.
    for (const side of [-1, 1]) {
      filigree('Card chamber wall side ' + side, [side * 0.7, 0, 0.02], [0.05, 2.1, 0.11]);
    }
    filigree('Card chamber wall top', [0, 1.045, 0.02], [1.45, 0.05, 0.11]);
    filigree('Card chamber wall bottom', [0, -1.045, 0.02], [1.45, 0.05, 0.11]);

    // Portrait layer: alpha-tested canvas bust in the player's real team kit.
    this.portraitCanvas = this.newCanvas(1024, 1536);
    const portraitTexture = new pc.Texture(this.device, {
      width: 1024, height: 1536, format: pc.PIXELFORMAT_R8_G8_B8_A8, mipmaps: false,
      minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    this.ownedTextures.push(portraitTexture);
    this.portraitTex = portraitTexture;
    this.portraitMat = new pc.StandardMaterial();
    this.portraitMat.diffuse = new pc.Color(1, 1, 1);
    this.portraitMat.emissive = new pc.Color(0.85, 0.85, 0.85);
    this.portraitMat.diffuseMap = portraitTexture;
    this.portraitMat.emissiveMap = portraitTexture;
    this.portraitMat.blendType = pc.BLEND_NORMAL;
    this.portraitMat.depthWrite = false;
    this.portraitMat.alphaTest = 0.35;
    this.portraitMat.gloss = 30;
    this.portraitMat.update();
    this.ownedMaterials.push(this.portraitMat);
    this.cardPortrait = this.prim('Card portrait layer', 'box', this.portraitMat, this.cardRoot, [0, 0, -0.012], [1.44, 2.16, 0.012]);

    // 3. OVR badge and position plate protruding 0.04 m on the upper-left wing.
    this.badgeCanvas = this.newCanvas(256, 256);
    const badge = this.texturedMaterial(this.badgeCanvas, { emissive: 0.95, metalness: 0.3, gloss: 80 });
    this.badgeMat = badge.material;
    this.badgeTex = badge.texture;
    filigree('Card badge frame', [-0.575, 0.845, 0.052], [0.5, 0.5, 0.11]);
    this.badgeEntity = this.prim('Card OVR badge', 'box', this.badgeMat, this.cardRoot, [-0.575, 0.845, 0.085], [0.42, 0.42, 0.05]);
    this.positionCanvas = this.newCanvas(256, 96);
    const plate = this.texturedMaterial(this.positionCanvas, { emissive: 0.95, metalness: 0.3, gloss: 70 });
    this.positionMat = plate.material;
    this.positionTex = plate.texture;
    this.positionEntity = this.prim('Card position plate', 'box', this.positionMat, this.cardRoot, [-0.575, 0.585, 0.075], [0.34, 0.13, 0.045]);

    // 4. Glossy glass-covered stat grid at the base.
    this.statsCanvas = this.newCanvas(640, 176);
    const stats = this.texturedMaterial(this.statsCanvas, { emissive: 0.95, metalness: 0.1, gloss: 60 });
    this.statsMat = stats.material;
    this.statsTex = stats.texture;
    this.statsPanel = this.prim('Card stat grid', 'box', this.statsMat, this.cardRoot, [0, -0.875, 0.056], [1.3, 0.32, 0.012]);
    this.statsGlass = this.prim('Card glass cover', 'box', this.shared.glass, this.cardRoot, [0, -0.875, 0.078], [1.36, 0.375, 0.022]);

    // Theme emblem that crowns the top edge (one group per theme, only one visible).
    this.emblemRoot = new pc.Entity('Card crown emblem');
    this.cardRoot.addChild(this.emblemRoot);
    this.emblemRoot.setLocalPosition(0, 1.2, 0.03);
    this.emblemRoot.setLocalScale(1.35, 1.35, 1.35);
    for (const kind of ['starball', 'crown', 'gears', 'laurel', 'sunburst', 'trophy', 'classic']) {
      this.emblemGroups[kind] = this.buildEmblem(kind);
    }
  }

  buildEmblem(kind) {
    const root = new pc.Entity('Card emblem ' + kind);
    this.emblemRoot.addChild(root);
    const glow = this.cardGlowMat;
    const metal = this.cardRimMat;
    const dark = this.cardRim2Mat;
    const add = (type, mat, pos, scale, euler) => this.prim('Emblem part ' + kind, type, mat, root, pos, scale, euler);
    if (kind === 'starball') {
      add('sphere', glow, [0, 0.02, 0.03], [0.26, 0.26, 0.16]);
      for (let k = 0; k < 8; k += 1) {
        const a = k * 45 * DEG;
        add('box', metal, [Math.cos(a) * 0.19, 0.02 + Math.sin(a) * 0.19, 0.02], [0.09, 0.24, 0.1], [0, 0, k * 45 - 90]);
      }
      add('torus', metal, [0, 0.02, 0.03], [0.62, 0.05, 0.62], [90, 0, 0]);
    } else if (kind === 'crown') {
      add('cylinder', metal, [0, -0.02, 0.02], [0.36, 0.14, 0.2]);
      for (let k = 0; k < 5; k += 1) {
        add('cone', metal, [-0.16 + k * 0.08, 0.14 + (k % 2) * 0.03, 0.02], [0.1, 0.22, 0.1]);
        add('sphere', glow, [-0.16 + k * 0.08, 0.26 + (k % 2) * 0.03, 0.04], [0.055, 0.055, 0.055]);
      }
    } else if (kind === 'gears') {
      for (const side of [-1, 1]) {
        const gear = new pc.Entity('Emblem mini gear ' + side);
        root.addChild(gear);
        gear.setLocalPosition(side * 0.19, 0.02, 0.02);
        gear.setLocalScale(0.34, 0.34, 0.34);
        this.prim('Emblem gear ring ' + side, 'torus', metal, gear, [0, 0, 0], [0.8, 0.16, 0.8], [90, 0, 0]);
        for (let t = 0; t < 8; t += 1) {
          const a = t * 45 * DEG;
          this.prim('Emblem gear tooth ' + side, 'box', metal, gear, [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0], [0.16, 0.16, 0.2], [0, 0, t * 45]);
        }
        this.prim('Emblem gear hub ' + side, 'sphere', glow, gear, [0, 0, 0.08], [0.26, 0.26, 0.18]);
      }
    } else if (kind === 'laurel') {
      add('torus', glow, [0, 0.03, 0.02], [0.46, 0.06, 0.46], [90, 0, 0]);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k += 1) {
          add('box', metal, [side * (0.12 + k * 0.055), -0.1 + k * 0.08, 0.03], [0.16, 0.06, 0.07], [0, 0, side * (30 - k * 12)]);
        }
      }
      add('sphere', metal, [0, 0.03, 0.05], [0.12, 0.12, 0.08]);
    } else if (kind === 'sunburst') {
      add('sphere', glow, [0, 0.02, 0.03], [0.34, 0.34, 0.16]);
      for (let k = 0; k < 9; k += 1) {
        const a = k * 40 * DEG;
        add('cone', metal, [Math.cos(a) * 0.26, 0.02 + Math.sin(a) * 0.26, 0.01], [0.1, 0.22, 0.08], [0, 0, k * 40 - 90]);
      }
    } else if (kind === 'trophy') {
      add('sphere', metal, [0, 0.16, 0.03], [0.26, 0.26, 0.24]);
      add('cylinder', glow, [0, -0.02, 0.03], [0.14, 0.16, 0.14]);
      add('box', dark, [0, -0.14, 0.03], [0.36, 0.1, 0.26]);
      add('sphere', metal, [0, -0.23, 0.03], [0.3, 0.14, 0.24]);
    } else {
      add('box', metal, [0, 0.02, 0.02], [0.3, 0.3, 0.09], [0, 0, 45]);
      add('box', glow, [0, 0.02, 0.06], [0.14, 0.14, 0.05], [0, 0, 45]);
    }
    return root;
  }

  drawBackdrop(theme) {
    const canvas = this.backdropCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const { primary, secondary, accent, card } = theme;
    if (card.backdrop === 'nebula') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#03061a'); g.addColorStop(0.5, '#0a1752'); g.addColorStop(1, '#1a0b3d');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const glow = (x, y, r, color, alpha) => {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha; ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
      };
      glow(150, 220, 260, primary, 0.55); glow(390, 520, 280, secondary, 0.6); glow(260, 380, 180, accent, 0.3);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 130; i += 1) {
        const x = (i * 197) % w, y = (i * 331) % h, s = (i % 3) * 0.6 + 0.5;
        ctx.globalAlpha = 0.35 + (i % 5) * 0.13; ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
    } else if (card.backdrop === 'popart') {
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.42;
      for (let r = 0; r < 14; r += 1) {
        ctx.fillStyle = r % 2 ? primary : secondary;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        const a0 = (r / 14) * Math.PI * 2, a1 = ((r + 1) / 14) * Math.PI * 2;
        ctx.arc(cx, cy, 700, a0, a1); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = accent;
      for (let ring = 0; ring < 9; ring += 1) {
        for (let k = 0; k < 26; k += 1) {
          const a = (k / 26) * Math.PI * 2 + ring * 0.12;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (60 + ring * 38), cy + Math.sin(a) * (60 + ring * 38), 3 + ring * 1.3, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (card.backdrop === 'vault') {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0D2B6B'); g.addColorStop(0.55, '#071a44'); g.addColorStop(1, '#0D2B6B');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = primary; ctx.globalAlpha = 0.85;
      for (let x = 0; x <= w; x += 32) { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(w / 2, h * 0.4, 150, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w / 2, h * 0.4, 118, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 12; k += 1) {
        const a = (k / 12) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 118, h * 0.4 + Math.sin(a) * 118); ctx.lineTo(w / 2 + Math.cos(a) * 150, h * 0.4 + Math.sin(a) * 150); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (card.backdrop === 'marble') {
      ctx.fillStyle = '#f7f5f0'; ctx.fillRect(0, 0, w, h);
      for (let vein = 0; vein < 26; vein += 1) {
        ctx.strokeStyle = vein % 4 === 0 ? 'rgba(212,175,55,0.55)' : 'rgba(120,118,112,0.32)';
        ctx.lineWidth = 1 + (vein % 3);
        ctx.beginPath();
        let x = (vein * 97) % w, y = 0;
        ctx.moveTo(x, y);
        while (y < h) { x += Math.sin((y + vein * 60) * 0.021) * 22 + ((vein * 31) % 15 - 7); y += 34; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      const shade = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.42, 380);
      shade.addColorStop(0, 'rgba(255,253,247,0.1)'); shade.addColorStop(1, 'rgba(140,98,57,0.42)');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
    } else if (card.backdrop === 'wave') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ff9d3c'); g.addColorStop(0.38, '#ffd600'); g.addColorStop(0.62, '#00b8d4'); g.addColorStop(1, '#054f5c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const sun = ctx.createRadialGradient(w * 0.5, h * 0.34, 8, w * 0.5, h * 0.34, 130);
      sun.addColorStop(0, '#fffbe6'); sun.addColorStop(0.5, '#ffe066'); sun.addColorStop(1, 'rgba(255,107,0,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
      for (let band = 0; band < 7; band += 1) {
        ctx.fillStyle = band % 2 ? 'rgba(0,200,83,0.55)' : 'rgba(0,184,212,0.65)';
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.56 + band * 32 + Math.sin(x * 0.035 + band * 1.3) * 16);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      }
    } else if (card.backdrop === 'deco') {
      ctx.fillStyle = '#050507'; ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.42;
      ctx.strokeStyle = primary; ctx.globalAlpha = 0.8;
      for (let r = 16; r < 520; r += 14) {
        ctx.lineWidth = r % 42 === 0 ? 3 : 1.4;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 360);
      g.addColorStop(0, 'rgba(255,207,64,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2b333b'); g.addColorStop(0.5, '#1E242B'); g.addColorStop(1, '#12171c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(234,236,239,0.28)'; ctx.lineWidth = 3;
      for (let y = 60; y < h; y += 90) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(w - 40, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(46,204,113,0.35)'; ctx.fillRect(0, h * 0.52, w, 8);
    }
    this.backdropTex.setSource(canvas);
    this.backdropMat.update();
  }

  drawPortrait() {
    const canvas = this.portraitCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const card = this.card;
    const theme = WALKOUT_THEMES[this.currentThemeId];
    const accent = theme.card.glow;
    const skin = card?.appearance?.skinTone || '#b77a52';
    const hair = card?.appearance?.hairColor || '#17191d';
    const hairStyle = card?.appearance?.hairStyle || 'short';
    const kit = getTeamKit(card?.clubName, card?.clubShort);
    ctx.clearRect(0, 0, 1024, 1536);
    ctx.save();
    ctx.translate(512, 0);

    // Kit shirt with the team pattern printed on it.
    const torsoPath = () => {
      ctx.beginPath();
      ctx.moveTo(-270, 990);
      ctx.quadraticCurveTo(-252, 800, -118, 752);
      ctx.lineTo(-65, 730); ctx.lineTo(-50, 782); ctx.lineTo(0, 808);
      ctx.lineTo(50, 782); ctx.lineTo(65, 730); ctx.lineTo(118, 752);
      ctx.quadraticCurveTo(252, 800, 270, 990); ctx.closePath();
    };
    ctx.fillStyle = skin; ctx.fillRect(-56, 630, 112, 160);
    ctx.fillStyle = kit.shirt; torsoPath(); ctx.fill();
    ctx.save(); torsoPath(); ctx.clip(); ctx.globalAlpha = 0.88; ctx.fillStyle = kit.trim;
    if (kit.pattern === 'stripes') { [-155, 0, 155].forEach((x) => ctx.fillRect(x - 42, 690, 84, 310)); }
    else if (kit.pattern === 'sash') { ctx.save(); ctx.translate(0, 850); ctx.rotate(-0.5); ctx.fillRect(-330, -44, 660, 88); ctx.restore(); }
    else if (kit.pattern === 'chest') { ctx.fillRect(-280, 870, 560, 68); ctx.fillRect(-280, 720, 122, 280); ctx.fillRect(158, 720, 122, 280); }
    else if (kit.pattern === 'shoulder') {
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 276, 996); ctx.quadraticCurveTo(side * 254, 800, side * 118, 752);
        ctx.lineTo(side * 60, 734); ctx.lineTo(side * 128, 996); ctx.closePath(); ctx.fill();
      }
    } else if (kit.pattern === 'side') { ctx.fillRect(-276, 690, 60, 310); ctx.fillRect(216, 690, 60, 310); }
    ctx.restore();
    ctx.strokeStyle = kit.trim; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-72, 770); ctx.lineTo(0, 836); ctx.lineTo(72, 770); ctx.stroke();
    ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(-208, 900); ctx.lineTo(-190, 976); ctx.moveTo(208, 900); ctx.lineTo(190, 976); ctx.stroke();
    ctx.fillStyle = kit.shorts; ctx.fillRect(-156, 978, 312, 46);

    // Head, ears, hair.
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(0, 548, 134, 178, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-133, 562, 23, 45, 0, 0, Math.PI * 2); ctx.ellipse(133, 562, 23, 45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hair;
    if (hairStyle === 'afro') {
      ctx.beginPath(); ctx.ellipse(0, 402, 162, 120, 0, Math.PI, Math.PI * 2); ctx.fill();
      for (let curl = 0; curl < 13; curl += 1) {
        const angle = Math.PI + (curl / 12) * Math.PI;
        ctx.beginPath(); ctx.arc(Math.cos(angle) * 142, 418 + Math.sin(angle) * 70, 29, 0, Math.PI * 2); ctx.fill();
      }
    } else if (hairStyle === 'long') {
      ctx.beginPath();
      ctx.moveTo(-140, 562); ctx.quadraticCurveTo(-170, 348, 0, 348);
      ctx.quadraticCurveTo(172, 348, 140, 562); ctx.lineTo(150, 770); ctx.lineTo(104, 706);
      ctx.lineTo(106, 508); ctx.quadraticCurveTo(0, 428, -106, 508);
      ctx.lineTo(-104, 706); ctx.lineTo(-150, 770); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(0, hairStyle === 'buzz' ? 415 : 418, 138, hairStyle === 'buzz' ? 46 : 84, 0, Math.PI, Math.PI * 2); ctx.fill();
      if (hairStyle === 'slick') {
        ctx.beginPath(); ctx.moveTo(-132, 412); ctx.quadraticCurveTo(-15, 318, 120, 392); ctx.quadraticCurveTo(36, 378, -132, 448); ctx.fill();
      }
    }
    // Face.
    ctx.strokeStyle = 'rgba(36,24,22,0.92)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-86, 534); ctx.lineTo(-30, 536); ctx.moveTo(30, 536); ctx.lineTo(86, 534); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(-55, 558, 23, 15, 0, 0, Math.PI * 2); ctx.ellipse(55, 558, 23, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#172033';
    ctx.beginPath(); ctx.arc(-55, 558, 9, 0, Math.PI * 2); ctx.arc(55, 558, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(70,35,25,0.68)'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, 568); ctx.lineTo(-10, 614); ctx.lineTo(8, 618);
    ctx.moveTo(-40, 662); ctx.quadraticCurveTo(0, 686, 40, 662); ctx.stroke();
    ctx.restore();

    // Name, club, league.
    ctx.textAlign = 'center';
    ctx.fillStyle = accent; ctx.font = 'bold 40px Arial';
    ctx.fillText(String(card?.clubShort || card?.clubName || '').toUpperCase(), 512, 1024);
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(4,8,18,0.85)';
    const name = String(card?.shortName || card?.name || 'PLAYER').toUpperCase().slice(0, 17);
    ctx.font = '900 84px Arial';
    ctx.strokeText(name, 512, 1124); ctx.fillStyle = '#ffffff'; ctx.fillText(name, 512, 1124);
    ctx.font = 'bold 32px Arial'; ctx.fillStyle = 'rgba(232,240,255,0.86)';
    ctx.fillText(String(card?.league || '').toUpperCase(), 512, 1180);
    this.portraitTex.setSource(canvas);
    this.portraitMat.update();
  }

  drawBadge(theme) {
    const ctx = this.badgeCanvas.getContext('2d');
    if (ctx) {
      const w = this.badgeCanvas.width;
      ctx.clearRect(0, 0, w, w);
      ctx.fillStyle = theme.card.rim2; ctx.fillRect(0, 0, w, w);
      const g = ctx.createLinearGradient(0, 0, w, w);
      g.addColorStop(0, theme.card.rim); g.addColorStop(0.5, theme.card.glow); g.addColorStop(1, theme.card.rim);
      ctx.strokeStyle = g; ctx.lineWidth = 16; ctx.strokeRect(10, 10, w - 20, w - 20);
      ctx.fillStyle = 'rgba(4,8,16,0.86)'; ctx.fillRect(26, 26, w - 52, w - 52);
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = '900 122px Arial';
      ctx.fillText(String(this.card?.ovr ?? '--'), w / 2, 148);
      ctx.fillStyle = theme.card.glow; ctx.font = 'bold 44px Arial';
      ctx.fillText(String(this.card?.position || ''), w / 2, 208);
      this.badgeTex.setSource(this.badgeCanvas);
      this.badgeMat.update();
    }
    const pctx = this.positionCanvas.getContext('2d');
    if (pctx) {
      const w = this.positionCanvas.width, h = this.positionCanvas.height;
      pctx.fillStyle = theme.card.rim2; pctx.fillRect(0, 0, w, h);
      pctx.strokeStyle = theme.card.rim; pctx.lineWidth = 8; pctx.strokeRect(4, 4, w - 8, h - 8);
      pctx.textAlign = 'center'; pctx.fillStyle = '#ffffff'; pctx.font = '900 58px Arial';
      pctx.fillText(String(this.card?.position || 'PL'), w / 2, h * 0.7);
      this.positionTex.setSource(this.positionCanvas);
      this.positionMat.update();
    }
  }

  drawStats(theme) {
    const ctx = this.statsCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.statsCanvas.width, h = this.statsCanvas.height;
    ctx.fillStyle = 'rgba(6,10,20,0.9)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = theme.card.rim; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    const stats = [
      ['PAC', this.card?.stats?.pac], ['SHO', this.card?.stats?.sho], ['PAS', this.card?.stats?.pas],
      ['DRI', this.card?.stats?.dri], ['DEF', this.card?.stats?.def], ['PHY', this.card?.stats?.phy],
    ];
    stats.forEach(([label, value], index) => {
      const col = index % 6;
      const x = 22 + col * 102;
      ctx.textAlign = 'left'; ctx.fillStyle = theme.card.glow; ctx.font = 'bold 30px Arial';
      ctx.fillText(label, x, 56);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 62px Arial';
      ctx.fillText(String(value ?? '--'), x, 132);
    });
    this.statsTex.setSource(this.statsCanvas);
    this.statsMat.update();
  }

  /** Apply every theme-specific colour and artwork to the shared card. */
  applyCardTheme(theme) {
    this.cardRimMat.diffuse = pcColour(theme.card.rim);
    this.cardRimMat.emissive = pcColour(theme.card.rim2);
    this.cardRimMat.emissiveIntensity = 0.25;
    this.cardRimMat.update();
    this.cardRim2Mat.diffuse = pcColour(theme.card.rim2);
    this.cardRim2Mat.update();
    this.cardGlowMat.diffuse = pcColour(theme.card.glow);
    this.cardGlowMat.emissive = pcColour(theme.card.glow);
    this.cardGlowMat.update();
    this.drawBackdrop(theme);
    this.drawBadge(theme);
    this.drawStats(theme);
    this.drawPortrait();
    for (const [kind, group] of Object.entries(this.emblemGroups)) group.enabled = kind === theme.card.emblem;
  }

  // --------------------------------------------------------- particles
  buildParticles() {
    const theme = WALKOUT_THEMES[this.currentThemeId];
    this.particleMats = theme.particles.colors.slice(0, 4).map((hex) => this.emissiveMat(hex, 1.5));
    while (this.particleMats.length < 4) this.particleMats.push(this.emissiveMat(theme.primary, 1.4));
    for (let i = 0; i < 48; i += 1) {
      const entity = this.prim('Atmosphere particle ' + i, 'box', this.particleMats[i % 4], this.app.root, [0, 3, -8], [0.07, 0.07, 0.02]);
      this.particles.push({ entity, seed: i * 0.731, x: ((i * 197) % 900) / 100 - 4.5, y: 0.4 + ((i * 53) % 560) / 100, z: -19 + ((i * 131) % 2200) / 100 });
    }
  }

  prepareParticles(theme) {
    theme.particles.colors.slice(0, 4).forEach((hex, index) => {
      const material = this.particleMats[index];
      if (!material) return;
      material.diffuse = pcColour(hex);
      material.emissive = pcColour(hex);
      material.update();
    });
    for (let i = theme.particles.colors.length; i < 4; i += 1) {
      const material = this.particleMats[i];
      if (!material) continue;
      material.diffuse = pcColour(theme.primary);
      material.emissive = pcColour(theme.primary);
      material.update();
    }
    this.particleCount = theme.particles.count;
  }

  updateParticles(t, delta, phase, theme) {
    const kind = theme.particles.kind;
    const speed = theme.particles.speed;
    const count = this.particleCount ?? theme.particles.count;
    this.particles.forEach((particle, index) => {
      const active = index < count;
      particle.entity.enabled = active;
      if (!active) return;
      const s = particle.seed;
      let x = particle.x, y = particle.y, z = particle.z;
      let sx = 0.07, sy = 0.07, sz = 0.02, rx = t * 60 + s * 90, ry = t * 80 + s * 70, rz = 0;
      if (kind === 'star') {
        x += Math.sin(t * 0.5 * speed + s * 4) * 1.4;
        y = 0.5 + ((particle.y + t * speed * 0.25) % 5.6);
        z = -18 + ((particle.z + 19 + t * speed * 0.4) % 22);
        sx = 0.12; sy = 0.12; sz = 0.025; rz = t * 150 + s * 180;
      } else if (kind === 'ribbon') {
        const fall = (particle.y * 0.2 + t * speed * 0.3 + s) % 1;
        x = particle.x + Math.sin(t * 2.1 + s * 6) * 0.9;
        y = 6.2 - fall * 6.2;
        z = particle.z + Math.cos(t * 1.3 + s * 3) * 0.3;
        sx = 0.32; sy = 0.06; sz = 0.015; rz = Math.sin(t * 3 + s) * 60;
      } else if (kind === 'dust') {
        x += Math.sin(t * 0.35 * speed + s * 5) * 0.6;
        y = 0.3 + ((particle.y + Math.sin(t * 0.5 + s) * 0.6 + 8) % 5.8);
        z += Math.cos(t * 0.3 * speed + s * 4) * 0.6;
        sx = 0.05; sy = 0.05; sz = 0.05;
      } else if (kind === 'petal') {
        const rise = (particle.y * 0.18 + t * speed * 0.22 + s) % 1;
        x = particle.x + Math.sin(t * 0.8 + s * 5) * 1.1;
        y = 0.2 + rise * 6.2;
        z = particle.z + Math.cos(t * 0.6 + s * 3) * 0.6;
        sx = 0.12; sy = 0.05; sz = 0.12; rx = t * 90 + s * 60; rz = t * 60 + s * 40;
      } else if (kind === 'droplet') {
        x += Math.sin(t * 0.9 * speed + s * 4) * 0.3;
        y = 0.8 + ((particle.y + Math.sin(t * 1.3 + s * 2) * 0.35) % 5.2);
        z += Math.cos(t * 0.7 + s * 5) * 0.25;
        sx = 0.08; sy = 0.13; sz = 0.08; rz = t * 30;
      } else if (kind === 'foil') {
        const fall = (particle.y * 0.16 + t * speed * 0.18 + s) % 1;
        x = particle.x + Math.sin(t * 0.9 + s * 5) * 0.7;
        y = 6.0 - fall * 6.0;
        z = particle.z + Math.sin(t * 0.5 + s * 3) * 0.4;
        sx = 0.14; sy = 0.14; sz = 0.012; rx = t * 110 + s * 90; ry = t * 80 + s * 40;
      } else {
        x += Math.sin(t * 0.25 + s * 3) * 0.8;
        y = 0.4 + ((particle.y + t * 0.05) % 4.6);
        z += Math.cos(t * 0.2 + s * 4) * 0.8;
        sx = 0.24; sy = 0.18; sz = 0.24;
      }
      particle.entity.setLocalPosition(x, y, z);
      particle.entity.setLocalEulerAngles(rx, ry, rz);
      particle.entity.setLocalScale(sx, sy, sz);
    });

    // Electric arc sparks across the floor (UCL Hero) or extra phase glints.
    void phase;
    void delta;
  }

  // --------------------------------------------------- themed tunnel groups
  ensureThemeGroup(themeId) {
    const existing = this.themeGroups.get(themeId);
    if (existing) return existing;
    const theme = WALKOUT_THEMES[themeId];
    const root = new pc.Entity('Theme tunnel ' + themeId);
    this.app.root.addChild(root);
    root.enabled = false;
    const mats = {
      metal: this.mat(theme.arch.metal, { metalness: theme.arch.metalness, gloss: theme.arch.metalGloss * 100 }),
      glow: this.emissiveMat(theme.arch.glow, theme.arch.glowIntensity),
      glowAlt: this.emissiveMat(theme.arch.glowAlt, theme.arch.glowIntensity),
      accent: this.emissiveMat(theme.accent, theme.arch.glowIntensity),
      light: this.emissiveMat(mixHex(theme.arch.glow, '#ffffff', 0.65), 1.9),
      runner: this.mat(theme.runway, { metalness: 0.2, gloss: 70 }),
    };
    const group = { id: themeId, root, mats, arches: [], spinners: [], lasers: [], vaultDoor: null, vaultWheel: null, vaultBolts: [] };
    const kind = theme.arch.kind;
    // Per-theme floor runner / carpet.
    if (kind === 'deco') {
      this.prim('Carpet runner', 'box', this.mat('#5a0a12', { metalness: 0.05, gloss: 22 }), root, [0, 0.055, -6], [3.5, 0.035, 27]);
      this.prim('Carpet gold border left', 'box', mats.glow, root, [-1.78, 0.07, -6], [0.05, 0.03, 27]);
      this.prim('Carpet gold border right', 'box', mats.glow, root, [1.78, 0.07, -6], [0.05, 0.03, 27]);
    } else if (kind === 'column') {
      this.prim('Pantheon mosaic runner', 'box', this.mat('#d8cdb4', { gloss: 50 }), root, [0, 0.055, -6], [3.4, 0.035, 27]);
      this.prim('Pantheon mosaic centre line', 'box', mats.glow, root, [0, 0.075, -6], [0.08, 0.02, 27]);
    } else if (kind === 'wave') {
      // Copacabana-style black and white wave mosaic runner.
      const runnerCanvas = this.newCanvas(256, 1024);
      const rctx = runnerCanvas.getContext('2d');
      if (rctx) {
        rctx.fillStyle = '#f3efe4'; rctx.fillRect(0, 0, 256, 1024);
        rctx.fillStyle = '#141414';
        for (let band = 0; band < 8; band += 1) {
          rctx.beginPath();
          for (let x = 0; x <= 256; x += 4) rctx.lineTo(x, band * 128 + 40 + Math.sin(x * 0.05 + band * 0.9) * 22);
          for (let x = 256; x >= 0; x -= 4) rctx.lineTo(x, band * 128 + 88 + Math.sin(x * 0.05 + band * 0.9 + 1.4) * 22);
          rctx.closePath(); rctx.fill();
        }
      }
      const runner = this.texturedMaterial(runnerCanvas, { emissive: 0.12, metalness: 0.05, gloss: 55 });
      this.prim('Copacabana wave runner', 'box', runner.material, root, [0, 0.058, -6], [3.6, 0.035, 27]);
    } else if (kind === 'gear') {
      this.prim('Vault bank floor inlay', 'box', mats.glowAlt, root, [0, 0.055, -6], [3.4, 0.035, 27]);
      this.prim('Vault centre strip', 'box', mats.glow, root, [0, 0.075, -6], [0.07, 0.02, 27]);
    } else if (kind === 'star') {
      this.prim('Hero stage inlay', 'box', mats.glowAlt, root, [0, 0.055, -6], [3.4, 0.035, 27]);
      this.prim('Hero centre strip', 'box', mats.glow, root, [0, 0.075, -6], [0.06, 0.02, 27]);
    } else if (kind === 'hoop') {
      this.prim('Birthday arcade runner', 'box', mats.glowAlt, root, [0, 0.055, -6], [3.4, 0.035, 27]);
    }

    for (let index = 0; index < ARCH_COUNT; index += 1) {
      const z = archZ(index);
      const arch = new pc.Entity(kind + ' arch ' + index);
      root.addChild(arch);
      arch.setLocalPosition(0, 0, z);
      group.arches.push(arch);
      const add = (name, type, material, pos, scale, euler) => this.prim(name, type, material, arch, pos, scale, euler);

      if (kind === 'star') {
        // 8-pointed UEFA Starball rib cage.
        for (let k = 0; k < 8; k += 1) {
          const a0 = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const a1 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
          const r0 = 3.3, r1 = 4.35;
          const p0 = [Math.cos(a0) * r0, 2.75 + Math.sin(a0) * r0 * 1.08];
          const p1 = [Math.cos(a1) * r1, 2.75 + Math.sin(a1) * r1 * 1.08];
          const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
          add('Starball rib', 'box', mats.metal, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0], [Math.hypot(dx, dy), 0.12, 0.2], [0, 0, Math.atan2(dy, dx) / DEG]);
        }
        add('Starball neon ring', 'torus', mats.glow, [0, 2.75, 0], [5.5, 0.1, 5.5], [90, 0, 0]);
        add('Starball hub light', 'sphere', mats.light, [0, 5.45, 0.1], [0.24, 0.24, 0.24]);
        if (index % 3 === 1) {
          // Rotating translucent glass-and-chrome star rings overhead.
          const ring = add('Starball spinning star ring', 'torus', mats.glowAlt, [0, 5.75, 0], [2.6, 0.07, 2.6], [90, 0, 0]);
          group.spinners.push({ entity: ring, speed: 34, axis: 'y' });
        }
      } else if (kind === 'hoop') {
        const hoopMat = index % 3 === 0 ? mats.glow : index % 3 === 1 ? mats.glowAlt : mats.accent;
        add('Arcade neon hoop', 'torus', hoopMat, [0, 2.7, 0], [4.9 - (index % 2) * 0.5, 0.15, 4.9 - (index % 2) * 0.5], [90, 0, (index % 2 ? 1 : -1) * 8]);
        add('Arcade inner hoop', 'torus', mats.metal, [0, 2.7, 0.1], [4.2, 0.07, 4.2], [90, 0, 0]);
        if (index % 2 === 0) {
          add('Arcade prism cube', 'box', index % 4 === 0 ? mats.glowAlt : mats.accent, [-3.25, 4.9, 0.3], [0.5, 0.5, 0.5], [25, index * 18, 30]);
          add('Arcade prism cube right', 'box', index % 4 === 0 ? mats.accent : mats.glow, [3.3, 5.0, 0.2], [0.42, 0.42, 0.42], [40, index * 22, 15]);
          const ring = add('Arcade ring', 'torus', mats.glowAlt, [3.2, 1.3, 0.3], [0.8, 0.08, 0.8], [90, 0, 0]);
          group.spinners.push({ entity: ring, speed: 90, axis: 'y' });
        } else {
          // Zig-zag lightning bolt.
          for (let b = 0; b < 3; b += 1) {
            add('Arcade lightning bolt', 'box', mats.accent, [-3.1 + b * 0.16, 5.25 - b * 0.34, 0.25], [0.42, 0.1, 0.1], [0, 0, b % 2 ? 38 : -38]);
          }
        }
      } else if (kind === 'gear') {
        add('Vault gear ring outer', 'torus', mats.metal, [0, 2.7, 0], [5.8, 0.26, 5.8], [90, 0, 0]);
        add('Vault gear ring inner', 'torus', mats.glow, [0, 2.7, 0], [4.3, 0.09, 4.3], [90, 0, 0]);
        for (let tooth = 0; tooth < 10; tooth += 1) {
          const a = (tooth / 10) * Math.PI * 2 + index * 0.12;
          add('Vault gear tooth', 'box', mats.metal, [Math.cos(a) * 2.95, 2.7 + Math.sin(a) * 2.95, 0], [0.42, 0.38, 0.36], [0, 0, a / DEG + 90]);
        }
      } else if (kind === 'column') {
        for (const side of [-1, 1]) {
          add('Marble column shaft', 'cylinder', mats.metal, [side * 3.5, 2.65, 0], [0.72, 5.3, 0.72]);
          add('Gold column capital', 'box', mats.glow, [side * 3.5, 5.38, 0], [1.05, 0.22, 1.05]);
          add('Gold column base', 'box', mats.glow, [side * 3.5, 0.12, 0], [1.05, 0.24, 1.05]);
        }
        add('Marble architrave', 'box', mats.metal, [0, 5.72, 0], [8.3, 0.42, 0.7]);
        if (index === 2 || index === 6 || index === 10) {
          // Three glowing archways: Past, Present and Future.
          add('Era archway glow', 'torus', index === 6 ? mats.glowAlt : mats.glow, [0, 3.0, 0.25], [6.6, 0.1, 6.2], [90, 0, 0]);
          add('Era archway keystone', 'sphere', mats.light, [0, 6.02, 0.3], [0.3, 0.3, 0.3]);
        }
      } else if (kind === 'wave') {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 5; k += 1) {
            add('Wave arch rail', 'box', mats.metal, [side * (3.5 + Math.sin(k * 1.5 + index * 0.4) * 0.4), 0.55 + k * 1.08, 0], [0.24, 1.2, 0.3], [0, 0, side * Math.cos(k * 1.5 + index * 0.4) * 20]);
          }
        }
        add('Wave arch crest', 'box', mats.glow, [0, 5.86, 0], [5.4, 0.14, 0.34], [0, 0, (index % 2 ? 1 : -1) * 8]);
        add('Wave arch crest left', 'box', mats.metal, [-2.5, 5.72, 0], [1.7, 0.24, 0.34], [0, 0, 18]);
        add('Wave arch crest right', 'box', mats.metal, [2.5, 5.72, 0], [1.7, 0.24, 0.34], [0, 0, -18]);
        if (index % 3 === 0) {
          const side = index % 6 === 0 ? -1 : 1;
          add('Palm trunk', 'cylinder', mats.metal, [side * 4.9, 1.9, 0.4], [0.26, 3.8, 0.26], [0, 0, side * 8]);
          for (let f = 0; f < 4; f += 1) {
            add('Palm frond', 'box', mats.glowAlt, [side * (4.9 + (f - 1.5) * 0.62), 4.1 + Math.cos(f * 1.1) * 0.3, 0.4], [1.5, 0.09, 0.42], [0, side * (f - 1.5) * 24, side * (f - 1.5) * -26]);
          }
          add('Surf festival drum ring', 'torus', mats.glow, [side * 4.6, 0.35, -0.4], [1.5, 0.14, 1.5]);
        }
      } else if (kind === 'deco') {
        for (const side of [-1, 1]) {
          add('Art deco lacquer pillar', 'box', mats.metal, [side * 4.0, 2.8, 0], [0.56, 5.6, 0.56]);
          add('Art deco gold pillar line', 'box', mats.glow, [side * 3.68, 2.75, 0.1], [0.1, 5.2, 0.16]);
          add('Art deco gold pillar line inner', 'box', mats.glowAlt, [side * 3.5, 2.75, 0.32], [0.05, 4.9, 0.07]);
          for (let bulb = 0; bulb < 4; bulb += 1) {
            add('Art deco marquee bulb', 'sphere', mats.light, [side * 3.82, 0.9 + bulb * 1.25, 0.33], [0.15, 0.15, 0.15]);
          }
        }
        add('Art deco lintel', 'box', mats.metal, [0, 5.82, 0], [8.6, 0.52, 0.56]);
        add('Art deco lintel gold', 'box', mats.glow, [0, 5.58, 0.2], [7.2, 0.1, 0.2]);
        add('Art deco lintel step', 'box', mats.glowAlt, [0, 5.42, 0.3], [5.0, 0.07, 0.1]);
        if (index % 3 === 0) {
          for (const side of [-1, 1]) {
            add('Gala acoustic fin', 'box', mats.glowAlt, [side * 4.75, 2.7, 0.2], [0.1, 4.6, 0.9], [0, side * 28, 0]);
          }
        }
      } else {
        // Default standard: grounded concrete and steel portal frames.
        for (const side of [-1, 1]) {
          add('Portal steel pillar', 'box', mats.metal, [side * 3.6, 2.7, 0], [0.44, 5.4, 0.44]);
        }
        add('Portal steel lintel', 'box', mats.metal, [0, 5.5, 0], [7.64, 0.4, 0.44]);
        add('Portal overhead strip light', 'box', mats.light, [0, 5.24, 0.16], [5.8, 0.07, 0.16]);
      }
    }

    if (kind === 'gear') {
      // Security laser grid that switches off arch by arch as the camera passes.
      for (let i = 0; i < 6; i += 1) {
        const laser = this.prim('Vault security laser ' + i, 'box', mats.glowAlt, root, [0, 0.9 + i * 0.72, -2.5 - i * 2.6], [7.2, 0.035, 0.035]);
        group.lasers.push(laser);
      }
      // Circular vault door with eight spinning bolts and a combination wheel.
      const vaultRoot = new pc.Entity('Vault door');
      root.addChild(vaultRoot);
      vaultRoot.setLocalPosition(0, 2.65, DOOR_Z + 0.15);
      group.vaultDoor = vaultRoot;
      const vadd = (name, type, material, pos, scale, euler) => this.prim(name, type, material, vaultRoot, pos, scale, euler);
      vadd('Vault door disc', 'cylinder', mats.metal, [0, 0, 0], [4.8, 0.5, 4.8], [90, 0, 0]);
      vadd('Vault door rim', 'torus', mats.glow, [0, 0, 0.28], [4.6, 0.22, 4.6], [90, 0, 0]);
      vadd('Vault door inner ring', 'torus', mats.glowAlt, [0, 0, 0.3], [2.6, 0.12, 2.6], [90, 0, 0]);
      for (let bolt = 0; bolt < 8; bolt += 1) {
        const a = (bolt / 8) * Math.PI * 2;
        const boltEntity = vadd('Vault locking bolt', 'box', mats.glow, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0.3], [0.34, 0.34, 0.34], [0, 0, a / DEG]);
        group.vaultBolts.push(boltEntity);
      }
      const wheel = new pc.Entity('Vault combination wheel');
      vaultRoot.addChild(wheel);
      wheel.setLocalPosition(0, 0, 0.42);
      group.vaultWheel = wheel;
      this.prim('Vault wheel rim', 'torus', mats.glow, wheel, [0, 0, 0], [1.3, 0.12, 1.3], [90, 0, 0]);
      for (let s = 0; s < 3; s += 1) this.prim('Vault wheel spoke', 'box', mats.glow, wheel, [0, 0, 0], [1.25, 0.09, 0.09], [0, 0, s * 60]);
      this.prim('Vault wheel hub', 'sphere', mats.light, wheel, [0, 0, 0.06], [0.34, 0.34, 0.2]);
    }

    this.themeGroups.set(themeId, group);
    return group;
  }

  /** Morph state snapshot of the colours that blend between themes. */
  themeSnapshot(themeId) {
    const theme = WALKOUT_THEMES[themeId];
    return {
      floor: theme.floor, runway: theme.runway, edge: theme.primary, trim: theme.secondary,
      fog: theme.fogColor, sky: theme.sky, ambient: theme.ambient.slice(),
      dirColor: theme.directional.color, dirIntensity: theme.directional.intensity,
      arch: { ...theme.arch },
    };
  }

  applyTheme(themeId, immediate = false) {
    const theme = WALKOUT_THEMES[themeId];
    if (!theme) return;
    const previous = this.currentThemeId;
    const from = this.morph && this.morph.t < 1 ? this.morph.from : this.themeSnapshot(previous);
    this.currentThemeId = themeId;
    for (const [id, group] of this.themeGroups) group.root.enabled = id === themeId;
    const group = this.ensureThemeGroup(themeId);
    group.root.enabled = true;
    this.morph = { t: immediate ? 1 : 0, from, to: themeId };
    this.doorRoot.enabled = !theme.vaultDoor;
    this.prepareParticles(theme);
    this.applyCardTheme(theme);
    this.applyMorph();
  }

  applyMorph() {
    if (!this.morph) return;
    const t = smooth(this.morph.t);
    const from = this.morph.from;
    const to = this.themeSnapshot(this.morph.to);
    const theme = WALKOUT_THEMES[this.morph.to];
    this.shared.floor.diffuse = pcColour(mixHex(from.floor, to.floor, t));
    this.shared.floor.update();
    this.shared.runway.diffuse = pcColour(mixHex(from.runway, to.runway, t));
    this.shared.runway.update();
    const edge = mixHex(from.edge, to.edge, t);
    this.shared.edge.diffuse = pcColour(edge); this.shared.edge.emissive = pcColour(edge); this.shared.edge.update();
    const trim = mixHex(from.trim, to.trim, t);
    this.shared.trim.diffuse = pcColour(trim); this.shared.trim.emissive = pcColour(trim); this.shared.trim.update();
    try {
      if (this.camera?.camera) this.camera.camera.clearColor = pcColour(mixHex(from.sky, to.sky, t));
      this.setFog({ ...theme, fogColor: mixHex(from.fog, to.fog, t), ambient: from.ambient.map((v, i) => lerp(v, to.ambient[i], t)) });
    } catch (error) { /* optional */ }
    this.archState = {
      twist: lerp(from.arch.twist, to.arch.twist, t),
      scale: lerp(from.arch.scale, to.arch.scale, t),
      bend: lerp(from.arch.bend, to.arch.bend, t),
    };
    const targets = {
      key: to.key || { color: theme.primary, intensity: 4.6 },
      sideLeft: { color: theme.secondary, intensity: 2.4 },
      sideRight: { color: theme.secondary, intensity: 2.4 },
      back: { color: theme.primary, intensity: 2.6 },
      card: { color: theme.accent, intensity: 2.0 },
      reveal: { color: theme.primary, intensity: 5.0 },
      dir: { color: to.dirColor, intensity: to.dirIntensity },
      camera: { color: theme.primary, intensity: 1.8 },
    };
    this.lightTargets = targets;
  }

  updateGroup(t) {
    const group = this.themeGroups.get(this.currentThemeId);
    if (!group) return;
    // Arch deformation: twist, scale and bend morph smoothly between themes.
    const { twist, scale, bend } = this.archState;
    group.arches.forEach((arch, index) => {
      const k = index / (ARCH_COUNT - 1);
      arch.setLocalEulerAngles(0, twist * 14 * (k - 0.5), bend * 4.5 * Math.sin(index * 0.9 + t * 0.35));
      arch.setLocalScale(scale, scale, 1);
    });
    for (const spinner of group.spinners) {
      spinner.entity.setLocalEulerAngles(90, t * spinner.speed, 0);
    }
    // Vault lasers switch off in sequence as the camera flies past them.
    if (group.lasers.length) {
      const passed = span(t, 1.6, 4.5) * (group.lasers.length + 0.6);
      group.lasers.forEach((laser, index) => {
        laser.enabled = index > passed;
        laser.setLocalScale(7.2 * (1 - clamp01(passed - index + 1)), 0.035, 0.035);
      });
    }
    // Athlete colour follows the active theme glow.
    if (this.athleteMat) {
      const glow = WALKOUT_THEMES[this.currentThemeId].primary;
      this.athleteMat.emissive = pcColour(glow);
      this.athleteMat.update();
    }
  }

  // -------------------------------------------------------- camera timeline
  impulse(time, amount) {
    const key = time.toFixed(2);
    if (this.fired.has(key)) return;
    if (this.timeline >= time) {
      this.fired.add(key);
      this.shake = Math.max(this.shake, amount);
    }
  }

  updateCamera(t, delta) {
    this.shake = Math.max(0, this.shake - delta * 0.85);
    const shakeX = Math.sin(t * 97) * this.shake;
    const shakeY = Math.sin(t * 71 + 1.3) * this.shake * 0.8;
    let x = 0, y = 3.3, z = CAM_START_Z, lx = 0, ly = 2.0, lz = 0.9, fov = 45;

    if (t < WALKOUT_TIMELINE.PACK_END) {
      // Phase 1: pack drop and crack. Slow push-in on the sealed pack.
      const u = smooth(span(t, 0, 1.8));
      x = 0; y = 3.25 - u * 0.15; z = CAM_START_Z - u * 1.0;
      lx = 0; ly = 1.95; lz = 0.9; fov = 45;
    } else if (t < WALKOUT_TIMELINE.TUNNEL_END) {
      // Phase 2: punch forward down the tunnel, FOV widens 45 -> 62 degrees.
      const u = easeInOutCubic(span(t, 1.55, 3.4));
      x = 0; y = lerp(3.1, 2.45, u); z = lerp(CAM_START_Z - 1.0, CAM_TUNNEL_END_Z, u);
      lx = 0; ly = lerp(1.95, 2.5, u); lz = lerp(0.9, DOOR_Z, u); fov = lerp(45, 62, smooth(span(t, 1.55, 3.0)));
    } else if (t < WALKOUT_TIMELINE.DOOR_END) {
      // Phase 3: keep driving toward the gate while it opens. No stop, no reset.
      const u = easeInOutCubic(span(t, 3.4, 4.8));
      x = 0; y = lerp(2.45, 2.42, u); z = lerp(CAM_TUNNEL_END_Z, CAM_DOOR_END_Z, u);
      lx = 0; ly = 2.45; lz = DOOR_Z; fov = lerp(62, 50, u);
    } else if (t < WALKOUT_TIMELINE.CARD_END) {
      // Phase 4: straight through the open gate to the reveal mark, looking at
      // the card. The gate plane passes around the middle of this phase.
      const u = easeInOutCubic(span(t, 4.8, 6.8));
      x = 0; z = lerp(CAM_DOOR_END_Z, CAM_REVEAL_Z, u);
      y = lerp(2.42, 2.40, u);
      lx = 0; ly = CARDPOS_LOOK_Y; lz = lerp(DOOR_Z, CARD_POS[2], smooth(span(t, 4.7, 5.3)));
      fov = lerp(50, 36, u);
    } else {
      // Phase 5: centred showcase; the player drags the card to inspect it.
      x = Math.sin(this.wallTime * 0.26) * 0.35;
      z = CAM_REVEAL_Z;
      y = 2.40 + Math.sin(this.wallTime * 0.5) * 0.07;
      lx = CARD_POS[0]; ly = CARDPOS_LOOK_Y; lz = CARD_POS[2]; fov = 36;
    }
    this.camera.setPosition(x + shakeX, y + shakeY, z);
    this.camera.lookAt(lx, ly, lz);
    if (this.camera.camera) this.camera.camera.fov = fov;
    this.cameraLight?.setPosition(x, y + 1.1, z + 0.6);
  }

  updateCard(t, delta) {
    if (!this.cardRoot) return;
    const orbit = this.orbit;
    const damp = Math.min(1, delta * 10);
    orbit.yaw += (orbit.targetYaw - orbit.yaw) * damp;
    orbit.pitch += (orbit.targetPitch - orbit.pitch) * damp;
    if (t < 5.2) {
      this.cardRoot.enabled = false;
      return;
    }
    this.cardRoot.enabled = true;
    const pop = easeOutBack(span(t, 5.2, 5.95));
    const settle = easeOutCubic(span(t, 5.2, 6.3));
    const scale = 0.5 + 0.5 * pop;
    this.cardRoot.setLocalScale(scale, scale, scale);
    this.cardRoot.setLocalPosition(CARD_POS[0], CARD_POS[1] + Math.sin(this.wallTime * 0.9) * 0.035, CARD_POS[2]);
    if (t < WALKOUT_TIMELINE.CARD_END) {
      // The card turns front-on to the camera. No side swing.
      this.cardRoot.setLocalEulerAngles(0, lerp(16, 0, settle), 0);
    } else {
      this.cardRoot.setLocalEulerAngles(orbit.pitch, orbit.yaw + Math.sin(this.wallTime * 0.35) * 2.5, 0);
    }
    // Card layers materialise in order: backdrop, portrait, frame, badge, stats.
    this.cardRimMat.opacity = 1;
    const portraitIn = easeOutCubic(span(t, 5.4, 5.85));
    this.cardPortrait.enabled = t > 5.4;
    this.cardPortrait.setLocalPosition(0, 0, lerp(-0.075, -0.012, portraitIn));
    this.cardPortrait.setLocalScale(1.44, 2.16 * Math.max(0.02, portraitIn), 0.012);
    const badgeIn = easeOutBack(span(t, 5.9, 6.3));
    this.badgeEntity.enabled = t > 5.9;
    this.positionEntity.enabled = t > 5.9;
    this.badgeEntity.setLocalScale(0.42 * Math.max(0.02, badgeIn), 0.42 * Math.max(0.02, badgeIn), 0.05 + badgeIn * 0.02);
    this.positionEntity.setLocalScale(0.34 * Math.max(0.02, badgeIn), 0.13 * Math.max(0.02, badgeIn), 0.045);
    const statsIn = smooth(span(t, 6.1, 6.55));
    this.statsPanel.enabled = t > 6.1;
    this.statsGlass.enabled = t > 6.1;
    this.statsPanel.setLocalScale(1.3 * Math.max(0.02, statsIn), 0.32 * Math.max(0.02, statsIn), 0.012);
    this.statsGlass.setLocalScale(1.36 * Math.max(0.02, statsIn), 0.375 * Math.max(0.02, statsIn), 0.022);
    // A soft emissive flash as the card finishes materialising.
    const flash = t > 5.2 && t < 6.5 ? Math.max(0, 1 - Math.abs(t - 5.55) / 0.6) : 0;
    this.cardLight.intensity = (this.lightTargets?.card?.intensity ?? 2) + flash * 5.5;
  }

  updateLights(t, delta) {
    const targets = this.lightTargets;
    if (!targets) return;
    const damp = Math.min(1, delta * 4.5);
    const apply = (light, target) => {
      if (!light?.light) return;
      const c = light.light.color;
      const targetColor = hexToRgb(target.color);
      c.r += (targetColor[0] - c.r) * damp;
      c.g += (targetColor[1] - c.g) * damp;
      c.b += (targetColor[2] - c.b) * damp;
      light.light.intensity += (target.intensity - light.light.intensity) * damp;
    };
    apply(this.keyLight, targets.key);
    apply(this.sideLightLeft, targets.sideLeft);
    apply(this.sideLightRight, targets.sideRight);
    apply(this.backLight, targets.back);
    apply(this.revealLight, targets.reveal);
    apply(this.dirLight, targets.dir);
    apply(this.cameraLight, targets.camera);
    if (this.cardLight?.light) {
      this.cardLight.light.color = pcColour(targets.card.color);
    }
    // Sweeping floodlights.
    this.keyLight.setEulerAngles(-52 + Math.sin(t * 0.7) * 9, Math.sin(t * 0.45) * 34, 0);
    this.sideLightLeft.setEulerAngles(-40 + Math.sin(t * 0.8) * 12, 34 + Math.sin(t * 0.55) * 26, 0);
    this.sideLightRight.setEulerAngles(-40 + Math.sin(t * 0.8 + 1.2) * 12, -34 - Math.sin(t * 0.55 + 0.6) * 26, 0);
  }

  // -------------------------------------------------------- public controls
  /** Replay the walkout. The theme always comes from the pack or card. */
  triggerWalkout(eventTheme, playerData) {
    if (this.disposed) return;
    if (playerData) this.card = playerData;
    if (!this.ready || !this.themeGroups) {
      this.pendingThemeId = eventTheme;
      this.pendingPlayer = playerData || null;
      return;
    }
    const themeId = resolveWalkoutThemeId(eventTheme, playerData?.rarity);
    if (themeId !== this.currentThemeId) this.applyTheme(themeId, false);
    else this.applyCardTheme(WALKOUT_THEMES[this.currentThemeId]);
    this.timeline = 0;
    this.wallTime = 0;
    this.phase = 1;
    this.shake = 0;
    this.fired.clear();
    this.orbit.yaw = 0; this.orbit.pitch = 0; this.orbit.targetYaw = 0; this.orbit.targetPitch = 0;
    if (this.packRoot) this.packRoot.enabled = true;
    if (this.packHalves) this.packHalves.forEach((half) => { half.setLocalScale(1, 1, 1); });
    this.onPhaseChange?.(1);
  }

  bindPointerOrbit() {
    this.canvas.style.touchAction = 'none';
    this.canvas.style.cursor = 'grab';
    const down = (event) => {
      if (this.phase < 5) return;
      this.orbit.dragging = true;
      this.orbit.lastX = event.clientX;
      this.orbit.lastY = event.clientY;
      this.canvas.style.cursor = 'grabbing';
      this.canvas.setPointerCapture?.(event.pointerId);
    };
    const move = (event) => {
      if (!this.orbit.dragging) return;
      const dx = event.clientX - this.orbit.lastX;
      const dy = event.clientY - this.orbit.lastY;
      this.orbit.lastX = event.clientX;
      this.orbit.lastY = event.clientY;
      this.orbit.targetYaw = Math.max(-35, Math.min(35, this.orbit.targetYaw + dx * 0.28));
      this.orbit.targetPitch = Math.max(-35, Math.min(35, this.orbit.targetPitch + dy * 0.22));
    };
    const up = () => {
      this.orbit.dragging = false;
      if (this.canvas) this.canvas.style.cursor = 'grab';
    };
    this.canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.pointerHandlers = { down, move, up };
  }

  // Stage hooks kept for compatibility with the base modal contract.
  setStage() { /* the 5-phase timeline replaced the manual reveal stages */ }

  update(dt) {
    if (!this.ready || this.disposed) return;
    const delta = Math.min(dt, 0.05);
    this.timeline += delta;
    this.wallTime += delta;
    const t = this.timeline;
    if (this.morph && this.morph.t < 1) {
      this.morph.t = Math.min(1, this.morph.t + delta / 0.6);
      this.applyMorph();
    }
    const phase = t < WALKOUT_TIMELINE.PACK_END ? 1 : t < WALKOUT_TIMELINE.TUNNEL_END ? 2 : t < WALKOUT_TIMELINE.DOOR_END ? 3 : t < WALKOUT_TIMELINE.CARD_END ? 4 : 5;
    if (phase !== this.phase) {
      this.phase = phase;
      this.onPhaseChange?.(phase);
    }
    this.impulse(0.45, 0.1);
    this.impulse(1.18, 0.28);
    this.impulse(3.55, 0.14);
    this.impulse(5.8, 0.22);
    this.updateCamera(t, delta);
    this.updateLights(t, delta);
    this.updateGroup(t, delta);
    this.updatePack(t, delta);
    this.updateDoor(t);
    this.updateAthlete(t);
    this.updateCard(t, delta);
    this.updateParticles(t, delta, phase, WALKOUT_THEMES[this.currentThemeId]);
  }

  dispose() {
    if (this.pointerHandlers) {
      this.canvas?.removeEventListener('pointerdown', this.pointerHandlers.down);
      window.removeEventListener('pointermove', this.pointerHandlers.move);
      window.removeEventListener('pointerup', this.pointerHandlers.up);
      window.removeEventListener('pointercancel', this.pointerHandlers.up);
      this.pointerHandlers = null;
    }
    for (const texture of this.ownedTextures || []) { try { texture?.destroy?.(); } catch (error) { /* ignore */ } }
    for (const material of this.ownedMaterials || []) { try { material?.destroy?.(); } catch (error) { /* ignore */ } }
    this.ownedTextures = [];
    this.ownedMaterials = [];
    super.dispose();
  }
}

// The card centre is looked up slightly below its top so the low-angle hero shot frames the badge.
const CARDPOS_LOOK_Y = CARD_POS[1] - 0.05;

/** Standalone controller matching the spec: triggerWalkout(eventTheme, playerData). */
export function triggerWalkout(scene, eventTheme, playerData) {
  scene?.triggerWalkout?.(eventTheme, playerData);
}
