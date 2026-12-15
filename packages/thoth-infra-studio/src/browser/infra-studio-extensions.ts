import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

@injectable()
export class DbStudioExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-db-studio',
            name: 'Database & SQL Studio',
            description: 'SQLite (native node:sqlite), PostgreSQL, and MySQL schema explorer & inline SQL runner.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.2.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}

@injectable()
export class DockerStudioExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-docker-studio',
            name: 'Docker & Compose Studio',
            description: 'Live Docker container controls, log tailing, and docker compose up/down orchestration.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.2.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            compilerProbes: [{ id: 'docker', name: 'Docker CLI', executables: ['docker'], versionArgs: ['--version'] }],
            licensePolicy: { tier: 'pro' }
        };
    }
    activate(_ctx: ThothExtensionContext): void {}
}
