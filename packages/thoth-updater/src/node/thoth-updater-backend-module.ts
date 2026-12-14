import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    ThothUpdaterBackendService,
    ThothUpdaterFrontendClient,
    UPDATER_SERVICE_PATH
} from '../common/updater-protocol';
import { ThothUpdaterBackendServiceImpl } from './updater-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothUpdaterBackendServiceImpl).toSelf().inSingletonScope();
    bind(ThothUpdaterBackendService).toService(ThothUpdaterBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler<ThothUpdaterFrontendClient>(UPDATER_SERVICE_PATH, client => {
            const svc = ctx.container.get<ThothUpdaterBackendService>(ThothUpdaterBackendService);
            svc.setClient(client);
            return svc;
        })
    ).inSingletonScope();
});
