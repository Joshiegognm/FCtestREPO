import * as pc from 'playcanvas';

const hex = (value) => {
    const clean = value.replace('#', '');
    return new pc.Color(
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255
    );
};

function material(name, diffuse, options = {}) {
    const mat = new pc.StandardMaterial();
    mat.name = name;
    mat.diffuse = hex(diffuse);
    if (options.emissive) mat.emissive = hex(options.emissive);
    if (options.shininess !== undefined) mat.shininess = options.shininess;
    if (options.metalness !== undefined) mat.metalness = options.metalness;
    mat.update();
    return mat;
}

function box(parent, name, position, scale, mat, rotation = [0, 0, 0]) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: 'box', material: mat });
    entity.setLocalPosition(position[0], position[1], position[2]);
    entity.setLocalScale(scale[0], scale[1], scale[2]);
    entity.setEulerAngles(rotation[0], rotation[1], rotation[2]);
    parent.addChild(entity);
    return entity;
}

function sphere(parent, name, position, scale, mat) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: 'sphere', material: mat });
    entity.setLocalPosition(position[0], position[1], position[2]);
    entity.setLocalScale(scale[0], scale[1], scale[2]);
    parent.addChild(entity);
    return entity;
}

function capsule(parent, name, position, scale, mat) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: 'capsule', material: mat });
    entity.setLocalPosition(position[0], position[1], position[2]);
    entity.setLocalScale(scale[0], scale[1], scale[2]);
    parent.addChild(entity);
    return entity;
}

function createPitch(root, mats) {
    // FIFA-sized playing surface, using a low-cost procedural stripe layout.
    box(root, 'Pitch foundation', [0, -0.32, 0], [108, 0.64, 72], mats.grassDark);

    const stripeCount = 14;
    const stripeWidth = 108 / stripeCount;
    for (let i = 0; i < stripeCount; i += 1) {
        box(
            root,
            `Mown grass stripe ${i + 1}`,
            [-54 + stripeWidth * (i + 0.5), 0.012, 0],
            [stripeWidth + 0.025, 0.025, 70],
            i % 2 === 0 ? mats.grass : mats.grassAlt
        );
    }

    const lineY = 0.055;
    const line = (name, x, z, width, depth) =>
        box(root, name, [x, lineY, z], [width, 0.045, depth], mats.marking);

    // Touchlines, goal lines and halfway line.
    line('Near touchline', 0, -34, 105, 0.16);
    line('Far touchline', 0, 34, 105, 0.16);
    line('Left goal line', -52.5, 0, 0.16, 68);
    line('Right goal line', 52.5, 0, 0.16, 68);
    line('Halfway line', 0, 0, 0.16, 68);

    // Centre circle and penalty arcs are segmented boxes to keep geometry simple.
    for (let i = 0; i < 48; i += 1) {
        const angle = (i / 48) * Math.PI * 2;
        const x = Math.cos(angle) * 9.15;
        const z = Math.sin(angle) * 9.15;
        box(root, `Centre circle segment ${i}`, [x, lineY, z], [1.22, 0.045, 0.12], mats.marking, [0, -angle * 180 / Math.PI, 0]);
    }

    // Penalty areas and six-yard boxes at both ends.
    for (const sign of [-1, 1]) {
        const edgeX = sign * 52.5;
        const penaltyInnerX = sign * 36.0;
        const sixInnerX = sign * 47.0;
        const zHalf = 20.16;
        const sixHalf = 9.16;
        line(`Penalty box front ${sign}`, penaltyInnerX, 0, 0.16, zHalf * 2);
        line(`Penalty box top ${sign}`, (edgeX + penaltyInnerX) / 2, zHalf, Math.abs(edgeX - penaltyInnerX), 0.16);
        line(`Penalty box bottom ${sign}`, (edgeX + penaltyInnerX) / 2, -zHalf, Math.abs(edgeX - penaltyInnerX), 0.16);
        line(`Six-yard front ${sign}`, sixInnerX, 0, 0.16, sixHalf * 2);
        line(`Six-yard top ${sign}`, (edgeX + sixInnerX) / 2, sixHalf, Math.abs(edgeX - sixInnerX), 0.16);
        line(`Six-yard bottom ${sign}`, (edgeX + sixInnerX) / 2, -sixHalf, Math.abs(edgeX - sixInnerX), 0.16);
        sphere(root, `Penalty spot ${sign}`, [sign * 42.0, 0.09, 0], [0.22, 0.08, 0.22], mats.marking);
    }
    sphere(root, 'Centre spot', [0, 0.09, 0], [0.22, 0.08, 0.22], mats.marking);
}

