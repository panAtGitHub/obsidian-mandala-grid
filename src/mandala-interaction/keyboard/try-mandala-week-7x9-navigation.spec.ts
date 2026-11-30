import { describe, expect, it } from 'vitest';
import { tryMandalaWeek7x9Navigation } from 'src/mandala-interaction/keyboard/try-mandala-week-7x9-navigation';

const frontmatter = `---
mandala: true
mandala_plan:
  enabled: true
  year: 2026
  daily_only_3x3: false
---`;

describe('tryMandalaWeek7x9Navigation', () => {
    it('moves calendar cells by day and keeps the Monday week boundary', () => {
        const state: {
            document: { activeNode: string };
            ui: {
                mandala: {
                    focusTarget: {
                        kind: 'cell';
                        viewKind: 'nx9';
                        variant: 'week-7x9';
                        row: number;
                        col: number;
                        page: number;
                    };
                    sceneState: {
                        nx9: {
                            weekPlan: {
                                activeCell: { row: number; col: number } | null;
                                anchorDate: string;
                                layout: 'calendar';
                                calendarSlots: number[];
                            };
                        };
                    };
                };
            };
        } = {
            document: {
                activeNode: 'node-77-2',
            },
            ui: {
                mandala: {
                    focusTarget: {
                        kind: 'cell',
                        viewKind: 'nx9',
                        variant: 'week-7x9',
                        row: 2,
                        col: 2,
                        page: 0,
                    },
                    sceneState: {
                        nx9: {
                            weekPlan: {
                                activeCell: { row: 2, col: 2 },
                                anchorDate: '2026-03-18',
                                layout: 'calendar',
                                calendarSlots: [2, 4],
                            },
                        },
                    },
                },
            },
        };
        type WeekNavigationAction =
            | {
                  type: 'view/mandala/week-active-cell/set';
                  payload: {
                      cell: { row: number; col: number } | null;
                  };
              }
            | {
                  type: 'view/set-active-node/mouse-silent';
                  payload: { id: string };
              };
        const dispatch = (action: WeekNavigationAction) => {
            if (action.type === 'view/mandala/week-active-cell/set') {
                state.ui.mandala.sceneState.nx9.weekPlan.activeCell =
                    action.payload.cell;
            }
            if (action.type === 'view/set-active-node/mouse-silent') {
                state.document.activeNode = action.payload.id;
            }
        };
        const view = {
            mandalaMode: 'nx9',
            isWeekPlanVariant: () => true,
            documentStore: {
                getValue: () => ({
                    file: { frontmatter },
                    sections: {
                        id_section: {
                            'node-77-2': '77.2',
                            'node-78-2': '78.2',
                        },
                        section_id: {
                            '77.2': 'node-77-2',
                            '78.2': 'node-78-2',
                        },
                    },
                }),
            },
            viewStore: {
                getValue: () => state,
                dispatch,
            },
            getEffectiveMandalaSettings: () => ({
                general: { weekStart: 'sunday' },
            }),
            get mandalaWeekAnchorDate() {
                return '2026-03-18';
            },
            get mandalaActiveCellNx9() {
                return state.ui.mandala.sceneState.nx9.weekPlan.activeCell
                    ? {
                          ...state.ui.mandala.sceneState.nx9.weekPlan
                              .activeCell,
                          page: 0,
                      }
                    : null;
            },
            get mandalaActiveCellWeek7x9() {
                return state.ui.mandala.sceneState.nx9.weekPlan.activeCell;
            },
        };
        const typedView = view as never;

        expect(tryMandalaWeek7x9Navigation(typedView, 'right')).toBe(true);
        expect(view.mandalaActiveCellNx9).toEqual({
            row: 3,
            col: 2,
            page: 0,
        });
        expect(state.document.activeNode).toBe('node-78-2');
    });
});
