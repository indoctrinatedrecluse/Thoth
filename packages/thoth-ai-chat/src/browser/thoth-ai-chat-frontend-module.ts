import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    AI_CHAT_SERVICE_PATH,
    AiChatBackendService,
    AiChatFrontendClient
} from '../common/ai-chat-protocol';
import { ThothAiChatWidget } from './thoth-ai-chat-widget';
import { ThothAiChatContribution } from './thoth-ai-chat-contribution';

export default new ContainerModule(bind => {
    bind(ThothAiChatWidget).toSelf().inSingletonScope();

    bind(AiChatBackendService).toDynamicValue(ctx => {
        const client: AiChatFrontendClient = {
            onStreamDelta: (runId, text) =>
                ctx.container.get(ThothAiChatWidget).handleStreamDelta(runId, text),
            onReasoningDelta: (runId, text) =>
                ctx.container.get(ThothAiChatWidget).handleReasoningDelta(runId, text),
            onToolEvent: (runId, ev) =>
                ctx.container.get(ThothAiChatWidget).handleToolEvent(runId, ev),
            onCommandApprovalRequest: (runId, approvalId, cmd) =>
                ctx.container.get(ThothAiChatWidget).handleCommandApprovalRequest(runId, approvalId, cmd)
        };
        return WebSocketConnectionProvider.createProxy<AiChatBackendService>(
            ctx.container,
            AI_CHAT_SERVICE_PATH,
            client
        );
    }).inSingletonScope();

    bindViewContribution(bind, ThothAiChatContribution);
    bind(ThothExtensionContribution).toService(ThothAiChatContribution);
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothAiChatWidget.ID,
        createWidget: () => ctx.container.get(ThothAiChatWidget)
    })).inSingletonScope();
});
