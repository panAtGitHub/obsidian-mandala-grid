# 日计划九宫格横向周历实施说明

本文供接手编码的模型直接执行。先读仓库的 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。本文只描述新增布局及其对现有日计划工作流的影响。

## 1. 已确认的界面

- 横向周历是**年度日计划九宫格专用**的周布局。入口在已经打开的日计划 `7×9` 周视图中。普通九宫格的 `3×3`、`9×9`、普通 `Nx9` 和日计划的单日 `3×3` 都没有这个入口。
- 顶部工具栏的「下一周」箭头右侧放**一个**竖列图标按钮。沿用现有工具栏按钮的尺寸、样式和高亮。图标固定，按钮在横向周历中高亮。两种状态分别提示「切换到横向周历」「切换到 7×9」。点击立即切换，来回切换共用当前日期锚点。
- 周一至周日横向七列，列头显示星期和日期，今天突出显示。纵向按用户勾选的格子编号展示。勾选 `x.2` 和 `x.4` 得到两行，再勾选 `x` 得到第三行。每个日期有自己的 `x`，对应该日期在计划年份里的序号。
- 「显示行」是横向周历独有的第二个控件，放在布局切换按钮右侧。原周导航继续负责上一周、回到本周和下一周。

```text
7×9      [‹ 第49周 ›] [▥]
横向周历 [‹ 第49周 ›] [▥ 高亮] [显示行 ▾]

┌──────────────┬────────┬────────┬────────┬────────┬────────┬────────┬────────┐
│              │  周一  │  周二  │  周三  │  周四  │  周五  │  周六  │  周日  │
│              │* 11/30 │ 12/01  │ 12/02  │ 12/03  │ 12/04  │ 12/05  │ 12/06  │
├──────────────┼────────┼────────┼────────┼────────┼────────┼────────┼────────┤
│ x.2 深度工作 │ 写提案 │ 改初稿 │ 查资料 │        │        │        │        │
│ x.4 沟通琐事 │ 回邮件 │ 项目会 │        │ 约评审 │ 发周报 │        │        │
└──────────────┴────────┴────────┴────────┴────────┴────────┴────────┴────────┘
* 今天。工具栏中的「▥ 高亮」代表原有按钮的高亮样式，实际按钮只显示图标。
```

## 2. 首版实施口径

这些是实现所用的默认行为。代码和测试统一按这里执行。

| 项目 | 行为 |
| --- | --- |
| 默认布局及显示行 | 新打开的窗格默认用现有 `7×9`。首次切到横向周历时显示 `x.2`、`x.4`。菜单可选 `x` 和 `x.1` 至 `x.8`。 |
| 行顺序 | 始终按编号排列。中心格 `x` 放最上面，子格按 1 到 8 排列。各行标签用编号加日计划当前模板里的名称。模板标题为空时只显示编号。 |
| 空选择 | 允许取消全部。保留顶部导航和七个日期列头，在内容区提示「请选择要显示的行」。重新勾选即时恢复。 |
| 记忆范围 | 同一文件的同一打开窗格内，切换布局或翻周记住所选行。两个窗格分别维护布局、所选行、日期锚点和格子焦点。新窗格或换文件时回到默认布局及行选择。布局和行选择只存视图运行时状态。 |
| 一周起始日 | 横向周历固定周一至周日，`7×9` 继续使用生效的文件设置。切换保留同一个 ISO 日期锚点。当 `7×9` 设为周日开周时，两种布局会按各自周界重算日期范围，切回后恢复原周界。 |
| 年度边界 | 属于其他年份的日期继续占列头，下方标为「超出本年」或使用同义的翻译提示。对应单元格不响应选格或编辑，数据仍来自当前年度文件。 |
| 平台 | 沿用现有日计划周视图的桌面可用条件。窄桌面窗格照常展示七列，七列均分当前可用宽度，不设置横向滚动。 |
| 交互 | 已有格复用现有日计划卡片的 Markdown、链接、双击编辑、侧栏和快捷键。缺少节点的本年格显示为空，只在明确编辑该格时走现有补格逻辑。 |

## 3. 放在哪个模块

