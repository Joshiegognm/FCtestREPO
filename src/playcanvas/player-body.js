import * as pc from 'playcanvas';

// Anatomical procedural footballer body.
// Every body part is a smooth lofted surface (elliptical cross-sections along a
// bone) instead of stacked capsules and spheres. Geometry is generated once and
// shared by all players, and every player uses ~35 meshes instead of ~110.

export const PLAYER_PELVIS_Y = 1.33;
export const PLAYER_HIP_OFFSET_X = 0.108;
export const PLAYER_SHOULDER_X = 0.262;
export const PLAYER_SHOULDER_Y = 0.685;
export const PLAYER_ELBOW_Y = -0.43;
export const PLAYER_KNEE_Y = -0.60;
export const PLAYER_ANKLE_Y = -0.575;

const TAU = Math.PI * 2;
const meshCache = new Map();

const signedPow = (value, exponent) => Math.sign(value) * Math.pow(Math.abs(value), exponent);

// Ring helper: [t, rx, rz, cz, cx, exp]
const ring = (t, rx, rz, cz = 0, cx = 0, exp = 2) => ({ t, rx, rz, cz, cx, exp });

function loftGeometry(spec) {
    const {
        rings, segments = 12, thetaStart = 0, thetaEnd = TAU, axis = 'y', sculpt = null, translate = null,
    } = spec;
    const ordered = [...rings].sort((a, b) => a.t - b.t);
    const closed = Math.abs(thetaEnd - thetaStart - TAU) < 1e-4;
    const cols = closed ? segments : segments + 1;
    const rows = ordered.length;
    const positions = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices = [];
    const minT = ordered[0].t;
    const maxT = ordered[rows - 1].t;
    const span = maxT - minT || 1;

    for (let j = 0; j < rows; j += 1) {
        const r = ordered[j];
        const exp = r.exp || 2;
        for (let i = 0; i < cols; i += 1) {
            const theta = thetaStart + (thetaEnd - thetaStart) * (i / segments);
            const sx = signedPow(Math.cos(theta), exp);
            const sy = signedPow(Math.sin(theta), exp);
            let x;
            let y;
            let z;
            if (axis === 'z') {
                x = r.cx + r.rx * sx;
                y = r.cz + r.rz * sy;
                z = r.t;
            } else {
                x = r.cx + r.rx * sx;
                y = r.t;
                z = r.cz + r.rz * sy;
            }
            if (sculpt) {
                const p = sculpt(x, y, z, theta, r);
                x = p[0]; y = p[1]; z = p[2];
            }
            if (translate) {
                x += translate[0]; y += translate[1]; z += translate[2];
            }
            const vi = j * cols + i;
            positions[vi * 3] = x;
            positions[vi * 3 + 1] = y;
            positions[vi * 3 + 2] = z;
            uvs[vi * 2] = i / segments;
            uvs[vi * 2 + 1] = (r.t - minT) / span;
        }
    }

    for (let j = 0; j < rows - 1; j += 1) {
        for (let i = 0; i < segments; i += 1) {
            const i2 = closed ? (i + 1) % cols : i + 1;
            const a = j * cols + i;
            const b = j * cols + i2;
            const c = (j + 1) * cols + i2;
            const d = (j + 1) * cols + i;
            if (axis === 'z') indices.push(a, b, c, a, c, d);
            else indices.push(a, d, c, a, c, b);
        }
    }

    const normals = new Float32Array(positions.length);
    for (let i = 0; i < indices.length; i += 3) {
        const ia = indices[i] * 3;
        const ib = indices[i + 1] * 3;
        const ic = indices[i + 2] * 3;
        const abx = positions[ib] - positions[ia];
        const aby = positions[ib + 1] - positions[ia + 1];
        const abz = positions[ib + 2] - positions[ia + 2];
        const acx = positions[ic] - positions[ia];
        const acy = positions[ic + 1] - positions[ia + 1];
        const acz = positions[ic + 2] - positions[ia + 2];
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        normals[ia] += nx; normals[ia + 1] += ny; normals[ia + 2] += nz;
        normals[ib] += nx; normals[ib + 1] += ny; normals[ib + 2] += nz;
        normals[ic] += nx; normals[ic + 1] += ny; normals[ic + 2] += nz;
    }
    for (let i = 0; i < normals.length; i += 3) {
        const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
        normals[i] /= len; normals[i + 1] /= len; normals[i + 2] /= len;
    }
    return { positions, normals, uvs, indices: new Uint32Array(indices) };
}

