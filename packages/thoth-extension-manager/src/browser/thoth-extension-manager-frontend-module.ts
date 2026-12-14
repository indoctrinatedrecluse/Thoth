import { ContainerModule } from '@theia/core/shared/inversify';
import {
    bindViewContribution,
    FrontendApplicationContribution,
    WidgetFactory
} from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import {
    COMPILER_DETECTION_PATH,
    CompilerDetectionService
} from '../common/compiler-detection-protocol';
import {
    LICENSE_SERVICE_PATH,
    ThothLicenseBackendService
} from '../common/license-protocol';
import { ConflictResolutionEngine } from '../common/conflict-resolution-engine';
import { ThothLicenseGateService } from '../common/license-gate';
import { ThothExtensionManagerService } from './thoth-extension-manager-service';
import { ThothExtensionManagerWidget } from './thoth-extension-manager-widget';
import { ThothExtensionManagerContribution } from './thoth-extension-manager-contribution';
import { ThothExtensionModalDialog } from './thoth-extension-modal-dialog';
import { ThothLicenseModalDialog } from './thoth-license-modal';
import '../../src/browser/style/extension-manager.css';

export default new ContainerModule(bind => {
    bind(ConflictResolutionEngine).toSelf().inSingletonScope();
    bind(ThothLicenseGateService).toSelf().inSingletonScope();

    bind(CompilerDetectionService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<CompilerDetectionService>(
            ctx.container,
            COMPILER_DETECTION_PATH
        )
    ).inSingletonScope();

    bind(ThothLicenseBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<ThothLicenseBackendService>(
            ctx.container,
            LICENSE_SERVICE_PATH
        )
    ).inSingletonScope();

    bind(ThothExtensionManagerService).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothExtensionManagerService);

    bind(ThothExtensionModalDialog).toSelf().inSingletonScope();
    bind(ThothLicenseModalDialog).toSelf().inSingletonScope();

    bindViewContribution(bind, ThothExtensionManagerContribution);
    bind(ThothExtensionManagerWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothExtensionManagerWidget.ID,
        createWidget: () => ctx.container.get(ThothExtensionManagerWidget)
    })).inSingletonScope();
});
