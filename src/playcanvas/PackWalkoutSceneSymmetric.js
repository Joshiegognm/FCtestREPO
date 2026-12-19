import * as pc from 'playcanvas';
import { PlayCanvasPackWalkoutScene as BaseWalkoutScene } from './PackWalkoutScene.js';

function sceneColour(hex) {
  const value = String(hex || '#ffffff').replace('#', '');
  return new pc.Color(
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255
  );
}

function sceneMaterial(hex, emissive = false) {
  const material = new pc.StandardMaterial();
  material.diffuse = sceneColour(hex);
  if (emissive) material.emissive = sceneColour(hex);
  material.metalness = 0.24;
  material.gloss = 78;
  material.update();
  return material;
}

const clampValue = (value, min, max) => Math.max(min, Math.min(max, value));
const ease = (value) => {
  const t = clampValue(value, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Symmetrical walkout layout. The base class still owns WebGL setup,
 * card artwork, info-panel artwork, resize handling and GPU cleanup.
 * This scene replaces the old one-sided composition and uses the textured
 * 3D card as the actual reveal rather than a DOM card placed over the canvas.
 */
export class PlayCanvasSymmetricPackWalkoutScene extends BaseWalkoutScene {
  buildScene() {
    const isIconics = this.eventTheme === 'iconics';
    const isTropical = this.eventTheme === 'tropical_splash';
    const accentHex = this.theme[1];
    const baseHex = this.theme[0];
    const floor = sceneMaterial(isIconics ? '#07080b' : isTropical ? '#063846' : '#050d19');
    const metal = sceneMaterial(isIconics ? '#171719' : isTropical ? '#0a4650' : '#101e31', true);
    const trim = sceneMaterial(isIconics ? '#d9c17f' : isTropical ? '#f7dc7e' : accentHex, true);
    const glow = sceneMaterial(isIconics ? '#f4efdf' : isTropical ? '#22cdbb' : baseHex, true);
    const softGlow = sceneMaterial(isIconics ? '#ffffff' : isTropical ? '#ff9375' : accentHex, true);
    const seatA = sceneMaterial(isIconics ? '#141416' : isTropical ? '#075460' : '#17283c');
    const seatB = sceneMaterial(isIconics ? '#252321' : isTropical ? '#0a6b66' : '#223951');
    const eventMaterials = [trim, glow, softGlow];
    const runwayMaterial = sceneMaterial(isIconics ? '#141311' : isTropical ? '#d8c18a' : baseHex);
    const clothMaterial = sceneMaterial('#f7f2e5');
    const palmWood = sceneMaterial('#6a492a');
    const palmLeaf = sceneMaterial('#159b77', true);

    // A single central runway and circular reveal platform establish the axis.
    this.addPrimitive('Walkout arena floor', 'box', floor, this.app.root,
      [0, -0.32, -1.3], [42, 0.55, 38]);
    this.addPrimitive('Central event runway', 'box', runwayMaterial, this.app.root,
      [0, 0.015, -4.4], [4.25, 0.08, 23]);
    this.addPrimitive('Central reveal platform', 'cylinder', metal, this.app.root,
      [0, 0.12, 0.75], [5.9, 0.32, 5.9]);
    this.addPrimitive('Reveal platform outer ring', 'torus', trim, this.app.root,
      [0, 0.31, 0.75], [6.0, 0.085, 6.0]);
    this.addPrimitive('Reveal platform inner ring', 'torus', softGlow, this.app.root,
      [0, 0.33, 0.75], [4.85, 0.045, 4.85]);

    // Three identical portal frames recede down the centre of the tunnel.
    [-11.5, -7.1, -2.7].forEach((z, frameIndex) => {
      for (const side of [-1, 1]) {
        this.addPrimitive('Tunnel portal ' + frameIndex + ' pillar ' + side,
          'box', metal, this.app.root,
          [side * 3.35, 2.7, z], [0.36, 5.35, 0.42]);
        this.addPrimitive('Tunnel portal ' + frameIndex + ' side light ' + side,
          'box', trim, this.app.root,
          [side * 3.10, 2.7, z + 0.24], [0.055, 4.9, 0.055]);
      }
      this.addPrimitive('Tunnel portal ' + frameIndex + ' header',
        'box', metal, this.app.root, [0, 5.38, z], [6.95, 0.36, 0.42]);
      this.addPrimitive('Tunnel portal ' + frameIndex + ' header light',
        'box', softGlow, this.app.root, [0, 5.14, z + 0.24], [5.8, 0.055, 0.055]);
    });

    // Mirrored runway rails and centreline lights.
    for (const side of [-1, 1]) {
      this.addPrimitive('Runway edge rail ' + side, 'box', metal, this.app.root,
        [side * 2.23, 0.12, -4.2], [0.12, 0.16, 22.8]);
      this.addPrimitive('Runway LED strip ' + side, 'box', trim, this.app.root,
        [side * 2.12, 0.205, -4.2], [0.055, 0.035, 22.2]);
      for (let index = 0; index < 8; index += 1) {
        const z = -12.2 + index * 2.25;
        this.addPrimitive('Runway marker ' + side + ' ' + index, 'box', softGlow,
          this.app.root, [side * 2.62, 0.12, z], [0.18, 0.06, 0.42]);
      }
      this.addPrimitive('Reveal side column ' + side, 'box', metal, this.app.root,
        [side * 4.15, 2.55, 0.65], [0.34, 5.1, 0.5]);
      this.addPrimitive('Reveal side column light ' + side, 'box', trim, this.app.root,
        [side * 3.94, 2.55, 0.91], [0.055, 4.65, 0.055]);
      this.addPrimitive('Reveal side banner ' + side, 'box', glow, this.app.root,
        [side * 5.8, 3.05, 0.2], [0.18, 3.4, 1.55]);
      this.addPrimitive('Stand fascia ' + side, 'box', metal, this.app.root,
        [side * 11.4, 3.15, -1.9], [0.38, 6.3, 27]);
      this.addPrimitive('Stand roof support ' + side, 'box', metal, this.app.root,
        [side * 8.5, 7.05, -1.9], [0.22, 0.22, 28]);

      for (let row = 0; row < 5; row += 1) {
        this.addPrimitive('Grandstand tier ' + side + ' ' + row,
          'box', row % 2 ? seatA : seatB, this.app.root,
          [side * (7.25 + row * 0.88), 1.25 + row * 0.57, -2.1],
          [0.65, 0.34, 25.5]);
      }
      for (let lightIndex = 0; lightIndex < 8; lightIndex += 1) {
        const z = -12 + lightIndex * 2.9;
        this.addPrimitive('Stand light ' + side + ' ' + lightIndex,
          'box', lightIndex % 2 ? trim : softGlow, this.app.root,
          [side * 7.8, 4.45, z], [0.1, 0.09, 0.95]);
      }
      this.addPrimitive('Roof outer beam ' + side, 'box', metal, this.app.root,
        [side * 8.95, 7.45, -1.8], [0.24, 0.22, 28]);
    }
    this.addPrimitive('Roof centre crossbeam', 'box', metal, this.app.root,
      [0, 7.55, -1.8], [18.1, 0.22, 0.3]);
    this.addPrimitive('Back centre event ribbon', 'box', trim, this.app.root,
      [0, 3.55, -13.25], [14.8, 0.28, 0.14]);
    this.addPrimitive('Front stage edge', 'box', trim, this.app.root,
      [0, 0.2, 3.75], [10.8, 0.16, 0.22]);

    // Every primary light has a matching light on the opposite side.
    this.leftLight = this.addLight('Mirrored event spotlight left', 'spot',
      accentHex, 4.9, [-6.6, 7.1, 4.4], [-38, 0, 0], 42);
    this.rightLight = this.addLight('Mirrored event spotlight right', 'spot',
      accentHex, 4.9, [6.6, 7.1, 4.4], [-38, 0, 0], 42);
    this.addLight('Tunnel backlight centre', 'omni', baseHex, 2.0,
      [0, 4.1, -10.4], null, 16);
    this.addLight('Card reveal fill left', 'omni', accentHex, 1.65,
      [-2.9, 3.65, 3.4], null, 15);
    this.addLight('Card reveal fill right', 'omni', accentHex, 1.65,
      [2.9, 3.65, 3.4], null, 15);
    this.addLight('Card rear rim light', 'omni', baseHex, 1.5,
      [0, 4.3, -1.2], null, 12);
    this.addLight('Soft front fill', 'directional', '#dceaff', 0.62,
      [0, 5, 6], [25, 0, 0], 30);

    // A small symmetric crest above the final card position.
    this.addPrimitive('Centre crest top line', 'box', trim, this.app.root,
      [0, 5.95, 0.65], [2.3, 0.09, 0.1]);
    this.addPrimitive('Centre crest left wing', 'box', softGlow, this.app.root,
      [-0.92, 5.68, 0.65], [0.1, 0.42, 0.1]);
    this.addPrimitive('Centre crest right wing', 'box', softGlow, this.app.root,
      [0.92, 5.68, 0.65], [0.1, 0.42, 0.1]);

    if (isIconics) {
      // Iconics: black marble, royal-white silk drapes and restrained gold
      // architecture create a ceremonial hall around the central card axis.
      for (const side of [-1, 1]) {
        const column = this.addPrimitive('Iconics gold ceremonial column ' + side,
          'cylinder', trim, this.app.root, [side * 5.45, 2.85, 0.3], [0.28, 5.7, 0.28]);
        this.addPrimitive('Iconics column foot ' + side, 'cylinder', trim,
          this.app.root, [side * 5.45, 0.18, 0.3], [0.62, 0.20, 0.62]);
        const cloth = this.addPrimitive('Iconics royal-white silk drape ' + side,
          'box', clothMaterial, this.app.root, [side * 6.65, 3.0, -0.55], [1.2, 5.2, 0.10]);
        cloth.setEulerAngles(0, 0, side * -5.5);
        const goldFold = this.addPrimitive('Iconics gold silk fold ' + side,
          'box', trim, this.app.root, [side * 6.0, 3.15, -0.35], [0.07, 4.9, 0.08]);
        goldFold.setEulerAngles(0, 0, side * -5.5);
      }
      this.addPrimitive('Iconics royal lintel', 'box', trim, this.app.root,
        [0, 6.15, 0.45], [11.5, 0.16, 0.20]);
      this.addPrimitive('Iconics white inner lintel', 'box', clothMaterial, this.app.root,
        [0, 5.97, 0.45], [8.5, 0.065, 0.12]);
      this.addPrimitive('Iconics silk stage runner', 'box', clothMaterial, this.app.root,
        [0, 0.075, 0.72], [3.5, 0.05, 6.8]);
    }

    if (isTropical) {
      // Tropical Splash: lagoon water, warm sand and paired palms frame the
      // walkout without obscuring the card or increasing the crowd draw cost.
      const lagoon = sceneMaterial('#087e87', true);
      const sand = sceneMaterial('#e6cd91');
      this.addPrimitive('Tropical lagoon stage pool', 'box', lagoon, this.app.root,
        [0, -0.005, 0.45], [30, 0.055, 15]);
      this.addPrimitive('Tropical sand runway inset', 'box', sand, this.app.root,
        [0, 0.055, -4.3], [3.35, 0.045, 21]);
      for (const side of [-1, 1]) {
        for (let palm = 0; palm < 2; palm += 1) {
          const x = side * (7.5 + palm * 1.05);
          const z = 1.0 - palm * 7.4;
          this.addPrimitive('Tropical palm trunk ' + side + ' ' + palm,
            'cylinder', palmWood, this.app.root, [x, 2.0, z], [0.20, 4.0, 0.20]);
          for (let leaf = 0; leaf < 4; leaf += 1) {
            const angle = -64 + leaf * 42;
            const radians = angle * Math.PI / 180;
            const leafEntity = this.addPrimitive('Tropical palm frond ' + side + ' ' + palm + ' ' + leaf,
              'box', palmLeaf, this.app.root,
              [x + Math.sin(radians) * 1.0, 4.0 + Math.cos(radians) * 0.22, z],
              [0.16, 0.07, 2.45]);
            leafEntity.setEulerAngles(0, side * (angle - 90), side * (angle * 0.28));
          }
        }
        for (let wave = 0; wave < 4; wave += 1) {
          this.addPrimitive('Tropical water ripple ' + side + ' ' + wave,
            'box', softGlow, this.app.root,
            [side * (5.25 + wave * 0.28), 0.105, -9.2 + wave * 5.7],
            [0.07, 0.035, 2.4]);
        }
      }
      this.addPrimitive('Tropical sun halo', 'torus', trim, this.app.root,
        [0, 5.15, -10.3], [2.2, 0.06, 2.2]);
      this.addPrimitive('Tropical coral centre crest', 'box', softGlow, this.app.root,
        [0, 5.55, -10.25], [1.2, 0.11, 0.12]);
    }

    const infoCanvas = this.createTextureCanvas(1024, 512);
    this.infoCanvas = infoCanvas;
    this.infoTexture = this.makeCanvasTexture(infoCanvas);
    this.infoMaterial = this.makeCanvasMaterial(this.infoTexture);
    this.infoBoard = this.addPrimitive('Central player information board',
      'box', this.infoMaterial, this.app.root, [0, 3.65, 0.55], [4.8, 2.3, 0.13]);
    this.infoBoard.enabled = false;

    // The 3D mesh is now the card reveal. No HTML card is layered over the scene.
    const cardCanvas = this.createTextureCanvas(1024, 1536);
    this.cardCanvas = cardCanvas;
    this.cardTexture = this.makeCanvasTexture(cardCanvas);
    this.cardMaterial = this.makeCanvasMaterial(this.cardTexture);
    this.cardRoot = new pc.Entity('Central 3D player card');
    this.app.root.addChild(this.cardRoot);
    this.cardRoot.setPosition(0, 2.18, 0.9);
    const cardBackingMaterial = sceneMaterial(isIconics ? '#08090b' : isTropical ? '#06414a' : '#111827', true);
    this.cardBack = this.addPrimitive('Central player card backing', 'box',
      cardBackingMaterial, this.cardRoot, [0, 0, -0.055], [2.98, 4.48, 0.11]);
    this.cardFace = this.addPrimitive('Central player card face', 'box',
      this.cardMaterial, this.cardRoot, [0, 0, 0.012], [2.92, 4.42, 0.035]);
    this.cardRoot.enabled = false;

    // Sparkles are authored as mirrored pairs to preserve the centreline.
    for (let index = 0; index < 9; index += 1) {
      const baseX = 3.35 + (index % 3) * 1.15;
      const baseY = 0.95 + ((index * 7) % 17) * 0.29;
      const baseZ = -10.4 + ((index * 5) % 15) * 1.35;
      for (const side of [-1, 1]) {
        const particle = this.addPrimitive('Mirrored tunnel sparkle ' + index + ' ' + side,
          'sphere', index % 2 ? trim : softGlow, this.app.root,
          [side * baseX, baseY, baseZ], [0.05, 0.05, 0.05]);
        this.sparkles.push({ entity: particle, side, baseX, baseY, baseZ, phase: index * 0.73 });
      }
    }

    // Confetti uses matching left/right positions with mirrored drift and rotation.
    for (let index = 0; index < 12; index += 1) {
      const baseX = 3.0 + (index % 4) * 0.72;
      const baseY = 4.2 + (index % 3) * 0.52;
      const baseZ = -3.5 + (index % 4) * 1.15;
      for (const side of [-1, 1]) {
        const entity = this.addPrimitive('Mirrored reveal confetti ' + index + ' ' + side,
          'box', eventMaterials[index % eventMaterials.length], this.app.root,
          [side * baseX, baseY, baseZ], [0.07, 0.13, 0.025]);
        entity.enabled = false;
        this.confetti.push({
          entity, side, baseX, baseY, baseZ,
          phase: index / 12, sway: (index % 5) * 0.24, spin: index * 37
        });
      }
    }

    // Two matched side bursts plus one centre burst frame the card without
    // favouring either side of the composition.
    const burstOrigins = [
      { x: -4.35, y: 4.85, z: -2.7, side: -1, pair: 0 },
      { x: 4.35, y: 4.85, z: -2.7, side: 1, pair: 0 },
      { x: 0, y: 6.2, z: -7.0, side: 0, pair: 1 }
    ];
    burstOrigins.forEach((burst) => {
      for (let particleIndex = 0; particleIndex < 10; particleIndex += 1) {
        const angle = (particleIndex / 10) * Math.PI * 2;
        const entity = this.addPrimitive('Symmetric event firework ' + burst.pair + ' ' + burst.side + ' ' + particleIndex,
          'sphere', eventMaterials[(particleIndex + burst.pair) % eventMaterials.length],
          this.app.root, [burst.x, burst.y, burst.z], [0.14, 0.14, 0.14]);
        entity.enabled = false;
        this.fireworks.push({
          entity,
          origin: [burst.x, burst.y, burst.z],
          angle,
          side: burst.side,
          burstStart: burst.pair * 0.92 + 0.12
        });
      }
    });

    this.camera = new pc.Entity('Centered pack walkout camera');
    this.camera.addComponent('camera', {
      fov: 38,
      nearClip: 0.1,
      farClip: 120,
      clearColor: new pc.Color(0.012, 0.022, 0.045)
    });
    this.app.root.addChild(this.camera);
    this.camera.setPosition(0, 4.75, 19.5);
    this.camera.lookAt(0, 2.45, -7.5);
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
      this.infoBoard.enabled = false;
      this.drawCardFace();
      this.cardRoot.enabled = true;
      this.cardRoot.setPosition(0, 2.18, 0.9);
      this.cardRoot.setLocalScale(0.68, 0.68, 0.68);
      this.cardRoot.setEulerAngles(0, 174, 0);
      this.camera.camera.fov = 36;
    } else {
      this.infoBoard.enabled = false;
      this.cardRoot.enabled = false;
    }
  }

  update(dt) {
    if (!this.ready || this.disposed) return;
    const delta = Math.min(dt, 0.05);
    this.elapsed += delta;
    this.stageElapsed += delta;

    const approach = ease(this.elapsed / 5.8);
    if (this.stage === 'card') {
      const reveal = ease(this.stageElapsed / 1.2);
      // A straight-on, near-eye-level reveal keeps the card genuinely centred
      // and large enough to dominate the frame instead of floating in the tunnel.
      this.camera.setPosition(0, 2.32, 8.2);
      this.camera.lookAt(0, 2.18, 0.9);
      this.cardRoot.setPosition(0, 2.18, 0.9);
      this.cardRoot.setEulerAngles(0, 174 * (1 - reveal), Math.sin(this.stageElapsed * 1.1) * 0.25);
      const scale = 0.68 + reveal * 0.32;
      this.cardRoot.setLocalScale(scale, scale, scale);
    } else {
      this.camera.setPosition(0, 4.75 - approach * 0.75, 19.5 - approach * 11.8);
      this.camera.lookAt(0, 2.45, -7.5 + approach * 7.2);
    }

    if (this.infoBoard?.enabled) {
      const rise = ease(this.stageElapsed / 0.48);
      this.infoBoard.setLocalPosition(0, 3.42 + rise * 0.18, 0.55);
      this.infoBoard.setLocalScale(
        4.8 * (0.82 + rise * 0.18),
        2.3 * (0.82 + rise * 0.18),
        0.13
      );
    }

    const revealActive = this.stage === 'card';
    this.confetti.forEach((piece) => {
      piece.entity.enabled = revealActive;
      if (!revealActive) return;
      const fall = (this.stageElapsed * 0.58 + piece.phase) % 1;
      const drift = Math.sin(this.stageElapsed * 2.1 + piece.sway) * 0.28;
      piece.entity.setPosition(
        piece.side * (piece.baseX + drift),
        piece.baseY + 1.0 - fall * 5.2,
        piece.baseZ + Math.cos(this.stageElapsed * 1.8 + piece.sway) * 0.16
      );
      piece.entity.setEulerAngles(
        piece.side * (this.stageElapsed * 92 + piece.spin),
        this.stageElapsed * 120 + piece.spin,
        piece.side * this.stageElapsed * 164
      );
    });

    this.fireworks.forEach((spark) => {
      const age = this.stageElapsed - spark.burstStart;
      const active = revealActive && age >= 0 && age <= 0.9;
      spark.entity.enabled = active;
      if (!active) return;
      const progress = clampValue(age / 0.9, 0, 1);
      const radius = 0.35 + progress * 2.9;
      const lift = Math.sin(progress * Math.PI) * 0.48;
      const horizontal = Math.cos(spark.angle) * radius;
      spark.entity.setPosition(
        spark.origin[0] + (spark.side === 0 ? horizontal : spark.side * horizontal),
        spark.origin[1] + lift + Math.sin(spark.angle * 2) * radius * 0.2,
        spark.origin[2] + Math.sin(spark.angle) * radius * 0.32
      );
      const size = 0.15 * (1 - progress * 0.72);
      spark.entity.setLocalScale(size, size, size);
    });

    const lightSwing = Math.sin(this.elapsed * 0.62) * 24;
    this.leftLight.setEulerAngles(-36, lightSwing, 0);
    this.rightLight.setEulerAngles(-36, -lightSwing, 0);

    this.sparkles.forEach((sparkle) => {
      const phase = this.elapsed * 1.25 + sparkle.phase;
      sparkle.entity.setPosition(
        sparkle.side * (sparkle.baseX + Math.sin(phase) * 0.16),
        sparkle.baseY + Math.sin(phase * 0.72) * 0.18,
        sparkle.baseZ + Math.cos(phase * 0.55) * 0.18
      );
    });
  }
}
