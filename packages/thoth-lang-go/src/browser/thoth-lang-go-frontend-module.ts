import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothGoLanguageExtension } from './thoth-go-language-extension';

export default new ContainerModule(bind => {
    bind(ThothGoLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothGoLanguageExtension);
});
