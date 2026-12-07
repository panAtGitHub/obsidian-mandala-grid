import { describe, expect, it, vi } from 'vitest';
vi.mock('src/mandala-scenes/shared/shell/main.svelte', () => ({ default: {} }));
vi.mock('src/main', () => ({ default: class {} }));
vi.mock('obsidian', async (importOriginal) => ({
    ...(await importOriginal<typeof import('obsidian')>()),
    Scope: class {},
}));

import { MandalaView } from 'src/view/view';
import {
    MandalaSourceRuntime,
    projectWorkingSetDocumentState,
} from 'src/mandala-document/runtime/source-document-runtime';
import { defaultDocumentState } from 'src/mandala-document/state/default-document-state';
import { defaultViewState } from 'src/stores/view/default-view-state';

const buildDayPlanSource = () =>
    ['340', '341']
        .flatMap((theme) => [
            `<!--section: ${theme}-->${theme}`,
            ...Array.from(
                { length: 8 },
                (_, index) => `<!--section: ${theme}.${index + 1}-->child`,
            ),
        ])
        .join('\n');

describe('day-plan comparison working set', () => {
    it('materializes both visible grids in one projection', () => {
        const source = buildDayPlanSource();
        const runtime = new MandalaSourceRuntime(source);
        let state = projectWorkingSetDocumentState(
            defaultDocumentState(),
            runtime,
            runtime.materialize([
                '340',
                ...Array.from({ length: 8 }, (_, index) => `340.${index + 1}`),
            ]),
            '',
        );
        const viewState = defaultViewState('3x3', false);
        viewState.document.activeNode = state.sections.section_id['340'];
        viewState.ui.mandala.sceneState.dayPlanComparison = {
            leftDate: '2026-12-06',
            rightDate: '2026-12-07',
            mode: 'free',
            locked: false,
            focusedSide: 'right',
        };

        const view = Object.assign(Object.create(MandalaView.prototype), {
            sourceRuntime: runtime,
            fullHydrated: false,
            data: source,
            documentStore: {
                getValue: () => state,
                set: (next: typeof state) => {
                    state = next;
                },
            },
            viewStore: {
                getValue: () => viewState,
                setContext: vi.fn(),
            },
            resolveDayPlanComparisonTheme: (date: string) =>
                date.endsWith('06') ? '340' : '341',
            workingSetCenter: null,
            recordPerfEvent: vi.fn(),
        }) as MandalaView;

        view.materializeWorkingSet('340');

        expect(state.sections.section_id['340.1']).toBeTruthy();
        expect(state.sections.section_id['341.1']).toBeTruthy();
        expect(Object.keys(state.sections.section_id)).toHaveLength(18);
    });
});
