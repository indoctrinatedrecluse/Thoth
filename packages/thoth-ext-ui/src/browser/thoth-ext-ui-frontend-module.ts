import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution } from '@theia/core/lib/common';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    AmbientShaderAuraExtension,
    FileMetaStatusExtension,
    MinimapLensExtension,
    MythosThemeSwitcherExtension,
    NotificationToastStylerExtension,
    QuickCommandDockExtension,
    ScalesStatusBarExtension,
    ScribeFocusTimerExtension,
    TabBadgesExtension,
    TerminalPresetsExtension,
    ZenPaneDimmerExtension
} from './ui-extensions';
import '../../src/browser/style/thoth-ui-extensions.css';

export default new ContainerModule(bind => {
    const uiExtensions = [
        ScalesStatusBarExtension,
        FileMetaStatusExtension,
        AmbientShaderAuraExtension,
        MythosThemeSwitcherExtension,
        MinimapLensExtension,
        TabBadgesExtension,
        NotificationToastStylerExtension,
        TerminalPresetsExtension,
        ScribeFocusTimerExtension,
        QuickCommandDockExtension,
        ZenPaneDimmerExtension
    ];

    for (const ExtClass of uiExtensions) {
        bind(ExtClass).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(ExtClass);
    }

    bind(CommandContribution).toService(MythosThemeSwitcherExtension);
    bind(CommandContribution).toService(TerminalPresetsExtension);
    bind(CommandContribution).toService(ScribeFocusTimerExtension);
});
