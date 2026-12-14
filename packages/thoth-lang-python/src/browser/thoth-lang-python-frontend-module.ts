import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothPythonLanguageExtension } from './thoth-python-language-extension';

export default new ContainerModule(bind => {
    bind(ThothPythonLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothPythonLanguageExtension);
});
