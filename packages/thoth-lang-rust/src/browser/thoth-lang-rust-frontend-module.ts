import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothRustLanguageExtension } from './thoth-rust-language-extension';

export default new ContainerModule(bind => {
    bind(ThothRustLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothRustLanguageExtension);
});
