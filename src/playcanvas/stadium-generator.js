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
        // The positive-Z stand has a central, full-height players' tunnel opening.
        // Split the concourse and seating rows around it instead of building seats through the tunnel.
        const tunnelOpeningWidth = 26;
        const standWidth = 116;
        if (sign === 1) {
            const halfConcourse = (standWidth - tunnelOpeningWidth) / 2;
            const concourseCenter = tunnelOpeningWidth / 2 + halfConcourse / 2;
            for (const side of [-1, 1]) {
                box(root, `Long stand lower concourse ${sign} side ${side}`,
                    [side * concourseCenter, 2.1, sign * 43.0],
                    [halfConcourse, 3.0, 9], mats.concourse);
            }
        } else {
            box(root, `Long stand lower concourse ${sign}`, [0, 2.1, sign * 43.0], [116, 3.0, 9], mats.concourse);
        }
        for (let row = 0; row < 10; row += 1) {
            const z = sign * (40.5 + row * 2.25);
            const y = 4.2 + row * 1.28;
            const rowWidth = 111 - row * 0.9;
            const seatMaterial = row % 3 === 0 ? mats.seatBlue : row % 3 === 1 ? mats.seatRed : mats.seatDark;
            if (sign === 1) {
                const halfRow = (rowWidth - tunnelOpeningWidth) / 2;
                const center = tunnelOpeningWidth / 2 + halfRow / 2;
                for (const side of [-1, 1]) {
                    box(root, `Long stand tier ${sign}-${row} side ${side}`,
                        [side * center, y, z], [halfRow, 1.0, 2.65], seatMaterial);
                }
            } else {
                box(root, `Long stand tier ${sign}-${row}`, [0, y, z], [rowWidth, 1.0, 2.65], seatMaterial);
            }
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

    const torso = capsule(unit, name + ' torso / jersey', [0, 1.30, 0], [0.78, 1.30, 0.66], shirt);
    sphere(unit, name + ' neck', [0, 2.02, 0], [0.25, 0.30, 0.25], mats.skin);
    const headPivot = new pc.Entity(name + ' head pivot');
    headPivot.setLocalPosition(0, 2.34, 0.02);
    unit.addChild(headPivot);
    sphere(headPivot, name + ' head', [0, 0, 0], [0.38, 0.43, 0.37], mats.skin);
    sphere(headPivot, name + ' hair', [0, 0.23, -0.035], [0.39, 0.22, 0.38], mats.hair);
    sphere(headPivot, name + ' left ear', [-0.37, -0.02, 0], [0.075, 0.12, 0.09], mats.skin);
    sphere(headPivot, name + ' right ear', [0.37, -0.02, 0], [0.075, 0.12, 0.09], mats.skin);
    sphere(headPivot, name + ' left eye', [-0.13, 0.04, 0.32], [0.055, 0.055, 0.035], mats.eye);
    sphere(headPivot, name + ' right eye', [0.13, 0.04, 0.32], [0.055, 0.055, 0.035], mats.eye);
    box(headPivot, name + ' left eyebrow', [-0.13, 0.13, 0.325], [0.15, 0.035, 0.045], mats.hair);
    box(headPivot, name + ' right eyebrow', [0.13, 0.13, 0.325], [0.15, 0.035, 0.045], mats.hair);
    sphere(headPivot, name + ' nose', [0, -0.05, 0.365], [0.075, 0.105, 0.09], mats.skin);
    box(headPivot, name + ' mouth', [0, -0.15, 0.345], [0.13, 0.025, 0.025], mats.eye);
    sphere(headPivot, name + ' hair fringe', [0, 0.15, 0.26], [0.24, 0.085, 0.13], mats.hair);
    sphere(headPivot, name + ' hair volume', [0, 0.26, -0.03], [0.43, 0.28, 0.41], mats.hair);
    capsule(headPivot, name + ' long hair back', [0, -0.10, -0.30], [0.30, 0.46, 0.22], mats.hair);
    sphere(headPivot, name + ' left sideburn', [-0.33, -0.04, 0.03], [0.08, 0.20, 0.12], mats.hair);
    sphere(headPivot, name + ' right sideburn', [0.33, -0.04, 0.03], [0.08, 0.20, 0.12], mats.hair);
    box(unit, name + ' shorts', [0, 0.66, 0], [0.76, 0.42, 0.68], shorts);
    sphere(unit, name + ' left shoulder cap', [-0.42, 1.77, 0], [0.27, 0.22, 0.31], shirt);
    sphere(unit, name + ' right shoulder cap', [0.42, 1.77, 0], [0.27, 0.22, 0.31], shirt);
    box(unit, name + ' jersey hem', [0, 0.78, 0], [0.73, 0.09, 0.64], mats.trim);
    box(unit, name + ' jersey collar', [0, 1.94, 0.01], [0.34, 0.10, 0.42], mats.trim);
    box(unit, name + ' front shirt panel', [0, 1.34, 0.336], [0.32, 0.82, 0.025], mats.trim);
    // Club-specific overlays are switched and recoloured by the match engine.
    box(unit, name + ' kit vertical stripe left', [-0.24, 1.34, 0.353], [0.13, 0.94, 0.035], mats.kitPattern);
    box(unit, name + ' kit vertical stripe right', [0.24, 1.34, 0.353], [0.13, 0.94, 0.035], mats.kitPattern);
    box(unit, name + ' kit centre stripe', [0, 1.34, 0.355], [0.15, 0.94, 0.036], mats.kitPattern);
    box(unit, name + ' kit chest band', [0, 1.48, 0.365], [0.72, 0.24, 0.035], mats.kitPattern);
    box(unit, name + ' kit sash', [0, 1.34, 0.369], [0.17, 1.20, 0.038], mats.kitPattern, [0, 0, -24]);
    box(unit, name + ' kit shoulder left', [-0.30, 1.76, 0.19], [0.19, 0.30, 0.28], mats.kitPattern);
    box(unit, name + ' kit shoulder right', [0.30, 1.76, 0.19], [0.19, 0.30, 0.28], mats.kitPattern);
    box(unit, name + ' kit side panel left', [-0.37, 1.30, 0.02], [0.07, 0.82, 0.43], mats.kitPattern);
    box(unit, name + ' kit side panel right', [0.37, 1.30, 0.02], [0.07, 0.82, 0.43], mats.kitPattern);
    box(unit, name + ' kit sleeve cuff left', [-0.51, 1.49, 0], [0.29, 0.12, 0.30], mats.kitPattern);
    box(unit, name + ' kit sleeve cuff right', [0.51, 1.49, 0], [0.29, 0.12, 0.30], mats.kitPattern);
    sphere(unit, name + ' kit badge', [-0.23, 1.62, 0.367], [0.085, 0.11, 0.045], mats.kitPattern);

    const makeArm = (side) => {
        const sideName = side < 0 ? ' left' : ' right';
        const pivot = new pc.Entity(name + sideName + ' shoulder');
        pivot.setLocalPosition(side * 0.47, 1.78, 0);
        unit.addChild(pivot);
        capsule(pivot, name + sideName + ' upper arm', [0, -0.29, 0], [0.25, 0.67, 0.27], shirt);
        sphere(pivot, name + sideName + ' elbow', [0, -0.62, 0], [0.15, 0.15, 0.15], mats.skin);
        const forearm = new pc.Entity(name + sideName + ' forearm pivot');
        forearm.setLocalPosition(0, -0.62, 0);
        pivot.addChild(forearm);
        capsule(forearm, name + sideName + ' forearm', [0, -0.22, 0], [0.19, 0.48, 0.20], mats.skin);
        sphere(forearm, name + sideName + ' hand', [0, -0.48, 0.01], [0.14, 0.15, 0.14], mats.skin);
        return { pivot, forearm };
    };

    const leftArmRig = makeArm(-1);
    const rightArmRig = makeArm(1);

    const makeLeg = (side) => {
        const sideName = side < 0 ? ' left' : ' right';
        const hip = new pc.Entity(name + sideName + ' hip pivot');
        hip.setLocalPosition(side * 0.22, 1.10, 0);
        unit.addChild(hip);
        capsule(hip, name + ' thigh', [0, -0.22, 0], [0.30, 0.58, 0.31], mats.skin);
        box(hip, name + ' shorts hem', [0, -0.44, 0], [0.30, 0.13, 0.32], shorts);
        const shin = new pc.Entity(name + (side < 0 ? ' left knee pivot' : ' right knee pivot'));
        shin.setLocalPosition(0, -0.47, 0);
        hip.addChild(shin);
        capsule(shin, name + sideName + ' lower leg', [0, -0.18, 0], [0.25, 0.49, 0.27], mats.skin);
        box(shin, name + sideName + ' sock', [0, -0.36, 0], [0.27, 0.40, 0.29], mats.socks);
        box(shin, name + sideName + ' sock cuff', [0, -0.18, 0], [0.28, 0.085, 0.30], mats.trim);
        box(shin, name + sideName + ' boot', [0, -0.54, 0.13], [0.30, 0.18, 0.46], mats.boots);
        box(shin, name + sideName + ' boot stripe', [side * 0.115, -0.54, 0.15], [0.035, 0.11, 0.33], mats.trim);
        box(shin, name + sideName + ' boot sole', [0, -0.63, 0.16], [0.31, 0.045, 0.45], mats.bootSole);
        return { hip, shin };
    };

    const leftLegRig = makeLeg(-1);
    const rightLegRig = makeLeg(1);

    unit.rig = {
        torso,
        head: headPivot,
        leftArm: leftArmRig.pivot,
        rightArm: rightArmRig.pivot,
        leftForearm: leftArmRig.forearm,
        rightForearm: rightArmRig.forearm,
        leftLeg: leftLegRig.hip,
        rightLeg: rightLegRig.hip,
        leftShin: leftLegRig.shin,
        rightShin: rightLegRig.shin,
    };
    return unit;
}