function createGoal(root, mats, sign) {
    const x = sign * 53.0;
    const backX = sign * 55.8;
    const postZ = 3.66;
    const y = 1.22;
    const frame = mats.goal;
    box(root, `Goal ${sign} left post`, [x, y, -postZ], [0.24, 2.44, 0.24], frame);
    box(root, `Goal ${sign} right post`, [x, y, postZ], [0.24, 2.44, 0.24], frame);
    box(root, `Goal ${sign} crossbar`, [x, 2.44, 0], [0.24, 0.24, 7.55], frame);

    // Lightweight net outline and a few strands. The open frame reads clearly at match camera distance.
    box(root, `Goal ${sign} net roof`, [backX, 2.38, 0], [0.14, 0.12, 7.3], mats.net);
    box(root, `Goal ${sign} net back`, [backX, 1.2, 0], [0.12, 2.4, 7.3], mats.net);
    box(root, `Goal ${sign} net side A`, [(x + backX) / 2, 1.2, -3.61], [Math.abs(backX - x), 2.4, 0.12], mats.net);
    box(root, `Goal ${sign} net side B`, [(x + backX) / 2, 1.2, 3.61], [Math.abs(backX - x), 2.4, 0.12], mats.net);
    for (let z = -3; z <= 3; z += 1) {
        box(root, `Goal ${sign} net vertical ${z}`, [backX, 1.2, z], [0.08, 2.35, 0.035], mats.net);
    }
    for (let h = 0; h < 4; h += 1) {
        box(root, `Goal ${sign} net horizontal ${h}`, [backX, 0.35 + h * 0.58, 0], [0.08, 0.035, 7.2], mats.net);
    }
}

function createAdvertising(root, mats) {
    const adPalette = [mats.adBlue, mats.adDark, mats.adWhite];
    for (let i = 0; i < 11; i += 1) {
        const x = -50 + i * 10;
        for (const sign of [-1, 1]) {
            box(root, `LED advertising sideline ${sign}-${i}`, [x, 0.72, sign * 35.8], [9.6, 1.25, 0.34], adPalette[i % adPalette.length]);
        }
    }
    for (let i = 0; i < 7; i += 1) {
        const z = -30 + i * 10;
        for (const sign of [-1, 1]) {
            box(root, `LED advertising endline ${sign}-${i}`, [sign * 53.8, 0.72, z], [0.34, 1.25, 9.6], adPalette[(i + 1) % adPalette.length]);
        }
    }
}

function createStands(root, mats) {
    // Long-side stands: stepped tiers with alternating seat colours.
    for (const sign of [-1, 1]) {
        box(root, `Long stand lower concourse ${sign}`, [0, 2.1, sign * 43.0], [116, 3.0, 9], mats.concourse);
        for (let row = 0; row < 10; row += 1) {
            const z = sign * (40.5 + row * 2.25);
            const y = 4.2 + row * 1.28;
            box(
                root,
                `Long stand tier ${sign}-${row}`,
                [0, y, z],
                [111 - row * 0.9, 1.0, 2.65],
                row % 3 === 0 ? mats.seatBlue : row % 3 === 1 ? mats.seatRed : mats.seatDark
            );
        }
        box(root, `Long stand roof fascia ${sign}`, [0, 19.5, sign * 63.0], [119, 1.25, 12], mats.roof);
        box(root, `Long stand roof lip ${sign}`, [0, 20.25, sign * 57.5], [121, 0.35, 1.1], mats.roofEdge);
    }

    // End stands.
    for (const sign of [-1, 1]) {
        box(root, `End stand lower concourse ${sign}`, [sign * 58.0, 2.1, 0], [9, 3.0, 82], mats.concourse);
        for (let row = 0; row < 10; row += 1) {
            const x = sign * (60.5 + row * 2.15);
            const y = 4.2 + row * 1.28;
            box(
                root,
                `End stand tier ${sign}-${row}`,
                [x, y, 0],
                [2.65, 1.0, 79 - row * 0.75],
                row % 3 === 0 ? mats.seatBlue : row % 3 === 1 ? mats.seatRed : mats.seatDark
            );
        }
        box(root, `End stand roof fascia ${sign}`, [sign * 76.0, 19.5, 0], [12, 1.25, 89], mats.roof);
    }

    // Exterior support piers and a broadcast scoreboard.
    for (const sign of [-1, 1]) {
        for (const x of [-42, -14, 14, 42]) {
            box(root, `Stand support ${sign}-${x}`, [x, 7, sign * 61.0], [1.2, 13, 1.5], mats.structure);
        }
    }
    box(root, 'Scoreboard housing', [73.5, 16.0, 0], [1.0, 8.4, 22], mats.scoreboard);
    box(root, 'Scoreboard inner display', [72.92, 16.2, 0], [0.12, 6.5, 17], mats.scoreGlow);
    box(root, 'Scoreboard support', [73.5, 8.0, 0], [1.4, 11, 1.4], mats.structure);
}

