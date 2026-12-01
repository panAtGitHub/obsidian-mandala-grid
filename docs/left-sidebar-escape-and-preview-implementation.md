# 左侧栏 Esc 回焦与九宫格联动实施说明

代码基线为 `22a4c4ae`。本文接续第一阶段左侧栏键盘焦点实施，调整桌面 Esc 与方向键的规则。范围包括「列表／分类／色块」和用户固定的搜索标签，例如 `⭕️`。两边沿用同一张卡片组件。实施前先读 [AGENTS.md](../AGENTS.md)、[使用场景与数据规则](design-guide.md) 和 [第一阶段左侧栏键盘焦点实施](left-sidebar-keyboard-focus-implementation.md)。

## 1. Esc 将键盘焦点交回左侧栏

### 交互规则

桌面左栏已打开、当前窗格没有格子编辑会话时，从九宫格浏览区按 Esc，将实际键盘焦点移回左栏。九宫格当时显示的内容和选格保持在原位置，下一次上下键开始浏览左栏。焦点已经在当前左栏卡片上时，保留该卡片。

| 当前显示的左栏 | Esc 的焦点落点 |
| --- | --- |
| 当前列表还包含上次确认的卡片 | 回到该卡片，并在左栏内滚动使它可见。 |
| 有卡片，上次确认项不在当前列表内 | 聚焦当前列表第一张卡片。 |
| 当前搜索标签零命中 | 聚焦当前搜索标签，继续响应这个标签原有的键盘操作。 |
| 搜索模式还没有固定标签 | 聚焦现有「添加搜索」按钮。 |
| 格子模式没有固定项和色块 | 聚焦同窗格顶部「格子／搜索」的当前模式按钮。 |

若编辑器、只读快速预览、临时搜索或当前取消操作正在使用 Esc，先执行原行为。编辑中第一次 Esc 沿用退出编辑规则，退出后的下一次 Esc 才返回左栏。按住 Esc 自动重复时维持这一步的顺序。左栏关闭时，Esc 按现有视图规则工作。

### 接线位置与顺序

1. 视图已通过 `viewHotkeysAction` 注册 Obsidian Scope 和视图内 DOM 监听。编辑态的 `disable_edit_mode` 命令绑定了 Esc。DOM 路径中的 `handleEscapeKey(view)` 按顺序处理只读预览、设置或帮助、删除确认、换格、选区、临时搜索。顶部搜索结果聚焦时还有自身的 Esc 处理。把返回左栏接在现有 DOM Esc 分支的兜底处，并以原处理是否消费该事件为准。一次 Esc 只完成一个动作。尤其验证 Scope 已关闭编辑器时，同一事件到 DOM 路径也只算退出编辑，不能因为读取到新的非编辑状态再回左栏。 [视图热键入口](../src/view/actions/keyboard-shortcuts/view-hotkeys-action.ts) · [编辑快捷键](../src/view/actions/keyboard-shortcuts/helpers/commands/commands/edit-commands.ts) · [Esc 处理函数](../src/view/actions/on-escape/helpers/handle-escape-key.ts) · [快速预览键盘处理](../src/ui/modals/cell-preview-dialog.svelte)
2. 兜底只接收当前活动 Mandala 窗格内未被消费的普通 Esc。检查 `event.defaultPrevented`、桌面平台、`view.isActive`、当前窗格的事件目标或实际焦点、`showLeftSidebar` 和 `isMandalaEditing(view)`。输入控件、可编辑元素、组合输入、修饰键和重复键保持现有处理。返回分支负责调用 `preventDefault()` 与 `stopPropagation()`。复用目标解析的现有做法。同文件双窗格同样用 `view.isActive` 判断。整段 `shouldHandleViewHotkey()` 会排除左栏等区域，适合继续给主区热键分流。 [目标解析与热键过滤](../src/view/actions/keyboard-shortcuts/helpers/should-handle-view-hotkey.ts) · [编辑状态](../src/view/helpers/editor-focus-state.ts) · [左栏可见设置](../src/mandala-settings/state/derived/view-settings-store.ts)
3. 复用 `requestLeftSidebarFocus(view)` 在当前 `view.contentEl` 发送的本地事件。给请求增加明确的「返回」意图，原来点模式、点排序或搜索标签的调用保留默认「首项」意图。由 `left-sidebar.svelte` 的现有监听器在 `tick()` 后按当前 `data-mode` 查找可见面板。两面板一直挂载，选择目标时限定在可见面板及本窗格的顶部控件。 [焦点请求与列表辅助函数](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.ts) · [左栏容器](../src/ui/sidebar/left-sidebar/left-sidebar.svelte) · [顶部模式切换](../src/ui/sidebar/left-sidebar/components/tab-header/tab-header.svelte)
4. 两个列表在 `focusout` 时清空浏览用的 `focusedNodeId`。离开后，卡片的 `.selected` 回到 `ActivePinnedCardStore` 对应的已选项，通常就是上次用 Enter 确认的卡片。返回时复用这份状态，按上表决定落点。卡片沿用 `focusSidebarItem()` 的聚焦与滚动方式。空态控件只调用 `.focus()`，由用户后续按键决定是否激活。 [格子列表](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte) · [固定搜索列表](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte) · [已选卡片来源](../src/stores/ui/derived/pinned-cards-sidebar.ts)
5. 在延迟聚焦前重查原请求仍有效、同一窗格和文件仍在、左栏仍展开、目标仍可见。沿用已有的请求编号和卸载清理。若切换标签或模式产生更新的请求，或者用户已把焦点移到别处，以最近的焦点意图为准。Esc 令焦点返回的路径只处理左栏聚焦，主区选格在箭头浏览或确认时更新。