function mergedGeometry(specs) {
    const parts = specs.map(loftGeometry);
    const totalPos = parts.reduce((sum, part) => sum + part.positions.length, 0);
    const positions = new Float32Array(totalPos);
    const normals = new Float32Array(totalPos);
    const uvs = new Float32Array(parts.reduce((sum, part) => sum + part.uvs.length, 0));
    const indexCount = parts.reduce((sum, part) => sum + part.indices.length, 0);
    const indices = new Uint32Array(indexCount);
    let vOffset = 0;
    let uvOffset = 0;
    let iOffset = 0;
    for (const part of parts) {
        positions.set(part.positions, vOffset);
        normals.set(part.normals, vOffset);
        uvs.set(part.uvs, uvOffset);
        for (let i = 0; i < part.indices.length; i += 1) {
            indices[iOffset + i] = part.indices[i] + vOffset / 3;
        }
        vOffset += part.positions.length;
        uvOffset += part.uvs.length;
        iOffset += part.indices.length;
    }
    return { positions, normals, uvs, indices };
}

function getSharedMesh(device, key, specs) {
    let mesh = meshCache.get(key);
    if (mesh) return mesh;
    const geometry = mergedGeometry(specs);
    mesh = new pc.Mesh(device);
    mesh.setPositions(geometry.positions);
    mesh.setNormals(geometry.normals);
    mesh.setUvs(0, geometry.uvs);
    mesh.setIndices(geometry.indices);
    mesh.update();
    meshCache.set(key, mesh);
    return mesh;
}

// ---------------------------------------------------------------- body shapes

const TORSO_RINGS = [
    // The hem (0.118-0.205) stays inside the shorts so the shirt never pokes through.
    ring(0.118, 0.055, 0.048, 0.004, 0, 2.25),
    ring(0.135, 0.190, 0.128, 0.003, 0, 2.2),
    ring(0.185, 0.186, 0.124, 0.004, 0, 2.2),
    ring(0.260, 0.184, 0.126, 0.006, 0, 2.2),
    ring(0.330, 0.188, 0.132, 0.006, 0, 2.25),
    ring(0.420, 0.208, 0.146, 0.008, 0, 2.25),
    ring(0.540, 0.236, 0.160, 0.012, 0, 2.3),
    ring(0.630, 0.252, 0.164, 0.010, 0, 2.3),
    // Shoulder yoke: the torso keeps its width out to the acromion, then
    // slopes smoothly into the neck so the sleeve dome blends into it.
    ring(0.690, 0.252, 0.148, 0.004, 0, 2.3),
    ring(0.716, 0.270, 0.134, 0.000, 0, 2.3),
    ring(0.734, 0.262, 0.124, -0.001, 0, 2.3),
    ring(0.748, 0.215, 0.110, -0.002, 0, 2.2),
    ring(0.760, 0.150, 0.098, 0.000, 0, 2.1),
    ring(0.772, 0.106, 0.088, 0.002, 0, 2.1),
    ring(0.790, 0.070, 0.070, 0.004, 0, 2),
    ring(0.802, 0.020, 0.022, 0.004, 0, 2),
];

function torsoRadiiAt(y) {
    const rings = TORSO_RINGS;
    if (y <= rings[0].t) return { rx: rings[0].rx, rz: rings[0].rz, cz: rings[0].cz };
    for (let i = 0; i < rings.length - 1; i += 1) {
        const a = rings[i];
        const b = rings[i + 1];
        if (y <= b.t) {
            const k = (y - a.t) / (b.t - a.t || 1);
            // Smoothstep interpolation keeps the band surfaces flush with the torso.
            const s = k * k * (3 - 2 * k);
            return {
                rx: a.rx + (b.rx - a.rx) * s,
                rz: a.rz + (b.rz - a.rz) * s,
                cz: a.cz + (b.cz - a.cz) * s,
            };
        }
    }
    const last = rings[rings.length - 1];
    return { rx: last.rx, rz: last.rz, cz: last.cz };
}

