import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    API_STUDIO_SERVICE_PATH,
    ThothApiStudioBackendService
} from '../common/api-studio-protocol';
import { ThothApiStudioBackendImpl } from './api-studio-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothApiStudioBackendImpl).toSelf().inSingletonScope();
    bind(ThothApiStudioBackendService).toService(ThothApiStudioBackendImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler(API_STUDIO_SERVICE_PATH, () =>
            ctx.container.get(ThothApiStudioBackendService)
        )
    ).inSingletonScope();
});