## 2. 左栏上下键带动主区定位

### 现有可直接复用的搜索行为

顶部临时搜索输入框有结果时，第一次 Enter 把键盘交给结果列表。结果组件的 `handleNavigationKey()` 更新高亮索引和滚动位置，再通过 `previewAndKeepFocus()` 调用 `previewSearchResult(section, view)`。该助手按真实 section 找节点，必要时调入历史格的工作集，再派发 `view/mandala/subgrid/enter` 和 `view/set-active-node/mouse-silent`。顶部结果组件下一帧重新聚焦自己的列表。确认时，`navigateToSearchResult()` 使用 `view/set-active-node/search` 路径。 [搜索输入框](../src/ui/toolbar/main/components/search-input.svelte) · [直接搜索结果](../src/shared/ui/mandala-search-results.svelte) · [共享定位助手](../src/mandala-interaction/helpers/search-utils.ts)

左栏目前已在共享 `PinnedCardItem` 中处理上下键。它用 `moveSidebarFocus()` 找相邻卡片，再由 `focusSidebarItem()` 移动真实焦点和滚动。新卡片的 `onItemFocus` 随之更新本地高亮。联动接在这一处，格子和固定搜索共用。 [共享卡片键盘处理](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte) · [相邻项和滚动](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.ts)

### 实施顺序

1. 在共享卡片的根元素标出由 `section` 属性带入的实际 section，例如 `data-section`。保留格子列表原有的 `id` 与 `data-node-id` 用途。按当前 DOM 顺序找相邻行，沿用现有首尾停住的规则。仅在组合输入以外、无修饰键的上下键实际移动到新卡片时预览。若 `moveSidebarFocus()` 返回当前行或空值，到此结束。
2. 复用 `focusSidebarItem()` 先聚焦目标卡片，再从该新目标取 section。可以把该助手从返回布尔值调整为返回成功聚焦的元素或 `null`，让移动分支直接读取结果。调用点里只有测试用返回值做断言，两个列表的刷新分支是直接调用。用目标元素所在文档的 `activeElement` 核对实际焦点，保留 `preventScroll`、原滚动容器和每个列表一个 Tab 停靠位。
3. 桌面且本窗格处于非编辑时，调用一次 `previewSearchResult(nextSection, view)`。左栏高亮和实际焦点在新卡片，右边通过现有视图状态渲染对应格子，必要时随原搜索规则切换 3×3 中心。历史结果认 section，节点 ID 由当前文档映射和既有工作集逻辑解析。过期 section 无法解析时，维持左栏浏览位置供用户继续移动。若此刻仍有未提交草稿，箭头只移动左栏选中项，保留编辑会话，等显式退出或确认再走现有处理。 [section 解析与工作集加载](../src/mandala-interaction/helpers/search-utils.ts) · [工作集实现](../src/view/view.ts)
4. 预览调用只放在用户按上下键的路径。Esc、Tab、点卡片、点标签、后台刷新都可以获得焦点，沿用目前各自的行为。直接搜索里的窗口监听和无条件重新聚焦属于它自己的组件。左栏继续使用已经存在的卡片事件和 Scope 让行。验收要检查渲染后的实际焦点。若某处已有的异步聚焦让它跑到主区，定位具体调用，再在同窗格、同列表、仍在浏览该项时修正，尊重后来发生的点击、Tab、Enter 和窗格切换。
5. Enter 仍走两个列表现有的确认回调。成功后用当前 section 映射更新已确认卡片，然后用 `focusContainer(view)` 将键盘交给主区。预览可能已经选中了同一个节点，这种情况下也要执行焦点交接。浏览调用避开 `setActiveSidebarNode()`，从而保留它的「已确认」语义及其既有主区 `focusTarget` 更新。手机卡片点击继续走已有确认路径。 [左栏确认动作](../src/stores/view/subscriptions/actions/set-active-sidebar-node.ts) · [主区实际聚焦](../src/stores/view/subscriptions/effects/focus-container.ts)

