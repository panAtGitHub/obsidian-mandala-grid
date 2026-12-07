import { describe, expect, it, vi } from 'vitest';
import {
    applyDayPlanToCore,
    shouldApplyDayPlanSlotTemplate,
} from 'src/mandala-display/logic/apply-day-plan-to-core';

it('repairs a complete day center without replacing a user heading or touching slots', () => {
    const state = {
        file: {
            frontmatter:
                '---\nmandala: true\nmandala_day_plan:\n  enabled: true\n  year: 2026\n---\n',
        },
        sections: { section_id: { '1': 'center', '1.1': 'slot' } },
        document: {
            content: {
                center: { content: '### 我的记录\n正文' },
                slot: { content: '' },
            },
        },
    };
    const dispatch = vi.fn();
    const view = {
        getEffectiveMandalaSettings: () => ({
            general: { dayPlanDateHeadingFormat: 'date-only' },
        }),
        documentStore: { getValue: () => state, dispatch },
    };
    expect(
        applyDayPlanToCore(view as never, '1', '1', '2026-01-01', false),
    ).toBe(true);
    expect(dispatch).toHaveBeenCalledWith({
        type: 'document/update-multiple-node-content',
        payload: {
            updates: [
                {
                    nodeId: 'center',
                    content: '## 2026-01-01\n### 我的记录\n正文',
                },
            ],
        },
        context: { isInSidebar: false },
    });
});

describe('shouldApplyDayPlanSlotTemplate', () => {
    it('returns true when slot is empty', () => {
        expect(shouldApplyDayPlanSlotTemplate('')).toBe(true);
        expect(shouldApplyDayPlanSlotTemplate('\n\n')).toBe(true);
    });

    it('returns true when first non-empty line is plain text', () => {
        expect(shouldApplyDayPlanSlotTemplate('plain body')).toBe(true);
        expect(shouldApplyDayPlanSlotTemplate(' \ncontent')).toBe(true);
    });

    it('returns false when first non-empty line has a heading title', () => {
        expect(shouldApplyDayPlanSlotTemplate('### 09-12\nbody')).toBe(false);
        expect(shouldApplyDayPlanSlotTemplate('## custom title\nbody')).toBe(
            false,
        );
    });

    it('returns true when first heading line has no title text', () => {
        expect(shouldApplyDayPlanSlotTemplate('###   \nbody')).toBe(true);
        expect(shouldApplyDayPlanSlotTemplate('#\nbody')).toBe(true);
    });
});
