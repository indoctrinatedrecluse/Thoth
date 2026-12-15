import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

@injectable()
export class ThothApiStudioExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-api-studio',
            name: 'Thoth API Studio (Postman / Insomnia)',
            description: 'Feature-packed HTTP client with collections, {{env}} variables, Bearer/Basic/API-Key auth, cookies, response inspector, and cURL export.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }

    activate(_ctx: ThothExtensionContext): void {
        // Registered via Theia DI
    }
}