现有 `resolveMandalaSceneKey()` 会为有效日计划的周视图返回 `{ viewKind: 'nx9', variant: 'week-7x9' }`。控制器注册表将这个键交给日计划周视图控制器，再由 `CardSceneHost` 挂载周视图布局。沿用这条链路，把横向周历作为**同一个日计划周场景内部的布局选项**。两个布局共享日计划的内容、日期锚点及格子焦点。

主要功能放在 [view-nx9-week-7x9](../src/mandala-scenes/view-nx9-week-7x9)，可以在该目录内新增 `week-calendar-layout.svelte`、`week-calendar-toolbar-controls.svelte`，以及一份必要的纯逻辑和相邻测试。现有 [layout.svelte](../src/mandala-scenes/view-nx9-week-7x9/layout.svelte) 只负责在当前网格和新布局之间分支。共享工具栏、投影类型、视图状态和快捷键接线可以有小改动，日历排版、选择行和显示规则留在日计划周模块。

保持现有 `MandalaMode`、`MandalaSceneVariant`、`layoutKind` 和主视图循环。普通 `Nx9` 的 [view-nx9](../src/mandala-scenes/view-nx9)、普通九宫格布局、文件格式和插件设置页均不需要增加日历功能。这个功能也无需新增命令、依赖、版本号或 YAML 字段。

接线顺序如下。

```text
有效的年度日计划文件 + 原有周视图可用条件
  → 现有 nx9 / week-7x9 场景
  → 原有日计划周控制器和卡片运行时
  → 原有 7×9 网格 或 日计划横向周历
```

入口使用现有周场景分支，并核对 `view.canUseNx9Mode(frontmatter)` 及日计划、周视图的生效设置。只用 `mode === 'nx9'` 判断会把普通文件也带进来。设置关闭、文件缺少日计划配置、配置禁用或无效时，两种日历控件都应消失，场景回退走仓库已有兼容逻辑。核对 [场景识别](../src/mandala-display/logic/mandala-profile.ts)、[兼容逻辑](../src/mandala-scenes/shared/scene-compatibility-logic.ts) 和 [MandalaView 入口](../src/view/view.ts)。

## 4. 视图状态和工具栏

### 4.1 状态

1. 在 `viewState.ui.mandala.sceneState.nx9.weekPlan` 增加周布局和横向周历行选择。可以组合为一个 `presentation` 字段。布局值用 `'grid' | 'calendar'`，行用 `0 | 1 | … | 8`，其中 0 表示中心格。默认是 `grid` 和 `[2, 4]`。缺省值与显式空数组必须区分。
2. 按现有模式更新类型、默认值、action、reducer 和读取函数。读取时兼容缺少新字段的旧状态和测试夹具，检查 `getMandalaSceneState()` 是否把新增字段漏掉。行选择写入前做去重和排序，只接受 0 到 8。
3. 从窗格的 `viewStore` 响应式读取布局和行集合。不要以模块级变量、共享 `documentStore` 或插件 settings 驱动。切换到其他主视图再回来时，同一文件和同一窗格仍可继续使用先前选择。检查 `setViewData` 的文件切换分支和 `onUnloadFile` 的复用路径，让换文件清掉新增状态，同时避免在同一文件的内容刷新时清掉选择。调用 `getState()`、`persistMandalaUiState()` 时无需新增持久化字段。
4. 布局切换前用已有 `closeNodeEditor(view)` 结束本窗格未提交的编辑，关闭本窗格的格子快预览。取消勾选正在编辑的行时也用同一关闭路径。只是增选一行，或删除另一行时，当前格仍在屏幕上且可继续编辑。翻周如果会让正在编辑的格离开屏幕，遵循同样的草稿规则。切换、翻周和设置显示行均不能调用保存来提交草稿。

入口文件为 [视图类型](../src/stores/view/view-state-type.ts)、[默认值](../src/stores/view/default-view-state.ts)、[actions](../src/stores/view/view-store-actions.ts)、[reducer](../src/stores/view/view-reducer.ts)、[运行时读取](../src/mandala-scenes/shared/scene-runtime.ts) 和 [编辑关闭与保存](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content.ts)。

### 4.2 工具栏

