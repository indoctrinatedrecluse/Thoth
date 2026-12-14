import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothJavaLanguageExtension } from './thoth-java-language-extension';

export default new ContainerModule(bind => {
    bind(ThothJavaLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothJavaLanguageExtension);
});
