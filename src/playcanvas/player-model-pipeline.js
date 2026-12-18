import * as pc from 'playcanvas';

const STANDARD_HEIGHT = 1.94;

const ACTION_ALIASES = {
    idle: ['idle', 'stand', 'standing', 'breath'],
    walk: ['walk', 'walking'],
    jog: ['jog', 'run', 'running', 'locomotion'],
    sprint: ['sprint', 'fast run', 'fast_run'],
    kick: ['kick', 'pass', 'shoot', 'shot'],
    tackle: ['tackle', 'slide'],
    dive: ['dive', 'save', 'goalkeeper'],
    celebrate: ['celebrate', 'celebration', 'cheer', 'goal'],
    stumble: ['stumble', 'fall', 'hit'],
    shield: ['shield', 'protect', 'hold'],
    lineup: ['idle', 'stand', 'standing'],
};

const BONE_ALIASES = {
    hips: ['Hips', 'mixamorig:Hips', 'mixamorigHips', 'Pelvis'],
    spine: ['Spine', 'mixamorig:Spine', 'mixamorigSpine'],
    chest: ['Chest', 'Spine1', 'Spine2', 'mixamorig:Spine2', 'mixamorigSpine2', 'UpperChest'],
    neck: ['Neck', 'mixamorig:Neck'],
    head: ['Head', 'mixamorig:Head'],
    leftShoulder: ['LeftShoulder', 'mixamorig:LeftShoulder'],
    leftArm: ['LeftArm', 'LeftUpperArm', 'mixamorig:LeftArm', 'mixamorigLeftArm'],
    leftForeArm: ['LeftForeArm', 'LeftLowerArm', 'mixamorig:LeftForeArm', 'mixamorigLeftForeArm'],
    leftHand: ['LeftHand', 'mixamorig:LeftHand'],
    rightShoulder: ['RightShoulder', 'mixamorig:RightShoulder'],
    rightArm: ['RightArm', 'RightUpperArm', 'mixamorig:RightArm', 'mixamorigRightArm'],
    rightForeArm: ['RightForeArm', 'RightLowerArm', 'mixamorig:RightForeArm', 'mixamorigRightForeArm'],
    rightHand: ['RightHand', 'mixamorig:RightHand'],
    leftUpLeg: ['LeftUpLeg', 'LeftUpperLeg', 'mixamorig:LeftUpLeg', 'mixamorigLeftUpLeg'],
    leftLeg: ['LeftLeg', 'LeftLowerLeg', 'mixamorig:LeftLeg', 'mixamorigLeftLeg'],
    leftFoot: ['LeftFoot', 'mixamorig:LeftFoot'],
    rightUpLeg: ['RightUpLeg', 'RightUpperLeg', 'mixamorig:RightUpLeg', 'mixamorigRightUpLeg'],
    rightLeg: ['RightLeg', 'RightLowerLeg', 'mixamorig:RightLeg', 'mixamorigRightLeg'],
    rightFoot: ['RightFoot', 'mixamorig:RightFoot'],
};

const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function collectNodes(root) {
    const nodes = [];
    const visit = (node) => {
        nodes.push(node);
        for (const child of node.children || []) visit(child);
    };
    visit(root);
    return nodes;
}

function findBone(nodes, names) {
    const wanted = new Set(names.map(normalize));
    return nodes.find((node) => wanted.has(normalize(node.name))) || null;
}

function resolveClipName(entry, action, tracks) {
    const explicit = entry.animations && entry.animations[action];
    if (typeof explicit === 'string' && explicit.trim()) {
        const requested = normalize(explicit);
        const exact = tracks.find((track) => normalize(track.name) === requested);
        if (exact) return exact.name;
    }

    const aliases = ACTION_ALIASES[action] || [action];
    const normalizedAliases = aliases.map(normalize);
    const match = tracks.find((track) => {
        const clip = normalize(track.name);
        return normalizedAliases.some((alias) => clip === alias || clip.includes(alias));
    });
    return match ? match.name : null;
}

function attachClipAnimator(modelRoot, entry, containerResource) {
    const tracks = (containerResource.animations || [])
        .map((animation) => animation.resource)
        .filter((track) => track && typeof track.name === 'string');

    const clips = {};
    if (tracks.length) {
        modelRoot.addComponent('anim', { activate: true, speed: 1 });
        for (const track of tracks) {
            modelRoot.anim.assignAnimation(track.name, track);
        }
        for (const action of Object.keys(ACTION_ALIASES)) {
            clips[action] = resolveClipName(entry, action, tracks);
        }
    }
    return { clips, tracks };
}

