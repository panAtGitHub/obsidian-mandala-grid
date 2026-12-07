import { writable } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    renderMarkdownContent: vi.fn(() => undefined),
}));

vi.mock(
    'src/view/actions/markdown-preview/helpers/render-markdown-content',
    () => ({
        renderMarkdownContent: mocks.renderMarkdownContent,
    }),
);

import { createMarkdownPreviewAction } from 'src/view/actions/markdown-preview/markdown-preview-action';

describe('markdown-preview-action', () => {
    beforeEach(() => {
        mocks.renderMarkdownContent.mockReset();
    });

    it('renders committed content and follows committed store updates', () => {
        const content = writable('committed');
        const runtime = {
            app: {} as never,
            component: {} as never,
            getSourcePath: () => 'mock.md',
            contentForNode: vi.fn(() => content),
        };
        const action = createMarkdownPreviewAction(runtime);
        const element = {} as HTMLElement;

        const binding = action(element, 'node-1');

        expect(runtime.contentForNode).toHaveBeenCalledWith('node-1');
        expect(mocks.renderMarkdownContent).toHaveBeenCalledWith(
            expect.objectContaining({ content: 'committed' }),
        );

        binding?.update?.('node-1');
        content.set('next committed');

        expect(mocks.renderMarkdownContent).toHaveBeenCalledWith(
            expect.objectContaining({ content: 'next committed' }),
        );
    });

    it('passes the day-plan heading fast path decision to the renderer', () => {
        const content = writable('### 深度工作');
        const runtime = {
            app: {} as never,
            component: {} as never,
            getSourcePath: () => 'mock.md',
            contentForNode: vi.fn(() => content),
            allowPlainHeading: () => true,
        };

        createMarkdownPreviewAction(runtime)({} as HTMLElement, 'node-1');

        expect(mocks.renderMarkdownContent).toHaveBeenCalledWith(
            expect.objectContaining({
                allowPlainHeading: true,
                content: '### 深度工作',
            }),
        );
    });
});
