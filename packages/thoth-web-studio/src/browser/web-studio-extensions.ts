import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

@injectable()
export class LiveReloadExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-live-reload',
            name: 'Live Reload / Hotwire Engine',
            description: 'Chokidar + WebSocket hot-reload & Java incremental compile (Maven/Gradle/Spring Boot DevTools) server.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}

@injectable()
export class JsTsFormatterExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-jsts-formatter',
            name: 'JS/TS Prettier & TypeScript Diagnostics',
            description: 'Programmatic Prettier formatting and TypeScript compiler diagnostics for JS/TS/CSS/HTML/JSON.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            dependencies: ['@thoth/lang-jsts'],
            licensePolicy: { tier: 'free' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}

@injectable()
export class InternalBrowserExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-browser',
            name: 'Thoth Internal Chromium Browser',
            description: 'Embedded Chromium webview with Desktop/Tablet/Mobile viewports, Live Reload sync, and console error bridge.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}

@injectable()
export class EndpointStudioExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-endpoint-studio',
            name: 'Full-Stack Endpoint & DTO Studio',
            description: 'Scans Spring/Express/Next.js routes, executes REST calls, and converts Java DTOs to TypeScript fetch clients.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}

@injectable()
export class TestExplorerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-test-explorer',
            name: 'Unified Java & JS Test Explorer',
            description: 'Runs Maven/Gradle/Vitest/Node tests and renders pass/fail/duration suites with stack traces.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}
