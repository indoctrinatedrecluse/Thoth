import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution } from '@theia/core/lib/common';
import { FrontendApplicationContribution, KeybindingContribution } from '@theia/core/lib/browser';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ALL_STACK_EXTENSIONS } from './stack-extensions';
import { ThothLangStacksContribution } from './thoth-lang-stacks-contribution';

export default new ContainerModule(bind => {
    bind(ThothLangStacksContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothLangStacksContribution);
    bind(CommandContribution).toService(ThothLangStacksContribution);
    bind(KeybindingContribution).toService(ThothLangStacksContribution);

    for (const Ext of ALL_STACK_EXTENSIONS) {
        bind(Ext).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(Ext);
    }
});
