import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import { ThothMarkdownLanguageExtension } from './thoth-markdown-language-extension';
import { ThothMarkdownPreviewWidget } from './thoth-markdown-preview-widget';
import { ThothMarkdownPreviewContribution } from './thoth-markdown-preview-contribution';
import '../../src/browser/style/markdown-preview.css';

export default new ContainerModule(bind => {
    bind(ThothMarkdownLanguageExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothMarkdownLanguageExtension);

    bindViewContribution(bind, ThothMarkdownPreviewContribution);
    bind(ThothMarkdownPreviewWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothMarkdownPreviewWidget.ID,
        createWidget: () => ctx.container.get(ThothMarkdownPreviewWidget)
    })).inSingletonScope();
});
