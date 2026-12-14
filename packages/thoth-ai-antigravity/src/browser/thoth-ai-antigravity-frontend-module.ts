import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    ANTIGRAVITY_SERVICE_PATH,
    AntigravityBackendService,
    AntigravityFrontendClient
} from '../common/antigravity-protocol';
import { ThothAntigravityWidget } from './thoth-antigravity-widget';
import { ThothAntigravityContribution } from './thoth-antigravity-contribution';
import '../../src/browser/style/antigravity.css';

export default new ContainerModule(bind => {
    bind(ThothAntigravityWidget).toSelf().inSingletonScope();

    bind(AntigravityBackendService).toDynamicValue(ctx => {
        const client: AntigravityFrontendClient = {
            onStreamDelta: (runId, text) =>
                ctx.container.get(ThothAntigravityWidget).handleStreamDelta(runId, text),
            onReasoningDelta: (runId, text) =>
                ctx.container.get(ThothAntigravityWidget).handleReasoningDelta(runId, text),
            onToolEvent: (runId, ev) =>
                ctx.container.get(ThothAntigravityWidget).handleToolEvent(runId, ev),
            onCommandApprovalRequest: (runId, approvalId, cmd) =>
                ctx.container.get(ThothAntigravityWidget).handleCommandApprovalRequest(runId, approvalId, cmd)
        };
        return WebSocketConnectionProvider.createProxy<AntigravityBackendService>(
            ctx.container,
            ANTIGRAVITY_SERVICE_PATH,
            client
        );
    }).inSingletonScope();

    bindViewContribution(bind, ThothAntigravityContribution);
    bind(ThothExtensionContribution).toService(ThothAntigravityContribution);
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothAntigravityWidget.ID,
        createWidget: () => ctx.container.get(ThothAntigravityWidget)
    })).inSingletonScope();
});