1. 在 [toolbar-center.svelte](../src/ui/toolbar/main/toolbar-center.svelte) 的周导航分支中，在下一周按钮后挂载日计划周模块的小组件。组件可直接用 `getView()` 和窗格状态。保留三个日期控件原本的顺序和位置。
2. 用现有 [Button](../src/shared/ui/button.svelte)、`topbar-button`、18px 的 `Columns3`。把横向周历状态传给 `active`，用 `label` 传当前的切换提示和可访问名称。按钮在两种布局里位置一致，键盘 Enter 或 Space 可操作。
3. 横向周历激活后显示「显示行」按钮。沿用 Obsidian 的 `Menu` 和 `MenuItem.setChecked`，各选项独立勾选，可多选。菜单定位到按钮，确保键盘触发也能定位。可参考 [工具栏 Menu](../src/ui/toolbar/main/components/search-actions.svelte) 和 [复选菜单](../src/obsidian/context-menu/render-context-menu.ts)。继续使用 `tx()` 和 [英文文案表](../src/lang/english-messages.ts)。
4. 每次打开菜单都从当前日计划的 `slots` 取标题，并读取当前窗格的选中项。把标题当作用户内容直接显示。UI 文案翻译，模板名称不翻译。检查中英文下按钮和行号都能正确读出。

## 5. 日期和工作集

`resolveWeekPlanContext()` 已能把日期锚点和周起始日转换成七个日期，并提供双向的坐标与 section 映射。继续调用它。新增一个日计划周布局的起始日规则，横向周历返回 `monday`，`7×9` 返回生效设置。规则只在日计划周路径使用。日期周界的源头必须一致，否则同一个坐标会指向不同的日期。

| 调用点 | 接法 |
| --- | --- |
| [mandala-view.svelte](../src/mandala-scenes/shared/mandala-view.svelte) 与 [root-controller.ts](../src/mandala-scenes/shared/root-controller.ts) | 让构建周上下文时用当前布局的实际起始日。布局切换或设置改变后能触发 Svelte 更新，并让派生缓存按真正使用的起始日失效。普通视图使用原设置。 |
| [toolbar-center.svelte](../src/ui/toolbar/main/toolbar-center.svelte) | 当前周序号用同样的起始日。横向周历的「回到本周」用 `getDefaultWeekAnchorDate()` 取得本地 ISO 日期。现有 `toISOString().slice(0, 10)` 使用 UTC，不能拿来计算今天高亮。 |
| [view.ts](../src/view/view.ts) 的 `materializeModeWorkingSet()` | 日计划周分支与渲染使用同一锚点和周界，覆盖进入模式、翻周和文件级周起始日覆盖。此处当前读取了全局 settings，接线时周分支要用生效设置，用传入的目标 mode 判断进入场景的情形。 |
| [navigate-mandala-week.ts](../src/view/helpers/navigate-mandala-week.ts) | 上下周沿用日期锚点加减 7 天，以及原有可见工作集加载。布局切换保留锚点；周界发生变化时按新周界重新加载可见工作集。 |
| [周方向键](../src/mandala-interaction/keyboard/try-mandala-week-7x9-navigation.ts)、[编辑命令](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/edit-commands.ts)、[快预览入口](../src/mandala-interaction/helpers/cell-preview-dialog.ts) 和 [快预览窗口](../src/ui/modals/cell-preview-dialog.svelte) | 用与布局一致的周上下文。快预览有两个入口，一个在打开时定目标，一个在窗口已打开时跟随选格，两处都要接上。 |

打开周视图且没有锚点时，沿用现有的本地今天。日期列头从真实 ISO 日期派生显示，星期可以用现有中英文 weekday helper。今天高亮比较完整的本地 ISO 日期，不能只比较日号。上、下周的列头由锚点推导，不能永远以今天为锚点。文件年度与日期年度不一致时由现有 `inPlanYear` 判断占位。闰年的 2 月 29 日由现有函数处理。

现有工作集预载只读取正文。切换布局、翻周、勾选行时可调用现有物化逻辑补齐内存投影，不能为此创建 Markdown sections 或刷新日期标题。用户明确编辑时才允许进入相应的补格流程。参见 [日期和 section 函数](../src/mandala-display/logic/day-plan.ts)、[周上下文](../src/mandala-display/logic/week-plan-context.ts)。

## 6. 投影、渲染和正文

