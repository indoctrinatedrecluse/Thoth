import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { CommandService } from '@theia/core/lib/common';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { WorkspaceService } from '@theia/workspace/lib/browser';

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    alpha: number;
    color: string;
}

type CanvasBgMode = 'particles' | 'still-gold' | 'video';
const CANVAS_BG_MODE_KEY = 'thoth.canvasBgMode.v1';

const RED_PARTICLE_COLORS = ['#ff3b30', '#ff4d4d', '#e11d48', '#ff6b4a'];
const AMBER_GOLD_COLORS = ['#ffb000', '#ffd700', '#ff9500', '#ffe066'];

@injectable()
export class ThothCanvasWidget extends ReactWidget {
    static readonly ID = 'thoth-canvas:widget';
    static readonly LABEL = 'Thoth Canvas';

    private canvasRef: HTMLCanvasElement | null = null;
    private videoRef: HTMLVideoElement | null = null;
    private animationFrameId: number | undefined;
    private mouse = { x: -9999, y: -9999 };
    private particles: Particle[] = [];
    private bgMode: CanvasBgMode = 'particles';
    private readonly onVisibilityChange = () => {
        if (document.hidden) {
            this.videoRef?.pause();
            this.stopLoop();
        } else if (this.bgMode === 'video') {
            void this.videoRef?.play().catch(() => {});
        } else {
            this.startLoop();
        }
    };

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @postConstruct()
    protected init(): void {
        this.id = ThothCanvasWidget.ID;
        this.title.label = ThothCanvasWidget.LABEL;
        this.title.caption = 'Thoth Sacred Canvas';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-sparkle';
        try {
            const saved = window.localStorage.getItem(CANVAS_BG_MODE_KEY) as CanvasBgMode | null;
            if (saved === 'particles' || saved === 'still-gold' || saved === 'video') {
                this.bgMode = saved;
            }
        } catch {
            // Ignore storage errors
        }
        this.toDispose.push(
            this.workspaceService.onWorkspaceChanged(() => this.update())
        );
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.update();
    }

    override dispose(): void {
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.stopLoop();
        super.dispose();
    }

