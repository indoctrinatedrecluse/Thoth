import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    THEIA_INTEGRATIONS_PATH,
    ThothTheiaIntegrationsBackend
} from '../common/theia-integrations-protocol';
import { ThothTheiaIntegrationsBackendImpl } from './theia-integrations-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothTheiaIntegrationsBackendImpl).toSelf().inSingletonScope();
    bind(ThothTheiaIntegrationsBackend).toService(ThothTheiaIntegrationsBackendImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler(THEIA_INTEGRATIONS_PATH, () =>
            ctx.container.get(ThothTheiaIntegrationsBackend)
        )
    ).inSingletonScope();
});