1. 在 [周投影类型](../src/mandala-scenes/shared/scene-projection.ts) 的周布局 metadata 中把 `weekContext.rows` 传给实际布局。同步更新 [周控制器](../src/mandala-scenes/view-nx9-week-7x9/controller.ts) 真正调用的投影路径、[投影构造函数](../src/mandala-scenes/view-nx9-week-7x9/build-scene-projection.ts) 和 [CardSceneHost](../src/mandala-scenes/shared/card-scene-host.svelte) 的周布局 props。控制器缓存需包含列头依赖。仓库的 helper 测试和实际 controller 目前分别构造 props，单改测试用 helper 不会改变实际界面。
2. 复用 [现有卡片运行时](../src/mandala-scenes/view-nx9-week-7x9/runtime.ts) 所产出的卡片。它已经生成 63 个格子的 view model。横向布局筛选所选槽位，再为可见格计算 CSS 行列。只有当前布局挂载；横向周历只挂载用户选中的行。
3. 现有周坐标的 `row` 表示一周中的日期索引，`col` 表示槽位索引。保留这两个值作为卡片身份和交互坐标。横向 CSS 的列是原 `row`，横向 CSS 的行是在已选槽位中的顺序。CSS 位置和点击传给 `setActiveCellNx9Week7x9()` 的值须分别处理。例如 `[2, 4]` 时，第 2 条内容行的星期二取原坐标 `{ row: 1, col: 4 }`，在示意周对应 `335.4`。勾选中心格后原坐标依然相同。
4. 样式放在日计划周组件中。日期头和内容共用同一 CSS 网格，只保留周一至周日七列并均分当前可用宽度，不新增左侧行名列，也不让整块网格横向滚动；section 标题继续由卡片自身展示。用 Obsidian 主题变量处理今天、周末、边框和正文，周末列可以轻微降视觉权重。用可访问名称表达今天和占位，不能只靠颜色。长 Markdown 和有侧栏时验证日期仍对齐。
5. 已有节点直接复用 [MandalaCard](../src/mandala-cell/view/components/mandala-card.svelte) 的卡片输入和现有主题。显示行菜单仍来自模板，格内保留原子格 Markdown，包括已有标题；不再重复渲染左侧行名列。空节点给出空格区域，不用待办演示文字替代真实内容。新布局可用 date + slot 的稳定 DOM key。占位判断用 `isPlaceholder`，占位卡片的 key 或 synthetic section 不能拿去查找或创建节点。
6. 中心格行的主预览隐藏能确认是插件管理的当日标题。优先复用 [getDayPlanTitlePrefix](../src/mandala-display/logic/day-plan-body.ts)，以当前 section 和当前文件识别首标题。若该 helper 不能识别自定义标题顺序，可用 [buildCenterDateHeading](../src/mandala-display/logic/day-plan.ts) 与该日的生效标题模板做**首个非空行的精确比对**。两者都无法确认时保留全文。只对展示用的字符串切掉已识别前缀，标题以下的用户内容不处理。
7. 中心格预览如需接线，用周模块内的局部预览 action 包装 [createMarkdownPreviewAction](../src/view/actions/markdown-preview/markdown-preview-action.ts) 及它的已提交内容来源 `contentStore`。可在 `MandalaCard → CardMainContent → Content` 透传一个可省略的预览 action，只有横向周历中心格传入。默认 action、原始内容读取和编辑器输入继续原样使用。保留现有 Markdown 渲染、链接、订阅清理及节点变化更新。避免在 DOM 上无条件隐藏第一个标题，空中心格可能以用户自己的标题开头。

映射对照可直接用于用例。

| 展示行 | 2026-11-30 周一 | 2026-12-01 周二 | 2026-12-06 周日 |
| --- | --- | --- | --- |
| `x` | `334` | `335` | `340` |
| `x.2` | `334.2` | `335.2` | `340.2` |
| `x.4` | `334.4` | `335.4` | `340.4` |

## 7. 交互与保存

### 7.1 焦点

