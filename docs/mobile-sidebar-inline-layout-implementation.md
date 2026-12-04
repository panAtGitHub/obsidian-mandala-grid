# 手机端上方浏览区与工具栏实施说明

适用基线为 `b3a92f81`。开工前读 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。本次改动针对手机端的左栏布局、工具按钮和卡片点按。桌面端继续使用原有左栏布局和键盘交互，包括前一项固定搜索回焦规则。

## 1. 交付目标

将手机端悬浮在九宫格上方的左栏改为**工具栏下方、九宫格上方的可折叠浏览区**。它仍使用现有的左栏内容和开合状态。最新截图圈出的空位属于插件顶部工具栏。用户指定将「格子／搜索」和「全文」放在那里，因此浏览区里面直接从子标签开始。

```text
收起
插件工具栏  [≡]                       [九宫格]       […]
九宫格
格子详情（如已打开）

展开 · 搜索
插件工具栏  [≡] [格子 | 搜索] [全文]  [九宫格]       […]
上方浏览区  [⭕️] [✅] [下一步]
           36 个格子                               […]
           可滚动的卡片列表
九宫格
格子详情（如已打开）

展开 · 格子
插件工具栏  [≡] [格子 | 搜索] [全文]  [九宫格]       […]
上方浏览区  [列表] [分类] [色块]
           可滚动的卡片列表
九宫格
格子详情（如已打开）
```

左边的 `≡` 保留现有工具菜单职责，菜单内沿用左栏开关和放大镜。点左栏开关后关掉该菜单。浏览区展开时，「格子／搜索」和「全文」直接显示在工具栏，即使菜单已关闭也可以使用。收起浏览区后，这组控件消失，九宫格回到工具栏下方。用户选的模式、标签和全文设置留在当前视图。

点卡片会让九宫格定位到相应 section，已开启的下方详情跟随选中格更新。上方保持展开，原标签和列表滚动位置保留。浏览区无模态遮罩，用户可以直接点九宫格或详情。全屏搜索里的「固定到左栏」仍打开固定搜索面板，并选中新固定的标签。

主要验收场景为手机竖屏。横屏继续使用现有九宫格与详情的左右关系，本次只把同一个浏览区放在它们上方，以便旋转时共用一个实例和状态。Obsidian 自己的标题栏、底栏和导航不在改动范围。

## 2. 代码现状和需要拆掉的耦合

