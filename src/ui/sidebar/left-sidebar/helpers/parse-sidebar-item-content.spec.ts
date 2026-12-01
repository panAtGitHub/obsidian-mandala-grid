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
            fullBody: '⭕想看写作层面的书',
        });
    });

    it('keeps subsequent body lines for full-card display', () => {
        expect(
            parseSidebarItemContent(
                '标题\r\n\r\n- ⭕ 第一条\r\n  - 第二条\r\n\r\n✅ 完成',
            ),
        ).toEqual({
            title: '标题',
            body: '- ⭕ 第一条',
            fullBody: '- ⭕ 第一条\n  - 第二条\n\n✅ 完成',
        });
    });

    it('does not create a body placeholder for title-only content', () => {
        expect(parseSidebarItemContent('### 只有标题\n\n')).toEqual({
            title: '只有标题',
            body: '',
            fullBody: '',
        });
    });
});