export function animatePlayerUnit(unit, phase, intensity = 0, action = 'run', direction = 1, kickData = {}) {
    if (!unit?.rig) return;
    const amount = Math.max(0, Math.min(1, intensity));
    const swing = Math.sin(phase) * amount * 33;
    const counterSwing = -swing;
    const kneeLeft = Math.max(0, Math.sin(phase + 0.55)) * amount * 48;
    const kneeRight = Math.max(0, Math.sin(phase + Math.PI + 0.55)) * amount * 48;

    if (action === 'walkout') {
        const stride = Math.sin(phase) * amount * 13;
        const counter = -stride;
        const liftLeft = Math.max(0, Math.sin(phase + 0.45)) * amount * 17;
        const liftRight = Math.max(0, Math.sin(phase + Math.PI + 0.45)) * amount * 17;
        unit.rig.leftLeg.setLocalEulerAngles(stride, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(counter, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(liftLeft, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(liftRight, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-stride * 0.46 - 5, 0, -5);
        unit.rig.rightArm.setLocalEulerAngles(-counter * 0.46 - 5, 0, 5);
        unit.rig.leftForearm.setLocalEulerAngles(-12, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-12, 0, 0);
        unit.rig.torso.setLocalPosition(0, 1.30 + Math.abs(Math.sin(phase * 2)) * amount * 0.025, 0);
        unit.rig.torso.setLocalEulerAngles(-1.5, 0, Math.sin(phase * 0.5) * 1.2);
        unit.rig.head.setLocalEulerAngles(Math.sin(phase * 0.35) * 2, Math.sin(phase * 0.2) * 3, 0);
        return;
    }

    if (action === 'lineup') {
        const weightShift = Math.sin(phase * 0.8) * 2.2;
        unit.rig.leftLeg.setLocalEulerAngles(weightShift, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(-weightShift, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(2, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(2, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(2, 0, -3);
        unit.rig.rightArm.setLocalEulerAngles(2, 0, 3);
        unit.rig.leftForearm.setLocalEulerAngles(-8, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-8, 0, 0);
        unit.rig.torso.setLocalPosition(0, 1.30, 0);
        unit.rig.torso.setLocalEulerAngles(0, 0, 0);
        unit.rig.head.setLocalEulerAngles(Math.sin(phase * 0.28) * 1.5, Math.sin(phase * 0.19) * 2.5, 0);
        return;
    }

    if (action === 'celebrate') {
        const style = unit.name.length % 3;
        unit.rig.leftLeg.setLocalEulerAngles(-8 + Math.sin(phase * 1.7) * 12, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(8 - Math.sin(phase * 1.7) * 12, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(12, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(12, 0, 0);
        if (style === 0) {
            unit.rig.leftArm.setLocalEulerAngles(-75 + Math.sin(phase * 1.3) * 10, 0, -22);
            unit.rig.rightArm.setLocalEulerAngles(75 - Math.sin(phase * 1.3) * 10, 0, 22);
            unit.rig.leftForearm.setLocalEulerAngles(-35, 0, 0);
            unit.rig.rightForearm.setLocalEulerAngles(-35, 0, 0);
        } else if (style === 1) {
            unit.rig.leftArm.setLocalEulerAngles(-92, 0, -54 + Math.sin(phase) * 8);
            unit.rig.rightArm.setLocalEulerAngles(-92, 0, 54 - Math.sin(phase) * 8);
            unit.rig.leftForearm.setLocalEulerAngles(-18, 0, 0);
            unit.rig.rightForearm.setLocalEulerAngles(-18, 0, 0);
        } else {
            unit.rig.leftArm.setLocalEulerAngles(-78, 0, -18);
            unit.rig.rightArm.setLocalEulerAngles(-30, 0, 20);
            unit.rig.leftForearm.setLocalEulerAngles(-28, 0, 0);
            unit.rig.rightForearm.setLocalEulerAngles(-62 + Math.sin(phase) * 10, 0, 0);
        }
        unit.rig.torso.setLocalPosition(0, 1.34 + Math.abs(Math.sin(phase * 2)) * 0.16, 0);
        unit.rig.torso.setLocalEulerAngles(-8, 0, Math.sin(phase * 0.7) * 5);
        return;
    }

    if (action === 'disappoint') {
        unit.rig.leftLeg.setLocalEulerAngles(Math.sin(phase) * 8, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(-Math.sin(phase) * 8, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(8, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(8, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(12, 0, -8);
        unit.rig.rightArm.setLocalEulerAngles(12, 0, 8);
        unit.rig.leftForearm.setLocalEulerAngles(-15, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-15, 0, 0);
        unit.rig.torso.setLocalPosition(0, 1.24, 0);
        unit.rig.torso.setLocalEulerAngles(20, 0, 0);
        return;
    }
    if (action === 'dive') {
        const diveProgress = Math.max(0, Math.min(1, kickData.progress ?? phase));
        const diveEnvelope = Math.sin(Math.PI * diveProgress);
        const side = direction < 0 ? -1 : 1;
        const forward = kickData.diveForward < 0 ? -1 : 1;
        unit.rig.torso.setLocalPosition(0, 1.12, 0);
        unit.rig.torso.setLocalEulerAngles(
            -9.2 * forward - diveEnvelope * 6.9,
            0,
            -side * (10.3 + diveEnvelope * 52.7)
        );
        unit.rig.leftArm.setLocalEulerAngles(-44.7, 0, -side * (52.7 + diveEnvelope * 6.9));
        unit.rig.rightArm.setLocalEulerAngles(-44.7, 0, side * (52.7 + diveEnvelope * 6.9));
        unit.rig.leftForearm.setLocalEulerAngles(-43.5 - diveEnvelope * 11.5, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-43.5 - diveEnvelope * 11.5, 0, 0);
        unit.rig.leftLeg.setLocalEulerAngles(18.3 + diveEnvelope * 27.5, 0, -side * 10.3);
        unit.rig.rightLeg.setLocalEulerAngles(-14.9 - diveEnvelope * 20.1, 0, -side * 10.3);
        unit.rig.leftShin.setLocalEulerAngles(29.8 + diveEnvelope * 9.2, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(19.5 + diveEnvelope * 12.6, 0, 0);
        return;
    }

    if (action === 'kick') {
        // Three-stage wind-up, contact and follow-through, using the player's plant foot.
        const progress = Math.max(0, Math.min(1, kickData.progress ?? 0.5));
        const kickingFoot = kickData.foot === -1 ? -1 : 1;
        const windUp = Math.sin(Math.min(1, progress / 0.52) * Math.PI * 0.5);
        const followThrough = Math.sin(Math.min(1, Math.max(0, (progress - 0.22) / 0.78)) * Math.PI * 0.5);
        const style = kickData.style || 'pass';
        const powerScale = style === 'shot' ? 1 : style === 'clear' ? 1.08 : style === 'lob' ? 0.88 : 0.72;
        const kickAngle = -18 - 70 * windUp * powerScale + 40 * followThrough * powerScale;
        const plantAngle = 12 + 12 * windUp;
        const kickKnee = 14 + 34 * windUp + 20 * followThrough;
        const plantLeg = kickingFoot > 0 ? unit.rig.leftLeg : unit.rig.rightLeg;
        const swingLeg = kickingFoot > 0 ? unit.rig.rightLeg : unit.rig.leftLeg;
        const plantShin = kickingFoot > 0 ? unit.rig.leftShin : unit.rig.rightShin;
        const swingShin = kickingFoot > 0 ? unit.rig.rightShin : unit.rig.leftShin;
        plantLeg.setLocalEulerAngles(plantAngle, 0, 0);
        swingLeg.setLocalEulerAngles(kickAngle, 0, 0);
        plantShin.setLocalEulerAngles(8 + windUp * 10, 0, 0);
        swingShin.setLocalEulerAngles(kickKnee, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-28 - windUp * 12, 0, -24);
        unit.rig.rightArm.setLocalEulerAngles(-28 - windUp * 12, 0, 24);
        unit.rig.leftForearm.setLocalEulerAngles(-14, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-14, 0, 0);
        unit.rig.torso.setLocalPosition(0, 1.30 + windUp * 0.035, 0);
        unit.rig.torso.setLocalEulerAngles(-5 - windUp * 7 + followThrough * 10, 0, kickingFoot * (8 + windUp * 6));
        return;
    }

    if (action === 'tackle') {
        unit.rig.torso.setLocalPosition(0, 1.12, 0);
        unit.rig.torso.setLocalEulerAngles(0, 0, 17);
        unit.rig.leftLeg.setLocalEulerAngles(-72 + Math.sin(phase) * 7, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(24, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(18, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(48, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-42, 0, -34);
        unit.rig.rightArm.setLocalEulerAngles(-42, 0, 34);
        return;
    }

    if (action === 'stumble') {
        unit.rig.torso.setLocalPosition(0, 1.20, 0);
        unit.rig.torso.setLocalEulerAngles(18, 0, Math.sin(phase) * 18);
        unit.rig.leftLeg.setLocalEulerAngles(Math.sin(phase) * 22, 0, -8);
        unit.rig.rightLeg.setLocalEulerAngles(-Math.sin(phase) * 22, 0, 8);
        unit.rig.leftShin.setLocalEulerAngles(34, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(28, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-35, 0, -40);
        unit.rig.rightArm.setLocalEulerAngles(-35, 0, 40);
        unit.rig.leftForearm.setLocalEulerAngles(-52, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-52, 0, 0);
        return;
    }

    if (action === 'shield') {
        unit.rig.torso.setLocalPosition(0, 1.24, 0);
        unit.rig.torso.setLocalEulerAngles(10, 0, Math.sin(phase) * 3);
        unit.rig.leftLeg.setLocalEulerAngles(12, 0, 0);
        unit.rig.rightLeg.setLocalEulerAngles(12, 0, 0);
        unit.rig.leftShin.setLocalEulerAngles(8, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(8, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-42, 0, -34);
        unit.rig.rightArm.setLocalEulerAngles(-42, 0, 34);
        unit.rig.leftForearm.setLocalEulerAngles(-62, 0, 0);
        unit.rig.rightForearm.setLocalEulerAngles(-62, 0, 0);
        return;
    }

    if (action === 'skill') {
        unit.rig.torso.setLocalPosition(0, 1.34, 0);
        unit.rig.torso.setLocalEulerAngles(0, Math.sin(phase * 0.5) * 14, Math.sin(phase) * 8);
        unit.rig.leftLeg.setLocalEulerAngles(Math.sin(phase * 1.7) * 52, 0, -10);
        unit.rig.rightLeg.setLocalEulerAngles(-Math.sin(phase * 1.7) * 52, 0, 10);
        unit.rig.leftShin.setLocalEulerAngles(18 + Math.max(0, Math.sin(phase)) * 28, 0, 0);
        unit.rig.rightShin.setLocalEulerAngles(18 + Math.max(0, -Math.sin(phase)) * 28, 0, 0);
        unit.rig.leftArm.setLocalEulerAngles(-30, 0, -28);
        unit.rig.rightArm.setLocalEulerAngles(30, 0, 28);
        return;
    }

    unit.rig.torso.setLocalEulerAngles(0, 0, Math.sin(phase) * amount * 2.2 + (unit.__turnRate || 0) * 24);
    unit.rig.leftLeg.setLocalEulerAngles(swing, 0, 0);
    unit.rig.rightLeg.setLocalEulerAngles(counterSwing, 0, 0);
    unit.rig.leftShin.setLocalEulerAngles(kneeLeft, 0, 0);
    unit.rig.rightShin.setLocalEulerAngles(kneeRight, 0, 0);
    unit.rig.leftArm.setLocalEulerAngles(counterSwing * 0.72, 0, 0);
    unit.rig.rightArm.setLocalEulerAngles(swing * 0.72, 0, 0);
    unit.rig.leftForearm.setLocalEulerAngles(8 + amount * 12, 0, 0);
    unit.rig.rightForearm.setLocalEulerAngles(8 + amount * 12, 0, 0);
    unit.rig.torso.setLocalPosition(0, 1.30 + Math.abs(Math.sin(phase * 2)) * amount * 0.06, 0);
    unit.rig.torso.setLocalEulerAngles(0, 0, Math.sin(phase) * amount * 2.2 + (unit.__turnRate || 0) * 24);
}

function createWalkoutTunnel(root, mats) {
    const tunnel = new pc.Entity('FIFA-style player walkout tunnel');
    root.addChild(tunnel);

    box(tunnel, 'Walkout tunnel floor', [0, -0.05, 66], [24, 0.35, 66], mats.walkoutFloor);
    box(tunnel, 'Walkout tunnel left wall', [-11.8, 4.1, 66], [0.8, 8.2, 67], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel right wall', [11.8, 4.1, 66], [0.8, 8.2, 67], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel ceiling', [0, 8.2, 66], [24.4, 0.8, 67], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel dark rear wall', [0, 4.1, 99.5], [24, 8.2, 0.8], mats.walkoutWall);

    for (const side of [-1, 1]) {
        box(tunnel, 'Walkout tunnel continuous LED ' + side, [side * 11.28, 6.55, 66], [0.13, 0.12, 64], mats.walkoutLight);
        box(tunnel, 'Walkout tunnel lower accent ' + side, [side * 11.30, 1.0, 66], [0.10, 0.08, 64], mats.walkoutAccent);
        for (let index = 0; index < 8; index += 1) {
            const z = 38 + index * 8;
            box(tunnel, 'Walkout tunnel wall panel ' + side + '-' + index, [side * 11.34, 4.1, z], [0.10, 4.8, 5.7], mats.walkoutDisplay);
        }
    }

    box(tunnel, 'Walkout portal left upright', [-11.3, 4.1, 34.5], [0.75, 8.4, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout portal right upright', [11.3, 4.1, 34.5], [0.75, 8.4, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout portal top beam', [0, 8.0, 34.5], [23.3, 0.8, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout exit light bar', [0, 7.45, 33.9], [19.5, 0.13, 0.16], mats.walkoutLight);
    box(tunnel, 'Walkout home lane', [-3.7, 0.14, 66], [4.9, 0.06, 63], mats.adBlue);
    box(tunnel, 'Walkout away lane', [3.7, 0.145, 66], [4.9, 0.06, 63], mats.adDark);

    for (let index = 0; index < 12; index += 1) {
        const z = 37 + index * 5.1;
        box(tunnel, 'Walkout floor marker left ' + index, [-7.7, 0.17, z], [0.85, 0.04, 0.10], mats.walkoutLight);
        box(tunnel, 'Walkout floor marker right ' + index, [7.7, 0.17, z], [0.85, 0.04, 0.10], mats.walkoutLight);
    }

    for (const z of [45, 60, 75, 90]) {
        const light = new pc.Entity('Walkout ceiling light ' + z);
        light.setPosition(0, 7.25, z);
        light.addComponent('light', {
            type: 'point',
            color: new pc.Color(0.53, 0.76, 1),
            intensity: 1.45,
            range: 22,
            castShadows: false,
        });
        tunnel.addChild(light);
    }

    tunnel.enabled = false;
    return tunnel;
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
        hair: material('Player hair', '#17191e'),
        eye: material('Player eyes', '#111820'),
        trim: material('Kit trim', '#eaf0f7'),
        kitPattern: material('Kit pattern overlay', '#ffffff'),
        socks: material('Football socks', '#e8f0f7'),
        walkoutWall: material('Walkout tunnel graphite panels', '#172431', { metalness: 0.35, shininess: 75 }),
        walkoutFloor: material('Walkout tunnel rubber flooring', '#253746'),
        walkoutLight: material('Walkout tunnel LED strips', '#6bd5ff', { emissive: '#2ba6ff' }),
        walkoutAccent: material('Walkout portal accent', '#f3c76b', { emissive: '#c68b32' }),
        walkoutDisplay: material('Walkout team display', '#0b1723', { emissive: '#102b42' }),
        boots: material('Football boots', '#111820', { shininess: 65 }),
        bootSole: material('Boot sole', '#05090d'),
        homeKeeper: material('Home goalkeeper shirt', '#e6bd35'),
        homeKeeperShorts: material('Home goalkeeper shorts', '#24313d'),
        awayKeeper: material('Away goalkeeper shirt', '#42c78b'),
        awayKeeperShorts: material('Away goalkeeper shorts', '#172c31'),
        controlledKit: material('Controlled player shirt', '#b8f36b', { shininess: 55 }),
        controlledShorts: material('Controlled player shorts', '#173c68'),
        ball: material('Match ball', '#f5f5f0', { shininess: 90 }),
        ballShadow: material('Ball contact shadow', '#101820'),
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
    const walkout = createWalkoutTunnel(root, mats);

    const ball = sphere(root, 'Match ball', [-2.8, 0.58, 0], [0.58, 0.58, 0.58], mats.ball);
    const ballShadow = sphere(root, 'Ball ground shadow', [-2.8, 0.028, 0], [0.9, 0.028, 0.9], mats.ballShadow);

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

    return { root, ball, ballShadow, sun, player: teams.controlled, homePlayers: teams.home, opponents: teams.away, players: teams.players, walkout, materials: mats };
}
