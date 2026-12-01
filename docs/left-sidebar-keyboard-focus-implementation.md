# 左侧栏键盘焦点实施说明

本文供接手实现的开发者使用。代码基线为 `ac7bc5c1`。先读仓库的 [AGENTS.md](../AGENTS.md)、[使用场景与数据规则](design-guide.md) 和 [左侧栏卡片实施说明](left-sidebar-card-content-implementation.md)。卡片文档记录了原先单击直接定位的行为，本次按下文更新桌面交互。继续复用同一套卡片组件、摘要与全文、色块和列表排序。

## 1. 用户看到的行为

桌面左栏先选中一张卡片，按 Enter 后才定位到主区并把键盘交给九宫格。浏览期间，主区的当前格子、九宫中心、日期、周锚点和页面位置都保持原值。

| 操作 | 左栏和主区的表现 |
| --- | --- |
| 点顶部「格子 / 搜索」中的任一项 | 切到该模式当前使用的内部标签，把焦点放到该列表的第一张卡片。再次点当前模式也能把键盘接回左栏。 |
| 点「列表」「分类」「色块」或固定搜索标签（如 `⭕️`） | 采用该标签现有的列表和排序，焦点落在第一张卡片。再次点当前标签同样可进入列表。 |
| 单击左栏某张卡片 | 焦点与浏览高亮落在该卡片，从这一行开始上下浏览。 |
| 卡片上按 `↑ / ↓` | 按当前列表的显示顺序移动一行，需要时滚动左栏。第一行按上、末行按下都停在原行。 |
| 卡片上按 Enter | 定位到高亮项对应的主格。成功后左栏保持展开，键盘交给主区，下一次方向键从该格继续。一次 Enter 完成一次定位。 |
| 模式或标签下没有可用卡片 | 焦点留在触发切换的按钮，上下键留在左栏交互范围内。现有空态和添加搜索入口继续可用。 |
| 键盘 Tab / Shift+Tab，或鼠标点到列表外 | 随实际焦点退出当前列表。Tab 按常规顺序访问其他控件，同一列表只占一个 Tab 停靠位。 |
| 手机上点左栏卡片 | 保留现有触屏定位和收起规则。两阶段操作适用于桌面左栏。 |

例如，主区当前在 `334`。点击「⭕️」后，左栏选中第一条 `61.3`。按下键，左栏高亮 `68.6`，主区仍停在 `334`。此时按 Enter，主区才切到 `68.6` 所属的九宫并选中该格，接下来的方向键继续操作主区。

## 2. 现状与复用位置

| 代码位置 | 已有行为与本次接线 |
| --- | --- |
| [顶部工具栏](../src/ui/toolbar/main/toolbar.svelte) · [格子 / 搜索切换](../src/ui/sidebar/left-sidebar/components/tab-header/tab-header.svelte) | `TabHeader` 的 `onChange` 接到 `setSidebarMode()`，目前只派发 `view/left-sidebar/set-mode`。从这个用户操作入口发起切换后的焦点交接。顶部保存搜索、文件切换也能改变 mode，因此焦点交接应由点击发起。 |
| [格子侧栏](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte) · [固定搜索侧栏](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte) | `setSortMode()` 和 `selectSearch()` 更新标签。两个列表的 `handleClick()` 都会立即定位。将点击标签、选中行、确认行接为独立步骤。格子面板的自动标签回退沿用原状态更新。 |
| [共享卡片](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte) · [左栏容器](../src/ui/sidebar/left-sidebar/left-sidebar.svelte) | `PinnedCardItem` 当前把 Enter 和 Space 都交给点击回调。两个列表已经共用它。左栏同时挂载两个面板，通过 `data-mode` 控制显示，聚焦时只在当前可见面板内查找。 |
| [左栏选中动作](../src/stores/view/subscriptions/actions/set-active-sidebar-node.ts) · [view reducer](../src/stores/view/view-reducer.ts) | `setActiveSidebarNode()` 同时更新 `pinnedNodes.activeNode` 和主区 `ui.mandala.focusTarget`。浏览中的高亮保存在左栏局部，原 Pin 与右键相关状态沿用已确认选中的语义。 |
| [顶部直接搜索输入](../src/ui/toolbar/main/components/search-input.svelte) · [顶部直接搜索结果](../src/shared/ui/mandala-search-results.svelte) | 第一次 Enter 从搜索框进入列表，上下键移动高亮、滚动并调用 `previewSearchResult()` 切换主区预览。第二次 Enter 落实定位并关闭临时搜索。左栏采用同样的焦点交接节奏，浏览阶段只更新左栏。 |
| [定位函数](../src/mandala-interaction/helpers/search-utils.ts) · [聚焦函数](../src/stores/view/subscriptions/effects/focus-container.ts) | `navigateToSearchResult(section, view)` 解析真实 section，必要时加载工作集并激活主格。`focusContainer(view)` 聚焦 [主区滚动容器](../src/mandala-scenes/shared/root-shell.svelte)，主区热键使用当前选中的格子。 |
| [视图热键入口](../src/view/actions/keyboard-shortcuts/view-hotkeys-action.ts) · [热键过滤](../src/view/actions/keyboard-shortcuts/helpers/should-handle-view-hotkey.ts) | 默认上下键走 [主区方向导航](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/navigate-commands.ts)，主区 Enter 会 [进入编辑](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/edit-commands.ts)。左栏获得焦点时，视图热键须让出左栏负责的按键。 |