| 当前实现 | 对此任务的影响 |
| --- | --- |
| 手机 `LeftSidebar` 在外层 `main.svelte`，从视图的 `top: 0` 绝对定位，`z-index: 2000`。工具栏在内层 `root-shell.svelte`，层级为 `1000`。 | 悬浮左栏盖住工具栏和菜单。新浏览区应进入内容区的正常布局，旧透明点击遮罩也随之移除。 [手机挂载和遮罩](../src/mandala-scenes/shared/shell/main.svelte#L73) · [旧定位](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L287) · [工具栏层级](../src/mandala-scenes/shared/root-shell.svelte#L262) |
| `TabHeader` 和全文按钮在手机工具弹层的 `.buttons-group-wrapper` 内。手机通过 `showControls` 控制该容器显隐。 | 手机这两个控件要成为弹层的兄弟元素，显隐取决于 `showLeftSidebar`。 [工具按钮结构](../src/ui/toolbar/main/toolbar.svelte#L119) · [手机弹层显隐](../src/ui/toolbar/main/toolbar.svelte#L211) |
| 固定格子与固定搜索组件都有手机端确认后关闭左栏的分支。固定格子的自动滚动用了 `scrollIntoView`。 | 保留定位与选中，移除自动关闭。防止自动滚动额外拉动浏览区或页面。 [格子确认](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte#L241) · [搜索确认](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L288) · [自动滚动](../src/ui/sidebar/left-sidebar/components/pinned-cards/actions/scroll-active-pinned-node.ts#L6) |
| `LeftSidebar` 在手机挂载时会主动反转已打开的设置。主视图在全屏搜索期间换成另一分支。 | 移动挂载位置以后，必须删掉挂载时强制收起的逻辑，否则固定搜索刚打开面板，回来挂载时又会关掉。 [挂载重置](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L134) · [全屏搜索分支](../src/mandala-scenes/shared/root-shell.svelte#L182) |

## 3. 实施步骤

### 3.1 把浏览区放入正常布局

1. 在 [root-shell.svelte](../src/mandala-scenes/shared/root-shell.svelte#L193) 的普通视图分支中，保持现有工具栏在上，令 `LeftSidebar` 成为 `.mandala-body` 的第一个子组件、`.mandala-content-wrapper` 的兄弟。原有桌面分支本来就在这个位置，可用同一个组件实例路径渲染。保留 `.mandala-content-wrapper` 内的 `.mandala-scroll`、`SceneRuntimeHost` 和 `MandalaDetailSidebar` 及其绑定。
2. 在 [shell/main.svelte](../src/mandala-scenes/shared/shell/main.svelte#L73) 删除旧的手机 `LeftSidebar` 实例、`.left-sidebar-overlay`、对应样式和失去用途的 import/store 引用。全局搜索确认普通视图每个窗格只有一个左栏实例。这里的遮罩是旧左栏自己的遮罩，其他对话框的遮罩照旧。
3. 给根布局增加明确的手机样式作用域，例如根节点上的 `class:is-mobile-layout={Platform.isMobile}`。只在该作用域把 `.mandala-body` 设为纵向布局。工具栏维持独立的一行。手机竖屏下，布局是上方浏览区 → 现有九宫格 → 现有详情。横屏时，原来的网格和详情仍左右排列。用当前的 `isPortrait` 和 `squareSize`，照原路径传给场景，避免再加方向监听器。
4. 在 [left-sidebar.svelte](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L194) 将手机样式改为普通文档流，使用容器宽度、实色主题背景和底边界线。取消手机的 `absolute`、四周坐标、全高、右侧边框和旧层级。手机不渲染横向拖宽手柄。桌面继续用当前动画宽度、拖宽、边框和焦点处理。
5. 手机收起时浏览区占用 **0 高度**，里面的卡片按钮也不能获得焦点。可保持组件挂载，用移动端的明确 class 控制 `display: none`，避免每次点开关都销毁列表。移动端可见性用 `$showSidebarStore`，桌面的 `animatedSidebarWidth` 仍用于原来的宽度动画。删除原 `onMount` 中手机端的强制 toggle。初始状态使用现有设置默认值，已有设置也按原控制逻辑读取。 [开合派生状态](../src/mandala-settings/state/derived/view-settings-store.ts#L71)

### 3.2 将两个控件放到红圈位置

1. 在 [toolbar.svelte](../src/ui/toolbar/main/toolbar.svelte#L119) 里，让手机的 `TabHeader` 和 `LeftSidebarCardDisplayToggle` 紧随 `.mobile-toggle`，与写有 `topbar-mobile-popover` 的容器并列。它们只随 `$showLeftSidebar` 显隐。桌面仍按「左栏开关 → 格子／搜索 → 全文 → 放大镜」排列。直接复用 [分段按钮](../src/ui/sidebar/left-sidebar/components/tab-header/tab-header.svelte#L10) 和 [全文开关](../src/ui/toolbar/main/components/left-sidebar-card-display-toggle.svelte#L23) 的组件、文案、选中状态和无障碍属性。
2. 手机弹层仅保留当前的左栏开关和放大镜。左栏开关点击后执行原有 dispatch，并通过显式回调让工具栏执行 `showControls.set(false)`。可给 [LeftSidebarToggle](../src/ui/toolbar/main/components/left-sidebar-toggle.svelte#L11) 增加一个可选完成回调，桌面维持默认。不要寄希望于用父节点的普通 click 监听接住它，公共 [Button](../src/shared/ui/button.svelte#L10) 会停止 click 冒泡。收起浏览区再展开时，继续沿用当前模式和全文状态。
3. 继续使用 `view/left-sidebar/set-mode` 和 `view/left-sidebar/set-card-display`。手机切模式后只切换下方内容，`格子` 与 `搜索` 互斥，控件位置不变。保留现有的桌面焦点请求，手机不要因切标签把焦点强制移到九宫格或弹出键盘。
4. 工具栏布局保留左、中、右三区。优先保证左侧控件行和右侧「…」完整可点。现有列为 `auto minmax(0, 1fr) auto`，中心区域空间变窄时让九宫格按钮随空余区域向右移动。禁止绝对居中压在左边按钮上、工具栏变两行或整个页面产生横向滚动。先缩小移动行的间距和左右内边距，文字保持可读、触摸区保持可点击。
5. 检查中心区域里的其他控件。它不总是一个九宫格图标，9×9 还有标题开关，Nx9 和周计划还有分页、周导航等。若现有 `overflow: hidden` 会切掉按钮，调整**移动端中心槽本身**，用可横向触达的布局并让九宫格切换按钮一开始可见，保持右侧菜单可点。中心槽的改动不要影响桌面或把整个工具栏变成横滑条。 [中心栏的其他入口](../src/ui/toolbar/main/toolbar-center.svelte#L217)

### 3.3 控制浏览区高度并处理滚动

1. 上方浏览区宽度与九宫格内容区对齐，短列表随内容收缩。首版可以用 `max-block-size: min(210px, 32dvh)` 作为手机浏览区的总高度上限，包含标签与结果数量等头部。常见手机摘要模式下目标是看到约两三张卡片，具体露出几张受屏幕高度和字体设置影响。全文模式也使用同一个上限，由列表内部滚动。
2. 让标签栏和搜索结果数量行留在浏览区顶部。下方有且只有一个卡片清单承担该区域的纵向滚动。沿用搜索的 `.saved-search-list`。固定格子目前在 `.pinned-cards-container` 滚动，手机应把纵向滚动放到 `.pinned-list`。同时检查外层现有的 `height: 100%` 和手机底部 `padding-bottom: 24px`，按上方浏览区的实际需要覆盖，避免短列表填满高度或留出额外空白。各级 flex 容器给可收缩部分设置 `min-height: 0`，结果多时才出现内部滚动，长标签仍按现有逻辑横向滚动。完整保留列表项。 [格子标签与列表](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte#L282) · [格子列表样式](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte#L355) · [搜索头部与列表](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L335)
3. 工具栏在浏览区内部滚动时固定可达。现有 `.mandala-root`、`.mandala-body` 和 `.mandala-content-wrapper` 都有裁切约束。调整手机布局时要实际量九宫格与下方详情的盒子，并在可用高度不足时让工具栏下方的内容可向下滚到详情。维护现有方形网格尺寸，避免把九宫格和详情硬挤在剩余空间里或裁掉底部。对 NX9、周计划等本就内部滚动的场景，保留现有网格滚动容器和引用。 [布局约束](../src/mandala-scenes/shared/root-shell.svelte#L297) · [方形尺寸来源](../src/stores/view/orientation-store.ts#L14)
4. 普通点卡、展开／收起面板、点击全文都应避免无条件把列表滚回顶部。优先利用现有列表 DOM 与稳定的 card key。同一标签在浏览区收起后重开也应回到原滚动位置。如果移动浏览器对 `display: none` 的恢复实测有问题，再在现有列表组件内暂存该列表的 `scrollTop` 并在可见后恢复。新选的标签可以从首行开始，同一标签连续点卡应保留滚动位置。文件切换沿用现有模式和标签重置，旧文件的滚动位置不得套到新文件上。

### 3.4 点卡片定位但继续浏览

1. 修改固定格子和固定搜索各自的 `confirmItem`。手机平铺模式下，去掉确认成功后的 `view/left-sidebar/toggle`。保留 `navigateToSearchResult(section, view)` 的成功检查、取当前 node ID 和 `setActiveSidebarNode`。桌面原点击预览、方向键、Enter 与 Esc 路径照常。两类卡片已经在用共享卡片组件，继续使用 [PinnedCardItem](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L67)。
2. 手机单击继续用确认导航。现有 [navigateToSearchResult](../src/mandala-interaction/helpers/search-utils.ts#L84) 按 section 解析节点，目标尚未装入工作集时会尝试装入，并切换子九宫格、激活目标。详情订阅同一个 `document.activeNode`，会在已开启时自行更新。导航只执行一次，别额外创建一份目标状态、调用临时预览或强制打开详情／编辑器。 [详情数据来源](../src/ui/sidebar/mandala-detail-sidebar.svelte#L65)
3. 固定格子列表的 `scrollActivePinnedNode` action 会在活跃节点更新约 200 ms 后发起 `scrollIntoView`，它可能卷动列表之外的祖先。对新手机浏览区，禁用这条自动滚动即可，桌面继续保留。仍应看到当前卡片高亮，无须为此改变滚动位置。必要时等过原来的延迟再对比测试前后的 `scrollTop`。
4. 用户直接点九宫格、日期导航或下方详情时，同样保留上方浏览区的开合与标签。用户保存后若匹配结果发生变化，沿用现有提交后刷新；列表自然缩短时允许浏览器将滚动位置限制到新列表底部。

### 3.5 全屏搜索返回与数据边界

- 检查 [mobile-fullscreen-search.svelte](../src/ui/modals/mobile-fullscreen-search.svelte#L70) 的保存入口，沿用已有的有效关键词检查与去重。已有流程会设置当前搜索 key、切到 `search`、退出全屏，并在左栏未打开时执行开关。只要移除旧的挂载强制收起，这条路径应直接打开浏览区。若调整执行顺序，采用「写入／读取已有条目 → 设置 key 和模式 → 确保打开 → 退出全屏」，确保开关仅在原本收起时执行一次。
- 从「搜索」的空态点「添加搜索」，仍打开这套手机全屏搜索。正常取消或完成搜索，返回后依现有开合状态显示主界面；刚固定的词在返回后可立即点按。全屏分支会重新创建普通工具栏，因此浏览区控件不能依赖组件内部的 `showControls` 恢复。
- pin、色块、搜索词与其匹配方式和排序沿用现有数据。上方浏览区读原来的 `showLeftSidebar` 和视图状态。无需改配置格式、搜索索引、Markdown、模板、编辑保存或桌面回焦算法，也不需要给手机单独写一份卡片、标签或搜索服务。实现 UI 层变更时无需添加依赖。

## 4. 验收

用一份有日计划的测试文档，准备几个 pin、色块，手动固定 `⭕️`、`✅` 两个词。让 `⭕️` 有至少 15 条结果，包含第一屏以下的格子，并选两个不同日期的格子验证跨天定位。测试记录须区分布局验证和实际手机触摸验证。

| 场景 | 通过标准 |
| --- | --- |
| 主界面初始收起 | 左栏不占一行、不留遮罩，原来的九宫格和详情布局正常，插件菜单和九宫格切换入口可点。 |
| 工具菜单打开浏览区 | 点 `≡` → 左栏开关，弹层收起。红圈位出现「格子／搜索」「全文」，九宫格下移，上方块和下方内容无覆盖。再次通过开关能收起。 |
| 两种模式和全文 | 搜索只显示已固定的词及其结果；格子只显示现有的可用子标签和卡片。反复切换时工具栏保持同一行，点「全文」切换两种模式各自卡片正文的摘要与完整内容。 |
| 滚动和连续点卡 | 滚到 `⭕️` 列表中段，点 `76`，核对九宫格活跃 section 与已打开的详情，然后点另一日期的卡片。浏览区保持展开，同标签的列表位置不被重置。等待至少 200 ms 后也不应被自动卷走。用 pin／色块重复一次。 |
| 短列表和零结果 | 两三张卡片时浏览区随内容收缩。无搜索词时显示现有空态，有搜索词但无结果时显示「无匹配结果」。页面可继续使用，点「添加搜索」进入全屏搜索。 |
| 手机全屏搜索固定 | 面板收起时固定新词，返回后面板已展开，选中该词并显示结果。面板已经打开时再固定，返回时仍展开。点同一个「已固定」入口不会生成重复标签。 |
| 窄屏与方向 | 验收约 320 CSS px 的窄窗口、常见手机竖屏、横屏及深色主题。工具栏只有一行，各按钮可触达，页面没有意外横向滚动。横屏和 9×9／Nx9／周计划的中心控件仍可操作，旋转时没有重复浏览区。 |
| 详情和编辑 | 上方展开后仍能滚到、点击并通过原入口编辑下方详情。返回后点卡能继续浏览。关闭详情的用户设置照常生效。 |
| 桌面回归 | 左栏位于九宫格左侧，仍可拖宽；控制顺序、卡片样式保持原样。单击和方向键预览，Enter 确认，Esc 仍按固定搜索的历史返回。固定搜索的悬浮提示保持现状。 |

实现后只运行直接关联的测试。可先跑 [导航](../src/mandala-interaction/helpers/search-utils.spec.ts)、[左栏焦点](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts) 与 [根布局状态](../src/mandala-scenes/shared/root-shell-state.spec.ts) 的单文件测试。新增布局／交互断言时，参考 [Svelte 运行时测试](../src/shared/ui/svelte-runtime.spec.ts) 挂载相关组件。建议覆盖一次真实的「打开 → 点击卡片 → 保持打开」以及「全屏固定 → 返回后仍展开」，纯导航函数通过无法替代这两个路径的验证。触摸、滚动、工具栏换行以浏览器布局检查或手机实测为准。格式化和 Lint 只针对本次修改的源码文件，后续提交、构建与同步按 [AGENTS.md](../AGENTS.md) 执行。
