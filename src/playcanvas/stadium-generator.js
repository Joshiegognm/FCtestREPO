import * as pc from 'playcanvas';
import { animateImportedCharacter } from './player-model-pipeline.js';
import { createPlayerBody, PLAYER_PELVIS_Y } from './player-body.js';
import { computePlayerGait, GOAL_FRAME_RADIUS, GOAL_HEIGHT, GOAL_WIDTH, GOAL_DEPTH, HALF_GOAL_WIDTH, HALF_LENGTH, HALF_WIDTH, PITCH_LENGTH, PITCH_WIDTH } from '../engine/gameLogic';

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
    if (options.opacity !== undefined) {
        mat.opacity = options.opacity;
        mat.blendType = pc.BLEND_NORMAL;
        mat.depthWrite = false;
    }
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


function createBeamBatch(device, parent, name, segments, width, mat) {
    if (!segments.length) return null;
    const positions = [], normals = [], uvs = [], indices = [];
    const radius = width * 0.5;
    const cross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ];
    const normalize = (v) => {
        const length = Math.hypot(v[0], v[1], v[2]) || 1;
        return [v[0] / length, v[1] / length, v[2] / length];
    };
    const face = (vertices) => {
        const a = vertices[1].map((v, i) => v - vertices[0][i]);
        const b = vertices[2].map((v, i) => v - vertices[0][i]);
        const n = normalize(cross(a, b));
        const base = positions.length / 3;
        for (let i = 0; i < 4; i += 1) {
            positions.push(vertices[i][0], vertices[i][1], vertices[i][2]);
            normals.push(n[0], n[1], n[2]);
            uvs.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (const segment of segments) {
        const start = segment.a, end = segment.b;
        const direction = normalize(end.map((v, i) => v - start[i]));
        const reference = Math.abs(direction[1]) < 0.92 ? [0, 1, 0] : [0, 0, 1];
        const side = normalize(cross(direction, reference));
        const up = normalize(cross(side, direction));
        const offset = (p, a, b) => [
            p[0] + side[0] * radius * a + up[0] * radius * b,
            p[1] + side[1] * radius * a + up[1] * radius * b,
            p[2] + side[2] * radius * a + up[2] * radius * b
        ];
        const a = offset(start, -1, -1), b = offset(start, 1, -1);
        const c = offset(start, 1, 1), d = offset(start, -1, 1);
        const e = offset(end, -1, -1), g = offset(end, 1, -1);
        const h = offset(end, 1, 1), j = offset(end, -1, 1);
        face([a, b, c, d]); face([e, j, h, g]);
        face([a, e, g, b]); face([d, c, h, j]);
        face([b, g, h, c]); face([a, d, j, e]);
    }
    const mesh = new pc.Mesh(device);
    mesh.setPositions(new Float32Array(positions));
    mesh.setNormals(new Float32Array(normals));
    mesh.setUvs(0, new Float32Array(uvs));
    mesh.setIndices(new Uint32Array(indices));
    mesh.update();
    const entity = new pc.Entity(name);
    entity.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, mat)] });
    parent.addChild(entity);
    return entity;
}

function appendSeatCuboid(data, center, half, rotationX = 0) {
    const source = [
        [-half[0], -half[1], -half[2]], [half[0], -half[1], -half[2]],
        [half[0], half[1], -half[2]], [-half[0], half[1], -half[2]],
        [-half[0], -half[1], half[2]], [half[0], -half[1], half[2]],
        [half[0], half[1], half[2]], [-half[0], half[1], half[2]]
    ];
    const c = Math.cos(rotationX), sn = Math.sin(rotationX);
    const vertices = source.map(([x, y, z]) => [
        center[0] + x, center[1] + y * c - z * sn, center[2] + y * sn + z * c
    ]);
    const faces = [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[1,5,6,2],[0,3,7,4]];
    const cross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ];
    for (const indexes of faces) {
        const v = indexes.map((i) => vertices[i]);
        const ab = v[1].map((n, i) => n - v[0][i]);
        const ac = v[2].map((n, i) => n - v[0][i]);
        const raw = cross(ab, ac), length = Math.hypot(raw[0], raw[1], raw[2]) || 1;
        const n = raw.map((x) => x / length);
        const base = data.positions.length / 3;
        for (let i = 0; i < 4; i += 1) {
            data.positions.push(v[i][0], v[i][1], v[i][2]);
            data.normals.push(n[0], n[1], n[2]);
            data.uvs.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
        }
        data.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
}

function createStadiumSeatMesh(device) {
    const data = { positions: [], normals: [], uvs: [], indices: [] };
    appendSeatCuboid(data, [0, 0.50, 0.015], [0.23, 0.065, 0.205]);
    appendSeatCuboid(data, [0, 0.79, -0.145], [0.218, 0.27, 0.055], -0.13);
    appendSeatCuboid(data, [-0.185, 0.66, 0.015], [0.042, 0.145, 0.19], -0.08);
    appendSeatCuboid(data, [0.185, 0.66, 0.015], [0.042, 0.145, 0.19], -0.08);
    appendSeatCuboid(data, [0, 1.075, -0.19], [0.155, 0.075, 0.065], -0.13);
    appendSeatCuboid(data, [0, 0.33, -0.02], [0.17, 0.035, 0.15]);
    appendSeatCuboid(data, [-0.17, 0.19, 0], [0.018, 0.19, 0.018]);
    appendSeatCuboid(data, [0.17, 0.19, 0], [0.018, 0.19, 0.018]);
    appendSeatCuboid(data, [0, 0.12, 0], [0.20, 0.018, 0.17]);
    const mesh = new pc.Mesh(device);
    mesh.setPositions(new Float32Array(data.positions));
    mesh.setNormals(new Float32Array(data.normals));
    mesh.setUvs(0, new Float32Array(data.uvs));
    mesh.setIndices(new Uint32Array(data.indices));
    mesh.update();
    return mesh;
}

function createInstancedSeatBank(parent, device, placements, palette) {
    if (!placements.length) return { totalInstances: 0 };
    const groups = palette.map(() => []);
    for (const seat of placements) {
        const tone = Math.max(0, Math.min(groups.length - 1, seat.tone || 0));
        groups[tone].push(seat);
    }
    const mesh = createStadiumSeatMesh(device);
    const format = pc.VertexFormat.getDefaultInstancingFormat(device);
    let totalInstances = 0;
    groups.forEach((group, tone) => {
        if (!group.length) return;
        const matrices = new Float32Array(group.length * 16);
        const transform = new pc.Mat4();
        const rotation = new pc.Quat();
        const scale = new pc.Vec3(1, 1, 1);
        group.forEach((seat, index) => {
            rotation.setFromEulerAngles(0, seat.yaw || 0, 0);
            transform.setTRS(new pc.Vec3(seat.x, seat.y, seat.z), rotation, scale);
            matrices.set(transform.data, index * 16);
        });
        const buffer = new pc.VertexBuffer(device, format, group.length, { data: matrices });
        const instance = new pc.MeshInstance(mesh, palette[tone]);
        instance.setInstancing(buffer, false);
        const entity = new pc.Entity('Instanced stadium seats - tone ' + tone);
        entity.addComponent('render', { meshInstances: [instance] });
        parent.addChild(entity);
        totalInstances += group.length;
    });
    return { mesh, totalInstances };
}



function makeScreenTexture(device, title, accent = '#36b9f4') {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#071522';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, canvas.width, 9);
    ctx.fillRect(0, canvas.height - 9, canvas.width, 9);
    ctx.font = '800 30px Arial, sans-serif';
    ctx.fillStyle = '#f5f8fb';
    ctx.textBaseline = 'middle';
    for (let x = 24; x < canvas.width; x += 260) ctx.fillText(title, x, 66);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = 0; x < canvas.width; x += 6) ctx.fillRect(x, 16, 1, 96);
    const texture = new pc.Texture(device, {
        width: canvas.width,
        height: canvas.height,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: false
    });
    texture.setSource(canvas);
    return texture;
}

function createPitch(root, mats, device) {
    // Flat playing surface only. The visual budget is spent on markings and infrastructure.
    box(root, 'Flat regulation pitch base', [0, -0.075, 0],
        [PITCH_LENGTH + 2.4, 0.15, PITCH_WIDTH + 2.4], mats.grassDark);
    const stripeCount = 16;
    const stripeWidth = PITCH_LENGTH / stripeCount;
    for (let i = 0; i < stripeCount; i += 1) {
        box(root, 'Mowing tone strip ' + i,
            [-HALF_LENGTH + stripeWidth * (i + 0.5), 0.006, 0],
            [stripeWidth + 0.02, 0.012, PITCH_WIDTH],
            i % 2 === 0 ? mats.grass : mats.grassAlt);
    }
    const lineY = 0.018, lineWidth = 0.12;
    const line = (name, x, z, width, depth) =>
        box(root, name, [x, lineY, z], [width, 0.012, depth], mats.marking);
    line('North touchline', 0, -HALF_WIDTH, PITCH_LENGTH, lineWidth);
    line('South touchline', 0, HALF_WIDTH, PITCH_LENGTH, lineWidth);
    line('West goal line', -HALF_LENGTH, 0, lineWidth, PITCH_WIDTH);
    line('East goal line', HALF_LENGTH, 0, lineWidth, PITCH_WIDTH);
    line('Halfway line', 0, 0, lineWidth, PITCH_WIDTH);

    const arcs = [];
    const addArc = (cx, cz, radius, start, end) => {
        const steps = Math.max(8, Math.ceil(Math.abs(end - start) * radius / 0.38));
        for (let i = 0; i < steps; i += 1) {
            const a = start + (end - start) * i / steps;
            const b = start + (end - start) * (i + 1) / steps;
            arcs.push({
                a: [cx + Math.cos(a) * radius, lineY, cz + Math.sin(a) * radius],
                b: [cx + Math.cos(b) * radius, lineY, cz + Math.sin(b) * radius]
            });
        }
    };
    addArc(0, 0, 9.15, 0, Math.PI * 2);
    for (const sign of [-1, 1]) {
        const goalX = sign * HALF_LENGTH;
        const penaltyFront = sign * (HALF_LENGTH - 16.5);
        const sixFront = sign * (HALF_LENGTH - 5.5);
        const penaltyHalf = 20.16, sixHalf = 9.16;
        line('Penalty box front ' + sign, penaltyFront, 0, lineWidth, penaltyHalf * 2);
        line('Penalty box top ' + sign, (goalX + penaltyFront) / 2, penaltyHalf,
            Math.abs(goalX - penaltyFront), lineWidth);
        line('Penalty box bottom ' + sign, (goalX + penaltyFront) / 2, -penaltyHalf,
            Math.abs(goalX - penaltyFront), lineWidth);
        line('Six-yard box front ' + sign, sixFront, 0, lineWidth, sixHalf * 2);
        line('Six-yard box top ' + sign, (goalX + sixFront) / 2, sixHalf,
            Math.abs(goalX - sixFront), lineWidth);
        line('Six-yard box bottom ' + sign, (goalX + sixFront) / 2, -sixHalf,
            Math.abs(goalX - sixFront), lineWidth);
        sphere(root, 'Penalty spot ' + sign, [sign * (HALF_LENGTH - 11), 0.035, 0],
            [0.22, 0.018, 0.22], mats.marking);
        if (sign > 0) addArc(HALF_LENGTH - 11, 0, 9.15, 2.22, 4.06);
        else addArc(-HALF_LENGTH + 11, 0, 9.15, -0.92, 0.92);
    }
    for (const xSign of [-1, 1]) {
        for (const zSign of [-1, 1]) {
            const cx = xSign * HALF_LENGTH, cz = zSign * HALF_WIDTH;
            for (let i = 0; i < 10; i += 1) {
                const a = i * Math.PI / 20, b = (i + 1) * Math.PI / 20;
                arcs.push({
                    a: [cx - xSign * Math.cos(a), lineY + 0.001, cz - zSign * Math.sin(a)],
                    b: [cx - xSign * Math.cos(b), lineY + 0.001, cz - zSign * Math.sin(b)]
                });
            }
            line('Corner hash goal line ' + xSign + '-' + zSign,
                xSign * (HALF_LENGTH - 9.15), zSign * HALF_WIDTH, 0.40, lineWidth);
            line('Corner hash touchline ' + xSign + '-' + zSign,
                xSign * HALF_LENGTH, zSign * (HALF_WIDTH - 9.15), lineWidth, 0.40);
        }
    }
    createBeamBatch(device, root, 'Continuous centre, penalty and corner arcs', arcs, lineWidth, mats.marking);

    // Rubber apron and recessed 35cm perimeter drainage trench with cast-iron slots.
    box(root, 'Royal blue rubber run-off apron', [0, -0.11, 0],
        [PITCH_LENGTH + 20, 0.08, PITCH_WIDTH + 18], mats.track);
    const trenchX = HALF_LENGTH + 1.55, trenchZ = HALF_WIDTH + 1.55;
    box(root, 'North recessed drainage channel', [0, -0.18, -trenchZ],
        [PITCH_LENGTH + 3, 0.12, 0.35], mats.drainage);
    box(root, 'South recessed drainage channel', [0, -0.18, trenchZ],
        [PITCH_LENGTH + 3, 0.12, 0.35], mats.drainage);
    box(root, 'West recessed drainage channel', [-trenchX, -0.18, 0],
        [0.35, 0.12, PITCH_WIDTH + 3], mats.drainage);
    box(root, 'East recessed drainage channel', [trenchX, -0.18, 0],
        [0.35, 0.12, PITCH_WIDTH + 3], mats.drainage);
    const grates = [];
    for (let x = -HALF_LENGTH; x <= HALF_LENGTH; x += 0.42) {
        for (const sign of [-1, 1]) grates.push({
            a: [x, -0.105, sign * trenchZ - 0.13],
            b: [x, -0.105, sign * trenchZ + 0.13]
        });
    }
    for (let z = -HALF_WIDTH; z <= HALF_WIDTH; z += 0.42) {
        for (const sign of [-1, 1]) grates.push({
            a: [sign * trenchX - 0.13, -0.105, z],
            b: [sign * trenchX + 0.13, -0.105, z]
        });
    }
    createBeamBatch(device, root, 'Slotted cast iron drainage grates', grates, 0.035, mats.drainageGrate);
}

