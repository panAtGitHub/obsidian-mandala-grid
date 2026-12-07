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
import { viewReducer } from 'src/stores/view/view-reducer';
import { documentReducer } from 'src/mandala-document/state/document-reducer';
import { DEFAULT_SETTINGS } from 'src/mandala-settings/state/default-settings';
import { Store } from 'src/shared/store/store';
import type { DayPlanComparisonState } from 'src/stores/view/view-state-type';

const buildDayPlanSource = () =>
    ['340', '341', '342']
        .flatMap((theme) => [
            `<!--section: ${theme}-->${theme}`,
            ...Array.from(
                { length: 8 },
                (_, index) => `<!--section: ${theme}.${index + 1}-->child`,
            ),
        ])
        .join('\n');

const today = new Date(2026, 11, 7);
const todayDate = '2026-12-07';
const yesterdayDate = '2026-12-06';
const initialComparison: DayPlanComparisonState = {
    leftDate: yesterdayDate,
    rightDate: todayDate,
    mode: 'free',
    locked: false,
    focusedSide: 'right',
};

const createHost = (comparison = initialComparison) => {
    const frontmatter =
        '---\nmandala: true\nmandala_day_plan:\n  enabled: true\n  year: 2026\n---\n';
    const source = buildDayPlanSource();
    const runtime = new MandalaSourceRuntime(source);
    const documentStore = new Store(
        projectWorkingSetDocumentState(
            defaultDocumentState(),
            runtime,
            runtime.materialize(['340']),
            frontmatter,
        ),
        documentReducer,
    );
    const viewState = defaultViewState('3x3', false);
    viewState.document.activeNode =
        documentStore.getValue().sections.section_id['340'];
    viewState.ui.mandala.sceneState.dayPlanComparison = comparison;
    const viewStore = new Store(viewState, viewReducer);
    viewStore.setContext(documentStore.getValue().document);
    const view = Object.assign(Object.create(MandalaView.prototype), {
        sourceRuntime: runtime,
        fullHydrated: false,
        data: frontmatter + source,
        documentStore,
        viewStore,
        plugin: { settings: { getValue: DEFAULT_SETTINGS } },
        dayPlanHotCores: new Set(['340', '341', '342']),
        focusMandalaSectionRequestId: 0,
        focusMandalaSectionTimer: null,
        workingSetCenter: null,
        recordPerfEvent: vi.fn(),
    }) as MandalaView;
    return { view, runtime, viewState };
};

describe('day-plan comparison working set', () => {
    it('materializes both visible grids in one projection', () => {
        const { view } = createHost();

        view.materializeWorkingSet('340');

        const state = view.documentStore.getValue();
        expect(state.sections.section_id['340.1']).toBeTruthy();
        expect(state.sections.section_id['341.1']).toBeTruthy();
        expect(Object.keys(state.sections.section_id)).toHaveLength(18);
    });

    it.each(['left', 'right'] as const)(
        'jumps the %s grid to today when the other grid already shows today',
        (side) => {
            const { view, runtime, viewState } = createHost({
                ...initialComparison,
                leftDate: side === 'left' ? yesterdayDate : todayDate,
                rightDate: side === 'right' ? yesterdayDate : todayDate,
                focusedSide: side === 'left' ? 'right' : 'left',
            });
            view.materializeWorkingSet('341');
            viewState.document.activeNode = runtime.getNodeId('341.1')!;

            expect(view.focusDayPlanToday(today, side)).toBe(true);
            expect(view.dayPlanComparison).toMatchObject({
                leftDate: todayDate,
                rightDate: todayDate,
                focusedSide: side,
            });
            expect(viewState.document.activeNode).toBe(
                runtime.getNodeId('341'),
            );
        },
    );

    it('applies successive jumps to both grids independently', () => {
        const { view } = createHost({
            ...initialComparison,
            rightDate: '2026-12-08',
        });
        view.materializeWorkingSet('340');

        expect(view.focusDayPlanToday(today, 'left')).toBe(true);
        expect(view.dayPlanComparison).toMatchObject({
            leftDate: todayDate,
            rightDate: '2026-12-08',
        });
        expect(view.focusDayPlanToday(today, 'right')).toBe(true);
        expect(view.dayPlanComparison).toMatchObject({
            leftDate: todayDate,
            rightDate: todayDate,
            focusedSide: 'right',
        });
    });
});
