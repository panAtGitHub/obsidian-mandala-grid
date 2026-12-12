import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
    deleteSectionSessionTempFile,
    getSectionContentBySection,
    applySectionPatch,
    loggerErrorMock,
    setViewTypeMock,
} = vi.hoisted(() => ({
    deleteSectionSessionTempFile: vi.fn(async () => {}),
    getSectionContentBySection: vi.fn(),
    applySectionPatch: vi.fn(),
    loggerErrorMock: vi.fn(),
    setViewTypeMock: vi.fn(),
}));

vi.mock('obsidian', async (importOriginal) => {
    class MarkdownView {
        editor: {
            setCursor: ReturnType<typeof vi.fn>;
            scrollIntoView: ReturnType<typeof vi.fn>;
            focus: ReturnType<typeof vi.fn>;
            getCursor: ReturnType<typeof vi.fn>;
            getValue: ReturnType<typeof vi.fn>;
            lastLine: ReturnType<typeof vi.fn>;
            getLine: ReturnType<typeof vi.fn>;
        };
        containerEl: {
            querySelector: ReturnType<typeof vi.fn>;
        };

        constructor() {
            this.editor = {
                setCursor: vi.fn(),
                scrollIntoView: vi.fn(),
                focus: vi.fn(),
                getCursor: vi.fn(),
                getValue: vi.fn(),
                lastLine: vi.fn(),
                getLine: vi.fn(),
            };
            this.containerEl = {
                querySelector: vi.fn(() => null),
            };
        }

        getMode() {
            return 'source';
        }

        async setState() {}

        getState() {
            return {};
        }
    }

    return {
        parseYaml: (await importOriginal<typeof import('obsidian')>())
            .parseYaml,
        getLanguage: () => 'zh',
        MarkdownView,
        Notice: class {},
        TFile: class TFile {
            path = '';
        },
    };
});

vi.mock(
    'src/obsidian/helpers/inline-editor/delete-section-session-temp-file',
    () => ({
        deleteSectionSessionTempFile,
    }),
);
vi.mock('src/mandala-display/logic/apply-section-patch', () => ({
    getSectionContentBySection,
    applySectionPatch,
}));
vi.mock('src/shared/helpers/logger', () => ({
    logger: {
        warn: vi.fn(),
        error: loggerErrorMock,
    },
}));
vi.mock('src/mandala-settings/state/actions/set-view-type', () => ({
    setViewType: setViewTypeMock,
}));
vi.mock('src/view/view', () => ({
    MANDALA_VIEW_TYPE: 'mandala-grid',
}));

import { MarkdownView, TFile } from 'obsidian';
import { startSectionNativeEditorSession } from 'src/obsidian/helpers/inline-editor/section-native-editor-session';

const createMarkdownViewMock = () =>
    new (MarkdownView as unknown as { new (): MarkdownView })();

const createTFileMock = (path: string) => {
    const file = new (TFile as unknown as { new (): TFile })();
    Object.assign(file, { path });
    return file;
};

let viewSequence = 0;