- 继续用 [setActiveCellNx9Week7x9](../src/mandala-scenes/view-nx9-week-7x9/set-active-cell.ts) 填充现有 `FocusTarget` 和周坐标。鼠标点已有卡片沿用现有捕获阶段选格和 `MandalaCard` 节点激活。空的本年格可以选择，点击时禁止创建节点；其他年份的占位直接忽略。
- 切布局时先用旧周上下文解析并保存焦点的真实 section，新布局值和重映射后的焦点一起更新，再按新周界加载工作集。用新周上下文的 `posForSection()` 重算焦点，避免短暂把旧坐标解释成新日期。若新布局没有这一天或已隐藏该槽位，清格子焦点。切换显示行时只在当前焦点行被隐藏时清焦点。
- 核查 `syncWeekSceneState()`。它现有的优先逻辑会按 active node 恢复格子焦点。横向周历中只恢复可见的 section，且明确选中的本年空格即使没有 active node 也要保持有效；不要被此前另一个格子的 active node 覆盖。已有 `7×9` 逻辑保持原有行为。
- 方向键只在横向周历分支切换移动维度。左右改原日期索引，保持槽位；上下在当前所选槽位列表中移动，跳过未显示的编号。忽略年外占位，边缘结束时消费方向键，避免落入普通 `Nx9` 导航。无有效焦点时首次方向键选一个有效的可见格；零显示行时保持无焦点。原 `7×9` 方向维度继续原样使用。

### 7.2 预览和编辑

- 横向周历下，Enter 和 Space 从**当前可见的真实 section**取目标。若当前格不再可见、是年外占位或没有焦点，结束该命令，避免落到旧 active node。空格且无节点时，Space 没有可预览内容。快预览已经开启后如果目标不可用，关闭或清空原预览，不能让 Enter 编辑上一格。
- 双击已有卡片、Enter 及详情侧栏沿用现有编辑工具。对本年空格，先选中再按 Enter 时，用 [ensureNodeForSection](../src/mandala-interaction/helpers/ensure-node-for-section.ts) 解析或创建正确节点，再用 [openNodeEditor](../src/mandala-interaction/helpers/open-node-editor.ts)。如果补格失败就结束操作，不能把旧 node ID 当回退目标。这个 helper 可能先物化一个已索引但未加载的节点，测试要覆盖这个情形。
- 提交继续用既有 `saveNodeContent()` / inline editor 的 section 保存链路。编辑器收到原始完整 Markdown，包含受保护的日期标题和已有子格模板标题。只读网格与快预览按已提交内容更新。保存不得整周重写 Markdown 或用预览字符串当保存源。用两个窗格验证从当天格保存后，另一窗格仍能编辑和保存自己的格。

## 8. 推荐实施顺序

1. 先打通日计划周场景内部的状态、按钮及可用条件，验证默认仍能打开原周视图和普通文件无入口。
2. 接通周界与工作集，先写出两个布局共享原坐标的纯逻辑用例，再做横向七列表格、显示行、双语言和空态。
3. 把原坐标传给现有卡片，补上横向键盘、无目标保护和中心格正文预览。用生产入口验证点击、预览、编辑及切换时的草稿行为。
4. 最后用真实 Obsidian 桌面窗格验收两种周视图、普通文件和双窗格。按仓库的变更交付流程执行。

## 9. 测试和验收

### 自动回归

优先在以下现有用例旁补小测试。新增纯逻辑测试放在日计划周模块，测试数据使用临时年度日计划。

