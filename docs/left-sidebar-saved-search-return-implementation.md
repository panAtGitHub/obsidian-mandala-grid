# 固定搜索回到上次浏览的卡片与隐藏标签栏提示

适用基线为 `67173994`。先读 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。本文只调整桌面端固定搜索左栏的两处行为。已有的 [Esc 回焦与九宫格联动](left-sidebar-escape-and-preview-implementation.md) 和 [卡片单击预览](left-sidebar-click-preview-implementation.md) 继续适用，其中固定搜索的 Esc 落点以本文为准。

## 1. 交付行为

用户在「搜索 → ⭕️」左栏浏览到 `76`，去右侧改成 ✅ 并保存。只要 `76` 的格子里没有其余 ⭕️，它就会退出当前列表。等用户在非编辑状态下按 Esc，左侧回到**实际浏览过的上一张仍在结果里的卡片**。

| 保存前的操作 | 保存后的结果 | 按 Esc 后的左栏焦点 |
| --- | --- | --- |
| 浏览 `75 → 76` | `76` 不再匹配 | `75` |
| 浏览 `77 → 76` | `76` 不再匹配 | `77` |
| 浏览 `77 → 76`，在 `76` 上再点一次或按 Enter | `76` 不再匹配 | 仍是 `77` |
| 浏览到 `76` | 保存后 `76` 仍匹配，例如同格还有另一个 ⭕️ | `76` |
| 直接浏览 `76`，没有之前的浏览记录，或前一张也已消失 | 当前搜索还有结果 | 按刷新前的显示顺序，从 `76` 先往上找最近仍在的卡片，上方没有再往下找 |
| 当前搜索有标签，结果变成空列表 | 没有可聚焦的卡片 | 当前搜索标签本身 |
| 搜索模式还没有任何固定标签 | 仍为空状态 | 现有「添加搜索」按钮 |

如果没有历史也没有可用的旧列表位置，沿用当前回焦兜底。按 Esc 时右侧停在它当时的位置，例中通常仍是刚保存的 `76`。从这以后按 ↑／↓ 才预览新格，按 Enter 仍确认并交回右侧焦点。保存提交本身只刷新左栏结果和待返回的目标。

截图标注的黑色「搜索」气泡属于固定搜索的标签栏。悬浮到标签栏或这行空白处时取消这个气泡。读屏用的标签栏名称、顶部放大镜提示和搜索标签自己的词保留。

## 2. 先核对代码里的两条路径

