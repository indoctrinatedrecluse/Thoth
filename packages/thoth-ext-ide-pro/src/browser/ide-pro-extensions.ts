import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

@injectable()
export class PackageInspectorExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-package-inspector',
            name: 'Thoth Dependency & Package Inspector',
            description: 'Inspects npm (package.json), Maven (pom.xml), and Gradle dependencies and checks outdated/tree.',
            kind: 'build',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class ProcessMonitorExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-process-monitor',
            name: 'Thoth JVM & Node Process Monitor',
            description: 'Lists live JVM (jps) and Node.js processes with PID, memory, and termination controls.',
            kind: 'debug',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class ConstellationGraphExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-constellation-graph',
            name: 'Thoth Call & Import Constellation',
            description: 'Interactive SVG dependency constellation graph for Java & JS/TS workspaces.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class JvmTelemetryExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-jvm-telemetry',
            name: 'Thoth Live Memory Sparklines',
            description: 'Real-time SVG memory sparkline dashboard for running JVM and Node.js processes.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}
