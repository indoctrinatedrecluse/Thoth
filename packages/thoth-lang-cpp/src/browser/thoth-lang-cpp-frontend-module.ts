import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothCppLanguageExtension } from './thoth-cpp-language-extension';

export default new ContainerModule(bind => {
    bind(ThothCppLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothCppLanguageExtension);
});
