import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    IDE_PRO_SERVICE_PATH,
    ThothIdeProBackendService
} from '../common/ide-pro-protocol';
import {
    ConstellationGraphExtension,
    JvmTelemetryExtension,
    PackageInspectorExtension,
    ProcessMonitorExtension
} from './ide-pro-extensions';
import { ThothIdeProWidget } from './thoth-ide-pro-widget';
import { ThothIdeProContribution } from './thoth-ide-pro-contribution';
import '../../src/browser/style/ide-pro.css';

export default new ContainerModule(bind => {
    bind(ThothIdeProBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<ThothIdeProBackendService>(
            ctx.container,
            IDE_PRO_SERVICE_PATH
        )
    ).inSingletonScope();

    const exts = [
        PackageInspectorExtension,
        ProcessMonitorExtension,
        ConstellationGraphExtension,
        JvmTelemetryExtension
    ];
    for (const Ext of exts) {
        bind(Ext).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(Ext);
    }

    bindViewContribution(bind, ThothIdeProContribution);
    bind(ThothIdeProWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothIdeProWidget.ID,
        createWidget: () => ctx.container.get(ThothIdeProWidget)
    })).inSingletonScope();
});