## 3. 实施步骤

### 3.1 共用列表导航与焦点入口

1. 在左栏模块给两个可见列表复用一段键盘处理，可以用局部 Svelte action 或委托处理。继续复用 `PinnedCardItem`，各列表传入原有的 section 定位回调。按当前列表的 DOM 顺序找相邻卡片，分类视图的顺序由原来的排序决定。
2. 用实际 DOM 焦点表示键盘所在区域。桌面每个可见列表只给一张卡片 `tabindex="0"`，其余为 `-1`，仍可通过鼠标或程序聚焦。以已有稳定 key 或 section 标识卡片。焦点移动后，在左栏现有滚动容器内让目标行进入视野，可用 `focus({ preventScroll: true })` 配合局部滚动。桌面采用 `listbox` 时，两个列表都给容器可访问名称，把卡片对应为 `option` 并同步 `aria-selected`。标签本身继续可以用键盘激活。
3. 用原卡片的选中轮廓呈现浏览高亮，同一可见列表只高亮一张卡片。鼠标点击切换标签后也应有明确的高亮反馈。同一个格子可能同时出现在两个列表或两个窗格，通过当前面板引用和稳定 key 找卡片。保留原固定项供右键菜单和自动滚动使用的 `id`。
4. 从两类标签的用户操作入口请求聚焦。先派发原有模式、排序或查询 key，再等待 Svelte `tick()`，从当前窗格的左栏根节点找到新可见列表并聚焦首行。可复用 `view.contentEl` 内的左栏引用或组件上下文中的本地引用。遇到空列表就保持触发按钮的焦点。如果此间发生新的点击、焦点已转移、换文件、收起或卸载，作废旧请求。
5. 列表刷新时，若用户仍在浏览且当前项尚在，按稳定 key 保持它。若当前项消失，选最近可用行，列表为空时回到对应标签。若用户已经离开列表，刷新保持其现有焦点。文件加载、全文切换、后台设置与排序自动回退沿用原更新路径，聚焦首行由显式操作触发。

### 3.2 划定热键范围与确认入口

1. 卡片上的普通 `↑ / ↓` 和 Enter 在左栏内处理，并调用 `preventDefault()` 与 `stopPropagation()`。Space 在桌面卡片上也由列表拦住，以免触发主区的预览快捷键。标签聚焦时，上下键由左栏保留，Enter / Space 保留标签的原生激活行为。检查输入法组合态与带修饰键的事件，保持非本功能按键的现有行为。
2. 同时检查 `viewHotkeysAction` 的 Obsidian `view.scope.register()` 路径与 DOM 后备路径。两处都有可能在 `shouldHandleViewHotkey()` 之前尝试匹配命令。对左栏持有的按键，在匹配命令之前做有范围的让行，保持真实编辑器目标的现有优先级。只拦截组件事件冒泡不足以阻止先执行的 scope 命令。
3. 热键让行依据事件目标、传播路径或实际焦点，必要时复用现有过滤器对非元素目标的回退。范围限本窗格的列表、内部标签和顶部「格子 / 搜索」组。顶部组在空态下也可能继续持有焦点。避免新增窗口级 `keydown` 监听或跨窗格共享焦点标记。
4. Enter 从当前列表拿到实际聚焦项与 section，并调用 `navigateToSearchResult(section, view)`。确认已定位到实际目标后，按需更新已确认的左栏选中状态，再调用 `focusContainer(view)`。如需同步 node ID，使用定位后当前 section 映射中的值。失败时保留左栏焦点及主区原选格，按现有失效项规则处理。
5. `focusContainer()` 在编辑进行中会跳过聚焦。若用户从尚有未提交草稿的格子确认跳到另一格，沿用现有 [关闭编辑入口](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content.ts)，使草稿按设计规则退出，避免意外提交。检查调用顺序，让真实的主区键盘焦点在定位成功后落到位。关闭左栏时，只在焦点仍处于即将隐藏区域的情况下，把焦点交给可用控件。

