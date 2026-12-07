import { MarkdownRenderer, type App, type Component } from 'obsidian';
import { formatText } from 'src/view/actions/markdown-preview/helpers/format-text';
import { markHiddenInfoElements } from 'src/view/actions/markdown-preview/helpers/mark-hidden-info-elements';
import { rememberRenderedMarkdown } from 'src/view/actions/markdown-preview/helpers/rendered-markdown-registry';

type RenderMarkdownContentOptions = {
    app: App;
    content: string;
    element: HTMLElement;
    sourcePath: string;
    component: Component;
    applyFormatText?: boolean;
    allowPlainHeading?: boolean;
    onAfterRender?: (element: HTMLElement) => void;
};

const PLAIN_HEADING_TEXT_RE = /^[^\\`*_~[\]()<>{}!|#%^\r\n]+$/u;

export type PlainHeading = {
    level: 2 | 3;
    text: string;
};

export const parsePlainHeading = (content: string): PlainHeading | null => {
    const normalized = content.replace(/\r\n?/gu, '\n').trim();
    const match = normalized.match(/^(#{2,3})[ \t]+(.+?)\s*$/u);
    if (!match) return null;
    const text = match[2]?.trim();
    if (!text || !PLAIN_HEADING_TEXT_RE.test(text)) return null;
    return {
        level: match[1]?.length === 2 ? 2 : 3,
        text,
    };
};

export const renderMarkdownContent = async ({
    app,
    content,
    element,
    sourcePath,
    component,
    applyFormatText = true,
    allowPlainHeading = false,
    onAfterRender,
}: RenderMarkdownContentOptions) => {
    element.empty();

    const markdown =
        applyFormatText && content.length > 0 ? formatText(content) : content;
    if (!markdown) return;

    rememberRenderedMarkdown(element, markdown);
    const plainHeading = allowPlainHeading ? parsePlainHeading(content) : null;
    if (plainHeading) {
        const heading = element.createEl(`h${plainHeading.level}`);
        heading.textContent = plainHeading.text;
        markHiddenInfoElements(element);
        onAfterRender?.(element);
        return;
    }
    await MarkdownRenderer.render(
        app,
        markdown,
        element,
        sourcePath,
        component,
    );
    markHiddenInfoElements(element);
    onAfterRender?.(element);
};
