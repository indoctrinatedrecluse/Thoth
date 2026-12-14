import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothJsTsLanguageExtension } from './thoth-jsts-language-extension';

export default new ContainerModule(bind => {
    bind(ThothJsTsLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothJsTsLanguageExtension);
});
