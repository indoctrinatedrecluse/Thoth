import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, RpcConnectionHandler } from '@theia/core/lib/common/messaging';
import {
    COMPILER_DETECTION_PATH,
    CompilerDetectionService
} from '../common/compiler-detection-protocol';
import {
    LICENSE_SERVICE_PATH,
    ThothLicenseBackendService
} from '../common/license-protocol';
import { CompilerDetectionServiceImpl } from './compiler-detection-service-impl';
import { ThothLicenseBackendServiceImpl } from './license-service-impl';

export default new ContainerModule(bind => {
    bind(CompilerDetectionServiceImpl).toSelf().inSingletonScope();
    bind(CompilerDetectionService).toService(CompilerDetectionServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(COMPILER_DETECTION_PATH, () =>
            ctx.container.get<CompilerDetectionService>(CompilerDetectionService)
        )
    ).inSingletonScope();

    bind(ThothLicenseBackendServiceImpl).toSelf().inSingletonScope();
    bind(ThothLicenseBackendService).toService(ThothLicenseBackendServiceImpl);
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new RpcConnectionHandler(LICENSE_SERVICE_PATH, () =>
            ctx.container.get<ThothLicenseBackendService>(ThothLicenseBackendService)
        )
    ).inSingletonScope();
});
