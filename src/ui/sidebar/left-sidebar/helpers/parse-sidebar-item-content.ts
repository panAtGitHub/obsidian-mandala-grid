export type SidebarItemContent = {
    title: string;
    body: string;
    fullBody: string;
};

export const parseSidebarItemContent = (
    content: string,
): SidebarItemContent => {
    const lines = content.split(/\r?\n/u);
    const titleLine = lines.find((line) => line.trim().length > 0) || '';
    const title = titleLine.replace(/^#+\s*/, '').trim();
    const titleIndex = lines.indexOf(titleLine);
    const bodyLines = lines.slice(titleIndex + 1);
    const firstBodyIndex = bodyLines.findIndex(
        (line) => line.trim().length > 0,
    );
    const body =
        firstBodyIndex < 0 ? '' : (bodyLines[firstBodyIndex] ?? '').trimEnd();
    const fullBody =
        firstBodyIndex < 0
            ? ''
            : bodyLines.slice(firstBodyIndex).join('\n').trimEnd();

    return { title, body, fullBody };
};