- 固定搜索的 `handleFocusOut()` 会清空 `focusedNodeId`，这是左栏当前 DOM 焦点用的临时状态。Enter 另外用 `setActiveSidebarNode()` 记一次确认。左栏失焦后，`.selected` 退回这个已确认节点。结果移除后没有对应的选中卡片，父侧栏便聚焦首行。这份状态只记了确认，无法区分用户先看过 `75` 还是 `77`。 [固定搜索焦点与确认](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L152) · [选中样式来源](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L262) · [当前 Esc 落点](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L41)
- 共享的 `reconcileSidebarFocus()` 处理当前有焦点的列表失去某张卡片的情况。它的位置算法会把中间一项删除后的焦点交给占据同一索引的下一张。现有测试也明确断言了这个行为。该函数还供「格子」面板使用。新规则用于**从右侧回来**的固定搜索，保留原函数及其调用语义。 [当前算法](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.ts#L63) · [现有测试](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts#L65) · [格子列表调用](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte#L205)
- 保存成功后，`onSectionsCommitted` 调用 `applyCommittedEdits()`，更新该格在已固定搜索里的命中，并递增 `savedSearchRevision`。固定搜索组件已经订阅了该值，会重新生成排序后的 `sidebarResults`。仍使用这条更新链路，处理未保存草稿的规则也沿用现状。 [提交后通知](../src/view/view.ts#L1488) · [固定搜索更新](../src/stores/view/subscriptions/effects/document-search/document-search.ts#L276) · [结果排序与组装](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L51)
- `.saved-search-tabs` 带有 `role="tablist"` 和 `aria-label={tx('搜索')}`。本机 Obsidian 的悬浮提示会读取 `aria-label`，没有指定方位时默认显示在元素下方。这就是整行标签区域都能触发「搜索」气泡的原因。 [标签栏元素](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L233)

## 3. 具体改法

### 3.1 只关闭这个标签栏的气泡

在 `saved-searches-sidebar.svelte` 已有的 scoped 样式 `.saved-search-tabs` 内加 `--no-tooltip: true;`。本机 Obsidian 的悬浮提示逻辑会读取该元素的这个 CSS 自定义属性。保留 `role="tablist"`、`aria-label`、标签按钮的 `aria-selected` 和 `title={search.query}`。保留顶部工具栏与其他控件的现有样式。 [标签栏样式](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L317)

### 3.2 固定搜索组件分开保存浏览记录与 DOM 焦点

1. 在 `SavedSearches` 实例内保存当前文件的浏览记录，每个固定搜索词存两张卡片。键用 `getSavedSearchKey(selectedSearch.query)`，值用类似 `{ latest: string; previous: string | null }` 的结构，存卡片的 `section`。共享卡片现在就用 section 作为列表 key，并在方向键回调里提供 section。等要聚焦时，再从最新的 `sidebarResults` 找它的 node ID。每个窗格有自己的组件实例，文件变化时清空这份记录与当前列表快照。删除固定搜索时删除对应条目。把文件路径接到已有的订阅派生值，确保即使两个文件有相同搜索词、编号和内容也会清空。 [搜索词规范化](../src/mandala-settings/state/saved-searches.ts#L6) · [文件切换](../src/view/view.ts#L1005) · [移除固定搜索](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L115)
2. 新记录的 section 与 `latest` 相同就保持原值。不同才把原 `latest` 变成 `previous`，把新值写成 `latest`。例如 `77 → 76 → 76` 的结果仍是 `{ latest: '76', previous: '77' }`。给 Svelte 一个可观察的赋值，例如仅在值真正变化时替换 Map；单次原地 `map.set()` 不会触发旧式 Svelte 的 `$:`。无有效文件、无当前搜索、非搜索模式或 section 已不在当前结果里时跳过记录。
3. 记录的入口只放下面三处。把记录操作放到固定搜索父组件，使用现有回调，不在共享卡片添加全局历史行为。

   | 入口 | 处理 |
   | --- | --- |
   | 桌面单击一张结果卡片 | 现有 `handleClick()` 会调用 `previewItem(result.section)`。在 `previewItem` 通过原守卫后记录该 section，再执行原预览。 |
   | ↑／↓ 成功移动到一张不同卡片 | 共享卡片已有 `onItemPreview(section)`，固定搜索已绑定同一个 `previewItem`。从这个入口记录一次。按住方向键到列表边界时仍只保留两张不同卡片。 |
   | Enter 确认一张卡片 | 在 `confirmItem()` 中，成功 `navigateToSearchResult()` 后，桌面调用同一记录函数，然后沿用原来的确认及焦点交接。这样从自动聚焦的首行直接按 Enter 也被视为主动选择。 |

   保留 `onItemFocus` 和 `handleFocusOut` 只处理 `focusedNodeId`。切换「格子／搜索」、点搜索标签、固定搜索词后自动聚焦首行、Esc 交还焦点，以及结果刷新时的程序化聚焦，都经过 DOM focus，但这些动作没有浏览新卡片。不要在统一的 `focus`、`focusout` 或 `tick` 钩子里写浏览记录。移动端先沿用原交互。 [单击、确认与预览](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L188) · [共享卡片上下键回调](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L23)

### 3.3 按当前顺序选择回焦目标

用一个小的纯函数处理来自**同一文件、同一查询**的新旧列表。以 section 字符串为输入，直接使用组件已按升序或降序排好的数组。算法可以放到现有的 `left-sidebar-focus.ts`，添加固定搜索专用的函数，保留 `reconcileSidebarFocus()`。函数规则如下。

1. 新列表为空，返回 `null`。当前查询没有浏览记录，也返回 `null`，由父组件执行原来的「选中项 → 首项 → 空态控件」。
2. 新列表包含 `latest`，就返回 `latest`。否则新列表包含 `previous`，就返回 `previous`。先检查实际浏览记录，不能用数字大小、日期、最后一次键盘方向或相邻索引替代。
3. 两张都不在时，在**刷新前**的列表里找 `latest` 的位置。沿旧列表先往上、再往下，选第一张还在新列表里的卡片。举例，降序列表里的「上方」同样以旧显示顺序为准。
4. 同一列表可能因提交和视图更新渲染多次。如果 `latest` 已经不在旧列表里，而前一轮算出的候选仍在新列表，保留那个候选。候选也消失时，从它在旧列表里的位置再找一次。没有同查询的旧快照或没有可用邻居时，回退到新列表第一张。保留两个真实浏览位置，候选属于派生状态。
5. 每次先用旧快照算目标，再保存这次的有序列表及回焦候选。只需保留当前列表的快照，切换文件或标签时两份列表不得混算。切回另一个固定搜索时，仍能用该搜索原来记的两张卡片。显示「格子」时固定搜索会给出空结果，隐藏与切换不能清空其他搜索词的真实浏览记录。

流程可以写成下面这样。其中 `old` 和 `lastTarget` 只取同一文件、同一标签的快照。

```text
matches = 当前已排序的结果 section
if matches 为空 or 没有浏览记录: return null
if latest 在 matches 中: return latest
if previous 在 matches 中: return previous

anchor = latest 在 old 中的位置
if anchor 未找到 and lastTarget 存在:
    if lastTarget 在 matches 中: return lastTarget
    anchor = lastTarget 在 old 中的位置
if anchor 找到:
    从 old[anchor - 1] 向上找，返回第一张仍在 matches 中的卡片
    从 old[anchor + 1] 向下找，返回第一张仍在 matches 中的卡片
return matches[0]
```

在 `SavedSearches` 用一条显式依赖 `sidebarResults`、浏览记录、文件与选中搜索词的响应式语句计算。旧快照在计算函数内部读取并更新，避免一次赋值引发响应式计算重复或把旧数组提前覆盖。保留原来那段管理 `focusedNodeId` 的 `reconcileSidebarFocus()`，它负责列表本身持有焦点期间的调整；从右侧返回的新计算只产生候选。结果刷新时，候选更新不触发任何 `.focus()`、九宫格定位或编辑保存。 [现有列表刷新与焦点更新](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L152)

### 3.4 让现有的 Esc 返回事件消费目标

1. 给固定搜索已有的滚动容器 `.saved-search-list` 加 `data-return-node-id`，值取候选 section 在**当前结果**中对应的 node ID。没有候选时删除该属性或让其为空。筛选和历史保存在固定搜索组件，父侧栏只读 DOM 上当前可用的目标。共享卡片已经带有 `data-node-id`，可以直接复用。 [搜索滚动容器](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L255) · [共享卡片 DOM](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L67)
2. 在 `left-sidebar.svelte` 的现有 `tick()` 回调里，所有请求编号、文件、开合与焦点检查通过以后，仅当 `intent === 'return'` 且当前模式是 `search`，从本窗格的 `.sidebar-search-panel .saved-search-list` 读 `list.dataset.returnNodeId`。有目标就调用已有 `focusSidebarItem(list, nodeId)`。它会让目标真正获得键盘焦点，并用 `scrollIntoView({ block: 'nearest' })` 尽量保持原滚动位置。只有该调用成功才结束这次处理。无目标、卡片已经失效或无法聚焦时，继续走原来的 `resolveFocusTarget(intent)`。 [回焦接线位置](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L85) · [聚焦与滚动助手](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.ts#L25)
3. 保留热键分流，编辑器、弹窗及临时搜索对 Esc 的优先级沿用现状。切模式、点标签及「固定到左栏」发出的 `first` 请求仍聚焦当前列表首项。搜索的 `return` 分支仅移动左栏键盘焦点，现有 `previewSearchResult()` 与 `navigateToSearchResult()` 仍由点击、方向键或 Enter 触发。左右两窗格都打开同一文件时，只有发出 Esc 的窗格执行回焦。 [Esc 入口及守卫](../src/view/actions/keyboard-shortcuts/view-hotkeys-action.ts#L120) · [工具栏发出的首项请求](../src/ui/toolbar/main/toolbar.svelte#L93)

改动集中在 `saved-searches-sidebar.svelte`、`left-sidebar.svelte`、固定搜索回焦纯函数及其测试。沿用已有的保存通知、搜索缓存、共享卡片、热键入口和焦点滚动助手。浏览记录仅保留在当前窗格内存中，与已保存的搜索词是两份状态。

## 4. 实施验收

用一个小型桌面 3×3 测试文档跑实际流程。固定 ⭕️ 和 ✅ 两个标签，在 ⭕️ 结果里准备至少 `61.3, 75, 76, 77, 78.3` 五项，`76` 先只含一个 ⭕️。每条会改动结果的用例结束后，重置测试数据。检查 `view.contentEl.ownerDocument.activeElement` 的 `data-section`，同时看右侧九宫格实际显示的 section。卡片高亮本身不能代替焦点验证。

| 测试 | 操作与应看到的结果 |
| --- | --- |
| 从上往下浏览 | 点击 `75`，按 ↓ 到 `76`，按 Enter 进入右侧。编辑并保存为 ✅，等待左栏移除 `76`。保存时焦点留在右侧。按 Esc 后左侧实际焦点为 `75`，右侧仍是 `76`。再按 ↓，左侧到 `77`，右侧同步预览 `77`。 |
| 从下往上浏览 | 点击 `77`，按 ↑ 到 `76`，按 Enter，再编辑保存。Esc 聚焦 `77`。这个方向用来识别把需求误做成固定回上一行的实现。 |
| 全用鼠标浏览 | 单击 `77`，再单击 `76`，直接在右侧打开格子编辑并保存。Esc 同样回到 `77`。预览只执行原来那一次。 |
| 重复进入同一项 | `77 → 76` 后再次点击 `76`，再按 Enter、保存、Esc。仍回 `77`。 |
| 仍然命中 | `76` 多放一个 ⭕️，只把其中一个改成 ✅。Esc 仍回到 `76`。编辑后未保存就退出时，已提交结果仍在。 |
| 没有真实上一张 | 让 `61.3` 成为新进标签时自动聚焦的首行。直接点击 `76` 并完成它。Esc 应按邻近项兜底回 `75`，而不是把自动聚焦的 `61.3` 当成历史。若 `76` 是第一项，删掉后转到下方最近仍在的结果。 |
| 切标签与窗格 | 给 ⭕️ 和 ✅ 各留不同记录。切标签首行照常获得焦点，切回后 ⭕️ 的旧记录仍可用于 Esc。测试同文件第二窗格和包含同名搜索词的另一文件，焦点记录各自独立。 |
| 列表变空或列表重渲染 | 去掉唯一命中并保存，Esc 聚焦当前标签。再测目标和历史前一张都消失，连续两次同结果刷新后，计算出的邻近候选仍然有效。 |
| 其他焦点行为 | 「格子」列表、临时搜索、未保存草稿、编辑状态下首次 Esc、全文／摘要切换、关闭左栏以及移动端的点击仍按原有规则。 |
| 悬浮提示 | 在 Obsidian 中把鼠标留在固定搜索标签行的空白处和标签处超过原来的提示延迟。标签栏的「搜索」气泡不再出现，顶部放大镜提示、标签的查询词和 tablist 的无障碍名称保留。 |

自动测试先扩充 [left-sidebar-focus.spec.ts](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts)，覆盖双方向历史、重复同一项、当前仍命中、上下兜底、空列表、无历史及重复刷新。再通过固定搜索的组件入口验证「自动聚焦首行没有写历史、提交后右侧焦点未被抢走、Esc 真正把焦点放到候选」。现有 [Svelte 运行时测试](../src/shared/ui/svelte-runtime.spec.ts) 提供编译挂载参考。至少完成上表的前两条和无历史场景，纯函数断言不能替代对事件接线的验证。

只运行本次相关的局部检查。可先定向运行 `npm test -- src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts src/view/actions/keyboard-shortcuts/view-hotkeys-action.spec.ts src/stores/view/subscriptions/effects/document-search/document-search.spec.ts`，如增加组件测试，再加入其文件路径。改动源码后的格式检查、构建和同步见 [AGENTS.md](../AGENTS.md)。