const createView = ({
    sectionContent,
    variant = 'default',
    editorReadyDelayMs,
    initialEditorContent = '',
    leftSidebarState,
    mobileSavedSearchReturn,
}: {
    sectionContent: string;
    variant?: 'default' | 'day-plan';
    editorReadyDelayMs?: number | null;
    initialEditorContent?: string;
    leftSidebarState?: {
        leftSidebarMode: 'cards' | 'search';
        leftSidebarCardDisplay: 'summary' | 'full';
        leftSidebarPinnedSortMode: 'section' | 'color' | 'colored';
        leftSidebarSearchKey: string;
    };
    mobileSavedSearchReturn?: object;
}) => {
    const markdownView = createMarkdownViewMock();
    const sourceFile = createTFileMock(`daily-${++viewSequence}.md`);
    const createdFiles = new Map<string, TFile>();
    const createdContents = new Map<string, string>();
    const saveCallbacks: Array<() => unknown> = [];
    let editorValue = sectionContent;
    let sourceMarkdown = `<!--section: 1-->root\n<!--section: 1.1-->\n${sectionContent}`;
    let editorCursor = { line: 0, ch: 0 };
    const readMock = vi.fn(async (file: TFile) => {
        if (file.path === sourceFile.path) {
            return sourceMarkdown;
        }
        return createdContents.get(file.path) ?? sectionContent;
    });
    const createFolderMock = vi.fn(async () => {});
    const createFileMock = vi.fn(async (path: string, content: string) => {
        const file = createTFileMock(path);
        createdFiles.set(path, file);
        createdContents.set(path, content);
        getSectionContentBySection.mockReturnValue(sectionContent);
        return file;
    });
    const getAbstractFileByPathMock = vi.fn((path: string) => {
        if (path === sourceFile.path) return sourceFile;
        return createdFiles.get(path) ?? null;
    });
    const listMock = vi.fn(async () => ({ files: [], folders: [] }));
    const rmdirMock = vi.fn(async () => {});
    const writeMetadataMock = vi.fn(
        async (_path: string, _content: string) => {},
    );
    const removeMetadataMock = vi.fn(async (_path: string) => {});
    const setCursorMock = vi.fn((cursor: { line: number; ch: number }) => {
        const lines = editorValue.split('\n');
        const line = lines[cursor.line];
        if (line === undefined || cursor.ch < 0 || cursor.ch > line.length) {
            throw new Error(`cursor out of range: ${JSON.stringify(cursor)}`);
        }
        editorCursor = cursor;
    });
    const focusMock = vi.fn();
    const modifyMock = vi.fn(async (_file: TFile, _data: string) => {});
    let sourceLeaf: {
        view: unknown;
        getViewState: ReturnType<typeof vi.fn>;
        openFile: ReturnType<typeof vi.fn>;
        setViewState: ReturnType<typeof vi.fn>;
        setEphemeralState: ReturnType<typeof vi.fn>;
    };
    const openFileMock = vi.fn(async (file: TFile) => {
        Object.assign(markdownView, { file });
        sourceLeaf.view = markdownView;
        const openedContent = createdContents.get(file.path) ?? editorValue;
        if (editorReadyDelayMs === undefined) {
            editorValue = openedContent;
        } else {
            editorValue = initialEditorContent;
            if (editorReadyDelayMs !== null) {
                window.setTimeout(() => {
                    editorValue = openedContent;
                }, editorReadyDelayMs);
            }
        }
    });
    const setViewStateMock = vi.fn(async () => {
        sourceLeaf.view = { getState: () => ({}) };
    });
    const setEphemeralStateMock = vi.fn<[unknown], void>();
    const setActiveLeafMock = vi.fn();
    const getLeafMock = vi.fn();
    markdownView.editor.setCursor = setCursorMock;
    markdownView.setEphemeralState = focusMock;
    markdownView.editor.getCursor = vi.fn(() => editorCursor);
    markdownView.editor.getValue = vi.fn(() => editorValue);
    markdownView.editor.lastLine = vi.fn(
        () => editorValue.split('\n').length - 1,
    );
    markdownView.editor.getLine = vi.fn(
        (line: number) => editorValue.split('\n')[line] ?? '',
    );
    Object.assign(markdownView.containerEl, {
        querySelector: vi.fn((selector: string) =>
            selector === '.view-actions'
                ? { querySelector: vi.fn(() => null) }
                : null,
        ),
    });
    Object.assign(markdownView, {
        addAction: vi.fn(
            (_icon: string, _title: string, callback: () => unknown) => {
                saveCallbacks.push(callback);
                return { setAttr: vi.fn() };
            },
        ),
    });
    const vault = {
        read: readMock,
        modify: modifyMock,
        process: async (file: TFile, update: (markdown: string) => string) => {
            await modifyMock(file, update(await readMock(file)));
        },
        createFolder: createFolderMock,
        create: createFileMock,
        getAbstractFileByPath: getAbstractFileByPathMock,
        adapter: {
            list: listMock,
            rmdir: rmdirMock,
            write: writeMetadataMock,
            remove: removeMetadataMock,
        },
    };
    sourceLeaf = {
        view: null as unknown,
        getViewState: vi.fn(() => ({
            type:
                sourceLeaf.view === markdownView ? 'markdown' : 'mandala-grid',
            state: { file: sourceFile.path },
        })),
        openFile: openFileMock,
        setViewState: setViewStateMock,
        setEphemeralState: setEphemeralStateMock,
    };
    const getLeavesOfTypeMock = vi.fn((viewType: string) => {
        if (viewType === 'mandala-grid') {
            return sourceLeaf.view === markdownView ? [] : [sourceLeaf];
        }
        if (viewType === 'markdown' && markdownView.file) {
            return sourceLeaf.view === markdownView ? [sourceLeaf] : [];
        }
        return [];
    });
    const view = {
        file: sourceFile,
        app: {
            vault,
            workspace: {
                getLeaf: getLeafMock,
                getLeavesOfType: getLeavesOfTypeMock,
                on: vi.fn(() => () => {}),
                setActiveLeaf: setActiveLeafMock,
            },
        },
        plugin: {
            registerEvent: vi.fn(),
        },
        leaf: sourceLeaf,
        documentStore: {
            getValue: () => ({
                sections: {
                    id_section: {
                        'node-1': '1.1',
                    },
                },
            }),
        },
        getMandalaSceneKey: () => ({
            viewKind: '3x3',
            variant,
        }),
        flushPendingSaves: vi.fn(async () => {}),
        captureMobileSavedSearchReturn: vi.fn(
            () => mobileSavedSearchReturn ?? null,
        ),
        viewStore: leftSidebarState
            ? { getValue: () => ({ ui: leftSidebarState }) }
            : undefined,
    };
    sourceLeaf.view = view;

    return {
        markdownView,
        createFileMock,
        sourceFile,
        setCursorMock,
        focusMock,
        setEditorValue: (value: string) => {
            editorValue = value;
        },
        setSourceMarkdown: (value: string) => {
            sourceMarkdown = value;
        },
        vault,
        view,
        saveCallbacks,
        openFileMock,
        getLeafMock,
        setEphemeralStateMock,
        setViewStateMock,
        setActiveLeafMock,
        modifyMock,
        writeMetadataMock,
        removeMetadataMock,
    };
};

