export const DEFAULT_BINDINGS = {
    moveUp: 'KeyW',
    moveDown: 'KeyS',
    moveLeft: 'KeyA',
    moveRight: 'KeyD',
    sprint: 'ShiftLeft',
    shoot: 'Space',
    powerShot: 'KeyT',
    pass: 'KeyF',
    throughPass: 'KeyG',
    lobPass: 'KeyV',
    finesse: 'KeyE',
    skillLeft: 'KeyQ',
    skillRight: 'KeyR',
    switchPlayer: 'Tab',
    pause: 'Escape',
    gameplayCamera: 'KeyC'
};

export const ACTION_LABELS = {
    moveUp: 'Move forward',
    moveDown: 'Move backward',
    moveLeft: 'Move left',
    moveRight: 'Move right',
    sprint: 'Sprint',
    shoot: 'Shoot',
    powerShot: 'Power shot',
    pass: 'Ground pass',
    throughPass: 'Through ball',
    lobPass: 'Lob pass / cross',
    finesse: 'Finesse modifier',
    skillLeft: 'Skill move left',
    skillRight: 'Skill move right',
    switchPlayer: 'Switch player',
    pause: 'Pause match',
    gameplayCamera: 'Gameplay camera'
};

export function loadBindings() {
    try {
        const stored = JSON.parse(localStorage.getItem('fcsl-key-bindings') || '{}');
        return { ...DEFAULT_BINDINGS, ...stored };
    } catch {
        return { ...DEFAULT_BINDINGS };
    }
}

export function saveBindings(bindings) {
    localStorage.setItem('fcsl-key-bindings', JSON.stringify(bindings));
}

export function actionForCode(code, bindings) {
    return Object.keys(bindings).find((action) => bindings[action] === code) || null;
}

export function formatCode(code) {
    return (code || '').replace(/^Key/, '').replace(/^Digit/, '').replace('Space', 'SPACE')
        .replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→')
        .replace('ShiftLeft', 'L-SHIFT').replace('ShiftRight', 'R-SHIFT').replace('Escape', 'ESC')
        .replace('Tab', 'TAB').replace('Backspace', 'BACKSPACE');
}
