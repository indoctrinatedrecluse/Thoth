import { ContainerModule, injectable } from '@theia/core/shared/inversify';
import {
    bindViewContribution,
    FrontendApplicationContribution,
    WidgetFactory
} from '@theia/core/lib/browser';
import { AboutDialog } from '@theia/core/lib/browser/about-dialog';
import { ThothAboutDialog } from './thoth-about-dialog';
import { ThothBackdropManager } from './thoth-backdrop-manager';
import { ThothCanvasContribution } from './thoth-canvas-contribution';
import { ThothCanvasWidget } from './thoth-canvas-widget';
import '../../src/browser/style/thoth-obsidian-gold.css';

@injectable()
export class ThothThemeContribution implements FrontendApplicationContribution {
    onStart(): void {
        document.body.classList.add('thoth-theme-active');
    }
}

export default new ContainerModule((bind, _unbind, _isBound, rebind) => {
    bind(ThothThemeContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothThemeContribution);

    rebind(AboutDialog).to(ThothAboutDialog).inSingletonScope();

    bind(ThothBackdropManager).toSelf().inSingletonScope();
    bindViewContribution(bind, ThothCanvasContribution);
    bind(FrontendApplicationContribution).toService(ThothCanvasContribution);
    bind(ThothCanvasWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothCanvasWidget.ID,
        createWidget: () => ctx.container.get(ThothCanvasWidget)
    })).inSingletonScope();
});