function createGoal(root, mats, sign, device) {
    const x = sign * HALF_LENGTH, backX = sign * (HALF_LENGTH + GOAL_DEPTH);
    const postZ = HALF_GOAL_WIDTH + 0.06;
    const crossbarY = GOAL_HEIGHT + 0.06, postHeight = GOAL_HEIGHT + 0.12;
    const makePost = (name, z) => {
        const post = new pc.Entity(name);
        post.addComponent('render', { type: 'cylinder', material: mats.goal });
        post.setLocalPosition(x, postHeight / 2, z);
        post.setLocalScale(0.12, postHeight, 0.12);
        root.addChild(post);
    };
    makePost('Cylindrical aluminium goal post ' + sign + ' A', -postZ);
    makePost('Cylindrical aluminium goal post ' + sign + ' B', postZ);
    const crossbar = new pc.Entity('Regulation cylindrical goal crossbar ' + sign);
    crossbar.addComponent('render', { type: 'cylinder', material: mats.goal });
    crossbar.setLocalPosition(x, crossbarY, 0);
    crossbar.setLocalScale(0.12, GOAL_WIDTH + 0.12, 0.12);
    crossbar.setEulerAngles(90, 0, 0);
    root.addChild(crossbar);
    for (const z of [-postZ, postZ]) {
        const collar = new pc.Entity('Black anodized goal post collar ' + sign);
        collar.addComponent('render', { type: 'cylinder', material: mats.goalCollar });
        collar.setLocalPosition(x, 0.10, z);
        collar.setLocalScale(0.15, 0.20, 0.15);
        root.addChild(collar);
    }

    const net = [];
    for (let z = -GOAL_WIDTH / 2; z <= GOAL_WIDTH / 2 + 0.001; z += 0.10) {
        net.push({ a: [backX, 0.03, z], b: [backX, GOAL_HEIGHT, z] });
    }
    for (let y = 0.03; y <= GOAL_HEIGHT + 0.001; y += 0.10) {
        net.push({ a: [backX, y, -GOAL_WIDTH / 2], b: [backX, y, GOAL_WIDTH / 2] });
    }
    const depthSteps = Math.max(1, Math.ceil(GOAL_DEPTH / 0.10));
    for (let step = 0; step <= depthSteps; step += 1) {
        const t = step / depthSteps, px = x + (backX - x) * t;
        const sag = 0.18 * Math.sin(Math.PI * t);
        for (let z = -GOAL_WIDTH / 2; z < GOAL_WIDTH / 2; z += 0.10) {
            net.push({ a: [px, GOAL_HEIGHT - sag, z], b: [px, GOAL_HEIGHT - sag, Math.min(GOAL_WIDTH / 2, z + 0.10)] });
        }
    }
    for (const z of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
        for (let y = 0.10; y <= GOAL_HEIGHT; y += 0.10) {
            net.push({ a: [x, y, z], b: [backX, Math.max(0.05, y - 0.08 * (y / GOAL_HEIGHT)), z] });
        }
    }
    createBeamBatch(device, root, 'Braided 10cm goal net lattice ' + sign, net, 0.008, mats.net);

    const support = [];
    for (const z of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
        support.push({ a: [x, GOAL_HEIGHT, z], b: [backX, GOAL_HEIGHT - 0.20, z] });
        support.push({ a: [backX, GOAL_HEIGHT - 0.20, z], b: [backX, 0.08, z] });
        support.push({ a: [backX, 0.08, z], b: [x, 0.08, z] });
        support.push({ a: [x, GOAL_HEIGHT, z], b: [sign * (HALF_LENGTH + GOAL_DEPTH + 2.5), 0.40, z * 1.10] });
    }
    createBeamBatch(device, root, 'Goal net steel stanchions and tension stays ' + sign, support, 0.055, mats.structureDark);
    for (let z = -HALF_GOAL_WIDTH; z <= HALF_GOAL_WIDTH + 0.001; z += 0.30) {
        sphere(root, 'Goal net clip ' + sign + '-' + z.toFixed(2),
            [x, GOAL_HEIGHT + 0.06, z], [0.045, 0.035, 0.035], mats.goal);
    }
}



function createAdvertising(root, mats, device) {
    const screen = makeScreenTexture(device, 'MATCHDAY  •  LIVE FOOTBALL', '#4fc4ff');
    if (screen) {
        mats.adBlue.diffuseMap = screen;
        mats.adBlue.emissiveMap = screen;
        mats.adBlue.emissive = new pc.Color(0.10, 0.18, 0.28);
        mats.adBlue.update();
    }
    const joints = [];
    const supports = [];
    const addLongRibbon = (sign) => {
        const z = sign * (HALF_WIDTH + 3.65);
        const ranges = sign > 0
            ? [[-HALF_LENGTH - 4, -13.8], [13.8, HALF_LENGTH + 4]]
            : [[-HALF_LENGTH - 4, -17.2], [17.2, HALF_LENGTH + 4]];
        for (const [start, end] of ranges) {
            box(root, 'LED aluminium cabinet bank ' + sign + '-' + start,
                [(start + end) / 2, 0.58, z], [end - start, 1.02, 0.52], mats.adCabinet);
            box(root, 'Emissive LED ribbon display ' + sign + '-' + start,
                [(start + end) / 2, 0.58, z - sign * 0.28],
                [end - start, 0.90, 0.06], mats.adBlue, [5 * sign, 0, 0]);
            for (let x = start + 1.6; x < end; x += 1.6) {
                joints.push({ a: [x, 0.08, z + sign * 0.25], b: [x, 1.08, z + sign * 0.25] });
                supports.push({ a: [x, 0.08, z + sign * 0.22], b: [x + 0.38, -0.22, z + sign * 0.85] });
            }
        }
    };
    addLongRibbon(-1);
    addLongRibbon(1);
    // Boards behind both goals leave access gates close to the corners.
    for (const sign of [-1, 1]) {
        for (const [start, end] of [[-HALF_WIDTH + 5.0, -5.0], [5.0, HALF_WIDTH - 5.0]]) {
            box(root, 'Goal-line LED cabinet ' + sign + '-' + start,
                [sign * (HALF_LENGTH + 4.35), 0.58, (start + end) / 2],
                [0.52, 1.02, end - start], mats.adCabinet);
            box(root, 'Goal-line emissive display ' + sign + '-' + start,
                [sign * (HALF_LENGTH + 4.06), 0.58, (start + end) / 2],
                [0.06, 0.90, end - start], mats.adBlue);
            for (let z = start + 1.6; z < end; z += 1.6) {
                joints.push({ a: [sign * (HALF_LENGTH + 4.58), 0.08, z], b: [sign * (HALF_LENGTH + 4.58), 1.08, z] });
            }
        }
    }
    createBeamBatch(device, root, 'LED cabinet seams and modular joints', joints, 0.025, mats.structureDark);
    createBeamBatch(device, root, 'LED board support kickstands and braces', supports, 0.055, mats.structureDark);
    for (const sign of [-1, 1]) {
        for (let i = 0; i < 18; i += 1) {
            const x = -HALF_LENGTH - 2 + i * ((PITCH_LENGTH + 4) / 17);
            box(root, 'LED rubber ballast block ' + sign + '-' + i,
                [x, 0.11, sign * (HALF_WIDTH + 4.05)], [0.68, 0.22, 0.68], mats.goalCollar);
        }
    }
}


