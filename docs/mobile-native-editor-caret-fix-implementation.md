# 手机双击下侧详情编辑：去掉黄色跳转高亮，光标定位到正文末尾

实施基线为 `25297867`。开工前阅读 [AGENTS.md](../AGENTS.md) 和[使用场景与数据规则](design-guide.md)。本文针对手机日计划的下侧详情双击。渲染预览和源码预览共用手机原生编辑会话，修复放在这个共用入口。桌面内联编辑、上方九宫定位、左栏列表以及保存返回都走各自原有的流程。

## 1. 验收目标

在手机日计划格子中准备以下内容。打开下侧详情，对正文双击，进入 Obsidian 的独立编辑页。

```md
### 14-18 沟通琐事
- 好
```

1. 编辑页打开后，`- 好` 周围没有打开文件时产生的黄色框。
2. 编辑器接收键盘输入，插入点位于 `好` 后面，选区为空。`- 好│` 中的 `│` 只表示光标。
3. 双击进入后直接输入 `的`，第一笔输入得到 `- 好的`。不需要再点正文。`- 的好`、`的` 替换原内容、输入出现在标题或空白行上，均为失败。
4. 只有标题的日计划格子仍能在标题下直接开始输入。配置了正文格式的空格子仍按原有段落或列表起笔规则打开。
5. 点「保存并返回九宫」后，刚才的修改仍只提交到当前格，对应格子和左侧栏状态按现有规则恢复。

## 2. 原因与证据

### 2.1 下侧详情如何进入编辑器

