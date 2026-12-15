import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    INFRA_STUDIO_SERVICE_PATH,
    ThothInfraStudioBackendService
} from '../common/infra-studio-protocol';
import { ThothInfraStudioBackendImpl } from './infra-studio-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothInfraStudioBackendImpl).toSelf().inSingletonScope();
    bind(ThothInfraStudioBackendService).toService(ThothInfraStudioBackendImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler(INFRA_STUDIO_SERVICE_PATH, () =>
            ctx.container.get(ThothInfraStudioBackendService)
        )
    ).inSingletonScope();
});