    private stopLoop(): void {
        if (this.animationFrameId !== undefined) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = undefined;
        }
    }

    private setBgMode(mode: CanvasBgMode): void {
        this.bgMode = mode;
        try {
            window.localStorage.setItem(CANVAS_BG_MODE_KEY, mode);
        } catch {
            // Ignore
        }
        if (mode === 'video') {
            this.stopLoop();
        } else {
            this.initParticles(130);
            this.startLoop();
        }
        this.update();
    }

    protected render(): React.ReactNode {
        return (
            <div className="thoth-canvas-container">
                {this.bgMode === 'video' && (
                    <video
                        ref={el => {
                            this.videoRef = el;
                            if (el) {
                                el.volume = 0;
                                el.muted = true;
                            }
                        }}
                        className="thoth-canvas-media"
                        src="./resources/media/thoth-editor-bg.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="metadata"
                        disablePictureInPicture
                    />
                )}
                {this.bgMode === 'still-gold' && (
                    <img
                        className="thoth-canvas-media"
                        src="./resources/media/thoth-editor-bg.png"
                        alt=""
                        onError={e => {
                            e.currentTarget.style.display = 'none';
                        }}
                    />
                )}
                {this.bgMode !== 'video' && (
                    <canvas
                        ref={el => this.attachCanvas(el)}
                        className="thoth-canvas-surface"
                        onMouseMove={e => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            this.mouse.x = e.clientX - rect.left;
                            this.mouse.y = e.clientY - rect.top;
                        }}
                        onMouseLeave={() => {
                            this.mouse.x = -9999;
                            this.mouse.y = -9999;
                        }}
                    />
                )}
                <div className="thoth-canvas-overlay">
                    <span className="thoth-canvas-title">THOTH IDE</span>
                    <span className="thoth-canvas-subtitle">
                        {this.workspaceService.tryGetRoots().length > 0
                            ? `Workspace: ${this.workspaceService.tryGetRoots()[0].resource.path.base}`
                            : 'Open a folder or project to begin'}
                    </span>
                    <div className="thoth-canvas-actions">
                        <button
                            type="button"
                            className="theia-button"
                            onClick={() => void this.commandService.executeCommand('workspace:openFolder')}
                        >
                            Open Folder...
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.commandService.executeCommand('thoth.project.openJava')}
                        >
                            Open Java Project...
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.commandService.executeCommand('navigator.focus')}
                        >
                            Show Explorer
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.commandService.executeCommand('terminal:new')}
                        >
                            New Terminal
                        </button>
                    </div>
                    <div className="thoth-canvas-bg-modes">
                        <button
                            type="button"
                            className={`theia-button ${this.bgMode === 'video' ? '' : 'secondary'}`}
                            onClick={() => this.setBgMode('video')}
                        >
                            Moving (Video)
                        </button>
                        <button
                            type="button"
                            className={`theia-button ${this.bgMode === 'still-gold' ? '' : 'secondary'}`}
                            onClick={() => this.setBgMode('still-gold')}
                        >
                            Still (Gold Particles)
                        </button>
                        <button
                            type="button"
                            className={`theia-button ${this.bgMode === 'particles' ? '' : 'secondary'}`}
                            onClick={() => this.setBgMode('particles')}
                        >
                            Blank (Default Particles)
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    private attachCanvas(canvas: HTMLCanvasElement | null): void {
        if (!canvas || this.canvasRef === canvas) {
            return;
        }
        this.canvasRef = canvas;
        this.initParticles(130);
        this.startLoop();
    }

    private initParticles(count: number): void {
        const colors = this.bgMode === 'still-gold' ? AMBER_GOLD_COLORS : RED_PARTICLE_COLORS;
        this.particles = Array.from({ length: count }, (_, i) => ({
            x: Math.random() * 1200,
            y: Math.random() * 800,
            vx: (Math.random() - 0.5) * 0.55,
            vy: (Math.random() - 0.5) * 0.55,
            radius: 1.2 + Math.random() * 2.4,
            alpha: 0.45 + Math.random() * 0.5,
            color: colors[i % colors.length]
        }));
    }

    private startLoop(): void {
        if (this.animationFrameId !== undefined) {
            cancelAnimationFrame(this.animationFrameId);
        }

        const renderFrame = (time: number) => {
            const canvas = this.canvasRef;
            if (!canvas) {
                return;
            }
            const parent = canvas.parentElement;
            if (parent) {
                const dpr = window.devicePixelRatio || 1;
                const width = parent.clientWidth;
                const height = parent.clientHeight;
                if (width > 0 && height > 0 && (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr))) {
                    canvas.width = Math.floor(width * dpr);
                    canvas.height = Math.floor(height * dpr);
                }
            }

            const ctx = canvas.getContext('2d');
            if (ctx && canvas.width > 0 && canvas.height > 0) {
                const dpr = window.devicePixelRatio || 1;
                const w = canvas.width / dpr;
                const h = canvas.height / dpr;
                ctx.save();
                ctx.scale(dpr, dpr);

                if (this.bgMode === 'particles') {
                    // Obsidian-lapis radial backdrop
                    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.48, Math.max(w, h) * 0.7);
                    bg.addColorStop(0, '#141c33');
                    bg.addColorStop(0.6, '#0d111d');
                    bg.addColorStop(1, '#080a10');
                    ctx.fillStyle = bg;
                    ctx.fillRect(0, 0, w, h);
                } else {
                    ctx.clearRect(0, 0, w, h);
                }

                // Sacred astrolabe rings
                const cx = w * 0.5;
                const cy = h * 0.46;
                const baseR = Math.min(w, h) * 0.22;
                const t = time * 0.0004;

                ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
                ctx.lineWidth = 1.25;
                ctx.beginPath();
                ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
                ctx.stroke();

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(t);
                ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
                ctx.setLineDash([8, 6]);
                ctx.beginPath();
                ctx.arc(0, 0, baseR * 1.22, 0, Math.PI * 2);
                ctx.stroke();

                // Rotating diamond/square geometry
                ctx.setLineDash([]);
                ctx.strokeStyle = 'rgba(212, 175, 55, 0.18)';
                const side = baseR * 1.15;
                ctx.strokeRect(-side / 2, -side / 2, side, side);
                ctx.rotate(Math.PI / 4);
                ctx.strokeRect(-side / 2, -side / 2, side, side);
                ctx.restore();

                // Gold & turquoise particles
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

            this.animationFrameId = requestAnimationFrame(renderFrame);
        };

        this.animationFrameId = requestAnimationFrame(renderFrame);
    }
}