渲染预览的 `Content` 和源码预览的 `SourcePreview` 都把双击交给 `handleMobilePreviewDoubleTapEdit(nodeId)`。它经 `openNodeEditor` 的手机分支调用 `startSectionNativeEditorSession`。回调传递的是格子 ID，原生编辑会话自己决定光标位置。[详情回调](../src/ui/sidebar/mandala-detail-sidebar.svelte#L144) · [手机与桌面分流](../src/mandala-interaction/helpers/open-node-editor.ts#L9)

### 2.2 黄色框由打开临时文件的行号触发

`startSectionNativeEditorSession` 先用 `resolveFileEditorPlacement` 算出目标行与列，再创建临时 Markdown。它在 `view.leaf.openFile(tempFile, …)` 中传入了 `eState: { line: initialPlacement.cursor.line }`。[临时文件打开处](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L558)

检查本机两份 Obsidian 安装包后，用合成内容单独执行了原生编辑器处理该参数的方法。传入 `{ line: 1 }` 时，Obsidian 给该行的文字范围加上 `.is-flashing` 装饰，使用黄色高亮背景和圆角，并将光标移到该行开头。省略 `line` 时，这个分支不会生成高亮或移动光标。截图的黄色框紧贴短文字，符合这段装饰的范围。对编辑器调用 `setSelection` 或 `setCursor` 只会改变选区和插入点，已经创建的跳转装饰并不会随之清除。[Obsidian 颜色文档](https://docs.obsidian.md/css/colors)

### 2.3 光标为何需要单独在手机上验收

源码有两次定位。Obsidian 在打开临时文件时处理 `eState.line`，插件随后等编辑器就绪，再尝试把光标放到正文末尾。本机安装包中，跳转状态在 `await openFile()` 返回前处理。现有单测使用编辑器替身，只能证明插件发出了光标调用，无法证明 iPhone 聚焦后实际仍停在那个位置。静态截图里光标可能正处于闪烁的间隔，判断依据应是第一次键入的落点。[就绪与光标设置](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L181)

## 3. 代码修改

预期改动集中在三个文件。

| 文件 | 修改内容 |
| --- | --- |
| [section-native-editor-session.ts](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts) | 去掉临时编辑页打开时的行号，保留就绪后的一次光标设置，清理上次加的活动行样式挂载。 |
| [section-native-editor-session.spec.ts](../src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts) | 修改打开契约和光标断言，保留就绪、空正文、换页取消和保存返回用例。 |
| [inline-editor.css](../src/styles/markdown/inline-editor.css) | 删掉此前为 `.mandala-section-native-editor` 增加的活动行覆盖。 |

### 3.1 只在打开临时文件时移除 `eState.line`

修改 `startSectionNativeEditorSession` 中目标为 **`tempFile`** 的调用，使其变为：

```ts
await view.leaf.openFile(tempFile, {
    active: true,
    state: {
        mode: 'source',
        source: true,
    },
});
```

这一处的 `eState` 原本只含 `line`，直接删除整个属性。也不要改为 `startLoc`、`endLoc` 或 `match`，这些字段同样会走 Obsidian 的定位高亮逻辑。实际插入点由下一步的行和列决定。

同文件另有 `switchBackToMandala`，它打开的是 **`sourceFile`**。保留这里的 `eState: { line, leftSidebarState }` 或 `{ line }`。返回时由 Mandala 视图消费它，用于恢复目标格和左栏选项。两个 `openFile` 调用的目标和语义不同。[返回源文件实现](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L228)

### 3.2 复用现有就绪检查，由插件完成一次光标定位

1. 保留 `getMarkdownView`、必要时切换到 `source`、注册保存按钮及 `waitForEditorTargetReady` 的流程。就绪检查要确认当前视图仍在原窗格、打开的还是这一份临时文件、模式为 `source`、编辑器里的内容已加载，而且目标行列在范围内。切换文件或视图后应结束等待，不能把光标设到用户新打开的页面。
2. 保留 `initialPlacement.cursor` 作为唯一目标。日计划有正文时取最后一条非空正文的行尾。上例行列均从零计数，目标是 `{ line: 1, ch: 3 }`。有尾部空行时依然定位在最后一条非空正文末尾。只有标题时沿用 `resolveFileEditorPlacement` 的正文起笔位置与 `prepareNativeEditorContent` 的空正文处理。普通九宫格已有的光标记忆与格式预设由同一个计算器继续处理。这次不改共享的光标计算策略。[正文末尾计算](../src/mandala-interaction/helpers/resolve-node-editor-initial-placement.ts#L162)
3. 就绪后只调用一次公开的 `editor.setCursor(target)`。它将编辑器的选区收成单一插入点。已有的 `setCursor(target)` 和 `setSelection(target, target)` 重复设置了同一位置，删掉后者即可。先聚焦、再定位、再滚动，沿用当前顺序。示意如下。

```ts
const setCursorInEditor = (
    markdownView: MarkdownView,
    target: EditorPosition,
) => {
    const { editor } = markdownView;
    editor.focus();
    editor.setCursor(target);
    editor.scrollIntoView({ from: target, to: target }, true);
};
```

`scrollIntoView` 只负责把插入点带入可见范围。勿恢复跳转行参数来滚动，也不增设新的编辑器、全局焦点监听或延时重试。

### 3.3 清理误加的样式与会话字段

按 `25297867` 的差异精确删除以下内容。

- `SectionEditSession.nativeEditorContainerEl` 和 `NATIVE_EDITOR_CLASS`。
- 临时编辑页打开后添加该类、记录容器的代码，以及 `cleanupSession` 中只为移除该类新增的代码。
- `inline-editor.css` 中 `.mandala-section-native-editor .cm-activeLine` 和 `.cm-activeLineGutter` 对应的规则。文件中其他编辑器样式按原样保留。
- 单测里专门为这处样式添加的 `containerEl.classList` 模拟。移除重复定位后，单测里专门模拟第二次 `setSelection` 的代码也可一起清理。

修复点是停止请求跳转高亮。不要用 CSS 将 `.is-flashing`、`.cm-selectionBackground` 或真正的 Markdown 高亮统一隐藏。用户打开编辑页后仍可以主动选中文字。

## 4. 局部自动化验证

在现有 `section-native-editor-session.spec.ts` 里修改用例，复用现有的 `createView`、`openFileMock`、`focusMock` 和 `setCursorMock`。

1. 优先修改「打开为 source 后交接焦点」用例。把 fixture 设为 `### 14-18 沟通琐事\n- 好`，严格断言打开临时文件的选项只有 `active: true` 和 `state: { mode: 'source', source: true }`。`openFileMock` 的参数断言不要用会忽略多余字段的 `expect.objectContaining`，否则旧的 `eState.line` 恢复后测试仍能通过。
2. 复用同一个用例或原有正文末尾用例，断言打开完成、聚焦后，`setCursor` 只调用一次，参数是 `{ line: 1, ch: 3 }`。可以用 `mock.invocationCallOrder` 检查调用先后。以已包含具体字符位置的断言替代旧的「又调用了一次 `setSelection`」断言。保持原有延迟就绪用例对「就绪之前没有定位」的验证。
3. 保留已有的标题后起笔、尾部空行、CRLF、切换文档时取消定位、保存后跳回源格和恢复左侧栏的用例。尤其保留 `sourceFile` 的返回断言，它应继续接收 `eState.line` 和已有的左栏快照。
4. 新的打开参数断言应该在旧实现上失败，在修复后通过。这项测试覆盖的是导致黄色框的调用契约。实际黄色框和 iPhone 上的键入位置按下一节验收。

```sh
npm test -- src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts
npx prettier --check src/obsidian/helpers/inline-editor/section-native-editor-session.ts src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts src/styles/markdown/inline-editor.css
npx eslint src/obsidian/helpers/inline-editor/section-native-editor-session.ts src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts
git diff --check
```

按仓库约定完成提交、`npm run build` 和 `npm run sync:obsidian`。日常补丁按改动范围验证，提交信息仍要有中英文总结并通过校验。同步按 [AGENTS.md](../AGENTS.md) 指定正确的库，保留 `data.json`。手机载入本次同步的插件再验收，版本号相同不能用来判断加载的是新旧哪一份代码。

## 5. iPhone 验收与继续排查的条件

用测试日计划，在手机端按下表验证。正文有内容的用例进入后先观察一眼，然后**不要再点正文，直接输入**，以最终文字变化判定光标位置。

| 场景 | 操作 | 通过条件 |
| --- | --- | --- |
| 渲染预览，短正文 | 双击下侧详情中的 `- 好`，直接输入 `的` | 打开时没有黄色框，键盘正常出现，结果为 `- 好的`。 |
| 源码预览 | 切换下侧详情到源码，对同一格重复测试 | 同样无黄色框，首次输入追加到末尾。 |
| 多行正文与尾部空行 | 准备两条记录及末尾空行，双击后输入测试文字 | 追加在最后一条非空记录后，前一条和空行位置不受影响。 |
| 只有标题或带起笔预设 | 双击进入后直接输入 | 输入落在标题下已有规则算出的起笔位置。 |
| 保存与重新进入 | 保存返回九宫，从已打开的列表再选一格并双击，随后重新打开第一格 | 返回时是正确的格子和侧栏状态。两次进入都没有跳转黄框，首次输入都从各自正文末尾开始。 |

如果黄色框已消失但首字没有追加，先用一次定向诊断区分「没有执行定位」「定位成功后被覆盖」和「插入点正确但光标不可见」。用测试内容，仅检查临时编辑页的就绪结果、焦点状态、`getCursor('anchor')` / `getCursor('head')` 在定位完成后和首笔输入前的位置。两端应相同并等于预期末尾。核对期间不要记录正文。若定位未执行，先找出就绪检查在哪个条件退出。若确实有后续事件改写插入点，确认该事件与当前临时文件和窗格的关系后再定向修正。诊断代码用完移除。

交付时分别报告定向测试、构建同步及 iPhone 实测。没有手机环境时，把「首字是否追加到末尾、打开瞬间是否仍有黄色框」标为待验收，不用模拟单测代替真机结果。