// A shell band that hugs the torso between two heights, optionally across an arc.
function torsoBand(y0, y1, scale, steps = 3, thetaStart = 0, thetaEnd = TAU) {
    const rings = [];
    const closed = Math.abs(thetaEnd - thetaStart - TAU) < 1e-4;
    if (closed) {
        const a = torsoRadiiAt(y0);
        const b = torsoRadiiAt(y1);
        rings.push(ring(y0, a.rx * (scale - 0.012), a.rz * (scale - 0.012), a.cz, 0, 2.25));
        rings.push(ring(y0 + 0.002, a.rx * scale, a.rz * scale, a.cz, 0, 2.25));
        rings.push(ring(y1 - 0.002, b.rx * scale, b.rz * scale, b.cz, 0, 2.25));
        rings.push(ring(y1, b.rx * (scale - 0.012), b.rz * (scale - 0.012), b.cz, 0, 2.25));
    } else {
        for (let i = 0; i <= steps; i += 1) {
            const y = y0 + (y1 - y0) * (i / steps);
            const r = torsoRadiiAt(y);
            rings.push(ring(y, r.rx * scale, r.rz * scale, r.cz, 0, 2.25));
        }
    }
    return { rings, thetaStart, thetaEnd, segments: closed ? 18 : 4 };
}

const HEAD_RINGS = [
    ring(0.000, 0.040, 0.045, 0.030, 0, 2.2),
    ring(0.028, 0.070, 0.075, 0.032, 0, 2.2),
    ring(0.065, 0.094, 0.102, 0.022, 0, 2.2),
    ring(0.105, 0.106, 0.118, 0.012, 0, 2.2),
    ring(0.150, 0.113, 0.130, 0.006, 0, 2.2),
    ring(0.195, 0.115, 0.138, 0.000, 0, 2.25),
    ring(0.250, 0.110, 0.132, -0.006, 0, 2.25),
    ring(0.295, 0.092, 0.110, -0.010, 0, 2.2),
    ring(0.325, 0.055, 0.065, -0.010, 0, 2),
    ring(0.335, 0.018, 0.020, -0.010, 0, 2),
];

const headSculpt = (x, y, z) => {
    if (z <= 0) return [x, y, z];
    const front = Math.min(1, z / 0.10);
    // Nose ridge and tip.
    const nose = Math.exp(-Math.pow((y - 0.168) / 0.040, 2)) * Math.exp(-Math.pow(x / 0.026, 2));
    const tip = Math.exp(-Math.pow((y - 0.148) / 0.020, 2)) * Math.exp(-Math.pow(x / 0.032, 2));
    // Brow ridge and cheek volume.
    const brow = Math.exp(-Math.pow((y - 0.208) / 0.020, 2)) * Math.exp(-Math.pow(x / 0.085, 2));
    const cheek = Math.exp(-Math.pow((y - 0.135) / 0.030, 2)) * Math.max(0, 1 - Math.pow((Math.abs(x) - 0.062) / 0.045, 2));
    const push = (0.036 * nose + 0.018 * tip + 0.007 * brow + 0.006 * cheek) * front;
    return [x, y, z + push];
};

