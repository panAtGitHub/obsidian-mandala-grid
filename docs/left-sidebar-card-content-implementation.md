# 左侧栏卡片「摘要 / 全文」实施说明

本文供接手实现的开发者使用。基线为 `6a020b6e`。先读 [AGENTS.md](../AGENTS.md)、[使用场景与数据规则](design-guide.md) 和 [左栏常用搜索实施说明](left-sidebar-saved-searches-implementation.md)，再在当前分支确认下文接线位置。本文规定固定搜索的卡片展示。早期搜索方案里的命中行摘要仍可作为后续搜索体验需求，当前这次交付采用与「格子」相同的标题和正文分段。

## 1. 交付目标

左侧栏的「列表」「分类」「色块」以及用户主动固定的任意搜索标签，都通过同一个 `PinnedCardItem` 展示对应格子。默认显示编号、标题和最多一行正文。开启「全文」后保留卡头，并显示该格的完整正文。固定搜索的关键词决定哪些格子入列，卡片内容取该格同一版本的已提交正文。

两项改动可以分开验收。

1. 修正固定搜索卡片的取数。历史格还未加载到当前工作集时，摘要也应正确分为标题和正文两行。
2. 在同一个卡片组件上增加全文模式，三种来源都使用它。用户在格子与搜索之间来回切换时，本窗格保留显示方式。

顶部临时搜索和手机全屏临时搜索继续使用各自现有的结果组件与摘要格式。Pin、色块和用户固定的查询沿用各自的设置与保存入口。正文来源为 Markdown，显示模式属于窗格内存状态。

## 2. 交互与视觉

建议把一个「全文」开关放在顶部工具栏现有「格子 / 搜索」切换组旁边，与左栏的现有控件一起显示。两种模式使用同一个开关。用固定文案「全文」与 `aria-pressed` 表达状态，选中反馈使用现有工具栏的激活视觉。左栏收起时沿用工具栏对左栏模式控件的显示条件。按钮放在现有左右模式组之外，作为独立按键，保持放大镜入口独立。

```text
顶部工具栏  [侧栏] [格子 | 搜索] [全文] [放大镜]

左栏 · 摘要                         左栏 · 全文
┌──────────────────────────┐       ┌──────────────────────────┐
│  61.3            历史格标题 │       │  61.3            历史格标题 │
│  - ⭕ 待办第一行…          │       │  - ⭕ 待办第一行           │
└──────────────────────────┘       │    - 子项                 │
                                   │                          │
                                   │  后续记录                 │
                                   └──────────────────────────┘
```

| 场景 | 期望 |
| --- | --- |
| 新开窗格或窗格切换文件 | 默认「摘要」。现有首次打开左栏、选中标签的规则照常执行。 |
| 开关「全文」、切换 `格子 / 搜索` 或内部标签、收起再打开 | 同窗格同文件共享并保留一次显示选择。切换仅更新左栏展示，主区所选格子、日期及临时搜索状态保持原值。 |
| 摘要模式 | 维持图示原有格子卡片的编号、右侧标题、正文行、边框、间距、原色块和选中轮廓。正文按宽度省略。 |
| 全文模式 | 卡片高度随内容伸展，仍由现有左栏列表滚动。正文保留段落、换行和缩进，长行自动折行。长标题也可折行，保证只有一行原文的格子在全文模式看得到全部文字。 |
| 只有标题、空正文或列表为空 | 只有标题的卡片没有额外正文占位。无固定项、无搜索标签、零命中沿用各视图原空态。 |
| 点卡片或按 Enter / Space | 沿用现有格子定位，保留手机侧栏收起行为。显示切换按钮本身支持标准键盘操作。 |
| 色块或搜索结果命中了带颜色的格子 | 同一 section 使用同一套颜色策略及透明度。同一格子在任一列表中的色块和文本对比一致。 |