function createStands(root, mats, device) {
    const seats = [];
    const depths = [0.85, 0.80, 0.80];
    const rises = [0.42, 0.52, 0.52];
    const tierStartZ = [HALF_WIDTH + 7.0, HALF_WIDTH + 13.0, HALF_WIDTH + 18.8];
    const tierStartY = [3.25, 6.65, 10.25];
    const standLength = PITCH_LENGTH + 16;
    const tunnelOpening = 27;
    const addSeat = (x, y, z, yaw, tier, row, column) => {
        let tone = (Math.floor(column / 18) + row + tier) % 3;
        if (Math.abs(x) < 8.5 && tier === 1 && row < 3) tone = column % 9 < 3 ? 3 : 0;
        if (Math.abs(x) < 8.5 && tier === 2 && row < 2) tone = 4;
        if (Math.abs(x) > 44 && (row + tier) % 4 === 0) tone = 3;
        seats.push({ x, y, z, yaw, tone });
    };

    // Long stands: three precast tiers with a central walkout opening in the main stand.
    for (const sign of [-1, 1]) {
        const lowerGap = sign > 0 ? tunnelOpening : 36;
        const lowerHalf = (standLength - lowerGap) / 2;
        const lowerCenter = lowerGap / 2 + lowerHalf / 2;
        for (const side of [-1, 1]) {
            box(root, 'Long stand lower concourse structure ' + sign + '-' + side,
                [side * lowerCenter, 1.35, sign * (HALF_WIDTH + 10)],
                [lowerHalf, 2.7, 9.8], mats.concourse);
            box(root, 'Long stand glazed hospitality frontage ' + sign + '-' + side,
                [side * lowerCenter, 3.35, sign * (HALF_WIDTH + 15)],
                [lowerHalf - 2, 2.5, 0.20], mats.glass);
            box(root, 'Long stand brushed metal sill ' + sign + '-' + side,
                [side * lowerCenter, 2.10, sign * (HALF_WIDTH + 15.1)],
                [lowerHalf, 0.18, 0.38], mats.concourseTrim);
        }

        for (let tier = 0; tier < 3; tier += 1) {
            const depth = depths[tier], rise = rises[tier];
            const width = standLength - tier * 5.5;
            const rowCount = tier === 2 ? 5 : 6;
            const firstZ = sign * (HALF_WIDTH + 6.8 + [0, 5.9, 11.4][tier]);
            const firstY = tierStartY[tier];
            box(root, 'Long stand tier landing ' + sign + '-' + tier,
                [0, firstY - 0.18, firstZ], [width, 0.36, 1.18], mats.concourseTrim);

            for (let row = 0; row < rowCount; row += 1) {
                const rowZ = firstZ + sign * (1.05 + row * depth);
                const rowY = firstY + row * rise;
                const rowWidth = width - row * 0.85;
                const halfWidth = rowWidth / 2;
                if (sign > 0) {
                    const halfSegment = (rowWidth - tunnelOpening) / 2;
                    const center = tunnelOpening / 2 + halfSegment / 2;
                    for (const side of [-1, 1]) {
                        box(root, 'Concrete riser ' + sign + '-' + tier + '-' + row + '-' + side,
                            [side * center, rowY + rise / 2, rowZ], [halfSegment, rise, depth], mats.concourse);
                        box(root, 'Safety yellow nosing ' + sign + '-' + tier + '-' + row + '-' + side,
                            [side * center, rowY + rise + 0.012, rowZ - sign * (depth / 2 - 0.035)],
                            [halfSegment, 0.024, 0.07], mats.safetyYellow);
                    }
                } else {
                    box(root, 'Concrete riser ' + sign + '-' + tier + '-' + row,
                        [0, rowY + rise / 2, rowZ], [rowWidth, rise, depth], mats.concourse);
                    box(root, 'Safety yellow nosing ' + sign + '-' + tier + '-' + row,
                        [0, rowY + rise + 0.012, rowZ - sign * (depth / 2 - 0.035)],
                        [rowWidth, 0.024, 0.07], mats.safetyYellow);
                }
                const columns = Math.floor(rowWidth / 0.50);
                const firstX = -halfWidth + 0.25;
                for (let column = 0; column < columns; column += 1) {
                    if (column % 21 >= 18) continue;
                    const x = firstX + column * 0.50;
                    if (sign > 0 && Math.abs(x) < tunnelOpening / 2 + 0.7) continue;
                    addSeat(x, rowY + rise + 0.025, rowZ + sign * 0.02,
                        sign > 0 ? 180 : 0, tier, row, column);
                }
            }
        }

        const rails = [];
        for (let aisle = 0; aisle < 7; aisle += 1) {
            const x = -56 + aisle * 18.7;
            for (let tier = 0; tier < 3; tier += 1) {
                const z0 = sign * (HALF_WIDTH + 6.8 + [0, 5.9, 11.4][tier]);
                const z1 = z0 + sign * depths[tier] * (tier === 2 ? 4 : 5);
                const y0 = tierStartY[tier];
                const y1 = y0 + rises[tier] * (tier === 2 ? 4 : 5) + 0.9;
                rails.push({ a: [x - 0.58, y0, z0], b: [x - 0.58, y1, z1] });
                rails.push({ a: [x + 0.58, y0, z0], b: [x + 0.58, y1, z1] });
                rails.push({ a: [x - 0.58, y1, z1], b: [x + 0.58, y1, z1] });
            }
        }
        createBeamBatch(device, root, 'Stainless aisle handrails ' + sign, rails, 0.045, mats.structureHighlight);

        // Recessed vomitories and exit signage between seating blocks.
        for (let portal = 0; portal < 3; portal += 1) {
            const x = -43 + portal * 43;
            const y = 9.2 + (portal === 1 ? 3.2 : 0);
            box(root, 'Vomitory recessed portal ' + sign + '-' + portal,
                [x, y, sign * (HALF_WIDTH + 25.3)], [2.4, 2.3, 0.75], mats.structureDark);
            box(root, 'Illuminated EXIT sign ' + sign + '-' + portal,
                [x, y + 1.28, sign * (HALF_WIDTH + 24.85)], [1.3, 0.22, 0.05], mats.walkoutSignage);
        }

        const roofZ = sign * (HALF_WIDTH + 32);
        box(root, 'Cantilever roof cladding ' + sign, [0, 20.0, roofZ],
            [standLength + 18, 1.0, 13.5], mats.roof);
        box(root, 'Acoustic roof underside ' + sign,
            [0, 19.36, sign * (HALF_WIDTH + 24)], [standLength + 12, 0.16, 8.3], mats.roofUnderside);
        box(root, 'Anodized roof front lip ' + sign,
            [0, 19.85, sign * (HALF_WIDTH + 19.5)], [standLength + 16, 0.30, 0.48], mats.structureHighlight);
        box(root, 'Roof maintenance catwalk ' + sign,
            [0, 18.15, sign * (HALF_WIDTH + 22.3)], [standLength + 12, 0.12, 1.15], mats.structureDark);
        const trusses = [];
        const guardrails = [];
        for (let bay = 0; bay < 11; bay += 1) {
            const x = -HALF_LENGTH - 7 + bay * ((PITCH_LENGTH + 14) / 10);
            trusses.push({ a: [x, 18.7, sign * (HALF_WIDTH + 19)], b: [x, 20.5, sign * (HALF_WIDTH + 34)] });
            trusses.push({ a: [x, 20.5, sign * (HALF_WIDTH + 34)], b: [x + 3.5, 19.7, sign * (HALF_WIDTH + 48)] });
            trusses.push({ a: [x + 3.5, 19.7, sign * (HALF_WIDTH + 48)], b: [x + 6, 18.8, sign * (HALF_WIDTH + 21)] });
        }
        guardrails.push({ a: [-HALF_LENGTH - 7, 19, sign * (HALF_WIDTH + 22)], b: [HALF_LENGTH + 7, 19, sign * (HALF_WIDTH + 22)] });
        guardrails.push({ a: [-HALF_LENGTH - 7, 19.9, sign * (HALF_WIDTH + 22)], b: [HALF_LENGTH + 7, 19.9, sign * (HALF_WIDTH + 22)] });
        createBeamBatch(device, root, 'Cantilever roof space frame ' + sign, trusses, 0.20, mats.structure);
        createBeamBatch(device, root, 'Catwalk safety guardrails ' + sign, guardrails, 0.045, mats.structureHighlight);
    }

    // End stands share the same three-tier rise and individually instanced seat geometry.
    for (const sign of [-1, 1]) {
        box(root, 'End stand lower concourse ' + sign,
            [sign * (HALF_LENGTH + 8), 1.35, 0], [9.8, 2.7, PITCH_WIDTH + 18], mats.concourse);
        box(root, 'End stand glazed frontage ' + sign,
            [sign * (HALF_LENGTH + 15), 3.35, 0], [0.2, 2.5, PITCH_WIDTH + 16], mats.glass);
        for (let tier = 0; tier < 3; tier += 1) {
            const depth = depths[tier], rise = rises[tier];
            const width = PITCH_WIDTH + 16 - tier * 5.2;
            const rows = tier === 2 ? 5 : 6;
            for (let row = 0; row < rows; row += 1) {
                const rowX = sign * (HALF_LENGTH + 8 + [0, 5.9, 11.4][tier] + row * depth);
                const rowY = tierStartY[tier] + row * rise;
                box(root, 'End stand concrete riser ' + sign + '-' + tier + '-' + row,
                    [rowX, rowY + rise / 2, 0], [depth, rise, width], mats.concourse);
                box(root, 'End stand safety nosing ' + sign + '-' + tier + '-' + row,
                    [rowX - sign * (depth / 2 - 0.035), rowY + rise + 0.012, 0],
                    [0.07, 0.024, width], mats.safetyYellow);
                const columns = Math.floor(width / 0.50);
                const firstZ = -width / 2 + 0.25;
                for (let column = 0; column < columns; column += 1) {
                    if (column % 21 >= 18) continue;
                    const z = firstZ + column * 0.50;
                    addSeat(rowX + sign * 0.02, rowY + rise + 0.025, z,
                        sign < 0 ? 90 : -90, tier, row, column);
                }
            }
        }
        box(root, 'End stand cantilever canopy fascia ' + sign,
            [sign * (HALF_LENGTH + 34), 20.0, 0], [13.5, 1.0, PITCH_WIDTH + 28], mats.roof);
        box(root, 'End stand acoustic canopy underside ' + sign,
            [sign * (HALF_LENGTH + 24), 19.36, 0], [8.5, 0.16, PITCH_WIDTH + 20], mats.roofUnderside);
    }

    const seatBank = createInstancedSeatBank(root, device, seats, [
        mats.seatBlue, mats.seatRed, mats.seatDark, mats.seatWhite, mats.seatVip
    ]);
    box(root, 'VIP directors box padded bench', [0, 14.6, -(HALF_WIDTH + 61)],
        [23, 0.45, 3.5], mats.seatVip);
    box(root, 'VIP directors box smoked glass', [0, 16, -(HALF_WIDTH + 63)],
        [23, 2.5, 0.14], mats.glass);

    const scoreboard = (x, z, rotation) => {
        box(root, 'Giant 16:9 jumbotron casing', [x, 21, z], [16, 9.2, 2.3], mats.scoreboard);
        box(root, 'Live scoreboard LED face', [x, 21, z - 1.18], [14.8, 8.1, 0.08], mats.scoreGlow, rotation);
        box(root, 'Jumbotron structural cradle', [x, 25.8, z], [17.4, 0.38, 3.0], mats.structureHighlight);
    };
    scoreboard(HALF_LENGTH + 20, -(HALF_WIDTH + 25), [0, -22, 0]);
    scoreboard(-HALF_LENGTH - 20, HALF_WIDTH + 25, [0, 158, 0]);
    return { seatCount: seatBank.totalInstances };
}


function createFloodlights(root, mats, device) {
    const braces = [];
    for (const x of [-(HALF_LENGTH + 42), HALF_LENGTH + 42]) {
        for (const z of [-(HALF_WIDTH + 42), HALF_WIDTH + 42]) {
            box(root, 'Corner floodlight steel pylon', [x, 17, z], [0.85, 34, 0.85], mats.structureDark);
            box(root, 'Floodlight pylon brushed steel facing', [x, 17, z], [0.98, 34.1, 0.98], mats.structureHighlight);
            box(root, 'Floodlight fixture crossbar', [x, 33, z], [8.2, 0.9, 1.3], mats.structure);
            braces.push({ a: [x - 3.5, 25, z], b: [x + 3.5, 33, z] });
            for (let lens = 0; lens < 8; lens += 1) {
                box(root, '5700K floodlight optic ' + lens, [x - 3.5 + lens, 33.1, z - 0.15],
                    [0.62, 0.46, 0.30], mats.lamp);
                box(root, 'Floodlight reflector ' + lens, [x - 3.5 + lens, 32.78, z - 0.28],
                    [0.72, 0.10, 0.40], mats.structureDark);
            }
            const spot = new pc.Entity('Soft-edged stadium spotlight rig');
            spot.setPosition(x, 32.6, z);
            spot.addComponent('light', {
                type: 'spot',
                color: new pc.Color(0.82, 0.90, 1.0),
                intensity: 0.72,
                range: 118,
                angle: 68,
                castShadows: false
            });
            spot.lookAt(new pc.Vec3(0, 0, 0));
            root.addChild(spot);
        }
    }
    createBeamBatch(device, root, 'Floodlight pylon diagonal braces', braces, 0.22, mats.structureHighlight);

    // Inner canopy arrays are modelled as repeated LED housings and lenses,
    // while only the corner rigs carry dynamic spot lights to protect GPU budget.
    for (const sign of [-1, 1]) {
        const z = sign * (HALF_WIDTH + 37);
        for (let index = 0; index < 12; index += 1) {
            const x = -HALF_LENGTH - 6 + index * ((PITCH_LENGTH + 12) / 11);
            box(root, 'Roof-edge floodlight die-cast housing ' + sign + '-' + index,
                [x, 18.4, z], [0.72, 0.42, 0.62], mats.structureDark);
            box(root, 'Roof-edge cool-white emitter panel ' + sign + '-' + index,
                [x, 18.35, z - sign * 0.32], [0.62, 0.20, 0.08], mats.lamp);
        }
    }
}

function createCornerFlags(root, mats) {
    const flags = [];
    for (const xSign of [-1, 1]) {
        for (const zSign of [-1, 1]) {
            const x = xSign * (HALF_LENGTH - 0.25);
            const z = zSign * (HALF_WIDTH - 0.25);
            const socket = new pc.Entity('Rubber sprung corner flag socket ' + xSign + '-' + zSign);
            socket.addComponent('render', { type: 'cylinder', material: mats.goalCollar });
            socket.setLocalPosition(x, 0.06, z);
            socket.setLocalScale(0.12, 0.12, 0.12);
            root.addChild(socket);
            const pole = new pc.Entity('White fibreglass corner flag pole ' + xSign + '-' + zSign);
            pole.addComponent('render', { type: 'cylinder', material: mats.flagPole });
            pole.setLocalPosition(x, 0.83, z);
            pole.setLocalScale(0.045, 1.65, 0.045);
            root.addChild(pole);
            sphere(root, 'Matte black flag pole finial', [x, 1.68, z], [0.055, 0.055, 0.055], mats.goalCollar);
            const cloth = new pc.Entity('Orange and yellow waving corner pennant ' + xSign + '-' + zSign);
            box(cloth, 'Orange pennant fabric', [xSign * 0.20, 1.46, 0], [0.43, 0.35, 0.02], mats.flagOrange);
            box(cloth, 'Yellow pennant centre panel', [xSign * 0.20, 1.46, 0.015], [0.16, 0.35, 0.012], mats.flagYellow);
            cloth.setLocalPosition(x, 0, z);
            root.addChild(cloth);
            flags.push({ entity: cloth, phase: (xSign + 2) * 0.8 + (zSign + 2) });
        }
    }
    return flags;
}

