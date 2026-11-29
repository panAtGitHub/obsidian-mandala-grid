import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersistSnapshotQueue } from 'src/view/helpers/persist-snapshot-queue';
import {
    patchSectionContents,
    SectionSaveConflict,
    type SectionContentEdit,
} from 'src/mandala-document/runtime/patch-section-contents';
import { MandalaSourceRuntime } from 'src/mandala-document/runtime/source-document-runtime';
import { reconcileStructuralMutation } from 'src/mandala-document/runtime/reconcile-structural-mutation';
import { defaultDocumentState } from 'src/mandala-document/state/default-document-state';

const edit = (before: string, after: string, sectionId = '1') => ({
    sectionId,
    before,
    after,
});

describe('PersistSnapshotQueue', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps per-file edits independent', async () => {
        const persistSections = vi.fn(async () => {});
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections,
        });
        queue.queueSections('a.md', [edit('a', 'alpha')]);
        queue.queueSections('b.md', [edit('b', 'beta')]);
        await vi.advanceTimersByTimeAsync(2000);
        expect(persistSections.mock.calls).toEqual([
            ['a.md', [edit('a', 'alpha')]],
            ['b.md', [edit('b', 'beta')]],
        ]);
    });

    it('coalesces consecutive edits while retaining the original contents', async () => {
        const persistSections = vi.fn(
            async (_path: string, _edits: SectionContentEdit[]) => {},
        );
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections,
        });
        queue.queueSections('a.md', [edit('old', 'first')]);
        queue.queueSections('a.md', [edit('first', 'final')]);
        queue.queueSections('a.md', [edit('two', 'changed', '2')]);
        await queue.flush('a.md');
        expect(persistSections.mock.calls).toEqual([
            ['a.md', [edit('old', 'final')]],
            ['a.md', [edit('two', 'changed', '2')]],
        ]);
    });

    it('keeps edits arriving during a write separate', async () => {
        let finish!: () => void;
        const writes: SectionContentEdit[][] = [];
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections: async (_path, edits) => {
                writes.push(edits.map((item) => ({ ...item })));
                if (writes.length === 1)
                    await new Promise<void>((resolve) => {
                        finish = resolve;
                    });
            },
        });
        queue.queueSections('a.md', [edit('old', 'first')]);
        const flushing = queue.flush('a.md');
        await Promise.resolve();
        await Promise.resolve();
        queue.queueSections('a.md', [edit('first', 'second')]);
        finish();
        await flushing;
        expect(writes).toEqual([
            [edit('old', 'first')],
            [edit('first', 'second')],
        ]);
    });

    it('preserves the order of structural and section edits', async () => {
        const writes: string[] = [];
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {
                writes.push('structure');
            },
            persistSections: async () => {
                writes.push('section');
            },
        });
        queue.queueStructure('a.md', 'new structure', {
            actionType: 'test',
            addedSections: ['1.1'],
            removedSections: [],
            changedSections: [],
            beforeContentBySection: {},
        });
        queue.queueSections('a.md', [edit('', 'new content', '1.1')]);
        await queue.flush('a.md');
        expect(writes).toEqual(['structure', 'section']);
    });

    it('retains conflicting queued edits and reports each after failure', async () => {
        const onError = vi.fn(
            (_args: { edits?: SectionContentEdit[] }) => true,
        );
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections: async () => {
                throw new Error('conflict');
            },
            onError,
        });
        queue.queueSections('a.md', [edit('old', 'first')]);
        queue.queueSections('a.md', [edit('other', 'second')]);
        await expect(queue.flush('a.md')).rejects.toThrow('conflict');
        expect(onError.mock.calls.map(([args]) => args.edits)).toEqual([
            [edit('old', 'first')],
            [edit('other', 'second')],
        ]);
        onError.mockClear();
        queue.queueSections('a.md', [edit('second', 'new draft')]);
        await expect(queue.flush('a.md')).rejects.toThrow('conflict');
        await expect(queue.flush('a.md')).rejects.toThrow('conflict');
        expect(onError.mock.calls.map(([args]) => args.edits)).toEqual([
            [edit('second', 'new draft')],
        ]);
    });

    it('retries failed edits without blocking other files', async () => {
        let failA = true;
        const persisted: string[] = [];
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections: async (path) => {
                if (path === 'a.md' && failA) throw new Error('disk busy');
                persisted.push(path);
            },
        });
        queue.queueSections('a.md', [edit('a', 'alpha')]);
        queue.queueSections('b.md', [edit('b', 'beta')]);
        await vi.advanceTimersByTimeAsync(2000);
        await expect(queue.flushAll()).rejects.toThrow('disk busy');
        expect(persisted).toEqual(['b.md']);
        failA = false;
        await queue.flush('a.md');
        expect(persisted).toEqual(['b.md', 'a.md']);
    });

    it('requires a durable conflict backup and then saves independent changes', async () => {
        const saved: string[] = [];
        const onError = vi
            .fn<[{ edits?: SectionContentEdit[] }], boolean>()
            .mockReturnValueOnce(false)
            .mockReturnValue(true);
        const queue = new PersistSnapshotQueue({
            delayMs: 2000,
            persistStructure: async () => {},
            persistSections: async (_path, edits) => {
                if (edits[0].after === 'first')
                    throw new SectionSaveConflict('conflict');
                saved.push(edits[0].after);
            },
            onError,
        });
        queue.queueSections('a.md', [edit('old', 'first')]);
        queue.queueSections('a.md', [edit('first', 'dependent', '1.1')]);
        queue.queueSections('a.md', [edit('two', 'independent', '2')]);
        await expect(queue.flush('a.md')).rejects.toThrow('conflict');
        expect(saved).toEqual([]);
        await expect(queue.flush('a.md')).rejects.toThrow('conflict');
        expect(saved).toEqual(['independent']);
        expect(
            onError.mock.calls.map(([args]) => args.edits?.[0].after),
        ).toEqual(['first', 'first', 'dependent']);
        await expect(queue.flush('a.md')).resolves.toBeUndefined();
    });

    it('replays duplicate empty placeholder initialization without a conflict', async () => {
        const sections = Array.from(
            { length: 8 },
            (_, index) => `1.${index + 1}`,
        );
        const structure = [
            '<!--section: 1-->center',
            ...sections.map((section) => `<!--section: ${section}-->`),
        ].join('\n');
        const mutation = {
            actionType: 'document/mandala/ensure-children',
            addedSections: sections,
            removedSections: [],
            changedSections: [],
            beforeContentBySection: {},
            emptyPlaceholderSections: sections,
        };
        const edits = sections.map((section, index) => ({
            sectionId: section,
            before: '',
            after: `### Slot ${index + 1}`,
        }));
        let disk = '<!--section: 1-->center';
        const reports: unknown[] = [];

        const persistStructure = async (_path: string, data: string) => {
            const intended = new MandalaSourceRuntime(data);
            const state = defaultDocumentState();
            for (const section of sections) {
                state.sections.section_id[section] = section;
                state.document.content[section] = {
                    content: intended.getContent(section) ?? '',
                };
            }
            disk = reconcileStructuralMutation(
                new MandalaSourceRuntime(disk),
                state,
                mutation,
            );
        };
        const persistSections = async (
            _path: string,
            pendingEdits: SectionContentEdit[],
        ) => {
            disk = patchSectionContents(disk, pendingEdits);
        };
        const createQueue = () =>
            new PersistSnapshotQueue({
                delayMs: 2000,
                persistStructure,
                persistSections,
                onError: ({ error }) => {
                    reports.push(error);
                    return true;
                },
            });
        const first = createQueue();
        const delayed = createQueue();

        for (const queue of [first, delayed]) {
            queue.queueStructure('day.md', structure, mutation);
            queue.queueSections('day.md', edits);
        }

        await first.flush('day.md');
        const afterFirst = disk;
        await delayed.flush('day.md');

        expect(disk).toBe(afterFirst);
        expect(reports).toEqual([]);
    });
});