首版全文采用现有 Svelte 文本输出，明确保留 Markdown 原文里的链接文字、任务标记和缩进。正文仍是只读预览，链接渲染和行内任务交互留给已有的格子阅读与编辑入口。避免在长列表里为每张卡额外启动 Markdown 渲染器。窄栏测试宽度按现有最小值 `250px`。

## 3. 先把卡片数据接对

当前固定搜索调用 `searchSaved()` 后，`convertToMandalaResults()` 把原文压成 60 字符的单行 `contentPreview`。随后侧栏尝试从 `documentStore.document.content[nodeId]` 重新取正文。历史格没加载时回退到已压平的摘要，解析器因此把标题和正文当成一行。问题进入组件之前就已经发生，修改卡片样式无法补回换行。 [固定搜索列表](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte) · [临时搜索转换](../src/mandala-interaction/helpers/search-utils.ts)

### 3.1 固定搜索列表

1. 保留 `DocumentSearch.searchSaved()` 的现有字面／模糊匹配和缓存入口。该入口的每个 `NodeSearchResult.item` 有 `sectionId`、`nodeId` 和完整 `content`。固定搜索列表直接从这份结果生成卡片，按现有 `compareSectionIds` 和 `SavedSearch.sort` 排序，以 `sectionId` 作为行身份。沿用 `navigateToSearchResult(section, view)` 现场定位。
2. 移除这条路径上 `convertToMandalaResults()` 和 `documentStore`／`contentPreview` 两级回退，也移除仅为中间展示数组存在的多余映射。计数、空态和列表来自同一份卡片结果。`convertToMandalaResults()` 仍由原临时搜索调用。
3. 结果变化由已提交版本和查询选择驱动。若结果缓存沿用可变 `Map`，订阅 `savedSearchRevision` 或后续共享的已提交版本，保证条目原地更新后能刷新列表。切换「全文」只传给展示层。查询、匹配方式、排序和已提交正文版本才决定是否重新生成搜索卡片数据。

### 3.2 固定格、分类与色块

1. 保留 `PinnedNodesStore`、`CurrentFileSectionColorMapStore`、现有顺序和三标签可见规则。现有列表构造只需把 `getPreview()` 的正文输入接到按 section 读取的已提交来源。以当前有效的固定格清单和色块清单为基础，使用已有 section 映射补足工作集以外的目标。读取卡片时无需先物化该 section。 [格子侧栏](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte) · [section 查找接口](../src/mandala-document/runtime/section-lookup.ts)
2. 保留 `resolvePinnedItemColorStyle`。固定搜索按对应 section 传入与格子相同的色值和透明度。把现有两边需要的颜色计算接到左栏共用入口，主题和底色按面板或主题变化读取一次，避免每个搜索结果重复调用 `getComputedStyle()`。不要把色值存进搜索缓存。 [颜色策略](../src/mandala-display/policies/pinned-item-color-style.ts) · [颜色 store](../src/mandala-display/stores/section-colors-store.ts)
3. 已提交来源的空字符串表示真实空格，`null` 表示 section 不存在或当前尚无可用快照。保留这项区别。不存在的旧引用交给已有失效项处理；点击定位时以当前文件实际 section 为准。

### 3.3 卡片唯一实现

保持 [PinnedCardItem](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte) 为唯一卡片组件，原来的 DOM、布局、状态 CSS 和键盘处理继续放在这里。列表父组件只控制来源、排序、过滤、选中、点击定位和空态。建议让共享 [正文解析器](../src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content.ts) 产生 `title`、`bodyPreview` 和 `fullBody`，同一条原文只解析一次。