### 数据与性能

- 主区预览沿用现有搜索定位和工作集。当前主题已加载时按 section 映射取节点，跨历史主题时按需调入工作集。方向键分支涉及主区的部分只调用定位助手，固定搜索仍使用现有查询与已提交结果缓存。查找相邻项和聚焦沿用现有列表。同一行处的首尾重复键省去预览调用。 [固定查询缓存](../src/stores/view/subscriptions/effects/document-search/document-search.ts)
- `mouse-silent` 会更新主区的活动格，活动格变化时也走现有状态栏更新和活动位置记录。设置落盘由插件防抖。这次沿用与顶部搜索相同的位置记录机制。固定搜索组件订阅设置和文档，设置变化可能使其再次读取命中缓存、排序和生成卡片。缓存命中直接返回已有的结果 Map。局部验收时用同一已加载主题连续按方向键，区分查询缓存命中与真正重新匹配。 [视图副作用](../src/stores/view/subscriptions/on-view-state-update.ts) · [活动位置记录](../src/stores/view/subscriptions/actions/persist-active-node-in-plugin-settings.ts) · [设置保存队列](../src/main.ts)
- 普通 3×3 和日计划 3×3 覆盖同主题与跨主题目标。其他布局沿用顶部搜索的目标定位能力。特别是周视图的显示范围由周锚点和可见列决定，现有 `previewSearchResult()` 只更新主题与活动节点。验收时要看对应格子是否实际显示，单看活动节点的值不足以证明跨周定位成功。 [场景状态选择](../src/mandala-scenes/shared/scene-runtime.ts) · [周视图同步](../src/mandala-scenes/view-nx9-week-7x9/controller.ts)

## 3. 局部验收

用一份小型测试文档准备固定项、色块、两个固定搜索标签和一个零命中标签。至少两条结果在当前主题，一条结果对应尚未加载的历史主题。用同文件双窗格验证焦点与日期的隔离。每次断言同时核对左栏实际 DOM 焦点及高亮、主区活动 section 与可见格子。

| 操作 | 通过条件 |
| --- | --- |
| 主区非编辑浏览时按 Esc | 左栏仍开着，焦点回到当前标签的已确认项或首项，主区保持当时的选格。再次按 Esc 保留左栏焦点。 |
| 在「列表／分类／色块」及固定搜索里按上下键 | 沿当前标签的显示顺序移动。每次移动后焦点留在左栏，对应主格同帧或随正常渲染更新。首尾停在原行，主区预览调用次数不增加。 |
| 左栏按下键浏览历史格，再按 Enter，随后按下键、Esc | 历史格在第一个下键后即按 section 显示。Enter 后真实焦点进入 `.mandala-scroll`，第二个下键按主区规则移动。最后 Esc 回到确认过的左栏行，主区仍停在第二个下键后的格子。 |
| 左栏关闭、零命中、没有固定搜索或没有格子项 | 关闭时沿用原 Esc。展开时按空态规则落焦，焦点目标可见且可继续按 Tab。 |
| 编辑有草稿时用 Esc，或让已有编辑会话期间的左栏接到方向键 | 第一次 Esc 执行现有退出逻辑，下一次才回左栏。左栏箭头浏览期间保留草稿与主区位置。 |
| 临时搜索、快速预览、选区、删除确认或换格等 Esc 场景 | 先由当前场景消费 Esc。顶部直接搜索仍可用 Enter 进入列表、上下预览和原 Esc 行为。 |
| 快速换标签、切换文件／窗格或收起左栏 | 延迟聚焦只在请求与当前窗格、文件和可见面板一致时执行。数据刷新导致旧项消失时仍能继续操作。 |

自动测试优先扩充 [视图热键测试](../src/view/actions/keyboard-shortcuts/view-hotkeys-action.spec.ts) 和 [左栏焦点测试](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts)。热键测试模拟一次 Esc 经过 Scope 和 DOM 的情形，覆盖编辑优先、关闭侧栏和已有取消操作。左栏测试至少覆盖真实焦点落点、空态、方向键以目标行的 section 调一次预览、首尾保持。接线可参考现有 [Svelte 运行时测试](../src/shared/ui/svelte-runtime.spec.ts)。若涉及定位助手，补跑 [搜索定位测试](../src/mandala-interaction/helpers/search-utils.spec.ts)。

交付按仓库的局部检查规则执行，只运行相关测试及改动文件的格式和 Lint 检查。用桌面测试文档实际走一遍「Esc → 上下浏览 → Enter → 主区下键 → Esc」，然后按仓库流程提交、构建与同步。
