import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    ANTIGRAVITY_SERVICE_PATH,
    AntigravityBackendService,
    AntigravityFrontendClient
} from '../common/antigravity-protocol';
import { AntigravityBackendServiceImpl } from './antigravity-backend-impl';

export default new ContainerModule(bind => {
    bind(AntigravityBackendServiceImpl).toSelf().inSingletonScope();
    bind(AntigravityBackendService).toService(AntigravityBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler<AntigravityFrontendClient>(ANTIGRAVITY_SERVICE_PATH, client => {
            const svc = ctx.container.get<AntigravityBackendService>(AntigravityBackendService);
            svc.setClient(client);
            return svc;
        })
    ).inSingletonScope();
});