| 用例位置 | 至少断言 |
| --- | --- |
| [日计划周投影](../src/mandala-scenes/view-nx9-week-7x9/build-scene-projection.spec.ts)、[运行时](../src/mandala-scenes/view-nx9-week-7x9/runtime.spec.ts) | 原网格仍有 63 格。横向默认显示 14 格，选中心格后有 21 格，零行有七列日期头。槽位过滤或排序不能改变 section 和原焦点坐标。 |
| [根控制器](../src/mandala-scenes/shared/root-controller.spec.ts)、[周上下文](../src/mandala-display/logic/week-plan-context.spec.ts) | 本地今天、周界切换、日期锚点复用、跨年占位、闰年。示例至少断言 2026-12-01 的 `x.4` 映射为 `335.4`。旧周设置为 Sunday 的用例在两种布局中分别断言首尾日期。 |
| [视图 reducer](../src/stores/view/view-reducer.spec.ts)、[场景运行时](../src/mandala-scenes/shared/scene-runtime.spec.ts) | 兼容缺省和显式空数组，两个视图状态互不影响，切换保留锚点。普通场景的焦点逻辑无变化。 |
| [工作集](../src/view/view.working-set.spec.ts)、[周导航](../src/view/helpers/navigate-mandala-week.spec.ts) | 文件级周设置的物化范围与渲染一致，边界周不会加载另一个年份的编号，切布局/翻周没有保存或整年物化的新增调用。 |
| [快预览目标](../src/mandala-interaction/helpers/resolve-cell-preview-node-id.spec.ts)、[打开快预览](../src/mandala-interaction/helpers/cell-preview-dialog.spec.ts) 和日计划周相邻测试 | 横向时左右走日期，上下走可见槽位。隐藏格、年外格和补格失败不会编辑旧节点。快预览打开和跟随都使用正确日期。 |
| 日计划周模块相邻测试 | 只读中心格去掉可识别的日期前缀。无管理标题、首行用户标题、日期不匹配和无法识别的自定义标题均保留。去前缀后的正文逐字一致，源字符串和旧场景的预览不变。 |

### Obsidian 桌面验收

| 操作 | 通过标准 |
| --- | --- |
| 打开启用了周视图的年度日计划，从 `7×9` 点击竖列按钮，再点一次 | 只有一个模式图标，位置、尺寸统一，只有启用时高亮。悬停提示随状态更新。返回同一锚点，模式切换不提交草稿。 |
| 打开普通文件、禁用周视图的日计划、日计划单日 `3×3` | 无横向布局入口、无显示行按钮。普通 `Nx9` 的分页和日计划原有周导航仍可使用。 |
| 默认两行，再勾中心格、取消两行、最后清空 | 行数、行名与菜单勾选一致。中心格位于最上方，日期标题仍保存在原文件。清空时按钮和日期头仍可用。 |
| 翻到历史周再切布局，各翻一周，然后回到本周 | 当前锚点不被切换按钮重置。本地日期的高亮和回到本周一致；周日起始的配置只应用于原 `7×9`。 |
| 在 2026 年文件看 2025-12-29 至 2026-01-04；在闰年文件看包含 02-29 的周 | 跨年时前 3 列是年外占位，1 月 1 日仍为 `1`；闰日能正确映射。年外格无法开始编辑或产生 section。 |
| 设两行，键盘或鼠标到 `335.4`，用 Space 预览、Enter 或双击编辑并保存 | 每条入口都只针对 `335.4`。删除当前行之后 Enter 不会编辑隐藏格。验证窄窗格和打开详情侧栏两种宽度。 |
| 左窗格看上周右窗格看本周，分别选行、编辑并保存不同的格 | 两边布局、行和当前周各自维护。未保存草稿只在编辑器内可见。对比原 Markdown，显式保存只提交目标 section。 |
| 切布局、翻周、调整勾选，保存前对比文件 | 除用户明确编辑触发的现有补格外，文件正文和 YAML 无变化。没有自动应用模板、生成日期标题或写入布局偏好。 |

日常代码交付按 [AGENTS.md](../AGENTS.md) 执行。运行表中实际受影响的 Vitest 文件，只对本次改动的源码做 Prettier 和 ESLint，再提交、构建和本机同步。提交前确认暂存区仅有本次工作，提交信息带中英文总结。若公共保存链路有改动，按实际影响扩大检查范围。正式发布按仓库要求执行完整检查。

在仓库根目录运行，测试命令另加实施时新建的相邻测试文件。

```sh
npm test -- src/mandala-scenes/view-nx9-week-7x9 src/mandala-scenes/shared/root-controller.spec.ts src/mandala-scenes/shared/scene-runtime.spec.ts src/mandala-display/logic/week-plan-context.spec.ts src/stores/view/view-reducer.spec.ts src/view/view.working-set.spec.ts src/view/helpers/navigate-mandala-week.spec.ts src/mandala-interaction/helpers/resolve-cell-preview-node-id.spec.ts src/mandala-interaction/helpers/cell-preview-dialog.spec.ts
# 完成本次源码检查和提交后
npm run build
OBSIDIAN_VAULT_PATH="$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/obsidian" npm run sync:obsidian
```
