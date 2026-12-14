import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    FUNCTIONAL_SERVICE_PATH,
    ThothFunctionalBackendService
} from '../common/functional-protocol';
import { ThothFunctionalBackendServiceImpl } from './functional-backend-impl';

export default new ContainerModule(bind => {
    bind(ThothFunctionalBackendServiceImpl).toSelf().inSingletonScope();
    bind(ThothFunctionalBackendService).toService(ThothFunctionalBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(FUNCTIONAL_SERVICE_PATH, () =>
            ctx.container.get<ThothFunctionalBackendService>(ThothFunctionalBackendService)
        )
    ).inSingletonScope();
});