function createBroadcastProps(root, mats) {
    for (const sign of [-1, 1]) {
        const goalX = sign * (HALF_LENGTH + 6.2);
        for (const lane of [-1, 1]) {
            const z = lane * 7.2;
            const camera = new pc.Entity('Broadcast field camera tripod ' + sign + '-' + lane);
            camera.setLocalPosition(goalX, 0.55, z);
            root.addChild(camera);
            box(camera, 'Broadcast camera housing', [0, 1.03, 0], [0.52, 0.25, 0.38], mats.structureDark);
            box(camera, 'Broadcast camera lens', [-sign * 0.28, 1.08, 0], [0.28, 0.16, 0.16], mats.goalCollar);
            for (const leg of [-1, 1]) {
                box(camera, 'Hydraulic tripod support ' + leg, [leg * 0.18, 0.38, 0],
                    [0.05, 0.72, 0.05], mats.structureHighlight, [0, 0, leg * 18]);
            }
            const mic = new pc.Entity('Pitch-side shotgun microphone ' + sign + '-' + lane);
            mic.setLocalPosition(goalX + sign * 1.3, 0.70, z * 0.55);
            root.addChild(mic);
            box(mic, 'Grey foam microphone windscreen', [0, 0.12, 0], [0.62, 0.11, 0.11], mats.micFoam,
                [0, 0, 8 * sign]);
            for (const leg of [-1, 1]) {
                box(mic, 'Microphone tripod leg ' + leg, [leg * 0.15, -0.18, 0],
                    [0.035, 0.40, 0.035], mats.structureDark, [0, 0, leg * 20]);
            }
            const pedestal = new pc.Entity('Spare match ball ring pedestal ' + sign + '-' + lane);
            pedestal.setLocalPosition(goalX + sign * 0.65, 0.12, z * 0.26);
            root.addChild(pedestal);
            const ring = new pc.Entity('Black circular ball rest');
            ring.addComponent('render', { type: 'cylinder', material: mats.goalCollar });
            ring.setLocalScale(0.18, 0.06, 0.18);
            pedestal.addChild(ring);
            sphere(pedestal, 'Spare match ball', [0, 0.17, 0], [0.23, 0.23, 0.23], mats.ball);
        }
    }
}

function createDugouts(root, mats, device) {
    const seats = [];
    const z = -(HALF_WIDTH + 7.6);
    for (const team of ['home', 'away']) {
        const x = team === 'home' ? -12 : 12;
        const name = team === 'home' ? 'Home' : 'Away';
        const seatTone = team === 'home' ? 5 : 6;
        box(root, name + ' recessed dugout pit', [x, -0.40, z], [8.5, 0.22, 2.2], mats.concourse);
        box(root, name + ' diamond-plate sunken floor', [x, -0.27, z], [8.2, 0.07, 2.0], mats.drainageGrate);
        box(root, name + ' smoked polycarbonate canopy', [x, 2.02, z], [8.9, 0.16, 2.4], mats.dugoutGlass);
        box(root, name + ' rear smoked glass panel', [x, 1.04, z - 1.03], [8.5, 1.95, 0.07], mats.dugoutGlass);
        for (const end of [-1, 1]) {
            box(root, name + ' brushed steel canopy pillar ' + end, [x + end * 4.15, 0.82, z],
                [0.12, 2.42, 0.12], mats.structureHighlight);
            box(root, name + ' side polycarbonate windscreen ' + end, [x + end * 4.18, 1.03, z + 0.48],
                [0.07, 1.8, 1.05], mats.dugoutGlass);
        }
        for (let row = 0; row < 2; row += 1) {
            for (let index = 0; index < 7; index += 1) {
                seats.push({
                    x: x - 3.3 + index * 1.1 + (row ? 0.18 : 0),
                    y: -0.25 + row * 0.12,
                    z: z + (row ? -0.45 : 0.42),
                    yaw: 0, tone: seatTone
                });
            }
        }
        box(root, name + ' stainless bottle rack', [x - 3.48, 0.56, z - 0.76],
            [1.10, 0.55, 0.12], mats.structureHighlight);
        for (let bottle = 0; bottle < 12; bottle += 1) {
            const bx = x - 3.92 + (bottle % 6) * 0.18;
            const by = 0.42 + Math.floor(bottle / 6) * 0.25;
            const entity = new pc.Entity(name + ' translucent squeeze bottle ' + bottle);
            entity.addComponent('render', { type: 'cylinder', material: mats.bottle });
            entity.setLocalPosition(bx, by, z - 0.76);
            entity.setLocalScale(0.08, 0.24, 0.08);
            root.addChild(entity);
            sphere(root, name + ' bottle cap ' + bottle, [bx, by + 0.14, z - 0.76],
                [0.045, 0.035, 0.045], team === 'home' ? mats.flagOrange : mats.flagYellow);
        }
        box(root, name + ' tactical whiteboard frame', [x + 3.45, 1.15, z - 1.05],
            [0.95, 0.62, 0.08], mats.structureDark);
        box(root, name + ' tactics board pitch diagram', [x + 3.45, 1.15, z - 1.00],
            [0.85, 0.52, 0.025], mats.marking);
        box(root, name + ' insulated ice cooler', [x + 2.9, -0.02, z + 0.82],
            [0.65, 0.42, 0.40], mats.scoreboard);
        for (let step = 0; step < 2; step += 1) {
            box(root, name + ' yellow step nosing ' + step,
                [x - 3.5 + step * 0.32, -0.16 - step * 0.225, z + 1.15],
                [0.30, 0.025, 0.45], mats.safetyYellow);
        }
    }
    box(root, 'Fourth official weatherproof podium', [0, 0.55, z],
        [1.2, 1.1, 0.65], mats.structureDark);
    box(root, 'Fourth official red substitution LED', [0, 1.22, z + 0.35],
        [0.84, 0.35, 0.07], mats.scoreRed);
    box(root, 'Fourth official green substitution LED', [0, 1.22, z - 0.35],
        [0.84, 0.35, 0.07], mats.scoreGreen);
    createInstancedSeatBank(root, device, seats, [
        mats.seatBlue, mats.seatRed, mats.seatDark, mats.seatWhite, mats.seatVip,
        mats.dugoutRed, mats.dugoutBlue
    ]);
}

function createCrowdBarrier(root, mats, device) {
    const brackets = [];
    for (const sign of [-1, 1]) {
        const z = sign * (HALF_WIDTH + 5.4);
        const gap = sign < 0 ? 36 : 27;
        const ranges = [[-HALF_LENGTH - 9, -gap / 2], [gap / 2, HALF_LENGTH + 9]];
        for (const [start, end] of ranges) {
            const length = end - start, center = (start + end) / 2;
            box(root, 'Reinforced navy pitch-side separation wall ' + sign + '-' + start,
                [center, 0.78, z], [length, 0.82, 0.42], mats.barrierWall);
            box(root, 'Rounded stadium safety handrail ' + sign + '-' + start,
                [center, 1.27, z], [length, 0.15, 0.48], mats.structureHighlight);
            box(root, 'Tempered crowd separator glass ' + sign + '-' + start,
                [center, 2.05, z], [length, 1.35, 0.055], mats.barrierGlass);
            for (let x = start; x <= end; x += 1.5) {
                brackets.push({ a: [x, 1.34, z], b: [x, 2.75, z] });
            }
        }
    }
    for (const sign of [-1, 1]) {
        const x = sign * (HALF_LENGTH + 5.4);
        box(root, 'Goal end navy separation wall ' + sign, [x, 0.78, 0],
            [0.42, 0.82, PITCH_WIDTH + 18], mats.barrierWall);
        box(root, 'Goal end tempered crowd glass ' + sign, [x, 2.05, 0],
            [0.055, 1.35, PITCH_WIDTH + 18], mats.barrierGlass);
        for (let z = -HALF_WIDTH - 7; z <= HALF_WIDTH + 7; z += 1.5) {
            brackets.push({ a: [x, 1.34, z], b: [x, 2.75, z] });
        }
    }
    createBeamBatch(device, root, 'Brushed stainless barrier spigots', brackets, 0.055, mats.structureHighlight);
}

function createWeatherLayers(root, mats, app) {
    const device = app.graphicsDevice;
    const rain = new pc.Entity('Rain stadium surfaces');
    const snow = new pc.Entity('Winter snow stadium surfaces');
    root.addChild(rain);
    root.addChild(snow);

    // Keep the rain layer almost transparent: wetness comes mainly from the
    // grass material's specular response, not a flat blue sheet over the pitch.
    box(rain, 'Wet pitch reflective water film', [0, 0.065, 0],
        [PITCH_LENGTH + 0.2, 0.008, PITCH_WIDTH + 0.2], mats.rainFilm);
    const puddles = [
        [-42, -25], [-30, 19], [-16, -12], [-3, 28], [13, -22],
        [27, 23], [43, -8], [51, 20], [1, 4]
    ];
    puddles.forEach(([x, z], index) => {
        const width = 0.85 + (index % 3) * 0.38;
        const depth = 0.28 + (index % 2) * 0.12;
        sphere(rain, 'Standing rainwater pool ' + index, [x, 0.075, z],
            [width, 0.009, depth], mats.puddle);
    });
    for (const sign of [-1, 1]) {
        box(rain, 'Rain-darkened roof cladding ' + sign,
            [0, 19.85, sign * (HALF_WIDTH + 32)], [PITCH_LENGTH + 30, 0.06, 13.5], mats.wetRoof);
    }

    // Snow is now carried by the snow/grass albedo itself. Do not place the old
    // translucent white rectangle over it or the generated snow detail disappears.
    for (const sign of [-1, 1]) {
        box(snow, 'Snow-capped long roof ' + sign,
            [0, 20.55, sign * (HALF_WIDTH + 32)], [PITCH_LENGTH + 32, 0.16, 13.2], mats.snow);
        for (let row = 0; row < 17; row += 1) {
            const tier = Math.min(2, Math.floor(row / 6));
            const index = row - tier * 6;
            const z = sign * (HALF_WIDTH + 7.2 + [0, 5.9, 11.4][tier] + index * [0.85, 0.80, 0.80][tier]);
            const y = [3.78, 7.18, 10.78][tier] + index * [0.42, 0.52, 0.52][tier];
            box(snow, 'Snow accumulation on seating tread ' + sign + '-' + row,
                [0, y, z], [PITCH_LENGTH + 14, 0.035, 0.26], mats.snow);
        }
        box(snow, 'Snow cap on end roof ' + sign,
            [sign * (HALF_LENGTH + 34), 20.55, 0], [13.2, 0.16, PITCH_WIDTH + 28], mats.snow);
    }
    rain.enabled = false;
    snow.enabled = false;

    let currentWeather = 'sunny';
    let grassTexture = null;
    let snowTexture = null;
    let importedPitchMaterials = [];
    const applyPitchTexture = () => {
        const texture = currentWeather === 'snow' ? snowTexture : grassTexture;
        // Keep the imported Allianz Arena pitch on the same weather texture as
        // the procedural pitch. If an image has not loaded yet, preserve its
        // existing material until the requested texture is ready.
        if (!texture) return;
        for (const grassMaterial of [mats.grass, mats.grassAlt]) {
            if (!grassMaterial) continue;
            grassMaterial.diffuseMap = texture;
            // Each mowing strip is 7.5m wide and the pitch is 80m long.
            // Repeat the 512px texture at roughly 7.5m x 5m per tile.
            grassMaterial.diffuseMapTiling = new pc.Vec2(1, 16);
            grassMaterial.diffuseMapOffset = new pc.Vec2(0, 0);
            grassMaterial.update();
        }
        for (const pitchMaterial of importedPitchMaterials) {
            if (!pitchMaterial) continue;
            pitchMaterial.diffuseMap = texture;
            // The imported stadium uses a single full-field UV layout rather
            // than separate mowing-strip meshes.
            pitchMaterial.diffuseMapTiling = new pc.Vec2(12, 8);
            pitchMaterial.diffuseMapOffset = new pc.Vec2(0, 0);
            pitchMaterial.update();
        }
    };
    const setImportedPitchMaterials = (materials) => {
        importedPitchMaterials = Array.isArray(materials) ? materials : [];
        applyPitchTexture();
    };
    const loadPitchTexture = (name, url, onLoad) => {
        const asset = new pc.Asset(name, 'texture', { url });
        asset.once('load', () => {
            const texture = asset.resource;
            if (!texture) return;
            texture.addressU = pc.ADDRESS_REPEAT;
            texture.addressV = pc.ADDRESS_REPEAT;
            texture.minFilter = pc.FILTER_LINEAR_MIPMAP_LINEAR;
            texture.magFilter = pc.FILTER_LINEAR;
            texture.mipmaps = true;
            const maxAnisotropy = Number.isFinite(device.maxAnisotropy) ? device.maxAnisotropy : 1;
            texture.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
            texture.upload();
            onLoad(texture);
        });
        asset.once('error', (error) => {
            console.warn('Pitch texture could not be loaded: ' + url, error);
        });
        app.assets.add(asset);
        app.assets.load(asset);
    };
    loadPitchTexture('FC Stadium grass albedo', '/assets/textures/fc-pitch-grass.webp', (texture) => {
        grassTexture = texture;
        applyPitchTexture();
    });
    loadPitchTexture('FC Stadium snow albedo', '/assets/textures/fc-pitch-snow.webp', (texture) => {
        snowTexture = texture;
        applyPitchTexture();
    });

    const reset = {
        grass: '#ffffff', grassAlt: '#edf4ee', grassDark: '#1e6033',
        ground: '#17252a', concourse: '#7f8c8d', roof: '#202a35',
        roofEdge: '#778492', structure: '#596675', seatBlue: '#154360',
        seatRed: '#b0171f', seatDark: '#26323d', glass: '#405d6b'
    };
    const setColour = (mat, colour, shininess) => {
        if (!mat) return;
        mat.diffuse = hex(colour);
        if (shininess !== undefined) mat.shininess = shininess;
        mat.update();
    };
    const setWeather = (weather) => {
        currentWeather = weather;
        rain.enabled = weather === 'rain';
        snow.enabled = weather === 'snow';
        if (weather === 'rain') {
            setColour(mats.grass, '#f7fbf8', 100);
            setColour(mats.grassAlt, '#eaf3ed', 100);
            setColour(mats.grassDark, '#1a302b', 74);
            setColour(mats.ground, '#0b151e', 86);
            setColour(mats.concourse, '#17232d', 94);
            setColour(mats.roof, '#1b2633', 96);
            setColour(mats.roofEdge, '#42566a', 100);
            setColour(mats.structure, '#334455', 92);
            setColour(mats.seatBlue, '#152b3d', 42);
            setColour(mats.seatRed, '#52272b', 42);
            setColour(mats.seatDark, '#17222c', 42);
            setColour(mats.glass, '#344d5d', 100);
            setColour(mats.walkoutFloor, '#162a34', 98);
            if (mats.grass) mats.grass.specular = hex('#91aeb2');
            if (mats.grassAlt) mats.grassAlt.specular = hex('#829fa5');
        } else if (weather === 'snow') {
            setColour(mats.grass, '#f2f6fa', 12);
            setColour(mats.grassAlt, '#edf3f7', 12);
            setColour(mats.grassDark, '#a6bac7', 8);
            setColour(mats.ground, '#d7e3ea', 8);
            setColour(mats.concourse, '#71889a', 16);
            setColour(mats.roof, '#dbe6ee', 18);
            setColour(mats.roofEdge, '#edf5fa', 28);
            setColour(mats.structure, '#9aafbf', 34);
            setColour(mats.seatBlue, '#aec2d0', 26);
            setColour(mats.seatRed, '#d4dfe6', 26);
            setColour(mats.seatDark, '#8ea5b6', 26);
            setColour(mats.glass, '#bad0df', 90);
            setColour(mats.walkoutFloor, '#c4d3dd', 10);
            if (mats.grass) mats.grass.specular = hex('#d8e5ed');
            if (mats.grassAlt) mats.grassAlt.specular = hex('#d8e5ed');
        } else {
            for (const key of Object.keys(reset)) setColour(mats[key], reset[key], key === 'glass' ? 96 : 32);
            setColour(mats.walkoutFloor, '#253746', 28);
            if (mats.grass) mats.grass.specular = hex('#405a43');
            if (mats.grassAlt) mats.grassAlt.specular = hex('#405a43');
        }
        applyPitchTexture();
        for (const grassMaterial of [mats.grass, mats.grassAlt]) grassMaterial?.update();
    };
    applyPitchTexture();
    return { setWeather, setImportedPitchMaterials };
}
function createPlayerUnit(parent, name, position, shirt, shorts, mats, device) {
    const unit = new pc.Entity(name);
    unit.setPosition(position[0], 0, position[1]);
    parent.addChild(unit);

    const selectedMarker = sphere(unit, name + ' selected marker', [0, 0.045, 0], [2.10, 0.07, 2.10], mats.selectedMarker);
    const possessionMarker = sphere(unit, name + ' possession marker', [0, 0.075, 0], [1.55, 0.08, 1.55], mats.possessionMarker);
    const nextMarker = sphere(unit, name + ' next-player marker', [0, 0.035, 0], [2.55, 0.06, 2.55], mats.nextMarker);
    selectedMarker.enabled = false;
    possessionMarker.enabled = false;
    nextMarker.enabled = false;
    unit.__fcIndicators = { selected: selectedMarker, possession: possessionMarker, next: nextMarker };
    sphere(unit, name + ' player contact shadow', [0, 0.018, 0], [0.96, 0.018, 0.56], mats.playerShadow);

    // Smooth lofted anatomy: one shared mesh per body part, skinned to the
    // existing joint pivots. Named parts keep the card appearance and LOD hooks.
    unit.rig = createPlayerBody(unit, name, shirt, shorts, mats, device);

    // Slightly taller, longer-limbed fallback player; imported models are counter-scaled.
    unit.__fcProceduralScale = 0.70;
    unit.setLocalScale(0.70, 0.70, 0.70);
    return unit;
}

