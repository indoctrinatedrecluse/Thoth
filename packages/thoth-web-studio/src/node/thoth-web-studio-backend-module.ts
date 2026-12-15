import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    ThothWebStudioBackendService,
    WEB_STUDIO_SERVICE_PATH
} from '../common/web-studio-protocol';
import { ThothWebStudioBackendImpl } from './web-studio-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothWebStudioBackendImpl).toSelf().inSingletonScope();
    bind(ThothWebStudioBackendService).toService(ThothWebStudioBackendImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler(WEB_STUDIO_SERVICE_PATH, () =>
            ctx.container.get(ThothWebStudioBackendService)
        )
    ).inSingletonScope();
});