function hideProceduralBody(unit) {
    const markers = unit.__fcIndicators || {};
    const protectedEntities = new Set([
        markers.selected,
        markers.possession,
        markers.next,
    ].filter(Boolean));

    const visit = (node) => {
        if (node.render && !protectedEntities.has(node)) node.render.enabled = false;
        for (const child of node.children || []) visit(child);
    };
    for (const child of unit.children || []) visit(child);
}

function createBoneMap(modelRoot) {
    const nodes = collectNodes(modelRoot);
    const result = {};
    for (const [key, aliases] of Object.entries(BONE_ALIASES)) {
        result[key] = findBone(nodes, aliases);
    }
    return result;
}

function applyFallbackPose(rig, action, phase, intensity, direction, kickData) {
    const b = rig.bones;
    const amount = Math.max(0, Math.min(1, intensity));
    const isWalking = action === 'walk' || action === 'walkout';
    const isSprint = action === 'sprint';
    const swingScale = isWalking ? 17 : isSprint ? 29 : 23;
    const swing = Math.sin(phase) * amount * swingScale;
    const counter = -swing;
    const kneeL = Math.max(0, Math.sin(phase + 0.55)) * amount * (isWalking ? 24 : 34);
    const kneeR = Math.max(0, Math.sin(phase + Math.PI + 0.55)) * amount * (isWalking ? 24 : 34);
    const set = (bone, x = 0, y = 0, z = 0) => {
        if (bone) bone.setLocalEulerAngles(x, y, z);
    };

    if (action === 'dribble') {
        const turn = Math.max(-0.2, Math.min(0.2, unit?.__turnRate || 0));
        const leftTap = Math.max(0, Math.sin(phase * 2 + 0.55));
        const rightTap = Math.max(0, Math.sin(phase * 2 + Math.PI + 0.55));
        const stride = Math.sin(phase) * amount * 17;
        set(b.hips, -2, 0, -turn * 42);
        set(b.spine, -3, 0, -turn * 58);
        set(b.chest, -2, 0, -turn * 22);
        set(b.leftUpLeg, stride, 0, -turn * 8);
        set(b.rightUpLeg, -stride, 0, turn * 8);
        set(b.leftLeg, 8 + leftTap * 15);
        set(b.rightLeg, 8 + rightTap * 15);
        set(b.leftFoot, -leftTap * 10);
        set(b.rightFoot, -rightTap * 10);
        set(b.leftArm, -18 - stride * 0.22, 0, -9 - turn * 16);
        set(b.rightArm, -18 + stride * 0.22, 0, 9 - turn * 16);
        set(b.leftForeArm, -24);
        set(b.rightForeArm, -24);
        return;
    }

    if (action === 'kick') {
        const progress = Math.max(0, Math.min(1, kickData.progress ?? 0.5));
        const windup = Math.sin(Math.min(1, progress / 0.52) * Math.PI * 0.5);
        const follow = Math.sin(Math.min(1, Math.max(0, (progress - 0.22) / 0.78)) * Math.PI * 0.5);
        const foot = kickData.foot === -1 ? -1 : 1;
        const swingAngle = -12 - 50 * windup + 30 * follow;
        set(b.leftUpLeg, foot > 0 ? 10 : swingAngle);
        set(b.rightUpLeg, foot > 0 ? swingAngle : 10);
        set(b.leftLeg, foot > 0 ? 8 + windup * 16 : 12 + windup * 30);
        set(b.rightLeg, foot > 0 ? 12 + windup * 30 : 8 + windup * 16);
        set(b.spine, -4 - windup * 5, 0, foot * 5);
        set(b.leftArm, -18, 0, -12);
        set(b.rightArm, -18, 0, 12);
        return;
    }

    if (action === 'tackle' || action === 'dive') {
        const progress = Math.max(0, Math.min(1, kickData.progress ?? 0.5));
        const envelope = Math.sin(Math.PI * progress);
        const side = direction < 0 ? -1 : 1;
        set(b.hips, 8 + envelope * 8, 0, -side * 12);
        set(b.spine, -8 - envelope * 12, 0, -side * 17);
        set(b.chest, -4, 0, -side * 12);
        set(b.leftArm, -55, 0, -side * 40);
        set(b.rightArm, -55, 0, side * 40);
        set(b.leftForeArm, -48, 0, 0);
        set(b.rightForeArm, -48, 0, 0);
        set(b.leftUpLeg, 20 + envelope * 18);
        set(b.rightUpLeg, -16 - envelope * 12);
        set(b.leftLeg, 28 + envelope * 10);
        set(b.rightLeg, 24 + envelope * 10);
        return;
    }

    if (action === 'celebrate') {
        const celebration = Math.sin(phase * 1.3) * 8;
        set(b.leftUpLeg, -8 + celebration * 0.45);
        set(b.rightUpLeg, 8 - celebration * 0.45);
        set(b.leftArm, -66 + celebration, 0, -24);
        set(b.rightArm, -66 - celebration, 0, 24);
        set(b.leftForeArm, -25);
        set(b.rightForeArm, -25);
        set(b.spine, -6, 0, Math.sin(phase * 0.7) * 4);
        return;
    }

    if (action === 'stumble') {
        set(b.hips, 8, 0, Math.sin(phase) * 10);
        set(b.spine, 16, 0, Math.sin(phase) * 14);
        set(b.leftUpLeg, Math.sin(phase) * 20);
        set(b.rightUpLeg, -Math.sin(phase) * 20);
        set(b.leftLeg, 30);
        set(b.rightLeg, 26);
        set(b.leftArm, -32, 0, -34);
        set(b.rightArm, -32, 0, 34);
        return;
    }

    if (action === 'shield') {
        set(b.hips, 4, 0, Math.sin(phase) * 3);
        set(b.spine, 8, 0, Math.sin(phase) * 2);
        set(b.leftArm, -38, 0, -30);
        set(b.rightArm, -38, 0, 30);
        set(b.leftForeArm, -50);
        set(b.rightForeArm, -50);
        set(b.leftUpLeg, 8);
        set(b.rightUpLeg, 8);
        return;
    }

    if (action === 'lineup' || action === 'idle') {
        const weightShift = Math.sin(phase * 0.8) * 2;
        set(b.leftUpLeg, weightShift);
        set(b.rightUpLeg, -weightShift);
        set(b.leftArm, 2, 0, -3);
        set(b.rightArm, 2, 0, 3);
        set(b.leftForeArm, -8);
        set(b.rightForeArm, -8);
        set(b.spine, 0, 0, Math.sin(phase * 0.4));
        set(b.head, Math.sin(phase * 0.3) * 1.5, Math.sin(phase * 0.2) * 2, 0);
        return;
    }

    set(b.leftUpLeg, swing);
    set(b.rightUpLeg, counter);
    set(b.leftLeg, kneeL);
    set(b.rightLeg, kneeR);
    set(b.leftArm, counter * 0.62 - 3, 0, -5);
    set(b.rightArm, swing * 0.62 - 3, 0, 5);
    set(b.leftForeArm, 8 + amount * 8);
    set(b.rightForeArm, 8 + amount * 8);
    set(b.hips, Math.abs(Math.sin(phase * 2)) * amount * 1.8);
    set(b.spine, -2 - amount * (isSprint ? 5 : 2), 0, Math.sin(phase) * amount * 1.8);
    set(b.chest, -Math.sin(phase) * amount * 1.2);
    set(b.head, 0, 0, -Math.sin(phase * 0.5) * amount);
}

