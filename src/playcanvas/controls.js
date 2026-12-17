export const DEFAULT_BINDINGS = {
    moveUp: 'Unbound',
    moveDown: 'Unbound',
    moveLeft: 'Unbound',
    moveRight: 'Unbound',
    sprint: 'ShiftLeft',
    shoot: 'Unbound',
    powerShot: 'KeyR',
    pass: 'Unbound',
    throughPass: 'KeyW',
    lobPass: 'KeyQ',
    finesse: 'KeyF',
    tackleShield: 'Space',
    switchPlayer: 'KeyE',
    skill1: 'Digit1',
    skill2: 'Digit2',
    skill3: 'Digit3',
    skill4: 'Digit4',
    pause: 'Escape',
    gameplayCamera: 'KeyC'
};

export const ACTION_LABELS = {
    moveUp: 'Touch / optional move forward',
    moveDown: 'Touch / optional move backward',
    moveLeft: 'Touch / optional move left',
    moveRight: 'Touch / optional move right',
    sprint: 'Sprint',
    shoot: 'Keyboard shoot (optional)',
    powerShot: 'Power shot',
    pass: 'Keyboard ground pass (optional)',
    throughPass: 'Through ball',
    lobPass: 'Lob pass / cross',
    finesse: 'Finesse shot modifier',
    tackleShield: 'Tackle / shield',
    switchPlayer: 'Switch player',
    skill1: 'Skill move 1 — left exit',
    skill2: 'Skill move 2 — right exit',
    skill3: 'Skill move 3 — burst forward',
    skill4: 'Skill move 4 — drag back',
    pause: 'Pause match',
    gameplayCamera: 'Gameplay camera'
};

export function loadBindings() {
    try {
        const stored = JSON.parse(localStorage.getItem('fcsl-key-bindings-v2') || '{}');
        return { ...DEFAULT_BINDINGS, ...stored };
    } catch {
        return { ...DEFAULT_BINDINGS };
    }
}

export function saveBindings(bindings) {
    localStorage.setItem('fcsl-key-bindings-v2', JSON.stringify(bindings));
}

export function actionForCode(code, bindings) {
    return Object.keys(bindings).find((action) => bindings[action] === code) || null;
}

export function formatCode(code) {
    return (code || '').replace(/^Key/, '').replace(/^Digit/, '').replace('Space', 'SPACE')
        .replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→')
        .replace('ShiftLeft', 'L-SHIFT').replace('ShiftRight', 'R-SHIFT').replace('Escape', 'ESC')
        .replace('Tab', 'TAB').replace('Backspace', 'BACKSPACE').replace('Unbound', '—');
}
