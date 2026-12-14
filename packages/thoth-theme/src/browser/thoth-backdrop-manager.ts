import { inject, injectable } from '@theia/core/shared/inversify';
import { Emitter } from '@theia/core/lib/common';
import { StatusBar, StatusBarAlignment } from '@theia/core/lib/browser/status-bar';

export type CanvasBgMode = 'particles' | 'still-gold' | 'video' | 'off';

export const CANVAS_BG_MODE_KEY = 'thoth.canvasBgMode.v1';
const MODE_ORDER: CanvasBgMode[] = ['particles', 'still-gold', 'video', 'off'];
const RED_PARTICLE_COLORS = ['#ff3b30', '#ff4d4d', '#e11d48', '#ff6b4a'];
const AMBER_GOLD_COLORS = ['#ffb000', '#ffd700', '#ff9500', '#ffe066'];

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    alpha: number;
    color: string;
}

@injectable()
export class ThothBackdropManager {
    private static readonly STATUS_BAR_ID = 'thoth.backdrop.mode';

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    readonly onDidChangeMode = new Emitter<CanvasBgMode>();

    private mode: CanvasBgMode = 'particles';
    private rootEl: HTMLDivElement | undefined;
    private videoEl: HTMLVideoElement | undefined;
    private canvasEl: HTMLCanvasElement | undefined;
    private rafId: number | undefined;
    private particles: Particle[] = [];
    private mouse = { x: -9999, y: -9999 };

    private readonly onMouseMove = (e: MouseEvent) => {
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
    };

    private readonly onVisibilityChange = () => {
        if (document.hidden) {
            this.videoEl?.pause();
            this.stopLoop();
        } else {
            this.applyModeDom();
        }
    };

    initialize(): void {
        try {
            const saved = window.localStorage.getItem(CANVAS_BG_MODE_KEY) as CanvasBgMode | null;
            if (saved && MODE_ORDER.includes(saved)) {
                this.mode = saved;
            }
        } catch {
            // Ignore storage errors
        }

        if (!this.rootEl) {
            const root = document.createElement('div');
            root.className = 'thoth-global-backdrop';
            document.body.appendChild(root);
            this.rootEl = root;
        }

        window.addEventListener('mousemove', this.onMouseMove, { passive: true });
        document.addEventListener('visibilitychange', this.onVisibilityChange);

        this.applyModeDom();
        void this.updateStatusBar();
    }

    getMode(): CanvasBgMode {
        return this.mode;
    }

    setMode(next: CanvasBgMode): void {
        this.mode = next;
        try {
            window.localStorage.setItem(CANVAS_BG_MODE_KEY, next);
        } catch {
            // Ignore
        }
        this.applyModeDom();
        void this.updateStatusBar();
        this.onDidChangeMode.fire(next);
    }

    cycleMode(): void {
        const idx = MODE_ORDER.indexOf(this.mode);
        const next = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
        this.setMode(next);
    }

    private async updateStatusBar(): Promise<void> {
        const label = this.mode === 'video'
            ? 'Moving'
            : this.mode === 'still-gold'
                ? 'Still+Gold'
                : this.mode === 'particles'
                    ? 'Particles'
                    : 'Off';

        await this.statusBar.setElement(ThothBackdropManager.STATUS_BAR_ID, {
            text: `$(sparkle) BG: ${label}`,
            tooltip: 'Cycle Thoth Background Mode (Particles / Still+Gold / Moving Video / Off)',
            alignment: StatusBarAlignment.RIGHT,
            priority: 95,
            command: 'thoth.backdrop:cycle'
        });
    }

    private applyModeDom(): void {
        if (!this.rootEl) {
            return;
        }
        this.stopLoop();
        this.rootEl.innerHTML = '';
        this.videoEl = undefined;
        this.canvasEl = undefined;

        if (this.mode === 'off') {
            return;
        }

        if (this.mode === 'video') {
            const video = document.createElement('video');
            video.className = 'thoth-global-backdrop-media';
            video.src = './resources/media/thoth-editor-bg.mp4';
            video.autoplay = true;
            video.loop = true;
            video.muted = true;
            video.volume = 0;
            video.playsInline = true;
            video.preload = 'metadata';
            video.disablePictureInPicture = true;
            this.rootEl.appendChild(video);
            this.videoEl = video;
            void video.play().catch(() => {});
            return;
        }

        if (this.mode === 'still-gold') {
            const img = document.createElement('img');
            img.className = 'thoth-global-backdrop-media';
            img.src = './resources/media/thoth-editor-bg.png';
            img.alt = '';
            img.onerror = () => {
                img.style.display = 'none';
            };
            this.rootEl.appendChild(img);
        }

        const canvas = document.createElement('canvas');
        canvas.className = 'thoth-global-backdrop-canvas';
        this.rootEl.appendChild(canvas);
        this.canvasEl = canvas;

        this.initParticles(110);
        this.startLoop();
    }

    private initParticles(count: number): void {
        const colors = this.mode === 'still-gold' ? AMBER_GOLD_COLORS : RED_PARTICLE_COLORS;
        this.particles = Array.from({ length: count }, (_, i) => ({
            x: Math.random() * window.innerWidth,
            y: Math.random() * window.innerHeight,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5,
            radius: 1.1 + Math.random() * 2.1,
            alpha: 0.4 + Math.random() * 0.5,
            color: colors[i % colors.length]
        }));
    }

    private stopLoop(): void {
        if (this.rafId !== undefined) {
            cancelAnimationFrame(this.rafId);
            this.rafId = undefined;
        }
    }

    private startLoop(): void {
        this.stopLoop();
        const frame = () => {
            const canvas = this.canvasEl;
            if (!canvas || this.mode === 'video' || this.mode === 'off') {
                return;
            }
            const dpr = window.devicePixelRatio || 1;
            const w = window.innerWidth;
            const h = window.innerHeight;
            if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
                canvas.width = Math.floor(w * dpr);
                canvas.height = Math.floor(h * dpr);
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.save();
                ctx.scale(dpr, dpr);
                ctx.clearRect(0, 0, w, h);

                for (const p of this.particles) {
                    p.x = (p.x + p.vx + w) % w;
                    p.y = (p.y + p.vy + h) % h;

                    const dx = p.x - this.mouse.x;
                    const dy = p.y - this.mouse.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist < 110 && dist > 0.1) {
                        p.x += (dx / dist) * 1.4;
                        p.y += (dy / dist) * 1.4;
                    }

                    ctx.globalAlpha = p.alpha;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }
            this.rafId = requestAnimationFrame(frame);
        };
        this.rafId = requestAnimationFrame(frame);
    }
}