function setJoint(entity, x, y, z) {
    if (entity) entity.setLocalEulerAngles(x, y, z);
}

// Neutral standing pose with breathing, weight shift and small head movement.
function poseIdle(rig, phase, calm = 1) {
    const breath = Math.sin(phase * 0.55);
    const sway = Math.sin(phase * 0.42);
    const shift = Math.sin(phase * 0.31);
    rig.torso.setLocalPosition(shift * 0.012 * calm, PLAYER_PELVIS_Y + breath * 0.004 * calm, 0);
    rig.torso.setLocalEulerAngles(1.2 + breath * 0.5, 0, shift * 1.6 * calm);
    setJoint(rig.leftLeg, 2 + shift * 1.2, -2, 1.8);
    setJoint(rig.rightLeg, -1 - shift * 1.2, 2, -1.8);
    setJoint(rig.leftShin, 4 + Math.max(0, shift) * 2, 0, 0);
    setJoint(rig.rightShin, 3 + Math.max(0, -shift) * 2, 0, 0);
    setJoint(rig.leftFoot, -3, 0, 0);
    setJoint(rig.rightFoot, -2, 0, 0);
    setJoint(rig.leftArm, 3 + breath * 1.2, 0, -7.5 - sway * 0.6);
    setJoint(rig.rightArm, 2 - breath * 1.2, 0, 7.5 - sway * 0.6);
    setJoint(rig.leftForearm, -13 - sway * 1.8, 0, 0);
    setJoint(rig.rightForearm, -12 + sway * 1.8, 0, 0);
    setJoint(rig.head, -0.8 + Math.sin(phase * 0.27) * 1.2, Math.sin(phase * 0.19) * 3.2, -shift * 1.1);
}

// Shared locomotion solver for walk, jog and sprint.
function poseLocomotion(rig, phase, amount, gait, turn) {
    const DEG = 180 / Math.PI;
    const sprint = gait.sprintFactor;
    const swingDeg = gait.swingRadians * DEG;
    const leftForward = Math.max(0, swingDeg);
    const rightForward = Math.max(0, -swingDeg);
    const lean = (gait.torsoLeanRadians + 0.028 * sprint) * amount;
    const leanDeg = lean * DEG;
    const pelvisYaw = -Math.sin(phase) * (2.4 + 5.8 * sprint) * amount;
    const pelvisRoll = -Math.sin(phase) * (1.5 + 1.6 * sprint) * amount;
    const bodyBob = gait.strideLift * 0.55 - 0.022 * sprint * amount;
    // Knee folds tight as each leg passes under the body on its way forward,
    // then extends again before the foot lands. This stops the legs hanging
    // straight at the passing pose.
    const recoveryL = Math.pow(Math.max(0, 0.5 - 0.5 * Math.cos(phase)), 1.35);
    const recoveryR = Math.pow(Math.max(0, 0.5 + 0.5 * Math.cos(phase)), 1.35);
    const recoveryBend = (1.35 + 0.60 * sprint) * amount;

    rig.torso.setLocalPosition(
        -Math.sin(phase) * 0.016 * amount * (1 - sprint * 0.35),
        PLAYER_PELVIS_Y + bodyBob,
        0,
    );
    rig.torso.setLocalEulerAngles(leanDeg, pelvisYaw, -turn * DEG + pelvisRoll);

    const hipLift = 1.4 * sprint * Math.abs(Math.cos(phase)) * amount;
    setJoint(rig.leftLeg, swingDeg + hipLift, -3 - 2 * sprint, 1.6);
    setJoint(rig.rightLeg, -swingDeg + hipLift, 3 + 2 * sprint, -1.6);
    setJoint(rig.leftShin, (gait.leftKneeRadians * DEG) + recoveryL * recoveryBend * DEG, 0, 0);
    setJoint(rig.rightShin, (gait.rightKneeRadians * DEG) + recoveryR * recoveryBend * DEG, 0, 0);
    const ankleL = amount * ((9 + 11 * sprint) * Math.sin(phase - 0.35) + 3);
    const ankleR = amount * ((9 + 11 * sprint) * Math.sin(phase + Math.PI - 0.35) + 3);
    setJoint(rig.leftFoot, ankleL, 0, 0);
    setJoint(rig.rightFoot, ankleR, 0, 0);

    const armDrive = swingDeg * (0.80 + 0.10 * sprint);
    const armOut = 7 + 3.5 * sprint;
    setJoint(rig.leftArm, -armDrive + leanDeg * 0.25 - 3, 2 * sprint, -armOut);
    setJoint(rig.rightArm, armDrive + leanDeg * 0.25 - 3, -2 * sprint, armOut);
    setJoint(rig.leftForearm, -(28 + 44 * sprint + leftForward * 0.55 + amount * 5), 0, 0);
    setJoint(rig.rightForearm, -(28 + 44 * sprint + rightForward * 0.55 + amount * 5), 0, 0);

    // Head stays level and looks down the pitch while the torso leans and twists.
    setJoint(
        rig.head,
        -leanDeg * 0.72 + Math.sin(phase * 2) * 1.1 * amount,
        -pelvisYaw * 0.9,
        -pelvisRoll * 0.75 + turn * DEG * 0.65,
    );
}

