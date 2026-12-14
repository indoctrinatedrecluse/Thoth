import { ContainerModule } from '@theia/core/shared/inversify';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    ConfigLanguageExtension,
    KotlinLanguageExtension,
    ScalaLanguageExtension,
    ShellLanguageExtension,
    SqlLanguageExtension,
    ZigLanguageExtension
} from './extra-languages';

export default new ContainerModule(bind => {
    const langs = [
        KotlinLanguageExtension,
        ScalaLanguageExtension,
        ZigLanguageExtension,
        SqlLanguageExtension,
        ConfigLanguageExtension,
        ShellLanguageExtension
    ];
    for (const Lang of langs) {
        bind(Lang).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(Lang);
    }
});