function chooseAction(action, intensity) {
    if (action === 'run') {
        if (intensity < 0.18) return 'idle';
        if (intensity < 0.52) return 'jog';
        return 'sprint';
    }
    if (action === 'walkout') return 'walk';
    if (action === 'lineup' || action === 'disappoint') return 'idle';
    return action;
}

export function animateImportedCharacter(unit, phase, intensity, action, direction = 1, kickData = {}) {
    const rig = unit && unit.__fcImportedCharacter;
    if (!rig) return false;

    const selectedAction = chooseAction(action, intensity);
    const clipName = rig.clips[selectedAction];
    const layer = rig.modelRoot.anim?.baseLayer;

    if (clipName && layer) {
        if (rig.currentClip !== clipName) {
            try {
                layer.transition(clipName, 0.22);
                rig.currentClip = clipName;
            } catch (error) {
                console.warn('Could not transition imported player animation:', clipName, error);
                applyFallbackPose(rig, selectedAction, phase, intensity, direction, kickData);
            }
        }
        if (rig.modelRoot.anim) {
            rig.modelRoot.anim.speed = selectedAction === 'sprint' ? 1.08 : selectedAction === 'walk' ? 0.86 : 1;
        }
    } else {
        // Stop the previous clip before applying a procedural pose for an action
        // the imported model does not contain (for example, a custom tackle).
        if (layer && rig.currentClip) {
            try {
                layer.pause();
            } catch (error) {
                console.warn('Could not pause imported player clip:', error);
            }
            rig.currentClip = null;
        }
        applyFallbackPose(rig, selectedAction, phase, intensity, direction, kickData);
    }
    return true;
}