const BODY = {
    torso: {
        key: 'torso',
        specs: [{ rings: TORSO_RINGS, segments: 18 }],
    },
    shorts: {
        key: 'shorts',
        specs: [{
            rings: [
                ring(-0.205, 0.060, 0.070, 0.0, 0, 2.2),
                ring(-0.170, 0.135, 0.118, 0.004, 0, 2.2),
                ring(-0.100, 0.226, 0.150, 0.006, 0, 2.2),
                ring(0.000, 0.246, 0.160, -0.004, 0, 2.25),
                ring(0.100, 0.230, 0.148, 0.0, 0, 2.25),
                ring(0.185, 0.206, 0.138, 0.002, 0, 2.25),
                ring(0.205, 0.110, 0.086, 0.002, 0, 2.2),
            ],
            segments: 16,
        }],
    },
    collar: {
        key: 'collar',
        specs: [{
            rings: [
                ring(0.768, 0.040, 0.040, 0.004),
                ring(0.778, 0.084, 0.080, 0.004),
                ring(0.798, 0.084, 0.080, 0.004),
                ring(0.806, 0.040, 0.040, 0.004),
            ],
            segments: 14,
        }],
    },
    neck: {
        key: 'neck',
        specs: [{
            rings: [
                ring(0.740, 0.056, 0.056, 0.006),
                ring(0.775, 0.070, 0.070, 0.006),
                ring(0.830, 0.064, 0.066, 0.008),
                ring(0.885, 0.066, 0.070, 0.006),
                ring(0.902, 0.028, 0.030, 0.006),
            ],
            segments: 12,
        }],
    },
    head: {
        key: 'head',
        specs: [{ rings: HEAD_RINGS, segments: 18, sculpt: headSculpt }],
    },
    eyes: {
        key: 'eyes',
        specs: [-1, 1].map((side) => ({
            rings: [
                ring(-0.012, 0.004, 0.003),
                ring(-0.006, 0.011, 0.007),
                ring(0.0, 0.013, 0.009),
                ring(0.006, 0.011, 0.007),
                ring(0.012, 0.004, 0.003),
            ],
            segments: 8,
            translate: [side * 0.042, 0.196, 0.131],
        })),
    },
    hair: {
        key: 'hair-short',
        specs: [{
            rings: [
                ring(0.150, 0.060, 0.048, -0.090, 0, 2.2),
                ring(0.190, 0.098, 0.074, -0.072, 0, 2.2),
                ring(0.245, 0.118, 0.110, -0.045, 0, 2.2),
                ring(0.285, 0.121, 0.136, -0.012, 0, 2.2),
                ring(0.320, 0.104, 0.122, -0.006, 0, 2.1),
                ring(0.345, 0.070, 0.080, -0.010, 0, 2),
                ring(0.360, 0.022, 0.026, -0.012, 0, 2),
            ],
            segments: 16,
        }],
    },
    hairFringe: {
        key: 'hair-fringe',
        specs: [{
            rings: [
                ring(0.252, 0.030, 0.026, 0.092, 0, 2),
                ring(0.272, 0.095, 0.050, 0.076, 0, 2.2),
                ring(0.302, 0.102, 0.068, 0.052, 0, 2.2),
                ring(0.328, 0.072, 0.056, 0.024, 0, 2),
                ring(0.338, 0.022, 0.020, 0.020, 0, 2),
            ],
            segments: 12,
        }],
    },
    hairVolume: {
        key: 'hair-volume',
        specs: [{
            rings: [
                ring(0.165, 0.040, 0.040, -0.030, 0, 2),
                ring(0.190, 0.118, 0.108, -0.020, 0, 2.1),
                ring(0.245, 0.152, 0.150, -0.014, 0, 2.1),
                ring(0.300, 0.146, 0.146, -0.010, 0, 2.1),
                ring(0.345, 0.106, 0.108, -0.010, 0, 2),
                ring(0.372, 0.040, 0.042, -0.010, 0, 2),
            ],
            segments: 16,
        }],
    },
    longHair: {
        key: 'hair-long',
        specs: [{
            rings: [
                ring(0.040, 0.070, 0.036, -0.106, 0, 2.1),
                ring(0.120, 0.100, 0.050, -0.106, 0, 2.1),
                ring(0.200, 0.114, 0.070, -0.086, 0, 2.1),
                ring(0.270, 0.118, 0.100, -0.056, 0, 2.1),
                ring(0.320, 0.100, 0.110, -0.026, 0, 2.1),
                ring(0.346, 0.040, 0.050, -0.020, 0, 2),
            ],
            segments: 14,
        }],
    },
    sleeve: {
        key: 'sleeve',
        specs: [{
            rings: [
                ring(-0.242, 0.036, 0.038),
                ring(-0.236, 0.078, 0.082),
                ring(-0.180, 0.080, 0.084),
                ring(-0.100, 0.082, 0.090),
                ring(-0.040, 0.084, 0.094),
                ring(0.000, 0.080, 0.092),
                ring(0.022, 0.072, 0.086),
                ring(0.038, 0.060, 0.074),
                ring(0.048, 0.046, 0.060),
                ring(0.054, 0.024, 0.034),
                ring(0.057, 0.008, 0.010),
            ],
            segments: 14,
        }],
    },
    sleeveCuff: {
        key: 'sleeve-cuff',
        specs: [{
            rings: [
                ring(-0.240, 0.036, 0.038),
                ring(-0.236, 0.085, 0.089),
                ring(-0.192, 0.086, 0.090),
                ring(-0.190, 0.032, 0.032),
            ],
            segments: 14,
        }],
    },
    bicep: {
        key: 'bicep',
        specs: [{
            rings: [
                // Rounded cap below the elbow pivot keeps the joint full when bent.
                ring(-0.512, 0.016, 0.018),
                ring(-0.498, 0.038, 0.042),
                ring(-0.472, 0.050, 0.054),
                ring(-0.440, 0.054, 0.058),
                ring(-0.360, 0.058, 0.064, 0.004),
                ring(-0.290, 0.060, 0.066, 0.004),
                ring(-0.220, 0.056, 0.060, 0.002),
                ring(-0.175, 0.046, 0.050, 0.000),
            ],
            segments: 12,
        }],
    },
    forearm: {
        key: 'forearm',
        specs: [{
            rings: [
                // Rounded cap above the elbow pivot, slightly inside the upper arm.
                ring(0.078, 0.014, 0.016),
                ring(0.062, 0.032, 0.036),
                ring(0.038, 0.042, 0.046),
                ring(0.010, 0.048, 0.052),
                ring(-0.020, 0.056, 0.060),
                ring(-0.070, 0.062, 0.068, 0.002),
                ring(-0.170, 0.060, 0.064, 0.002),
                ring(-0.300, 0.044, 0.047, 0.004),
                ring(-0.365, 0.036, 0.043, 0.006),
                ring(-0.405, 0.028, 0.055, 0.014),
                ring(-0.470, 0.025, 0.056, 0.016),
                ring(-0.530, 0.022, 0.050, 0.014),
                ring(-0.585, 0.018, 0.038, 0.010),
                ring(-0.615, 0.014, 0.022, 0.008),
                ring(-0.628, 0.005, 0.008, 0.006),
            ],
            segments: 12,
        }],
    },
    shortsLeg: {
        key: 'shorts-leg',
        specs: [{
            rings: [
                ring(-0.272, 0.040, 0.050, 0.004, 0, 2.1),
                ring(-0.265, 0.116, 0.128, 0.004, 0, 2.1),
                ring(-0.200, 0.120, 0.136, 0.004, 0, 2.1),
                ring(-0.080, 0.124, 0.146, 0.004, 0, 2.1),
                ring(0.020, 0.116, 0.138, 0.0, 0, 2.1),
                ring(0.055, 0.035, 0.045, 0.0, 0, 2.1),
            ],
            segments: 14,
        }],
    },
    thigh: {
        key: 'thigh',
        specs: [{
            rings: [
                // Rounded cap below the knee pivot keeps the joint full when bent.
                ring(-0.692, 0.022, 0.024),
                ring(-0.676, 0.048, 0.052),
                ring(-0.646, 0.058, 0.064),
                ring(-0.612, 0.064, 0.070),
                ring(-0.585, 0.066, 0.074),
                ring(-0.540, 0.070, 0.078),
                ring(-0.420, 0.086, 0.098, 0.004),
                ring(-0.300, 0.098, 0.114, 0.008),
                ring(-0.190, 0.096, 0.110, 0.004),
                ring(-0.170, 0.032, 0.038, 0.004),
            ],
            segments: 14,
        }],
    },
    shin: {
        key: 'shin',
        specs: [{
            rings: [
                // Rounded cap above the knee pivot, slightly inside the thigh.
                ring(0.092, 0.016, 0.018, 0.000),
                ring(0.076, 0.036, 0.040, 0.000),
                ring(0.052, 0.046, 0.052, 0.000),
                ring(0.022, 0.054, 0.060, 0.002),
                ring(-0.010, 0.070, 0.078, 0.006),
                ring(-0.090, 0.074, 0.088, -0.010),
                ring(-0.170, 0.064, 0.076, -0.008),
                ring(-0.250, 0.050, 0.056, -0.002),
                ring(-0.290, 0.022, 0.022),
            ],
            segments: 12,
        }],
    },
    sock: {
        key: 'sock',
        specs: [{
            rings: [
                ring(-0.584, 0.020, 0.020, 0.004),
                ring(-0.578, 0.045, 0.050, 0.004),
                ring(-0.545, 0.046, 0.051, 0.002),
                ring(-0.430, 0.051, 0.057, 0.0),
                ring(-0.300, 0.060, 0.070, -0.003),
                ring(-0.200, 0.072, 0.084, -0.006),
                ring(-0.155, 0.077, 0.089, -0.008),
                ring(-0.148, 0.070, 0.082, -0.008),
            ],
            segments: 12,
        }],
    },
    boot: {
        key: 'boot',
        specs: [{
            axis: 'z',
            rings: [
                ring(-0.085, 0.030, 0.030, 0.010, 0, 2.2),
                ring(-0.070, 0.048, 0.090, -0.060, 0, 2.2),
                ring(-0.030, 0.062, 0.078, -0.075, 0, 2.2),
                ring(0.040, 0.064, 0.073, -0.080, 0, 2.2),
                ring(0.130, 0.060, 0.056, -0.098, 0, 2.2),
                ring(0.220, 0.056, 0.042, -0.112, 0, 2.2),
                ring(0.300, 0.050, 0.032, -0.122, 0, 2.2),
                ring(0.345, 0.034, 0.021, -0.128, 0, 2.1),
                ring(0.360, 0.012, 0.008, -0.130, 0, 2),
            ],
            segments: 14,
        }],
    },
    badge: {
        key: 'kit-badge',
        specs: [{
            axis: 'z',
            rings: [
                ring(0.149, 0.024, 0.028, 0.565, -0.115, 2),
                ring(0.152, 0.032, 0.038, 0.565, -0.115, 2),
                ring(0.158, 0.030, 0.036, 0.565, -0.115, 2),
                ring(0.160, 0.012, 0.014, 0.565, -0.115, 2),
            ],
            segments: 10,
        }],
    },
    // Kit patterns hug the shirt surface so every club pattern stays readable.
    stripesLeft: { key: 'kit-stripes-left', specs: [torsoBand(0.145, 0.672, 1.014, 5, Math.PI * 0.56, Math.PI * 0.72)] },
    stripesRight: { key: 'kit-stripes-right', specs: [torsoBand(0.145, 0.672, 1.014, 5, Math.PI * 0.28, Math.PI * 0.44)] },
    centreStripe: { key: 'kit-stripe-centre', specs: [torsoBand(0.145, 0.672, 1.014, 5, Math.PI * 0.455, Math.PI * 0.545)] },
    chestBand: { key: 'kit-chest-band', specs: [torsoBand(0.500, 0.600, 1.016, 3)] },
    shoulderPanelLeft: { key: 'kit-shoulder-left', specs: [{ ...torsoBand(0.640, 0.752, 1.014, 4, Math.PI * 0.5, Math.PI * 1.5), segments: 10 }] },
    shoulderPanelRight: { key: 'kit-shoulder-right', specs: [{ ...torsoBand(0.640, 0.752, 1.014, 4, -Math.PI * 0.5, Math.PI * 0.5), segments: 10 }] },
    sidePanelLeft: { key: 'kit-side-left', specs: [torsoBand(0.155, 0.560, 1.014, 4, Math.PI * 0.90, Math.PI * 1.10)] },
    sidePanelRight: { key: 'kit-side-right', specs: [torsoBand(0.155, 0.560, 1.014, 4, -Math.PI * 0.10, Math.PI * 0.10)] },
    sash: { key: 'kit-sash', specs: [torsoBand(0.175, 0.585, 1.03, 5, Math.PI * 0.18, Math.PI * 0.82)] },
};

