import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { KeybindingContribution } from '@theia/core/lib/browser';
import { ThothEditorQolContribution } from './thoth-editor-qol-contribution';
import {
    ThothDocumentationModalDialog,
    ThothKeybindingsModalDialog
} from './thoth-help-modals';
import '../../src/browser/style/thoth-modals.css';

export default new ContainerModule(bind => {
    bind(ThothDocumentationModalDialog).toSelf().inSingletonScope();
    bind(ThothKeybindingsModalDialog).toSelf().inSingletonScope();

    bind(ThothEditorQolContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(ThothEditorQolContribution);
    bind(MenuContribution).toService(ThothEditorQolContribution);
    bind(KeybindingContribution).toService(ThothEditorQolContribution);
});
