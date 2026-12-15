import React from '@theia/core/shared/react';
import { inject, injectable } from '@theia/core/shared/inversify';
import { AboutDialog, AboutDialogProps } from '@theia/core/lib/browser/about-dialog';

const THOTH_LICENSE_SUMMARY = `PROPRIETARY LICENSE — THOTH IDE
Copyright (c) 2026 Abhishek Mitra (indoctrinatedrecluse). All Rights Reserved.

Thoth IDE and the Licensor licensing & entitlement system are exclusive proprietary property of Abhishek Mitra.
Without prior written permission from abmitra1999@gmail.com, you may NOT
modify, redistribute, sublicense, or sell this software in source or binary form.`;

@injectable()
export class ThothAboutDialog extends AboutDialog {
    private licenseExpanded = false;

    constructor(
        @inject(AboutDialogProps) props: AboutDialogProps
    ) {
        super(props);
        this.title.label = 'About Thoth IDE';
    }

    protected override render(): React.ReactNode {
        return (
            <div className="thoth-about-dialog">
                <div className="thoth-about-header">
                    <div className="theia-icon thoth-about-logo" />
                    <div className="thoth-about-title-block">
                        <h2>Thoth IDE</h2>
                        <p className="thoth-about-tagline">The Scribe&apos;s Java Forge</p>
                    </div>
                </div>
                <div className="thoth-about-details">
                    <p><strong>Version:</strong> {this.applicationInfo?.version ?? '0.2.1'}</p>
                    <p><strong>Author:</strong> Abhishek Mitra (indoctrinatedrecluse)</p>
                    <p>
                        <strong>GitHub:</strong>{' '}
                        <a href="https://github.com/indoctrinatedrecluse/" target="_blank" rel="noreferrer">
                            https://github.com/indoctrinatedrecluse/
                        </a>
                    </p>
                    <p>
                        <strong>Portfolio:</strong>{' '}
                        <a href="https://portfolio-flutter-78bcf.web.app/" target="_blank" rel="noreferrer">
                            https://portfolio-flutter-78bcf.web.app/
                        </a>
                    </p>
                </div>

                <div className="thoth-about-license-box">
                    <button
                        type="button"
                        className="thoth-about-license-toggle"
                        onClick={() => {
                            this.licenseExpanded = !this.licenseExpanded;
                            this.update();
                        }}
                    >
                        <span>{this.licenseExpanded ? '▾' : '▸'}</span>
                        <span>License (Copyright &copy; 2026 Abhishek Mitra)</span>
                    </button>
                    {this.licenseExpanded && (
                        <pre className="thoth-about-license-pre">{THOTH_LICENSE_SUMMARY}</pre>
                    )}
                </div>

                {this.renderExtensions()}
            </div>
        );
    }
}
