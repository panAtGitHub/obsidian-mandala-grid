import { describe, expect, it, vi } from 'vitest';
import { MandalaSourceRuntime } from 'src/mandala-document/runtime/source-document-runtime';
import { createNx9ContextRuntime } from 'src/mandala-scenes/view-nx9/context-runtime';

describe('nx9-context-runtime', () => {
    const documentSnapshot = {
        revision: 1,
        contentRevision: 2,
        sectionIdMap: {
            '1': 'node-1',
            '1.1': 'node-1-1',
            '2': 'node-2',
        },
        documentContent: {
            'node-1': { content: 'root 1' },
            'node-1-1': { content: 'child 1.1' },
            'node-2': { content: 'root 2' },
        },
    };

    it('reuses the structure context while the structure key stays stable', () => {
        const recordPerfEvent = vi.fn();
        const runtime = createNx9ContextRuntime({ recordPerfEvent });

        const first = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1',
        });
        const second = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1.2',
        });

        expect(second).toBe(first);
        expect(recordPerfEvent).toHaveBeenCalledTimes(1);
    });

    it('reuses the structure context when content changes do not alter nx9 shape', () => {
        const runtime = createNx9ContextRuntime();
        const first = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1',
        });
        const second = runtime.resolveStructureContext({
            documentSnapshot: {
                ...documentSnapshot,
                contentRevision: 3,
                documentContent: {
                    ...documentSnapshot.documentContent,
                    'node-1': { content: 'root 1 updated' },
                },
            },
            rowsPerPage: 5,
            activeSection: '1',
        });

        expect(second).toBe(first);
    });

    it('invalidates the structure cache when trailing empty cores visibility changes', () => {
        const runtime = createNx9ContextRuntime();
        const first = runtime.resolveStructureContext({
            documentSnapshot: {
                revision: 1,
                contentRevision: 1,
                sectionIdMap: {
                    '1': 'node-1',
                    '2': 'node-2',
                    '3': 'node-3',
                },
                documentContent: {
                    'node-1': { content: 'filled' },
                    'node-2': { content: 'filled' },
                    'node-3': { content: '' },
                },
            },
            rowsPerPage: 5,
            activeSection: '1',
        });
        const second = runtime.resolveStructureContext({
            documentSnapshot: {
                revision: 1,
                contentRevision: 2,
                sectionIdMap: {
                    '1': 'node-1',
                    '2': 'node-2',
                    '3': 'node-3',
                },
                documentContent: {
                    'node-1': { content: 'filled' },
                    'node-2': { content: 'filled' },
                    'node-3': { content: 'now visible' },
                },
            },
            rowsPerPage: 5,
            activeSection: '1',
        });

        expect(second).not.toBe(first);
    });

    it('reuses the page cache when the active cell changes within a page', () => {
        const runtime = createNx9ContextRuntime();
        const structureContext = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1',
        });

        const first = runtime.resolvePageContext({
            structureContext,
            activeSection: '1',
            activeCell: { row: 0, col: 0, page: 0 },
        });
        const second = runtime.resolvePageContext({
            structureContext,
            activeSection: '1.1',
            activeCell: { row: 0, col: 1, page: 0 },
        });

        expect(second).toBe(first);
    });

    it('caches adjacent page contexts independently for the same structure context', () => {
        const runtime = createNx9ContextRuntime();
        const structureContext = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 1,
            activeSection: '1',
        });

        const firstPage0 = runtime.resolvePageContext({
            structureContext,
            activeSection: '1',
            activeCell: { row: 0, col: 0, page: 0 },
            requestedPage: 0,
        });
        const firstPage1 = runtime.resolvePageContext({
            structureContext,
            activeSection: '1',
            activeCell: { row: 0, col: 0, page: 0 },
            requestedPage: 1,
        });
        const secondPage1 = runtime.resolvePageContext({
            structureContext,
            activeSection: '1.1',
            activeCell: { row: 0, col: 1, page: 0 },
            requestedPage: 1,
        });

        expect(firstPage1).toBe(secondPage1);
        expect(firstPage0).not.toBe(firstPage1);
    });

    it('uses indexed roots outside the working set and keeps child-only cores visible', () => {
        const source = new MandalaSourceRuntime(
            '<!--section: 1-->first\n<!--section: 2-->\n<!--section: 2.1-->child',
        );
        const runtime = createNx9ContextRuntime();
        const structure = runtime.resolveStructureContext({
            documentSnapshot: {
                revision: 1,
                contentRevision: 1,
                sectionIdMap: { '1': 'node-1' },
                documentContent: { 'node-1': { content: 'first' } },
            },
            rowsPerPage: 1,
            activeSection: '1',
            sectionLookup: source,
        });
        expect(structure.effectiveCoreSections).toEqual(['1', '2']);
        expect(structure.totalPages).toBe(3);
    });

    it('reuses the structure context when only the active cell changes', () => {
        const runtime = createNx9ContextRuntime();
        const first = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1',
        });
        const second = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1.7',
        });

        expect(second).toBe(first);
    });

    it('does not rebuild annual structure for content-only revisions', () => {
        const recordPerfEvent = vi.fn();
        const runtime = createNx9ContextRuntime({ recordPerfEvent });
        const first = runtime.resolveStructureContext({
            documentSnapshot,
            rowsPerPage: 5,
            activeSection: '1',
            dayPlanDays: 365,
        });
        const second = runtime.resolveStructureContext({
            documentSnapshot: {
                ...documentSnapshot,
                sectionIdMap: { '365': 'last-day' },
                contentRevision: documentSnapshot.contentRevision + 1,
            },
            rowsPerPage: 5,
            activeSection: '365',
            dayPlanDays: 365,
        });

        expect(second).toBe(first);
        expect(recordPerfEvent).toHaveBeenCalledTimes(1);
    });
});