function loadContainer(app, entry) {
    const url = '/assets/players/' + encodeURIComponent(entry.file);
    const asset = new pc.Asset('player-model-' + entry.id, 'container', {
        url,
        filename: entry.file,
    });

    return new Promise((resolve, reject) => {
        asset.once('load', () => resolve(asset.resource));
        asset.once('error', (error) => reject(error || new Error('Failed to load ' + url)));
        app.assets.add(asset);
        app.assets.load(asset);
    });
}

export async function loadPlayerCharacterModels(app) {
    const response = await fetch('/assets/players/manifest.json', { cache: 'no-store' });
    if (!response.ok) {
        throw new Error('Player model manifest returned HTTP ' + response.status);
    }
    const manifest = await response.json();
    if (manifest.version !== 1 || !Array.isArray(manifest.models)) {
        throw new Error('Unsupported or invalid player model manifest.');
    }

    const loaded = await Promise.all(manifest.models.map(async (entry) => {
        if (!entry || typeof entry.id !== 'string' || typeof entry.file !== 'string') return null;
        if (entry.file.includes('..') || entry.file.includes('/') || !entry.file.toLowerCase().endsWith('.glb')) {
            console.warn('Ignoring unsafe player model manifest entry:', entry.id);
            return null;
        }
        if (!['outfield', 'goalkeeper'].includes(entry.role)) {
            console.warn('Ignoring player model with unsupported role:', entry.id);
            return null;
        }
        try {
            const resource = await loadContainer(app, entry);
            return {
                id: entry.id,
                role: entry.role,
                file: entry.file,
                heightM: Number.isFinite(entry.heightM) ? entry.heightM : STANDARD_HEIGHT,
                animations: entry.animations || {},
                resource,
            };
        } catch (error) {
            console.warn('Player model could not be loaded; procedural model remains active:', entry.file, error);
            return null;
        }
    }));
    return loaded.filter(Boolean);
}

export function attachPlayerCharacter(unit, entry, manifestHeight = STANDARD_HEIGHT) {
    if (!unit || !entry?.resource || unit.__fcImportedCharacter) return false;
    const modelRoot = entry.resource.instantiateRenderEntity();
    if (!modelRoot) {
        console.warn('GLB did not provide a render hierarchy:', entry.file);
        return false;
    }

    hideProceduralBody(unit);
    modelRoot.name = 'Imported player ' + entry.id;
    modelRoot.setLocalPosition(0, 0, 0);
    modelRoot.setLocalEulerAngles(0, 0, 0);

    // Procedural parent units are scaled to a realistic 1.94 m body.
    // Counter-scale the imported child so its measured GLB height remains metres.
    const parentScale = unit.__fcProceduralScale || 0.70;
    const heightScale = entry.heightM / (manifestHeight || STANDARD_HEIGHT);
    const childScale = heightScale / parentScale;
    modelRoot.setLocalScale(childScale, childScale, childScale);
    unit.addChild(modelRoot);

    const animator = attachClipAnimator(modelRoot, entry, entry.resource);
    unit.__fcImportedCharacter = {
        modelRoot,
        bones: createBoneMap(modelRoot),
        clips: animator.clips,
        currentClip: null,
    };
    return true;
}

export function disposePlayerCharacter(unit) {
    if (!unit?.__fcImportedCharacter) return;
    const rig = unit.__fcImportedCharacter;
    rig.modelRoot?.destroy();
    delete unit.__fcImportedCharacter;
}
