import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    JAVA_IDE_SERVICE_PATH,
    JavaIdeBackendService
} from '../common/java-ide-protocol';
import { JavaIdeBackendServiceImpl } from './java-ide-backend-impl';

export default new ContainerModule(bind => {
    bind(JavaIdeBackendServiceImpl).toSelf().inSingletonScope();
    bind(JavaIdeBackendService).toService(JavaIdeBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(JAVA_IDE_SERVICE_PATH, () =>
            ctx.container.get<JavaIdeBackendService>(JavaIdeBackendService)
        )
    ).inSingletonScope();
});
