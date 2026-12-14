import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    AI_CORE_SERVICE_PATH,
    ThothAiCoreBackendService
} from '../common/ai-types';
import { ThothAiCoreBackendServiceImpl } from './ai-core-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothAiCoreBackendServiceImpl).toSelf().inSingletonScope();
    bind(ThothAiCoreBackendService).toService(ThothAiCoreBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(AI_CORE_SERVICE_PATH, () =>
            ctx.container.get<ThothAiCoreBackendService>(ThothAiCoreBackendService)
        )
    ).inSingletonScope();
});
