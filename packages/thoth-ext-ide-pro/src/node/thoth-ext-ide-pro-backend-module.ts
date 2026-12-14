import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    IDE_PRO_SERVICE_PATH,
    ThothIdeProBackendService
} from '../common/ide-pro-protocol';
import { ThothIdeProBackendServiceImpl } from './ide-pro-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothIdeProBackendServiceImpl).toSelf().inSingletonScope();
    bind(ThothIdeProBackendService).toService(ThothIdeProBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(IDE_PRO_SERVICE_PATH, () =>
            ctx.container.get<ThothIdeProBackendService>(ThothIdeProBackendService)
        )
    ).inSingletonScope();
});