### 3.3 范围与性能

- 两阶段操作限桌面左栏列表。顶部临时搜索、手机全屏临时搜索、右详情栏、主区编辑和「固定到左栏」入口沿用现有交互。
- 浏览、点击卡片和上下移动只更新局部高亮、焦点和滚动。实现时验证这些操作没有触发固定搜索、排序、正文解析、工作集加载或持久化。用户切标签时继续使用现有列表计算，确认后使用现有定位及记录链路。
- 修改范围集中在左栏、顶部模式控件接线和主区热键让行。正文、`data.json`、候选排序、查询缓存及主区导航算法沿用原实现。

## 4. 局部验收

准备一份小型年度日计划或普通九宫格样本。包含三个固定或带颜色的格子、一个用户主动固定且有多个命中的「⭕️」标签、一个零命中标签，其中一个命中来自未加载的历史 section。

| 用例 | 验收标准 |
| --- | --- |
| 主区已选格，点顶部「搜索」，再点「⭕️」并直接按下键 | 两次显式切换都能让结果列表接键。高亮随下键移到第二张卡片，主区原格子与位置保持。 |
| 在「列表」「分类」「色块」间切换并连续按方向键 | 按各自显示顺序移动，首尾停住。格子和搜索各自的左栏滚动容器都能露出当前行。 |
| 单击列表中间一行，按上或下，再按 Enter | 单击和上下移动只影响左栏。确认时定位一次，主区选中准确的 section，实际焦点到主区容器，编辑器保持关闭。下一次方向键从该格继续。 |
| 切到零命中／无固定项，按上下键、Enter，再退出焦点 | 空态控件仍可用，上下键不驱动主区，Enter 不确认旧卡片。Tab、Shift+Tab 或点击离开后，新目标正常接管。 |
| 快速切标签，收起侧栏，或切换窗格与文件 | 延迟请求不会聚焦旧标签、隐藏面板或其他窗格。全文切换与后台刷新不会把主区键盘焦点抢回左栏。 |
| 从固定搜索浏览未加载的历史格 | 浏览时工作集不变。Enter 后按现有路径加载并激活正确的格子。 |
| 目标格在浏览时被删除，或确认解析失败 | 仍有当前列表项时可以继续浏览。旧目标不触发错误跳转，键盘不交给主区。 |
| 主区有未保存草稿，浏览后确认另一格 | 浏览不触发保存。确认遵循现有草稿退出规则，定位并获得正确的主区焦点。 |
| 同一文件打开两个窗格，并分别试用顶部输入框和直接搜索 | 各窗格的浏览状态与焦点相互独立。输入法确认、顶部搜索的两次 Enter 和主区现有热键照常工作。 |
| 手机触屏、桌面窄栏及固定项右键 | 手机单击仍按原路径定位。桌面窄栏能滚动查看当前项，原固定项菜单与滚动目标仍可用。 |

自动测试聚焦热键分流和一次完整交接。扩充 [热键过滤测试](../src/view/actions/keyboard-shortcuts/helpers/should-handle-view-hotkey.spec.ts) 与 [视图热键测试](../src/view/actions/keyboard-shortcuts/view-hotkeys-action.spec.ts)，覆盖 Scope 和 DOM 后备路径。列表测试检查实际焦点、首行、相邻顺序和空态，可参考 [现有 Svelte 运行时测试](../src/shared/ui/svelte-runtime.spec.ts)。对有 Scope 的回归，直接调用已注册的 Scope 回调并验证主区命令未执行。

按 [AGENTS.md](../AGENTS.md) 做局部测试和交付。桌面运行时至少实际按一遍「点标签 → 下键 → 回车 → 主区下键」，用测试样本核对焦点及主区选格。若提交钩子会强制跑全量检查，按仓库约定只对该次提交跳过相关钩子，并执行提交信息校验。
