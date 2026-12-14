import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    GIT_STUDIO_SERVICE_PATH,
    GitStudioBackendService
} from '../common/git-studio-protocol';
import { GitStudioBackendServiceImpl } from './git-studio-backend-impl';

export default new ContainerModule(bind => {
    bind(GitStudioBackendServiceImpl).toSelf().inSingletonScope();
    bind(GitStudioBackendService).toService(GitStudioBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(GIT_STUDIO_SERVICE_PATH, () =>
            ctx.container.get<GitStudioBackendService>(GitStudioBackendService)
        )
    ).inSingletonScope();
});
