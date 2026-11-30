export type SidebarItemContent = {
    title: string;
    body: string;
};

export const parseSidebarItemContent = (
    content: string,
): SidebarItemContent => {
    const lines = content.split('\n');
    const titleLine = lines.find((line) => line.trim().length > 0) || '';
    const title = titleLine.replace(/^#+\s*/, '').trim();
    const titleIndex = lines.indexOf(titleLine);
    const bodyLine =
        lines.slice(titleIndex + 1).find((line) => line.trim().length > 0) ||
        '';

    return { title, body: bodyLine.trimEnd() };
};