function createFloodlights(root, mats) {
    for (const x of [-88, 88]) {
        for (const z of [-68, 68]) {
            box(root, `Floodlight tower ${x}-${z}`, [x, 14.8, z], [0.85, 29.6, 0.85], mats.structure);
            box(root, `Floodlight crossbar ${x}-${z}`, [x, 29.0, z], [7.8, 0.9, 1.3], mats.structure);
            for (let i = 0; i < 6; i += 1) {
                box(
                    root,
                    `Floodlight lamp ${x}-${z}-${i}`,
                    [x - 3.0 + i * 1.2, 29.1, z - 0.08],
                    [0.7, 0.55, 0.35],
                    mats.lamp
                );
            }
        }
    }
}

function createPlayerUnit(parent, name, position, shirt, shorts, mats) {
    const unit = new pc.Entity(name);
    unit.setPosition(position[0], 0, position[1]);
    parent.addChild(unit);

    const torso = capsule(unit, `${name} body`, [0, 1.28, 0], [0.78, 1.34, 0.68], shirt);
    sphere(unit, `${name} head`, [0, 2.34, 0], [0.39, 0.43, 0.39], mats.skin);
    box(unit, `${name} shorts`, [0, 0.65, 0], [0.75, 0.43, 0.68], shorts);

    const leftArm = new pc.Entity(`${name} left arm pivot`);
    leftArm.setLocalPosition(-0.47, 1.79, 0);
    unit.addChild(leftArm);
    capsule(leftArm, `${name} left arm`, [0, -0.34, 0], [0.25, 0.72, 0.28], shirt);
    sphere(leftArm, `${name} left hand`, [0, -0.69, 0.01], [0.13, 0.14, 0.13], mats.skin);

    const rightArm = new pc.Entity(`${name} right arm pivot`);
    rightArm.setLocalPosition(0.47, 1.79, 0);
    unit.addChild(rightArm);
    capsule(rightArm, `${name} right arm`, [0, -0.34, 0], [0.25, 0.72, 0.28], shirt);
    sphere(rightArm, `${name} right hand`, [0, -0.69, 0.01], [0.13, 0.14, 0.13], mats.skin);

    const leftLeg = new pc.Entity(`${name} left hip pivot`);
    leftLeg.setLocalPosition(-0.22, 0.58, 0);
    unit.addChild(leftLeg);
    capsule(leftLeg, `${name} left leg`, [0, -0.27, 0], [0.29, 0.66, 0.31], mats.skin);
    box(leftLeg, `${name} left sock`, [0, -0.47, 0], [0.27, 0.31, 0.29], mats.homeShorts);
    box(leftLeg, `${name} left boot`, [0, -0.61, 0.13], [0.29, 0.18, 0.45], mats.boots);

    const rightLeg = new pc.Entity(`${name} right hip pivot`);
    rightLeg.setLocalPosition(0.22, 0.58, 0);
    unit.addChild(rightLeg);
    capsule(rightLeg, `${name} right leg`, [0, -0.27, 0], [0.29, 0.66, 0.31], mats.skin);
    box(rightLeg, `${name} right sock`, [0, -0.47, 0], [0.27, 0.31, 0.29], mats.homeShorts);
    box(rightLeg, `${name} right boot`, [0, -0.61, 0.13], [0.29, 0.18, 0.45], mats.boots);

    unit.rig = { torso, leftArm, rightArm, leftLeg, rightLeg };
    return unit;
}

export function animatePlayerUnit(unit, phase, intensity = 0) {
    if (!unit?.rig) return;
    const amount = Math.max(0, Math.min(1, intensity));
    const swing = Math.sin(phase) * amount * 31;
    const counterSwing = -swing;
    unit.rig.leftLeg.setLocalEulerAngles(swing, 0, 0);
    unit.rig.rightLeg.setLocalEulerAngles(counterSwing, 0, 0);
    unit.rig.leftArm.setLocalEulerAngles(counterSwing * 0.7, 0, 0);
    unit.rig.rightArm.setLocalEulerAngles(swing * 0.7, 0, 0);
    unit.rig.torso.setLocalPosition(0, 1.28 + Math.abs(Math.sin(phase * 2)) * amount * 0.055, 0);
}

