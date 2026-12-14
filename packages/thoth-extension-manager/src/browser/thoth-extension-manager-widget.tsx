import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { CommandService } from '@theia/core/lib/common';
import { ThothExtensionRecord } from '../common/extension-types';
import { ThothExtensionManagerService } from './thoth-extension-manager-service';

@injectable()
export class ThothExtensionManagerWidget extends ReactWidget {
    static readonly ID = 'thoth-extension-manager:widget';
    static readonly LABEL = 'Thoth Extensions';

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @postConstruct()
    protected init(): void {
        this.id = ThothExtensionManagerWidget.ID;
        this.title.label = ThothExtensionManagerWidget.LABEL;
        this.title.caption = 'Thoth Extension Sanctuary';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-extensions';

        this.toDispose.push(
            this.extensionManager.onDidChange(() => this.update())
        );
        this.update();
    }

    protected render(): React.ReactNode {
        const extensions = this.extensionManager.getAllExtensions();
        const conflicts = this.extensionManager.getConflicts();
        const compilers = this.extensionManager.getDetectedCompilers();

        return (
            <div className="thoth-ext-manager">
                <header className="thoth-ext-header">
                    <h2>Thoth Extension Sanctuary</h2>
                    <p>
                        {extensions.filter(e => e.status === 'active').length}/{extensions.length} active &bull;{' '}
                        {conflicts.length} conflicts &bull; {compilers.length} compilers
                    </p>
                    <button
                        type="button"
                        className="theia-button"
                        onClick={() => void this.commandService.executeCommand('thoth.extensionManager:openModal')}
                    >
                        Open Extensions Modal
                    </button>
                </header>

                {extensions.length === 0 ? (
                    <p className="thoth-ext-empty">No extensions registered yet.</p>
                ) : (
                    <ul className="thoth-ext-list">
                        {extensions.map(rec => this.renderCard(rec))}
                    </ul>
                )}
            </div>
        );
    }

    private renderCard(rec: ThothExtensionRecord): React.ReactNode {
        const { manifest } = rec;
        return (
            <li key={manifest.id} className="thoth-ext-card">
                <div className="thoth-ext-card-top">
                    <span className="thoth-ext-name">{manifest.name}</span>
                    <span className={`thoth-ext-badge thoth-ext-badge--${rec.status}`}>
                        {rec.status}
                    </span>
                </div>
                <div className="thoth-ext-meta">
                    <code>{manifest.id}</code>
                    <span>{manifest.kind}</span>
                </div>
                <p className="thoth-ext-desc">{manifest.description}</p>
                {rec.error && <div className="thoth-ext-error">{rec.error}</div>}
                <div className="thoth-ext-actions">
                    <button
                        type="button"
                        className="theia-button secondary"
                        onClick={() => void this.extensionManager.toggleExtension(manifest.id)}
                    >
                        {rec.status === 'active' ? 'Disable' : 'Enable'}
                    </button>
                </div>
            </li>
        );
    }
}
