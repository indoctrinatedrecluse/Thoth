import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    AI_CHAT_SERVICE_PATH,
    AiChatBackendService,
    AiChatFrontendClient
} from '../common/ai-chat-protocol';
import { AiChatBackendServiceImpl } from './ai-chat-backend-impl';

export default new ContainerModule(bind => {
    bind(AiChatBackendServiceImpl).toSelf().inSingletonScope();
    bind(AiChatBackendService).toService(AiChatBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler<AiChatFrontendClient>(AI_CHAT_SERVICE_PATH, client => {
            const service = ctx.container.get<AiChatBackendService>(AiChatBackendService);
            service.setClient(client);
            return service;
        })
    ).inSingletonScope();
});