describe('section-native-editor-session initial cursor placement', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        getSectionContentBySection.mockReset();
        applySectionPatch.mockReset();
    });

    it('waits for delayed body content before setting the cursor once', async () => {
        vi.useFakeTimers();
        const sectionContent = '### 09-12';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, setCursorMock, focusMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: 120,
        });
        const opening = startSectionNativeEditorSession(
            view as never,
            'node-1',
        );
        await vi.advanceTimersByTimeAsync(20);
        expect(setCursorMock).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(120);
        await opening;
        expect(setCursorMock).toHaveBeenCalledTimes(1);
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 0 });
        expect(focusMock).toHaveBeenCalledTimes(1);
    });

    it('waits even when stale editor text has a valid target position', async () => {
        vi.useFakeTimers();
        const sectionContent = '### 09-12\n正文';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, setCursorMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: 120,
            initialEditorContent: '### old\nprevious body',
        });
        const opening = startSectionNativeEditorSession(
            view as never,
            'node-1',
        );
        await vi.advanceTimersByTimeAsync(20);
        expect(setCursorMock).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(120);
        await opening;
        expect(setCursorMock).toHaveBeenCalledTimes(1);
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 2 });
    });

    it('stops waiting with an error when editor content never becomes ready', async () => {
        vi.useFakeTimers();
        const sectionContent = '### 09-12';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, setCursorMock, focusMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: null,
        });
        const opening = startSectionNativeEditorSession(
            view as never,
            'node-1',
        );
        await vi.advanceTimersByTimeAsync(1200);
        await opening;
        expect(setCursorMock).not.toHaveBeenCalled();
        expect(focusMock).not.toHaveBeenCalled();
        expect(loggerErrorMock).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'Native editor content did not become ready',
            }),
        );
    });

    it('accepts editor content with normalized Windows line endings', async () => {
        const sectionContent = '### 09-12\r\n正文';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, setCursorMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: null,
            initialEditorContent: '### 09-12\n正文',
        });
        await startSectionNativeEditorSession(view as never, 'node-1');
        expect(setCursorMock).toHaveBeenCalledTimes(1);
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 2 });
    });

    it('cancels a pending cursor handoff when the leaf view is replaced', async () => {
        vi.useFakeTimers();
        const sectionContent = '### 09-12';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, setCursorMock, focusMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: 120,
        });
        const opening = startSectionNativeEditorSession(
            view as never,
            'node-1',
        );
        await vi.advanceTimersByTimeAsync(20);
        view.leaf.view = createMarkdownViewMock();
        await vi.advanceTimersByTimeAsync(120);
        await opening;
        expect(setCursorMock).not.toHaveBeenCalled();
        expect(focusMock).not.toHaveBeenCalled();
        expect(loggerErrorMock).not.toHaveBeenCalled();
    });

    it('does not refocus after the user switches to another file while waiting', async () => {
        vi.useFakeTimers();
        const sectionContent = '### 09-12';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { view, markdownView, setCursorMock, focusMock } = createView({
            sectionContent,
            variant: 'day-plan',
            editorReadyDelayMs: 120,
        });
        const opening = startSectionNativeEditorSession(
            view as never,
            'node-1',
        );
        await vi.advanceTimersByTimeAsync(20);
        Object.assign(markdownView, { file: createTFileMock('another.md') });
        await vi.advanceTimersByTimeAsync(120);
        await opening;
        expect(setCursorMock).not.toHaveBeenCalled();
        expect(focusMock).not.toHaveBeenCalled();
        expect(loggerErrorMock).not.toHaveBeenCalled();
    });

    it('places the first day-plan edit cursor below the heading when only a heading exists', async () => {
        const sectionContent = '### 09-12';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { createFileMock, setCursorMock, view } = createView({
            sectionContent,
            variant: 'day-plan',
        });

        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(createFileMock).toHaveBeenCalledWith(
            expect.stringContaining('Mandala Grid Section Edit Sessions/'),
            '### 09-12\n\u200b',
        );
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 0 });
    });

    it('requests mobile input at the generated day-plan list marker', async () => {
        const sectionContent = '### 阅读';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const {
            view,
            setSourceMarkdown,
            focusMock,
            setCursorMock,
            createFileMock,
        } = createView({ sectionContent, variant: 'day-plan' });
        setSourceMarkdown(`---
mandala_day_plan:
  enabled: true
  year: 2026
  slots: {"1": 阅读}
mandala_cell_format:
  enabled: true
  dayPlanBody: unordered-list
---
<!--section: 1-->root
<!--section: 1.1-->
${sectionContent}`);

        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(createFileMock).toHaveBeenCalledWith(
            expect.any(String),
            '### 阅读\n- ',
        );
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 2 });
        expect(focusMock).toHaveBeenCalledWith({
            focus: true,
            focusOnMobile: true,
        });
        expect(setCursorMock.mock.invocationCallOrder[0]).toBeLessThan(
            focusMock.mock.invocationCallOrder[0],
        );
    });

    it('hands native editor focus over once after opening in source mode', async () => {
        const sectionContent = '### 14-18 沟通琐事\n- 好';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { focusMock, openFileMock, setCursorMock, view } = createView({
            sectionContent,
            variant: 'day-plan',
        });

        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(openFileMock).toHaveBeenCalledWith(expect.any(TFile), {
            active: true,
            state: { mode: 'source', source: true },
        });
        expect(focusMock).toHaveBeenCalledTimes(1);
        expect(setCursorMock).toHaveBeenCalledTimes(1);
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 3 });
        expect(openFileMock.mock.invocationCallOrder[0]).toBeLessThan(
            focusMock.mock.invocationCallOrder[0],
        );
    });

    it('removes the native body anchor before saving day-plan text', async () => {
        const sectionContent = '### 习惯打卡';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const { markdownView, saveCallbacks, setEditorValue, view } =
            createView({ sectionContent, variant: 'day-plan' });

        await startSectionNativeEditorSession(view as never, 'node-1');
        setEditorValue('### 习惯打卡\n任务\u200b');
        markdownView.editor.setCursor({ line: 1, ch: 2 });
        saveCallbacks[0]?.();

        await vi.waitFor(() => {
            expect(applySectionPatch).toHaveBeenCalledWith(
                expect.stringContaining('<!--section: 1.1-->'),
                '1.1',
                '### 习惯打卡\n任务',
            );
        });
    });

    it('keeps an untouched anchored day-plan section byte-for-byte unchanged', async () => {
        const sectionContent = '### 习惯打卡';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const { saveCallbacks, view } = createView({
            sectionContent,
            variant: 'day-plan',
        });

        await startSectionNativeEditorSession(view as never, 'node-1');
        saveCallbacks[0]?.();

        await vi.waitFor(() => {
            expect(applySectionPatch).toHaveBeenCalledWith(
                expect.stringContaining('<!--section: 1.1-->'),
                '1.1',
                sectionContent,
            );
        });
    });

    it('places the first day-plan native editor cursor at the body end when body text already exists', async () => {
        const sectionContent = '### 09-12\n正文\n';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { createFileMock, setCursorMock, view } = createView({
            sectionContent,
            variant: 'day-plan',
        });

        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(createFileMock).toHaveBeenCalledWith(
            expect.stringContaining('Mandala Grid Section Edit Sessions/'),
            '### 09-12\n正文\n',
        );
        expect(setCursorMock).toHaveBeenCalledWith({ line: 1, ch: 2 });
    });

    it('recomputes the day-plan cursor instead of restoring the previous edit position', async () => {
        const sectionContent = '### 09-12\n正文 1\n正文 2';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const { markdownView, saveCallbacks, setCursorMock, view, modifyMock } =
            createView({ sectionContent, variant: 'day-plan' });

        await startSectionNativeEditorSession(view as never, 'node-1');
        markdownView.editor.setCursor({ line: 1, ch: 1 });
        const cleanupCallsBeforeSave =
            deleteSectionSessionTempFile.mock.calls.length;
        saveCallbacks[0]?.();
        await vi.waitFor(() => {
            expect(modifyMock).toHaveBeenCalled();
            expect(
                deleteSectionSessionTempFile.mock.calls.length,
            ).toBeGreaterThan(cleanupCallsBeforeSave);
        });

        setCursorMock.mockClear();
        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(setCursorMock).toHaveBeenLastCalledWith({ line: 2, ch: 4 });
    });

    it('keeps the non-day-plan native editor cursor at content end', async () => {
        const sectionContent = 'plain body';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const { createFileMock, setCursorMock, view } = createView({
            sectionContent,
            variant: 'default',
        });

        await startSectionNativeEditorSession(view as never, 'node-1');

        expect(createFileMock).toHaveBeenCalledWith(
            expect.stringContaining('Mandala Grid Section Edit Sessions/'),
            'plain body',
        );
        expect(setCursorMock).toHaveBeenCalledWith({
            line: 0,
            ch: 'plain body'.length,
        });
    });

    it('returns to Mandala with one active file switch before cleanup', async () => {
        const sectionContent = 'plain body';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const {
            view,
            sourceFile,
            saveCallbacks,
            openFileMock,
            setViewStateMock,
            setActiveLeafMock,
            getLeafMock,
            modifyMock,
            removeMetadataMock,
        } = createView({ sectionContent });

        await startSectionNativeEditorSession(view as never, 'node-1');
        const cleanupCallsBeforeSave =
            deleteSectionSessionTempFile.mock.calls.length;

        saveCallbacks[0]?.();

        await vi.waitFor(() => {
            expect(modifyMock).toHaveBeenCalledWith(
                sourceFile,
                expect.stringContaining('patched markdown'),
            );
        });
        await vi.waitFor(() => {
            expect(
                deleteSectionSessionTempFile.mock.calls.length,
            ).toBeGreaterThan(cleanupCallsBeforeSave);
        });
        await vi.waitFor(() =>
            expect(removeMetadataMock).toHaveBeenCalledWith(
                expect.stringContaining('.session.json'),
            ),
        );

        expect(openFileMock).toHaveBeenCalledTimes(2);
        expect(openFileMock).toHaveBeenLastCalledWith(sourceFile, {
            active: true,
            eState: { line: 7 },
        });
        expect(setViewStateMock).not.toHaveBeenCalled();
        expect(setActiveLeafMock).not.toHaveBeenCalled();
        expect(getLeafMock).not.toHaveBeenCalled();
        expect(setViewTypeMock).toHaveBeenCalledWith(
            view.plugin,
            sourceFile.path,
            'mandala-grid',
        );
        expect(setViewTypeMock.mock.invocationCallOrder[0]).toBeLessThan(
            openFileMock.mock.invocationCallOrder[1],
        );
    });

    it('carries the left sidebar state back to the Mandala view', async () => {
        const sectionContent = 'plain body';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const leftSidebarState = {
            leftSidebarMode: 'search' as const,
            leftSidebarCardDisplay: 'full' as const,
            leftSidebarPinnedSortMode: 'colored' as const,
            leftSidebarSearchKey: '⭕',
        };
        const mobileSavedSearchReturn = {
            filePath: 'daily.md',
            searchKey: '⭕',
            editedSection: '1.1',
            historyBySearch: [{ key: '⭕', latest: '1.1', previous: '1.0' }],
            previousSections: ['1.0', '1.1', '1.2'],
            lastTargetSection: '1.1',
            scrollTop: 120,
        };
        const { view, saveCallbacks, openFileMock } = createView({
            sectionContent,
            leftSidebarState,
            mobileSavedSearchReturn,
        });

        await startSectionNativeEditorSession(view as never, 'node-1');
        saveCallbacks[0]?.();

        await vi.waitFor(() => {
            expect(openFileMock).toHaveBeenLastCalledWith(expect.any(TFile), {
                active: true,
                eState: {
                    line: 7,
                    leftSidebarState: {
                        ...leftSidebarState,
                        mobileSavedSearchReturn,
                    },
                },
            });
        });
        expect(view.captureMobileSavedSearchReturn).toHaveBeenCalledWith('1.1');
    });

    it('reports a return failure and keeps the temporary session for retry', async () => {
        const sectionContent = 'plain body';
        getSectionContentBySection.mockReturnValue(sectionContent);
        applySectionPatch.mockReturnValue({
            markdown:
                '<!--section: 1-->root\n<!--section: 1.1-->\npatched markdown',
            lineForJump: 7,
        });
        const { view, saveCallbacks, openFileMock } = createView({
            sectionContent,
        });

        await startSectionNativeEditorSession(view as never, 'node-1');
        const cleanupCallsBeforeSave =
            deleteSectionSessionTempFile.mock.calls.length;
        openFileMock.mockImplementationOnce(async () => {
            throw new Error('return failed');
        });

        saveCallbacks[0]?.();

        await vi.waitFor(() => {
            expect(loggerErrorMock).toHaveBeenCalledWith(
                '[mandala-section-edit] save failed',
                expect.any(Error),
            );
        });
        expect(deleteSectionSessionTempFile.mock.calls.length).toBe(
            cleanupCallsBeforeSave,
        );
    });

    it('keeps the temporary session when the same section changed externally', async () => {
        const sectionContent = 'original';
        getSectionContentBySection.mockReturnValue(sectionContent);
        const {
            view,
            saveCallbacks,
            modifyMock,
            setSourceMarkdown,
            writeMetadataMock,
            removeMetadataMock,
        } = createView({
            sectionContent,
        });
        await startSectionNativeEditorSession(view as never, 'node-1');
        expect(writeMetadataMock).toHaveBeenCalledWith(
            expect.stringContaining('.session.json'),
            expect.stringContaining('"section": "1.1"'),
        );
        const metadataCleanupCount = removeMetadataMock.mock.calls.length;
        const cleanupCount = deleteSectionSessionTempFile.mock.calls.length;
        setSourceMarkdown(
            '<!--section: 1-->root\n<!--section: 1.1-->\nexternal edit',
        );
        applySectionPatch.mockReturnValue({
            markdown: '<!--section: 1-->root\n<!--section: 1.1-->\nmy edit',
            lineForJump: 2,
        });
        saveCallbacks[0]?.();
        await vi.waitFor(() => {
            expect(loggerErrorMock).toHaveBeenCalledWith(
                '[mandala-section-edit] save failed',
                expect.any(Error),
            );
        });
        expect(modifyMock).not.toHaveBeenCalled();
        expect(removeMetadataMock.mock.calls.length).toBe(metadataCleanupCount);
        expect(deleteSectionSessionTempFile.mock.calls.length).toBe(
            cleanupCount,
        );
    });

    it.each([false, true])(
        'preserves unrelated changes during a real native section edit, annual=%s',
        async (annual) => {
            const actual = await vi.importActual<
                typeof import('src/mandala-display/logic/apply-section-patch')
            >('src/mandala-display/logic/apply-section-patch');
            getSectionContentBySection.mockImplementation(
                actual.getSectionContentBySection,
            );
            applySectionPatch.mockImplementation(actual.applySectionPatch);
            const sectionContent = 'original';
            const {
                view,
                saveCallbacks,
                modifyMock,
                setSourceMarkdown,
                setEditorValue,
            } = createView({ sectionContent });
            const frontmatter = annual
                ? '---\nmandala: true\nmandala_day_plan:\n  enabled: true\n  year: 2026\n---\n'
                : '';
            const otherSlots = annual
                ? Array.from(
                      { length: 7 },
                      (_, index) => `<!--section: 1.${index + 2}-->\n`,
                  ).join('')
                : '';
            const source =
                frontmatter +
                '<!--section: 1-->root\n<!--section: 1.1-->\noriginal\n' +
                otherSlots +
                '<!--section: 2-->old';
            setSourceMarkdown(source);
            await startSectionNativeEditorSession(view as never, 'node-1');
            setSourceMarkdown(
                source.replace(
                    '<!--section: 2-->old',
                    '<!--section: 2-->external',
                ),
            );
            setEditorValue('my edit');
            saveCallbacks[0]?.();
            await vi.waitFor(() => expect(modifyMock).toHaveBeenCalledOnce());
            expect(modifyMock.mock.calls[0][1]).toContain(
                '<!--section: 1.1-->\nmy edit',
            );
            expect(modifyMock.mock.calls[0][1]).toContain(
                '<!--section: 2-->external',
            );
        },
    );

    it('retains the temp file if native editing introduces a section marker', async () => {
        const actual = await vi.importActual<
            typeof import('src/mandala-display/logic/apply-section-patch')
        >('src/mandala-display/logic/apply-section-patch');
        getSectionContentBySection.mockImplementation(
            actual.getSectionContentBySection,
        );
        applySectionPatch.mockImplementation(actual.applySectionPatch);
        const {
            view,
            saveCallbacks,
            modifyMock,
            setEditorValue,
            setSourceMarkdown,
        } = createView({
            sectionContent: 'original',
        });
        setSourceMarkdown(
            [
                '---\nmandala: true\nmandala_day_plan:\n  enabled: true\n  year: 2026\n---',
                '<!--section: 1-->root',
                ...Array.from(
                    { length: 8 },
                    (_, index) => `<!--section: 1.${index + 1}-->original`,
                ),
                '<!--section: 2-->next day',
            ].join('\n'),
        );
        await startSectionNativeEditorSession(view as never, 'node-1');
        const cleanupCount = deleteSectionSessionTempFile.mock.calls.length;
        setEditorValue('changed\n<!--section: 1.1.1-->\nchild');
        saveCallbacks[0]?.();
        await vi.waitFor(() =>
            expect(loggerErrorMock).toHaveBeenCalledWith(
                '[mandala-section-edit] save failed',
                expect.any(Error),
            ),
        );
        expect(modifyMock).not.toHaveBeenCalled();
        expect(deleteSectionSessionTempFile.mock.calls.length).toBe(
            cleanupCount,
        );
    });
});