export function animatePlayerUnit(unit, phase, intensity = 0, action = 'run', direction = 1, kickData = {}) {
    if (animateImportedCharacter(unit, phase, intensity, action, direction, kickData)) return;
    const rig = unit?.rig;
    if (!rig) return;
    const amount = Math.max(0, Math.min(1, intensity));
    const DEG = 180 / Math.PI;
    const turn = Math.max(-0.25, Math.min(0.25, unit.__turnRate || 0));
    // Use actual ground speed so jogging, sprinting and deceleration have distinct
    // foot cadence, hip swing, lean and arm drive.
    const groundSpeed = Number.isFinite(kickData.speed)
        ? Math.max(0, kickData.speed)
        : amount * 7.4;
    const gait = computePlayerGait(groundSpeed, phase);

    if (action === 'idle' || action === 'lineup') {
        poseIdle(rig, action === 'lineup' ? phase * 0.55 : phase, action === 'lineup' ? 0.9 : 1);
        return;
    }

    if (action === 'run' || action === 'walk' || action === 'jog' || action === 'sprint') {
        if (amount <= 0.16) {
            poseIdle(rig, phase * 0.2 + 1.3, 0.8);
            return;
        }
        poseLocomotion(rig, phase, amount, gait, turn);
        return;
    }

    if (action === 'walkout') {
        const stride = Math.sin(phase) * amount * 21;
        const counter = -stride;
        const liftLeft = Math.max(0, Math.sin(phase + 0.55)) * amount * 34;
        const liftRight = Math.max(0, Math.sin(phase + Math.PI + 0.55)) * amount * 34;
        const bob = Math.abs(Math.cos(phase)) * amount * 0.022;
        const sway = Math.sin(phase) * amount;
        rig.torso.setLocalPosition(sway * 0.010, PLAYER_PELVIS_Y - 0.006 + bob, 0);
        rig.torso.setLocalEulerAngles(2.2, -sway * 4.2, sway * 1.8);
        setJoint(rig.leftLeg, stride, -2, 1.6);
        setJoint(rig.rightLeg, counter, 2, -1.6);
        setJoint(rig.leftShin, liftLeft, 0, 0);
        setJoint(rig.rightShin, liftRight, 0, 0);
        const ankleLeft = (Math.sin(phase - 0.45) * 16 + 4) * amount;
        const ankleRight = (Math.sin(phase + Math.PI - 0.45) * 16 + 4) * amount;
        setJoint(rig.leftFoot, ankleLeft, 0, 0);
        setJoint(rig.rightFoot, ankleRight, 0, 0);
        setJoint(rig.leftArm, -stride * 0.62 - 3, 0, -7);
        setJoint(rig.rightArm, -counter * 0.62 - 3, 0, 7);
        setJoint(rig.leftForearm, -18 - Math.max(0, stride) * 0.3, 0, 0);
        setJoint(rig.rightForearm, -18 - Math.max(0, -stride) * 0.3, 0, 0);
        setJoint(rig.head, -1.2, sway * 1.2 + Math.sin(phase * 0.25) * 2.5, -sway * 1.3);
        return;
    }

    if (action === 'celebrate') {
        const style = unit.name.length % 3;
        const bounce = Math.abs(Math.sin(phase * 1.6));
        const sway = Math.sin(phase * 1.3);
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y + bounce * 0.15, 0);
        rig.torso.setLocalEulerAngles(-7, Math.sin(phase * 0.65) * 7, sway * 5);
        setJoint(rig.leftLeg, -9 + sway * 13, -4, 2);
        setJoint(rig.rightLeg, 9 - sway * 13, 4, -2);
        setJoint(rig.leftShin, 14 + bounce * 20, 0, 0);
        setJoint(rig.rightShin, 14 + bounce * 20, 0, 0);
        setJoint(rig.leftFoot, 8, 0, 0);
        setJoint(rig.rightFoot, 8, 0, 0);
        if (style === 0) {
            setJoint(rig.leftArm, -78 + sway * 9, 0, -24);
            setJoint(rig.rightArm, 78 - sway * 9, 0, 24);
            setJoint(rig.leftForearm, -34, 0, 0);
            setJoint(rig.rightForearm, -34, 0, 0);
        } else if (style === 1) {
            setJoint(rig.leftArm, -96, 0, -58 + sway * 9);
            setJoint(rig.rightArm, -96, 0, 58 - sway * 9);
            setJoint(rig.leftForearm, -16, 0, 0);
            setJoint(rig.rightForearm, -16, 0, 0);
        } else {
            setJoint(rig.leftArm, -80, 0, -18);
            setJoint(rig.rightArm, -32, 0, 22);
            setJoint(rig.leftForearm, -28, 0, 0);
            setJoint(rig.rightForearm, -62 + Math.sin(phase) * 10, 0, 0);
        }
        setJoint(rig.head, -6, Math.sin(phase * 0.8) * 8, -sway * 4);
        return;
    }

    if (action === 'disappoint') {
        const slump = Math.sin(phase) * 1.5;
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.035, 0);
        rig.torso.setLocalEulerAngles(16 + slump * 0.4, 0, slump * 0.8);
        setJoint(rig.leftLeg, Math.sin(phase) * 6, -3, 2.5);
        setJoint(rig.rightLeg, -Math.sin(phase) * 6, 3, -2.5);
        setJoint(rig.leftShin, 9, 0, 0);
        setJoint(rig.rightShin, 9, 0, 0);
        setJoint(rig.leftFoot, -6, 0, 0);
        setJoint(rig.rightFoot, -6, 0, 0);
        setJoint(rig.leftArm, 14, 0, -8);
        setJoint(rig.rightArm, 14, 0, 8);
        setJoint(rig.leftForearm, -16, 0, 0);
        setJoint(rig.rightForearm, -16, 0, 0);
        setJoint(rig.head, 12, Math.sin(phase * 0.5) * 4, 0);
        return;
    }

    if (action === 'dive') {
        const diveProgress = Math.max(0, Math.min(1, kickData.progress ?? phase));
        const diveEnvelope = Math.sin(Math.PI * diveProgress);
        const side = direction < 0 ? -1 : 1;
        const forward = kickData.diveForward < 0 ? -1 : 1;
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.21, 0);
        rig.torso.setLocalEulerAngles(
            4 + 8 * forward - diveEnvelope * 6.9,
            0,
            -side * (10.3 + diveEnvelope * 52.7),
        );
        setJoint(rig.leftArm, -44.7, 0, -side * (52.7 + diveEnvelope * 6.9));
        setJoint(rig.rightArm, -44.7, 0, side * (52.7 + diveEnvelope * 6.9));
        setJoint(rig.leftForearm, -43.5 - diveEnvelope * 11.5, 0, 0);
        setJoint(rig.rightForearm, -43.5 - diveEnvelope * 11.5, 0, 0);
        setJoint(rig.leftLeg, 18.3 + diveEnvelope * 27.5, 0, -side * 6);
        setJoint(rig.rightLeg, -14.9 - diveEnvelope * 20.1, 0, -side * 6);
        setJoint(rig.leftShin, 29.8 + diveEnvelope * 9.2, 0, 0);
        setJoint(rig.rightShin, 19.5 + diveEnvelope * 12.6, 0, 0);
        setJoint(rig.leftFoot, 14, 0, 0);
        setJoint(rig.rightFoot, 14, 0, 0);
        setJoint(rig.head, -8 - diveEnvelope * 6, 0, side * (8 + diveEnvelope * 10));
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
        const plantLeg = kickingFoot > 0 ? rig.leftLeg : rig.rightLeg;
        const swingLeg = kickingFoot > 0 ? rig.rightLeg : rig.leftLeg;
        const plantShin = kickingFoot > 0 ? rig.leftShin : rig.rightShin;
        const swingShin = kickingFoot > 0 ? rig.rightShin : rig.leftShin;
        setJoint(plantLeg, plantAngle, 0, -kickingFoot * 2);
        setJoint(swingLeg, kickAngle, 0, kickingFoot * 4);
        setJoint(plantShin, 8 + windUp * 10, 0, 0);
        setJoint(swingShin, kickKnee, 0, 0);
        const swingFoot = kickingFoot > 0 ? rig.rightFoot : rig.leftFoot;
        const plantFoot = kickingFoot > 0 ? rig.leftFoot : rig.rightFoot;
        setJoint(swingFoot, -10 - followThrough * 28 + windUp * 12, 0, 0);
        setJoint(plantFoot, 5, 0, 0);
        setJoint(rig.leftArm, -28 - windUp * 12, 0, -24);
        setJoint(rig.rightArm, -28 - windUp * 12, 0, 24);
        setJoint(rig.leftForearm, -22 - windUp * 10, 0, 0);
        setJoint(rig.rightForearm, -22 - windUp * 10, 0, 0);
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.03 + windUp * 0.02, 0);
        rig.torso.setLocalEulerAngles(4 + windUp * 6 - followThrough * 5, kickingFoot * -10 * windUp, kickingFoot * (8 + windUp * 6));
        setJoint(rig.head, -2 - windUp * 4, kickingFoot * 8 * windUp, -kickingFoot * (4 + windUp * 3));
        return;
    }

    if (action === 'tackle') {
        const lunge = Math.sin(phase) * 3;
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.21, 0);
        rig.torso.setLocalEulerAngles(14, lunge, 17);
        setJoint(rig.leftLeg, -52 + lunge, 0, 4);
        setJoint(rig.rightLeg, 18, 0, -6);
        setJoint(rig.leftShin, 18 + lunge, 0, 0);
        setJoint(rig.rightShin, 48, 0, 0);
        setJoint(rig.leftFoot, 10, 0, 0);
        setJoint(rig.rightFoot, 18, 0, 0);
        setJoint(rig.leftArm, -42, 0, -34);
        setJoint(rig.rightArm, -42, 0, 34);
        setJoint(rig.leftForearm, -48, 0, 0);
        setJoint(rig.rightForearm, -48, 0, 0);
        setJoint(rig.head, -10, -lunge, -12);
        return;
    }

    if (action === 'stumble') {
        const wobble = Math.sin(phase);
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.10, 0);
        rig.torso.setLocalEulerAngles(16, wobble * 6, wobble * 16);
        setJoint(rig.leftLeg, wobble * 24 + 6, -3, -6);
        setJoint(rig.rightLeg, -wobble * 24 + 4, 3, 6);
        setJoint(rig.leftShin, 34 + Math.max(0, wobble) * 12, 0, 0);
        setJoint(rig.rightShin, 28 + Math.max(0, -wobble) * 12, 0, 0);
        setJoint(rig.leftFoot, -8, 0, 0);
        setJoint(rig.rightFoot, -8, 0, 0);
        setJoint(rig.leftArm, -35, 0, -40);
        setJoint(rig.rightArm, -35, 0, 40);
        setJoint(rig.leftForearm, -52, 0, 0);
        setJoint(rig.rightForearm, -52, 0, 0);
        setJoint(rig.head, -8, -wobble * 8, -wobble * 10);
        return;
    }

    if (action === 'shield') {
        const brace = Math.sin(phase);
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y - 0.06, 0);
        rig.torso.setLocalEulerAngles(11, brace * 2, brace * 2.5);
        setJoint(rig.leftLeg, 14, -6, 2);
        setJoint(rig.rightLeg, 12, 6, -2);
        setJoint(rig.leftShin, 14, 0, 0);
        setJoint(rig.rightShin, 12, 0, 0);
        setJoint(rig.leftFoot, -6, 0, 0);
        setJoint(rig.rightFoot, -6, 0, 0);
        setJoint(rig.leftArm, -42, 0, -34);
        setJoint(rig.rightArm, -42, 0, 34);
        setJoint(rig.leftForearm, -62, 0, 0);
        setJoint(rig.rightForearm, -62, 0, 0);
        setJoint(rig.head, -7, brace * 3, 0);
        return;
    }

    if (action === 'dribble') {
        // Compact, alternating touches keep the boots active around the ball while
        // the torso leans into direction changes instead of using a generic sprint.
        const leftTap = Math.max(0, Math.sin(phase * 2.0 + 0.55));
        const rightTap = Math.max(0, Math.sin(phase * 2.0 + Math.PI + 0.55));
        poseLocomotion(rig, phase, Math.max(amount, 0.55), gait, 0);
        const swingDeg = gait.swingRadians * DEG;
        setJoint(rig.leftLeg, swingDeg * 0.82 - leftTap * 10 * amount, -5 - turn * 14, 1.6);
        setJoint(rig.rightLeg, -swingDeg * 0.82 - rightTap * 10 * amount, 5 - turn * 14, -1.6);
        setJoint(rig.leftShin, (gait.leftKneeRadians * DEG) * 0.85 + leftTap * 16 * amount, 0, 0);
        setJoint(rig.rightShin, (gait.rightKneeRadians * DEG) * 0.85 + rightTap * 16 * amount, 0, 0);
        setJoint(rig.leftFoot, -leftTap * 14 * amount, 0, 0);
        setJoint(rig.rightFoot, -rightTap * 14 * amount, 0, 0);
        setJoint(rig.leftArm, -swingDeg * 0.42 - 10, 0, -14 - turn * 22);
        setJoint(rig.rightArm, swingDeg * 0.42 - 10, 0, 14 - turn * 22);
        setJoint(rig.leftForearm, -42, 0, 0);
        setJoint(rig.rightForearm, -42, 0, 0);
        rig.torso.setLocalEulerAngles(
            gait.torsoLeanRadians * DEG * 0.72 + 4,
            -Math.sin(phase) * 4.5 * amount,
            -turn * DEG * 1.15,
        );
        setJoint(rig.head, -gait.torsoLeanRadians * DEG * 0.55 - 3, Math.sin(phase * 0.42) * 3, turn * DEG * 0.5);
        return;
    }

    if (action === 'skill') {
        const spin = Math.sin(phase);
        rig.torso.setLocalPosition(0, PLAYER_PELVIS_Y + Math.abs(spin) * 0.015, 0);
        rig.torso.setLocalEulerAngles(3, Math.sin(phase * 0.5) * 16, spin * 8);
        setJoint(rig.leftLeg, Math.sin(phase * 1.7) * 38, -4, 2);
        setJoint(rig.rightLeg, -Math.sin(phase * 1.7) * 38, 4, -2);
        setJoint(rig.leftShin, 14 + Math.max(0, Math.sin(phase)) * 24, 0, 0);
        setJoint(rig.rightShin, 14 + Math.max(0, -Math.sin(phase)) * 24, 0, 0);
        setJoint(rig.leftFoot, -Math.sin(phase * 1.7) * 12, 0, 0);
        setJoint(rig.rightFoot, Math.sin(phase * 1.7) * 12, 0, 0);
        setJoint(rig.leftArm, -32, 0, -30);
        setJoint(rig.rightArm, 26, 0, 30);
        setJoint(rig.leftForearm, -38, 0, 0);
        setJoint(rig.rightForearm, -30, 0, 0);
        setJoint(rig.head, -2, Math.sin(phase * 0.5) * -10, spin * -5);
        return;
    }

    poseLocomotion(rig, phase, amount, gait, turn);
}