- `title` 沿用现有规则，取首个非空行并去除用于卡头展示的 Markdown 标题前缀。日计划的日期与模板标题沿用原文。无标题样式的格子仍按现有首行规则生成卡头。
- `bodyPreview` 取卡头之后首个非空正文行。保持现在的摘要空白与省略规则，尤其是标题后空行、列表缩进和只有标题的情况。
- `fullBody` 取卡头之后的完整内容。保留正文内部空行、缩进、任务标记和所有后续文字，卡头与正文之间的空白分隔行可以在展示层略过。兼容 LF 与 CRLF。全文模式放开标题摘要的省略限制，确保长首行也完整可读。
- 用同一个正文节点承载两种模式，按模式选择文本和换行规则。全文可用 `white-space: pre-wrap` 与 `overflow-wrap: anywhere`，摘要保留现有 `nowrap`、省略和间距。保持文本转义，不插入 HTML。

共享卡片上的 `.pinned-list-item` 也被全局右键菜单当成行为选择器。实施时让**原固定格菜单仍只识别格子面板对应的卡片**，例如把现有菜单选择器限定到 `.pinned-list`，在预判断和实际菜单入口保持一致。共享组件的 DOM `id` 只保留原格子侧需要的值，搜索侧使用 section key 和回调。同一格同时出现在两边时应只有一个相同 DOM ID，普通搜索命中不应误进「解除固定」菜单。 [菜单预判断](../src/view/actions/context-menu/card-context-menu/should-show-node-context-menu.ts) · [菜单接线](../src/view/actions/context-menu/card-context-menu/show-node-context-menu.ts) · [格子滚动依赖](../src/ui/sidebar/left-sidebar/components/recent-cards/helpers/scroll-card-into-view.ts)

## 4. 已提交正文与缓存

**已提交**指首次从磁盘接收的 Markdown 快照，之后每次成功写入或接受外部文件修改形成的新版本。搜索匹配和卡片正文要读同一代数据。正文随文件已有保存流程更新。

当前 `getSectionLookup()` 在工作集模式读 `sourceRuntime`，全量加载后读当前 `documentStore`。`getContentForNode()` 先读 `documentStore`。`saveDocument()` 也可能先更新 `this.data` 和 `sourceRuntime`、再排队写盘。因而这些值、`lastLoadedBody` 和 `contentRevision` 不能单独充当成功保存的凭证。 [读取与保存入口](../src/view/view.ts)

### 4.1 一个文档共用一份已提交来源

- 建议沿用已经按文档共享的 `DocumentPersistence` 生命周期作为存放位置。最小接口是按 section 提供完整原文、提供 section 列表，以及一个可订阅的版本变化。复用已有 `MandalaSourceRuntime` 的查找与更新能力。可以复用已确认来自同一已提交版本的索引，任何会被乐观更新的运行时引用需要隔离。按需初始化只读索引，初次渲染直接使用打开文件时已接收的正文快照。
- 初始化和外部更新接在真正收到磁盘内容的入口，覆盖快速工作集投影和全量加载；单靠 `document/file/load-from-disk` 会漏掉分支。核对 `setViewData()` 的实参和文件身份，特别是第二窗格加入时 `joinDocumentViews()` 可能用现有窗格的内存正文覆盖 `this.data`。接线要在实际归并共享文档后解析归属。`DocumentSearch` 早于 `useExistingStore()` 创建，避免拿构造时的占位 `DocumentStore` 锁定共享状态。
- 单格写入、checkbox 队列和结构写入优先复用 [DocumentPersistence](../src/view/helpers/document-persistence.ts) 的 `vault.process()` 成功边界。发布实际成功写入的内容和受影响的 section，保留现有冲突校验、错误提示及恢复副本。单格更新沿用已有 section 增量工具 `replaceSectionContents()` 或复用写入时已经构造的索引。写入合并了其他变化时，以实际提交的快照为准；外部或结构变化可按新快照失效并重建一次。避免同一次提交既在写盘回调又在 Obsidian 自己的文件通知里重复发布。 [section 写入校验](../src/mandala-document/runtime/patch-section-contents.ts) · [索引运行时](../src/mandala-document/runtime/source-document-runtime.ts)
- 移动端原生编辑、批量格式化等直接写源后，由现有文件回读进入同一快照更新入口。核对正常写入、排队中、保存失败、文件切换和本机写入通知的先后顺序。晚到的通知按文件与快照版本判定归属。读取及展示阶段无需为每张卡读盘、构建索引或加载完整工作集。