function createPlayers(root, mats) {
    const homeFormation = [
        [-48, 0],
        [-35, -20], [-35, -7], [-35, 7], [-35, 20],
        [-18, -23], [-18, -8], [-18, 8], [-18, 23],
        [-4, -10]
    ];
    const awayFormation = homeFormation.map(([x, z]) => [-x, -z]);
    awayFormation.push([-4, 10]);

    const home = homeFormation.map((position, index) => createPlayerUnit(
        root,
        `Home player ${index + 1}`,
        position,
        index === 0 ? mats.homeKeeper : mats.homeKit,
        index === 0 ? mats.homeKeeperShorts : mats.homeShorts,
        mats
    ));

    const away = awayFormation.map((position, index) => createPlayerUnit(
        root,
        `Away player ${index + 1}`,
        position,
        index === 0 ? mats.awayKeeper : mats.awayKit,
        index === 0 ? mats.awayKeeperShorts : mats.awayShorts,
        mats
    ));

    const controlled = createPlayerUnit(
        root,
        'Controlled footballer',
        [-4, 10],
        mats.controlledKit,
        mats.controlledShorts,
        mats
    );

    // The controlled unit occupies the home side's second striker position.
    // The 10 non-controlled home units + 11 away units + this unit = 22 players.
    return { home, away, controlled, players: [...home, ...away, controlled] };
}

export function buildStadium(app) {
    const root = new pc.Entity('FC Stadium');
    app.root.addChild(root);

    const mats = {
        grass: material('Pitch grass - light', '#2f8a49'),
        grassAlt: material('Pitch grass - dark', '#247a3e'),
        grassDark: material('Pitch base', '#1e6033'),
        marking: material('Pitch markings', '#f4f6ed'),
        goal: material('Goal frame', '#f5f5ed'),
        net: material('Goal net', '#d8e2dd'),
        concourse: material('Concrete concourse', '#35404a'),
        seatBlue: material('Seats - deep blue', '#153b66'),
        seatRed: material('Seats - red', '#a52e3b'),
        seatDark: material('Seats - charcoal', '#26323d'),
        roof: material('Roof structure', '#202a35', { metalness: 0.35, shininess: 75 }),
        roofEdge: material('Roof edge', '#778492', { metalness: 0.5, shininess: 90 }),
        structure: material('Steel structure', '#596675', { metalness: 0.45, shininess: 80 }),
        scoreboard: material('Scoreboard casing', '#101821'),
        scoreGlow: material('Scoreboard screen', '#0e2533', { emissive: '#12394b' }),
        adBlue: material('LED board blue', '#123d78', { emissive: '#0b1d42' }),
        adDark: material('LED board dark', '#15222d'),
        adWhite: material('LED board white', '#d9e2e4'),
        lamp: material('Floodlight LED', '#fff4cf', { emissive: '#fff0b4' }),
        homeKit: material('Home shirt', '#e8f0f7', { shininess: 35 }),
        homeShorts: material('Home shorts', '#172c4a'),
        awayKit: material('Away shirt', '#c43a43', { shininess: 35 }),
        awayShorts: material('Away shorts', '#f0f0eb'),
        skin: material('Player skin', '#bd8c6c'),
        boots: material('Football boots', '#111820', { shininess: 65 }),
        homeKeeper: material('Home goalkeeper shirt', '#e6bd35'),
        homeKeeperShorts: material('Home goalkeeper shorts', '#24313d'),
        awayKeeper: material('Away goalkeeper shirt', '#42c78b'),
        awayKeeperShorts: material('Away goalkeeper shorts', '#172c31'),
        controlledKit: material('Controlled player shirt', '#b8f36b', { shininess: 55 }),
        controlledShorts: material('Controlled player shorts', '#173c68'),
        ball: material('Match ball', '#f5f5f0', { shininess: 90 }),
        ground: material('Stadium surroundings', '#17252a')
    };

    box(root, 'Stadium exterior ground', [0, -0.92, 0], [260, 0.5, 230], mats.ground);
    createPitch(root, mats);
    createGoal(root, mats, -1);
    createGoal(root, mats, 1);
    createAdvertising(root, mats);
    createStands(root, mats);
    createFloodlights(root, mats);
    const teams = createPlayers(root, mats);

    const ball = sphere(root, 'Match ball', [-2.8, 0.58, 0], [0.58, 0.58, 0.58], mats.ball);

    const sun = new pc.Entity('Directional stadium sun');
    sun.addComponent('light', {
        type: 'directional',
        color: new pc.Color(1.0, 0.92, 0.78),
        intensity: 1.55,
        castShadows: true,
        shadowResolution: 1024,
        shadowBias: 0.08
    });
    sun.setEulerAngles(48, 32, 0);
    app.root.addChild(sun);

    app.scene.ambientLight = new pc.Color(0.38, 0.43, 0.48);

    return { root, ball, sun, player: teams.controlled, homePlayers: teams.home, opponents: teams.away, players: teams.players, materials: mats };
}