function addPart(parent, name, definition, material, device) {
    const mesh = getSharedMesh(device, definition.key, definition.specs);
    const entity = new pc.Entity(name);
    entity.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, material)] });
    parent.addChild(entity);
    return entity;
}

export function createPlayerBody(unit, name, shirt, shorts, mats, device) {
    const part = (parent, suffix, definition, material) =>
        addPart(parent, name + suffix, definition, material, device);

    const torso = new pc.Entity(name + ' torso pivot');
    torso.setLocalPosition(0, PLAYER_PELVIS_Y, 0);
    unit.addChild(torso);

    part(torso, ' torso / jersey', BODY.torso, shirt);
    part(torso, ' shorts', BODY.shorts, shorts);
    part(torso, ' jersey collar', BODY.collar, mats.trim);
    part(torso, ' kit vertical stripe left', BODY.stripesLeft, mats.kitPattern);
    part(torso, ' kit vertical stripe right', BODY.stripesRight, mats.kitPattern);
    part(torso, ' kit centre stripe', BODY.centreStripe, mats.kitPattern);
    part(torso, ' kit chest band', BODY.chestBand, mats.kitPattern);
    part(torso, ' kit shoulder left', BODY.shoulderPanelLeft, mats.kitPattern);
    part(torso, ' kit shoulder right', BODY.shoulderPanelRight, mats.kitPattern);
    part(torso, ' kit side panel left', BODY.sidePanelLeft, mats.kitPattern);
    part(torso, ' kit side panel right', BODY.sidePanelRight, mats.kitPattern);
    const sash = part(torso, ' kit sash', BODY.sash, mats.kitPattern);
    sash.setLocalPosition(0, 0.38, 0);
    sash.setLocalEulerAngles(0, 0, -24);
    part(torso, ' kit badge', BODY.badge, mats.kitPattern);

    const neck = part(torso, ' neck', BODY.neck, mats.skin);

    const headPivot = new pc.Entity(name + ' head pivot');
    headPivot.setLocalPosition(0, 0.86, 0.010);
    torso.addChild(headPivot);
    const head = part(headPivot, ' head', BODY.head, mats.skin);
    part(headPivot, ' eyes', BODY.eyes, mats.eye);
    const hair = part(headPivot, ' hair', BODY.hair, mats.hair);
    const hairFringe = part(headPivot, ' hair fringe', BODY.hairFringe, mats.hair);
    const hairVolume = part(headPivot, ' hair volume', BODY.hairVolume, mats.hair);
    hairVolume.enabled = false;
    const longHair = part(headPivot, ' long hair back', BODY.longHair, mats.hair);
    longHair.enabled = false;
    void hairFringe;

    const makeArm = (side) => {
        const sideName = side < 0 ? ' left' : ' right';
        const pivot = new pc.Entity(name + sideName + ' shoulder pivot');
        pivot.setLocalPosition(side * PLAYER_SHOULDER_X, PLAYER_SHOULDER_Y, 0);
        torso.addChild(pivot);
        part(pivot, sideName + ' upper arm', BODY.sleeve, shirt);
        part(pivot, ' kit sleeve cuff' + sideName, BODY.sleeveCuff, mats.kitPattern);
        part(pivot, sideName + ' elbow', BODY.bicep, mats.skin);

        const forearm = new pc.Entity(name + sideName + ' forearm / elbow pivot');
        forearm.setLocalPosition(0, PLAYER_ELBOW_Y, 0);
        pivot.addChild(forearm);
        part(forearm, sideName + ' forearm', BODY.forearm, mats.skin);
        return { pivot, forearm };
    };

    const leftArmRig = makeArm(-1);
    const rightArmRig = makeArm(1);

    const makeLeg = (side) => {
        const sideName = side < 0 ? ' left' : ' right';
        const hip = new pc.Entity(name + sideName + ' hip / thigh pivot');
        hip.setLocalPosition(side * PLAYER_HIP_OFFSET_X, PLAYER_PELVIS_Y, 0);
        unit.addChild(hip);
        part(hip, sideName + ' shorts leg', BODY.shortsLeg, shorts);
        part(hip, sideName + ' thigh', BODY.thigh, mats.skin);

        const shin = new pc.Entity(name + sideName + ' knee / shin pivot');
        shin.setLocalPosition(0, PLAYER_KNEE_Y, 0);
        hip.addChild(shin);
        part(shin, sideName + ' lower leg', BODY.shin, mats.skin);
        part(shin, sideName + ' sock', BODY.sock, mats.socks);

        const foot = new pc.Entity(name + sideName + ' ankle / foot pivot');
        foot.setLocalPosition(0, PLAYER_ANKLE_Y, 0.012);
        shin.addChild(foot);
        part(foot, sideName + ' boot', BODY.boot, mats.boots);
        return { hip, shin, foot };
    };

    const leftLegRig = makeLeg(-1);
    const rightLegRig = makeLeg(1);

    return {
        torso,
        neck,
        head: headPivot,
        headMesh: head,
        hair,
        hairFringe,
        hairVolume,
        longHair,
        leftArm: leftArmRig.pivot,
        rightArm: rightArmRig.pivot,
        leftForearm: leftArmRig.forearm,
        rightForearm: rightArmRig.forearm,
        leftLeg: leftLegRig.hip,
        rightLeg: rightLegRig.hip,
        leftShin: leftLegRig.shin,
        rightShin: rightLegRig.shin,
        leftFoot: leftLegRig.foot,
        rightFoot: rightLegRig.foot,
    };
}