### 4.2 搜索缓存与性能边界

- 保留 `searchSaved()` 和现有查询键、匹配模式、排序。用每个文档的一份已提交来源维护固定搜索的索引和命中缓存。现状是每窗格各持 `committedCollection` 与 `committedFuses`、查询缓存却共享，保存监听又由一个窗格持有。另一个初始化过的窗格会用旧索引回答首次查询，还会污染共享结果。让已提交来源、索引失效和命中缓存按同一真实文档身份更新。临时搜索继续使用它的现有实时链路。 [搜索缓存实现](../src/stores/view/subscriptions/effects/document-search/document-search.ts)
- 冷查询在首次进入可见的固定搜索时建立。现有 [LeftSidebar](../src/ui/sidebar/left-sidebar/left-sidebar.svelte) 始终挂载两个子面板，并通过 CSS 隐藏其中一个。对固定搜索加可见条件，让左栏关闭或仍在「格子」时跳过首次全文件查询和卡片组装。可以保留已有面板结构以保住滚动，直接把可见性接到结果计算。已算过的标签切换走内存结果。已提交单格变化只重新判断该格在已有查询中的归属；现有模糊查询索引同步沿用 Fuse，已有可靠的索引更新后再量化进一步优化。
- 「摘要 / 全文」的显示状态不进查询键，不触发查询、归类、排序或保存。测试时可统计 `searchSaved()`、排序和持久化入口的调用次数，切换开关时应为零。保留现有稳定 key 和滚动容器，按需展开当前可见面板。相同正文无需为每个查询重复复制，缓存可以保留原条目引用。

## 5. 状态和控件接线

在现有 `ViewState.ui` 加 `leftSidebarCardDisplay: 'summary' | 'full'`，默认 `summary`。跟随 `view/left-sidebar/set-mode` 的现有 action／reducer 模式接一个 `set-card-display` action，`resetLeftSidebarState()` 切换到另一份文件时重置。开关由工具栏读取并写入同一窗格状态，`LeftSidebar` 将显示方式传给两边，列表父组件再传给 `PinnedCardItem`。保留现有 sidebar mode、查询键、格子分类和选中状态字段。 [默认值](../src/stores/view/default-view-state.ts) · [类型](../src/stores/view/view-state-type.ts) · [action](../src/stores/view/view-store-actions.ts) · [reducer](../src/stores/view/view-reducer.ts)

控件接在 [toolbar.svelte](../src/ui/toolbar/main/toolbar.svelte) 已有的 `showLeftSidebar` 分支。复用现有工具栏按钮样式。若通用 `Button` 当前无法传 `aria-pressed`，这个局部按钮可用原生 `button type="button"` 配现有样式类。文案沿用 `tx()` 与 [英文文案表](../src/lang/english-messages.ts)；中文「全文」、英文「Full text」。在桌面和现有移动工具栏都验证能聚焦并切换，窄栏换模式时保持查询标签可达。

这次显示偏好只需要随窗格生命周期保留。仓库的 Markdown 写入、Pin、色块和查询配置存储继续按原契约运行，因此无需新增数据字段迁移或正文缓存持久化文件。

## 6. 推荐实施顺序

| 顺序 | 最小变更 | 完成标准 |
| --- | --- | --- |
| 1 | 固定搜索从 `searchSaved()` 原始结果直接取正文，沿用现有卡片与解析器。 | 不加载历史格也有正确两行摘要；顶部临时搜索仍通过原转换器。 |
| 2 | 建立可确认的已提交 section 读取，在成功写盘和实际文件加载入口对齐版本；固定搜索与格子接同一标准。 | 未保存、保存失败及双窗格都不会读到错版本。首次读全文仍可按需，旧固定搜索配置可用。 |
| 3 | 提供共享正文模型和全文开关，接原颜色规则，收紧固定格菜单选择器。 | 三种来源共享组件和视觉，原固定格滚动与菜单正常，普通搜索命中无重复 ID。 |
| 4 | 固定搜索接可见条件，验收切换只改变显示。 | 左栏隐藏与格子模式不触发首次查询，开关不触发重搜、排序或保存。 |

