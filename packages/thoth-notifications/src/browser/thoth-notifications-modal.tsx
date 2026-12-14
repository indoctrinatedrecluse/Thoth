import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';
import {
    ThothNotificationItem,
    ThothNotificationsEngine
} from './thoth-notifications-engine';

@injectable()
export class ThothNotificationsModalDialog extends AbstractDialog<void> {
    @inject(ThothNotificationsEngine)
    protected readonly engine: ThothNotificationsEngine;

    private reactRoot: ReactDOMClient.Root | undefined;

    constructor() {
        super({
            title: 'Thoth Notification Center'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    @postConstruct()
    protected init(): void {
        this.toDispose.push(
            this.engine.onDidChange.event(() => this.renderContent())
        );
    }

    get value(): void {
        return undefined;
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        this.renderContent();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }

        const items = this.engine.getNotifications();
        this.reactRoot.render(
            <div className="thoth-notif-modal">
                <div className="thoth-notif-toolbar">
                    <span>{items.length} notification(s) in queue</span>
                    <div className="thoth-notif-toolbar-btns">
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.engine.reevaluateEnvironment()}
                        >
                            Re-evaluate
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => this.engine.clearAll()}
                        >
                            Clear All
                        </button>
                    </div>
                </div>

                {items.length === 0 ? (
                    <p className="thoth-notif-empty">All clear — no warnings, missing compilers, or errors.</p>
                ) : (
                    <ul className="thoth-notif-list">
                        {items.map(item => this.renderItem(item))}
                    </ul>
                )}
            </div>
        );
    }

    private renderItem(item: ThothNotificationItem): React.ReactNode {
        return (
            <li key={item.id} className={`thoth-notif-card thoth-notif--${item.severity}`}>
                <div className="thoth-notif-head">
                    <strong>{item.title}</strong>
                    <span className="thoth-notif-badge">{item.severity}</span>
                </div>
                <p className="thoth-notif-detail">{item.detail}</p>
                <div className="thoth-notif-foot">
                    <span className="thoth-notif-meta">{item.source}</span>
                    <div className="thoth-notif-actions">
                        {item.actionLabel && item.actionCommandId && (
                            <button
                                type="button"
                                className="theia-button"
                                onClick={() => {
                                    this.close();
                                    void this.engine.runAction(item);
                                }}
                            >
                                {item.actionLabel}
                            </button>
                        )}
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => this.engine.dismiss(item.id)}
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            </li>
        );
    }
}
