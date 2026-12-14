export function compareSemver(a: string, b: string): number {
    const cleanA = a.replace(/^v/i, '').split('-')[0];
    const cleanB = b.replace(/^v/i, '').split('-')[0];
    const pa = cleanA.split('.').map(n => parseInt(n, 10) || 0);
    const pb = cleanB.split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) {
            return diff;
        }
    }
    return 0;
}
