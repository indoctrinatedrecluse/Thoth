export type DiffLineKind = 'context' | 'added' | 'removed';

export interface DiffLine {
    readonly kind: DiffLineKind;
    readonly leftLine?: number;
    readonly rightLine?: number;
    readonly text: string;
}

export interface FileDiffSummary {
    readonly addedCount: number;
    readonly removedCount: number;
    readonly lines: DiffLine[];
}

/**
 * Computes an LCS-based line diff between `before` and `after`.
 * Falls back to a clean block replacement diff for very large files (> 1200 lines)
 * to keep UI rendering instantaneous.
 */
export function computeLineDiff(before: string, after: string): FileDiffSummary {
    const a = before ? before.split(/\r?\n/) : [];
    const b = after ? after.split(/\r?\n/) : [];

    if (a.length * b.length > 600_000) {
        const lines: DiffLine[] = [
            ...a.map((text, idx): DiffLine => ({ kind: 'removed', leftLine: idx + 1, text })),
            ...b.map((text, idx): DiffLine => ({ kind: 'added', rightLine: idx + 1, text }))
        ];
        return { addedCount: b.length, removedCount: a.length, lines };
    }

    const n = a.length;
    const m = b.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            dp[i][j] = a[i] === b[j]
                ? 1 + dp[i + 1][j + 1]
                : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }

    const lines: DiffLine[] = [];
    let i = 0;
    let j = 0;
    let addedCount = 0;
    let removedCount = 0;

    while (i < n && j < m) {
        if (a[i] === b[j]) {
            lines.push({ kind: 'context', leftLine: i + 1, rightLine: j + 1, text: a[i] });
            i++;
            j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            lines.push({ kind: 'removed', leftLine: i + 1, text: a[i] });
            removedCount++;
            i++;
        } else {
            lines.push({ kind: 'added', rightLine: j + 1, text: b[j] });
            addedCount++;
            j++;
        }
    }
    while (i < n) {
        lines.push({ kind: 'removed', leftLine: i + 1, text: a[i] });
        removedCount++;
        i++;
    }
    while (j < m) {
        lines.push({ kind: 'added', rightLine: j + 1, text: b[j] });
        addedCount++;
        j++;
    }

    return { addedCount, removedCount, lines };
}