第一步可单独交付修正摘要。全文功能交付应完成后续验收；仅使用目前名称叫 `committedCollection` 的缓存无法证明首次取数已经满足保存边界。

## 7. 局部验收

使用构造的小型年度日计划与普通九宫格文件。至少准备一个带颜色并固定、同时可被 `⭕️` 搜到的格子，一个历史未加载格子，一个仅标题格子，以及一个包含换行、任务标记、嵌套缩进和长首行的格子。用可复现的合成数据验证。

| 用例 | 断言 |
| --- | --- |
| 历史格 `61.3` 的原文为 `### 历史格标题`、空行、`- ⭕ 第一条待办`、若干后续正文 | 未进入 `61.3` 时已分出正确卡头与首行正文。点进再离开时卡片数据保持一致。工作集外结果无需物化。 |
| 同一格先后从「列表」「分类」「色块」「搜索」查看 | 摘要的卡头、正文、色值、间距一致。打开全文看到全部正文、首行和段落。返回摘要恢复原高度。`⭕️`、`- [ ]`、`✅`、「下一步」各自只有在用户主动固定后才出现。 |
| 全文下切换标签、收起重开、打开另一个窗格或文件 | 同一窗格同一文件保留选项，另一窗格与新文件默认摘要。按下开关时没有定位、查询或写盘动作。 |
| 输入未保存草稿，模拟单格或 checkbox 正在排队、失败、成功，以及磁盘外部修改 | 前三种情况显示上次成功内容；成功后匹配与卡片正文同步更新。外部修改能刷新快速投影和全量加载两条路径。 |
| 窗格 A 和 B 都看过 `⭕️`，A 保存把某格的 `⭕️` 改为 `✅`，B 首次打开此前未计算过的 `✅` 标签 | 旧列表移除，新标签找到该格，两个窗格读同一提交版本。初次查询在任一窗格发起结果一致。 |
| 右键原固定项、右键普通搜索命中、同一格同时位于两边 | 原固定项菜单操作及自动滚动正常；搜索结果不进入固定格专用菜单；同一 DOM ID 只出现一次。 |
| 250px 窄栏、键盘、移动端、简单深浅主题 | 全文折行，滚动容器和原卡片可操作，原临时搜索仍走原下拉或全屏结果样式。 |

优先扩充相邻的 [解析器测试](../src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content.spec.ts)、[DocumentSearch 测试](../src/stores/view/subscriptions/effects/document-search/document-search.spec.ts)、[view reducer 测试](../src/stores/view/view-reducer.spec.ts)，修菜单时加上 [菜单分流测试](../src/view/actions/context-menu/card-context-menu/should-show-node-context-menu.spec.ts)。若改到保存读取边界，定向跑 [working set](../src/view/view.working-set.spec.ts)、[保存队列](../src/view/helpers/persist-snapshot-queue.spec.ts) 里关联用例。加一项跨层自检，直接从未加载 section 的 `searchSaved()` 命中走到共享卡片正文。只测试解析器本身无法防止再次把 `contentPreview` 当原文传入。

按 [AGENTS.md](../AGENTS.md) 执行日常交付。先格式化和 Lint 修改的源码，运行相关 Vitest 用例，再提交、生产构建和同步 Obsidian。同步保留 `data.json`。如果 pre-commit 强制全量测试，按仓库约定只为本次提交跳过相关钩子并执行提交信息校验。视觉验收使用上表的操作和结果，依赖测试样本或维护者提供的截图。