function createWalkoutTunnel(root, mats) {
    const tunnel = new pc.Entity('FIFA-style player walkout tunnel');
    root.addChild(tunnel);
    const portalZ = HALF_WIDTH + 0.5;
    const centerZ = portalZ + 32;

    box(tunnel, 'Walkout tunnel structural floor', [0, -0.05, centerZ], [24, 0.35, 65], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel rubber floor finish', [0, 0.145, centerZ], [22.8, 0.055, 64], mats.walkoutFloor);
    box(tunnel, 'Walkout tunnel left wall', [-11.8, 4.1, centerZ], [0.8, 8.2, 66], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel right wall', [11.8, 4.1, centerZ], [0.8, 8.2, 66], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel ceiling', [0, 8.2, centerZ], [24.4, 0.8, 66], mats.walkoutCeiling);
    box(tunnel, 'Walkout tunnel dark rear wall', [0, 4.1, centerZ + 32.5], [24, 8.2, 0.8], mats.walkoutWall);
    box(tunnel, 'Walkout tunnel left wall highlight', [-11.32, 4.1, centerZ], [0.10, 7.9, 64], mats.walkoutWallHighlight);
    box(tunnel, 'Walkout tunnel right wall highlight', [11.32, 4.1, centerZ], [0.10, 7.9, 64], mats.walkoutWallHighlight);
    box(tunnel, 'Walkout tunnel central floor divider', [0, 0.19, centerZ], [0.12, 0.035, 63], mats.walkoutFloorAccent);

    for (const side of [-1, 1]) {
        box(tunnel, 'Walkout tunnel continuous LED ' + side, [side * 11.28, 6.55, centerZ], [0.13, 0.12, 63], mats.walkoutLight);
        box(tunnel, 'Walkout tunnel lower accent ' + side, [side * 11.30, 1.0, centerZ], [0.10, 0.08, 63], mats.walkoutAccent);
        for (let index = 0; index < 8; index += 1) {
            const z = portalZ + 4 + index * 8;
            box(tunnel, 'Walkout tunnel wall panel ' + side + '-' + index, [side * 11.34, 4.1, z], [0.10, 4.8, 5.7], mats.walkoutDisplay);
            box(tunnel, 'Walkout tunnel screen header ' + side + '-' + index, [side * 11.25, 6.45, z], [0.08, 0.10, 5.2], mats.walkoutLight);
            box(tunnel, 'Walkout tunnel screen lower trim ' + side + '-' + index, [side * 11.25, 1.75, z], [0.08, 0.10, 5.2], mats.walkoutWallHighlight);
        }
        // Ribbed wall bays, matching upper service runs and a continuous handrail.
        for (let rib = 0; rib < 7; rib += 1) {
            const z = portalZ + 5 + rib * 8.4;
            box(tunnel, 'Walkout wall structural rib ' + side + '-' + rib,
                [side * 11.62, 4.1, z], [0.45, 8.25, 0.44], mats.walkoutWallHighlight);
        }
        box(tunnel, 'Walkout player handrail ' + side, [side * 10.45, 1.05, centerZ], [0.12, 0.12, 63], mats.walkoutWallHighlight);
        box(tunnel, 'Walkout lower wall light ' + side, [side * 11.24, 0.75, centerZ], [0.08, 0.10, 62], mats.walkoutAccent);
    }

    // Overhead ribs and ceiling light wells create a tunnel with real depth.
    for (let rib = 0; rib < 8; rib += 1) {
        const z = portalZ + 3 + rib * 8;
        box(tunnel, 'Walkout overhead cross rib ' + rib, [0, 8.0, z], [23.6, 0.32, 0.52], mats.walkoutWallHighlight);
        box(tunnel, 'Walkout overhead inset panel ' + rib, [0, 7.72, z + 3.2], [17.8, 0.08, 5.6], mats.walkoutDisplay);
    }
    box(tunnel, 'Walkout entrance header fascia', [0, 8.55, portalZ + 2.0], [24.2, 0.32, 1.0], mats.walkoutWallHighlight);
    box(tunnel, 'Walkout entrance sign', [0, 7.25, portalZ + 3.0], [10.5, 0.78, 0.12], mats.walkoutSignage);
    box(tunnel, 'Walkout tunnel screen divider home', [-3.7, 0.20, centerZ], [0.10, 0.08, 62], mats.walkoutAccent);
    box(tunnel, 'Walkout tunnel screen divider away', [3.7, 0.20, centerZ], [0.10, 0.08, 62], mats.walkoutAccent);

    box(tunnel, 'Walkout portal left upright', [-11.3, 4.1, portalZ], [0.75, 8.4, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout portal right upright', [11.3, 4.1, portalZ], [0.75, 8.4, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout portal top beam', [0, 8.0, portalZ], [23.3, 0.8, 0.8], mats.walkoutAccent);
    box(tunnel, 'Walkout exit light bar', [0, 7.45, portalZ - 0.6], [19.5, 0.13, 0.16], mats.walkoutLight);
    box(tunnel, 'Walkout portal inner black surround', [0, 4.1, portalZ - 0.48], [20.8, 7.4, 0.12], mats.walkoutScreen);
    box(tunnel, 'Walkout team tunnel title panel', [0, 6.75, portalZ + 0.72], [12.5, 0.62, 0.12], mats.walkoutSignage);
    box(tunnel, 'Walkout home lane', [-3.7, 0.14, centerZ], [4.9, 0.06, 63], mats.adBlue);
    box(tunnel, 'Walkout away lane', [3.7, 0.145, centerZ], [4.9, 0.06, 63], mats.adDark);

    for (let index = 0; index < 12; index += 1) {
        const z = portalZ + 2.5 + index * 5.1;
        box(tunnel, 'Walkout floor marker left ' + index, [-7.7, 0.17, z], [0.85, 0.04, 0.10], mats.walkoutLight);
        box(tunnel, 'Walkout floor marker right ' + index, [7.7, 0.17, z], [0.85, 0.04, 0.10], mats.walkoutLight);
    }

    for (const z of [portalZ + 10, portalZ + 25, portalZ + 40, portalZ + 55]) {
        const light = new pc.Entity('Walkout ceiling light ' + z);
        light.setPosition(0, 7.25, z);
        light.addComponent('light', {
            type: 'point',
            color: new pc.Color(0.53, 0.76, 1),
            intensity: 1.1,
            range: 22,
            castShadows: false,
        });
        tunnel.addChild(light);
    }
    for (const side of [-1, 1]) {
        const portalLight = new pc.Entity('Walkout portal edge light ' + side);
        portalLight.setPosition(side * 9.7, 6.8, portalZ + 1.2);
        portalLight.addComponent('light', {
            type: 'point',
            color: new pc.Color(0.38, 0.72, 0.98),
            intensity: 0.62,
            range: 16,
            castShadows: false,
        });
        tunnel.addChild(portalLight);
    }

    tunnel.enabled = false;
    return tunnel;
}

function createAimMarker(root, mats) {
    const marker = new pc.Entity('Mouse pitch target indicator');
    root.addChild(marker);
    sphere(marker, 'Aim target glow', [0, 0.035, 0], [1.05, 0.045, 1.05], mats.aimMarker);
    box(marker, 'Aim target horizontal', [0, 0.09, 0], [1.35, 0.045, 0.085], mats.aimMarker);
    box(marker, 'Aim target vertical', [0, 0.09, 0], [0.085, 0.045, 1.35], mats.aimMarker);
    marker.enabled = false;
    return marker;
}

function createPlayers(root, mats, device) {
    const homeFormation = [
        [-56, 0],
        [-40, -23], [-40, -8], [-40, 8], [-40, 23],
        [-21, -26], [-21, -9], [-21, 9], [-21, 26],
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
        mats,
        device
    ));

    const away = awayFormation.map((position, index) => createPlayerUnit(
        root,
        `Away player ${index + 1}`,
        position,
        index === 0 ? mats.awayKeeper : mats.awayKit,
        index === 0 ? mats.awayKeeperShorts : mats.awayShorts,
        mats,
        device
    ));

    const controlled = createPlayerUnit(
        root,
        'Controlled footballer',
        [-4, 10],
        mats.controlledKit,
        mats.controlledShorts,
        mats,
        device
    );

    // The controlled unit occupies the home side's second striker position.
    // The 10 non-controlled home units + 11 away units + this unit = 22 players.
    return { home, away, controlled, players: [...home, ...away, controlled] };
}

export function buildStadium(app) {
    const root = new pc.Entity('FC Stadium');
    app.root.addChild(root);
    const proceduralArchitecture = new pc.Entity('Procedural stadium architecture');
    root.addChild(proceduralArchitecture);
    const proceduralPitchAndGoals = new pc.Entity('Procedural pitch and goals');
    root.addChild(proceduralPitchAndGoals);

    const mats = {
        grass: material('Pitch grass - light', '#2f8a49'),
        grassAlt: material('Pitch grass - dark', '#247a3e'),
        grassDark: material('Pitch base', '#1e6033'),
        marking: material('Pitch markings', '#f4f6ed'),
        goal: material('Goal frame', '#f5f5ed'),
        net: material('Goal net', '#d8e2dd'),
        concourse: material('Concrete concourse', '#7f8c8d'),
        concourseTrim: material('Brushed concourse trim', '#aab7c2', { metalness: 0.48, shininess: 58 }),
        glass: material('Smoked stadium glass', '#405d6b', { metalness: 0.62, shininess: 96, opacity: 0.34 }),
        seatBlue: material('Cobalt moulded seats', '#154360', { shininess: 38 }),
        seatRed: material('Crimson moulded seats', '#b0171f', { shininess: 38 }),
        seatDark: material('Charcoal moulded seats', '#26323d', { shininess: 32 }),
        seatWhite: material('White mosaic seats', '#ecf0f1', { shininess: 36 }),
        seatVip: material('VIP leather seats', '#512e5f', { shininess: 68 }),
        safetyYellow: material('Safety yellow stair nosings', '#f1c40f', { shininess: 30 }),
        track: material('Royal blue synthetic run-off', '#1a4b8c', { shininess: 36 }),
        drainage: material('Recessed drainage concrete', '#2c3539', { shininess: 18 }),
        drainageGrate: material('Cast-iron grate', '#1e2226', { metalness: 0.85, shininess: 52 }),
        goalCollar: material('Black anodized fittings', '#111315', { metalness: 0.72, shininess: 46 }),
        flagPole: material('White fibreglass flag poles', '#f5f5f0', { shininess: 58 }),
        flagOrange: material('Safety orange flag material', '#ff5500', { shininess: 48 }),
        flagYellow: material('Canary yellow flag material', '#ffd500', { shininess: 46 }),
        micFoam: material('Broadcast microphone foam', '#69747c', { shininess: 5 }),
        adCabinet: material('LED aluminium cabinets', '#1f2328', { metalness: 0.72, shininess: 58 }),
        barrierWall: material('Navy crowd separation concrete', '#0e1a2b', { shininess: 16 }),
        barrierGlass: material('Tempered crowd separator glass', '#9bb6c8', { metalness: 0.26, shininess: 100, opacity: 0.24 }),
        dugoutGlass: material('Smoked polycarbonate dugout panels', '#1c2833', { metalness: 0.24, shininess: 96, opacity: 0.45 }),
        dugoutRed: material('Home bucket seat leather', '#b0171f', { shininess: 64 }),
        dugoutBlue: material('Away bucket seat leather', '#154360', { shininess: 64 }),
        bottle: material('Translucent sports bottle', '#9ad8e7', { opacity: 0.62, shininess: 75 }),
        scoreRed: material('Substitution board red LEDs', '#ff1e00', { emissive: '#ff1e00' }),
        scoreGreen: material('Substitution board green LEDs', '#00ff66', { emissive: '#00ff66' }),
        rainFilm: material('Subtle wet pitch water film', '#9bb3b7', { metalness: 0.10, shininess: 100, opacity: 0.065 }),
        puddle: material('Shallow standing rain water', '#91b2b9', { metalness: 0.18, shininess: 100, opacity: 0.20 }),
        wetRoof: material('Rain-slick roof cladding', '#354653', { metalness: 0.6, shininess: 100 }),
        snow: material('Fresh packed snow', '#e7f0f6', { shininess: 8 }),
        snowFilm: material('Snow blanket on pitch', '#e5edf0', { shininess: 8, opacity: 0.47 }),
        seatHighlight: material('Seat row edge trim', '#5e7787', { metalness: 0.18, shininess: 44 }),
        roof: material('Roof structure', '#202a35', { metalness: 0.35, shininess: 75 }),
        roofUnderside: material('Roof acoustic underside', '#34414c', { metalness: 0.08, shininess: 30 }),
        roofEdge: material('Roof edge', '#778492', { metalness: 0.5, shininess: 90 }),
        structure: material('Steel structure', '#596675', { metalness: 0.45, shininess: 80 }),
        structureDark: material('Structural steel shadow', '#1c2934', { metalness: 0.55, shininess: 76 }),
        structureHighlight: material('Structural steel highlights', '#8a9aa8', { metalness: 0.58, shininess: 98 }),
        scoreboard: material('Scoreboard casing', '#101821'),
        scoreGlow: material('Scoreboard screen', '#0e2533', { emissive: '#12394b' }),
        walkoutCeiling: material('Walkout tunnel ceiling panels', '#253541', { metalness: 0.22, shininess: 52 }),
        walkoutWallHighlight: material('Walkout tunnel brushed metal trims', '#667987', { metalness: 0.48, shininess: 90 }),
        walkoutScreen: material('Walkout tunnel video display', '#071522', { emissive: '#0c2a3d' }),
        walkoutFloorAccent: material('Walkout tunnel floor accents', '#7a9aa8', { metalness: 0.2, shininess: 74 }),
        walkoutSignage: material('Walkout tunnel signage glow', '#d8f4ff', { emissive: '#6db8dc' }),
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
        eye: material('Player pupils', '#111820'),
        eyeWhite: material('Player eye whites', '#f8fafc'),
        iris: material('Player irises', '#4b3022'),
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
        playerShadow: material('Footballer contact shadow', '#07130e', { opacity: 0.22 }),
        ground: material('Stadium surroundings', '#17252a'),
        selectedMarker: material('Selected player marker', '#facc15', { emissive: '#b7791f', opacity: 0.34 }),
        possessionMarker: material('Ball possession marker', '#22c55e', { emissive: '#16a34a', opacity: 0.38 }),
        nextMarker: material('Next player marker', '#38bdf8', { emissive: '#0284c7', opacity: 0.32 }),
        aimMarker: material('Mouse aim marker', '#67e8f9', { emissive: '#0891b2', opacity: 0.30 })
    };

    box(proceduralArchitecture, 'Stadium exterior ground', [0, -0.92, 0], [320, 0.5, 280], mats.ground);
    createPitch(proceduralPitchAndGoals, mats, app.graphicsDevice);
    createGoal(proceduralPitchAndGoals, mats, -1, app.graphicsDevice);
    createGoal(proceduralPitchAndGoals, mats, 1, app.graphicsDevice);
    createAdvertising(proceduralArchitecture, mats, app.graphicsDevice);
    createStands(proceduralArchitecture, mats, app.graphicsDevice);
    createFloodlights(proceduralArchitecture, mats, app.graphicsDevice);
    const cornerFlags = createCornerFlags(root, mats);
    createBroadcastProps(root, mats);
    createDugouts(root, mats, app.graphicsDevice);
    createCrowdBarrier(root, mats, app.graphicsDevice);
    const weatherLayers = createWeatherLayers(root, mats, app);

    let importedArena = null;
    let arenaAsset = null;
    let activeVenue = 'classic';
    const setVenue = (venueId = 'classic') => {
        const wantsArena = venueId === 'allianz_arena';
        activeVenue = wantsArena ? 'allianz_arena' : 'classic';
        if (!wantsArena) {
            proceduralArchitecture.enabled = true;
            proceduralPitchAndGoals.enabled = true;
            if (importedArena) importedArena.enabled = false;
            return;
        }
        if (importedArena) {
            proceduralArchitecture.enabled = false;
            proceduralPitchAndGoals.enabled = false;
            importedArena.enabled = true;
            return;
        }
        if (arenaAsset) return;
        arenaAsset = new pc.Asset('Allianz Arena', 'container', {
            url: '/assets/public/assets/stadiums/allianz_arena%20(3).glb',
        });
        arenaAsset.on('load', () => {
            if (!arenaAsset.resource || typeof arenaAsset.resource.instantiateRenderEntity !== 'function') {
                console.warn('Allianz Arena asset loaded without a renderable container resource.');
                proceduralArchitecture.enabled = true;
                proceduralPitchAndGoals.enabled = true;
                return;
            }
            importedArena = arenaAsset.resource.instantiateRenderEntity();
            importedArena.name = 'Allianz Arena imported GLB';
            root.addChild(importedArena);
            // The GLB includes its own pitch texture/markings, goals and goal nets.
            // Fit its Football_Pitch mesh to the same 120 x 80 metre field used by
            // formations, ball physics and the procedural FC Stadium.
            importedArena.syncHierarchy();
            const renderComponents = importedArena.findComponents('render');
            const pitchComponent = renderComponents.find((component) =>
                component.entity?.name === 'Football_Pitch' ||
                (component.meshInstances || []).some((instance) =>
                    instance.node?.name === 'Football_Pitch' ||
                    instance.mesh?.name === 'Football_Pitch'
                )
            );
            const importedPitchMaterials = [];
            for (const instance of pitchComponent?.meshInstances || []) {
                if (!instance.material || typeof instance.material.clone !== 'function') continue;
                const pitchMaterial = instance.material.clone();
                pitchMaterial.diffuse = hex('#ffffff');
                instance.material = pitchMaterial;
                importedPitchMaterials.push(pitchMaterial);
            }
            if (importedPitchMaterials.length) {
                weatherLayers.setImportedPitchMaterials(importedPitchMaterials);
            } else {
                console.warn('Allianz Arena pitch material was not available for the custom weather textures.');
            }
            let pitchMinX = Infinity, pitchMinY = Infinity, pitchMinZ = Infinity;
            let pitchMaxX = -Infinity, pitchMaxY = -Infinity, pitchMaxZ = -Infinity;
            for (const instance of pitchComponent?.meshInstances || []) {
                const bounds = instance.aabb;
                if (!bounds) continue;
                const min = bounds.getMin();
                const max = bounds.getMax();
                pitchMinX = Math.min(pitchMinX, min.x);
                pitchMinY = Math.min(pitchMinY, min.y);
                pitchMinZ = Math.min(pitchMinZ, min.z);
                pitchMaxX = Math.max(pitchMaxX, max.x);
                pitchMaxY = Math.max(pitchMaxY, max.y);
                pitchMaxZ = Math.max(pitchMaxZ, max.z);
            }
            // Authored GLB bounds are 121 x 84 m. Keep these as a safe fallback
            // if a PlayCanvas version does not expose the imported node name.
            if (!Number.isFinite(pitchMinX) || !Number.isFinite(pitchMaxX) ||
                !Number.isFinite(pitchMinZ) || !Number.isFinite(pitchMaxZ)) {
                pitchMinX = -60.5; pitchMaxX = 60.5;
                pitchMinY = 0.02;
                pitchMinZ = -42; pitchMaxZ = 42;
                console.warn('Allianz Arena Football_Pitch mesh not found by name; using its authored 121 x 84 m bounds.');
            }
            // Authored GLB mesh bounds include the apron around the painted pitch
            // (approximately 121 x 84 m). The playable grass/markings and goal
            // lines themselves are regulation 105 x 68 m. Fit that playing area
            // to the same 120 x 80 m coordinate space used by the match engine;
            // fitting the outer mesh bounds places both imported goals ~4 m too
            // far inside, leaving the goalkeeper beyond the visible goal.
            // The GLB's Football_Goals_And_CornerPoles mesh is authored with
            // goal-line centres at approximately +/-54.8 m and corner poles at
            // +/-34.032 m. FC Stadium uses goal lines at +/-60 m and touchlines
            // at +/-40 m. Scale the entire imported stadium from those actual
            // playing landmarks so the GLB's own goals land on the gameplay
            // goal lines. Do not inverse-scale the goal node: its vertices are
            // authored in stadium coordinates around the origin, so doing that
            // would cancel the root scale and leave the goals behind the keepers.
            const goalComponent = renderComponents.find((component) => {
                const names = [
                    component.entity?.name || '',
                    ...(component.meshInstances || []).flatMap((instance) => [
                        instance.node?.name || '',
                        instance.mesh?.name || ''
                    ])
                ];
                return names.some((name) => /Football_Goals_And_CornerPoles/i.test(name));
            });

            let goalMinX = Infinity, goalMaxX = -Infinity;
            let goalMinZ = Infinity, goalMaxZ = -Infinity;
            for (const instance of goalComponent?.meshInstances || []) {
                const bounds = instance.aabb;
                if (!bounds) continue;
                const min = bounds.getMin();
                const max = bounds.getMax();
                goalMinX = Math.min(goalMinX, min.x);
                goalMaxX = Math.max(goalMaxX, max.x);
                goalMinZ = Math.min(goalMinZ, min.z);
                goalMaxZ = Math.max(goalMaxZ, max.z);
            }

            // These values are read from this exact GLB's geometry bounds.
            // Keep fallbacks explicit so an importer change cannot silently
            // revert to fitting the oversized 121 x 84 m outer pitch apron.
            if (!Number.isFinite(goalMinX) || !Number.isFinite(goalMaxX) ||
                !Number.isFinite(goalMinZ) || !Number.isFinite(goalMaxZ)) {
                goalMinX = -54.8; goalMaxX = 54.8;
                goalMinZ = -34.032; goalMaxZ = 34.032;
                console.warn('Allianz goal landmarks unavailable; using measured GLB goal and corner-pole bounds.');
            }

            const sourceGoalLineHalfLength = Math.max(Math.abs(goalMinX), Math.abs(goalMaxX));
            const sourceTouchlineHalfWidth = Math.max(Math.abs(goalMinZ), Math.abs(goalMaxZ));
            const scaleX = HALF_LENGTH / sourceGoalLineHalfLength;
            const scaleZ = HALF_WIDTH / sourceTouchlineHalfWidth;
            // Keep goal height and pitch elevation in the same metre scale.
            const scaleY = 1;
            importedArena.setLocalScale(scaleX, scaleY, scaleZ);
            importedArena.setLocalPosition(
                -((goalMinX + goalMaxX) / 2) * scaleX,
                0.024 - pitchMinY * scaleY,
                -((goalMinZ + goalMaxZ) / 2) * scaleZ
            );

            console.info('Allianz Arena aligned to FC Stadium goal lines', {
                sourceGoalLineX: [-sourceGoalLineHalfLength, sourceGoalLineHalfLength],
                targetGoalLineX: [-HALF_LENGTH, HALF_LENGTH],
                sourceTouchlinesZ: [-sourceTouchlineHalfWidth, sourceTouchlineHalfWidth],
                targetTouchlinesZ: [-HALF_WIDTH, HALF_WIDTH],
                scale: [scaleX, scaleY, scaleZ]
            });
            importedArena.enabled = activeVenue === 'allianz_arena';
            proceduralArchitecture.enabled = !importedArena.enabled;
            proceduralPitchAndGoals.enabled = !importedArena.enabled;
        });
        arenaAsset.on('error', (error) => {
            console.error('Unable to load Allianz Arena GLB:', error);
            proceduralArchitecture.enabled = true;
            proceduralPitchAndGoals.enabled = true;
        });
        app.assets.add(arenaAsset);
        app.assets.load(arenaAsset);
    };
    const teams = createPlayers(root, mats, app.graphicsDevice);
    const walkout = createWalkoutTunnel(root, mats);
    const aimMarker = createAimMarker(root, mats);
    let propTime = 0;
    const updateProps = (dt) => {
        propTime += dt;
        for (const flag of cornerFlags) {
            flag.entity.setEulerAngles(
                0,
                Math.sin(propTime * 1.15 + flag.phase) * 7.5,
                Math.sin(propTime * 0.9 + flag.phase) * 2.5
            );
        }
    };
    const setWeather = (weather) => weatherLayers.setWeather(weather);

    const ball = sphere(root, 'Match ball', [-2.8, 0.125, 0], [0.25, 0.25, 0.25], mats.ball);
    const ballShadow = sphere(root, 'Ball ground shadow', [-2.8, 0.028, 0], [0.52, 0.028, 0.52], mats.ballShadow);

    const sun = new pc.Entity('Directional stadium sun');
    sun.addComponent('light', {
        type: 'directional',
        color: new pc.Color(1.0, 0.92, 0.78),
        intensity: 1.55,
        // The pitch already has soft contact-shadow meshes. A full 1024px
        // directional shadow map is a disproportionate cost on integrated GPUs.
        castShadows: false,
        shadowResolution: 512,
        shadowBias: 0.08
    });
    sun.setEulerAngles(48, 32, 0);
    app.root.addChild(sun);

    app.scene.ambientLight = new pc.Color(0.38, 0.43, 0.48);

    return {
        root, ball, ballShadow, sun,
        player: teams.controlled, homePlayers: teams.home, opponents: teams.away, players: teams.players,
        walkout, aimMarker, materials: mats, setVenue, setWeather, updateProps
    };
}
