import type { ThemeTone } from 'src/mandala-display/contrast/readable-text-tone';
import { resolvePinnedItemColorStyle } from 'src/mandala-display/policies/pinned-item-color-style';

export const getSidebarThemeTone = (): ThemeTone =>
    activeDocument.body.classList.contains('theme-dark') ? 'dark' : 'light';

export const getSidebarThemeUnderlayColor = () =>
    window
        .getComputedStyle(activeDocument.body)
        .getPropertyValue('--background-primary')
        .trim();

export const resolveSidebarCardStyle = (
    section: string,
    colors: Record<string, string>,
    opacity: number,
) =>
    resolvePinnedItemColorStyle({
        section,
        sectionColorsBySection: colors,
        colorIndicatorOpacity: opacity,
        themeTone: getSidebarThemeTone(),
        themeUnderlayColor: getSidebarThemeUnderlayColor(),
    });
