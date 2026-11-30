import { describe, expect, it } from 'vitest';
import { parseSidebarItemContent } from './parse-sidebar-item-content';

describe('parseSidebarItemContent', () => {
    it('extracts a heading and the first non-empty body line', () => {
        expect(
            parseSidebarItemContent(
                '### 19-21 探索*学习*\n\n⭕想看写作层面的书',
            ),
        ).toEqual({
            title: '19-21 探索*学习*',
            body: '⭕想看写作层面的书',
        });
    });
});
