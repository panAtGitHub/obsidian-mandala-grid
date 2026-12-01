# 左侧栏单击卡片联动九宫格实施说明

基线为 `eecb4f63`。本次在[左栏 Esc 回焦与九宫格联动](left-sidebar-escape-and-preview-implementation.md)的基础上，为桌面「单击卡片」补上预览。先读[仓库约定](../AGENTS.md)和[使用场景与数据规则](design-guide.md)。方向键、Enter、Esc 继续按上一阶段约定工作。

## 现象与原因

固定搜索列表单击 `76` 后，左栏的 `76` 已高亮，右侧仍显示以 `89` 为中心的九宫格。对照代码，左栏高亮来自 `focusedNodeId`，主区显示来自当前窗格的 `subgridTheme` 和活动节点，两处由各自的操作更新。

- `22a4c4ae` 把桌面点击拆成浏览与 Enter 确认。两个父组件的 `handleClick()` 目前只赋值 `focusedNodeId`，其中调用 `confirmItem()` 的分支只在移动端执行。因此桌面单击可以高亮卡片，却没有更新主区主题和活动格的调用。 [格子列表点击入口](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte#L265) · [固定搜索点击入口](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L215)
- `eecb4f63` 已为两个父组件接入 `previewItem(section)`。共享 `PinnedCardItem` 在上下键成功聚焦下一张卡片后，用目标卡片的 `data-section` 调用 `onItemPreview()`。鼠标的 `on:click={onClick}` 仍走上一条点击路径。 [共享卡片的方向键与点击入口](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L23)
- `previewSearchResult(section, view)` 会按 section 查活动节点，必要时加载目标工作集，再派发 `view/mandala/subgrid/enter` 和 `view/set-active-node/mouse-silent`。这就是单击所需的主区定位。Enter 的 `confirmItem()` 还会更新左栏确认项，并通过 `focusContainer(view)` 把键盘焦点交给主区。 [共享定位助手](../src/mandala-interaction/helpers/search-utils.ts#L45) · [主区聚焦](../src/stores/view/subscriptions/effects/focus-container.ts)

## 实施

1. 在 `pinned-cards-sidebar.svelte` 和 `saved-searches-sidebar.svelte` 的 `handleClick()` 中保留 `focusedNodeId` 赋值和移动端确认分支，桌面分支调用本组件现有的 `previewItem()`。两个入口分别传 `item.section` 和 `result.section`。以固定搜索为例，目标接线如下。

   ```ts
   const handleClick = (result: SidebarSearchResult) => {
       focusedNodeId = result.nodeId;
       if (Platform.isMobile) {
           confirmItem(result);
       } else {
           previewItem(result.section);
       }
   };
   ```

2. 复用 `previewItem()` 内的桌面、`view.isActive` 和 `isMandalaEditing(view)` 守卫。同一份日计划开在两个窗格时，使用收到点击的组件绑定的 `view`。若该窗格点击时仍有编辑会话，沿用方向键的规则，只处理左栏浏览，不切走编辑格或提交草稿。历史格按 section 交给现有定位助手解析，当前映射里暂时没有节点时由它处理工作集。真正失效的 section 继续按原预览规则跳过。 [编辑状态](../src/view/helpers/editor-focus-state.ts) · [工作集加载](../src/view/view.ts#L644)
3. 单击和方向键共用预览，Enter 继续走 `confirmItem()`。尤其要保留「预览已在目标格，再按 Enter」时的键盘交接。`onItemFocus` 继续只做左栏选中状态，让 Tab、Esc、切换标签后的首行回焦仍遵循原规则。每次单击只从点击分支调用一次预览，即使点击的是已经高亮的卡片，也应让右侧重新显示它。
4. 共享卡片根节点已有 `tabindex`，先沿用当前的鼠标聚焦机制。验收时点击标题或正文，核对同一窗格的 `ownerDocument.activeElement` 就是 `.pinned-list-item`，并在主区渲染后再检查一次。若实测点击本身没落焦，在共享卡片的桌面 `click` 处理里用 `event.currentTarget.focus({ preventScroll: true })` 明确聚焦卡片根节点，再调用已有回调。若点击已落焦但下一帧被抢走，先追到具体的 `focusContainer()` 调用，再做针对性处理。单击路径避免调用 `focusContainer()`、`setActiveSidebarNode()`、`requestLeftSidebarFocus()`，或增加无条件延迟回焦，以免抢走浏览焦点或使其跳到首行。 [卡片根节点及焦点事件](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L67) · [左栏热键分流](../src/view/actions/keyboard-shortcuts/helpers/should-handle-view-hotkey.ts)

格子、分类、色块和固定搜索继续使用现有卡片渲染和排序。预览沿用现有活动位置记录机制，可能更新 `data.json` 中的活动位置设置。固定搜索结果随视图状态更新时继续复用现有缓存。 [活动格副作用](../src/stores/view/subscriptions/on-view-state-update.ts#L82) · [固定搜索缓存](../src/stores/view/subscriptions/effects/document-search/document-search.ts)

## 局部验收

用小型测试文档准备至少两张跨日或跨主题的卡片，其中一张固定搜索结果初始未加载进主区工作集。优先验证桌面 3×3 日计划，再用普通 3×3 验证一条周边格。每次检查右侧**可见**的目标 section 和左栏实际 DOM 焦点，卡片紫框或单独的 store 值不足以证明交互完成。

| 操作 | 通过条件 |
| --- | --- |
| 右侧先在 `89`，在「搜索 → ⭕️」直接点 `76` 的正文 | 当次点击后，右侧显示 `76` 对应的九宫和格子，左栏仍高亮 `76` 且实际焦点在该卡片。无需先按方向键。 |
| 单击一个历史周边格，例如 `78.3` | 调入需要的工作集，右侧显示其所属主题并选中 `78.3`，左栏卡片继续接收按键。 |
| 在「格子」的列表、分类、色块各点一张卡片 | 三种列表均按同一规则显示右侧目标，随后上下键按当前列表顺序浏览。 |
| 单击卡片 → ↓ → Enter → ↓ → Esc | 单击和第一次 ↓ 都让右侧跟随，焦点留在左栏。Enter 将焦点交给主区，第二次 ↓ 操作九宫格。Esc 返回左栏已确认项，右侧保留第二次 ↓ 后的位置。 |
| Esc 回到已高亮的卡片，再点这张卡片 | Esc 保留主区位置，随后的单击立即让主区定位到该卡片。 |
| 同文件双窗格中点其中一个窗格的卡片 | 只有被点击窗格更新主题和活动格，另一窗格保留自己的日期与选格。 |
| 本窗格仍在编辑、目标已失效，或移动端单击 | 编辑时遵循已有预览守卫，草稿和右侧位置保留。失效目标允许继续浏览。移动端保留原确认与成功后收起左栏行为。 |

回归检查从真实侧栏组件的 `click` 入口触发。可借用现有 Svelte 运行时测试的编译挂载方式，检查桌面单击传递了正确 section，只执行一次预览，随后方向键和 Enter 仍分别进入各自路径。桌面验收按上表检查主区实际渲染和焦点。周视图跨周仍受现有搜索定位与周锚点规则约束，本次验收以 3×3 为准。实施时按仓库约定执行相关局部检查和代码交付流程。 [Svelte 运行时测试](../src/shared/ui/svelte-runtime.spec.ts) · [仓库约定](../AGENTS.md)
