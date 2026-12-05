# 手机端固定搜索：编辑保存后回到上次浏览的卡片

实施基线为 `0a8af0df`。开工先读 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。本文具体落实 [手机竖排侧栏方案里的编辑返回要求](mobile-sidebar-vertical-tabs-implementation.md#L154)，候选卡片沿用 [桌面固定搜索回位规则](left-sidebar-saved-search-return-implementation.md#L47)。

## 1. 目标行为

手机打开左栏「搜索 → ⭕️」，点开结果 `335.2`，在下方详情双击进入独立编辑窗口。把该格最后一个 ⭕️ 改为 ✅ 后，点「保存并返回九宫」。返回同一个日计划、同一个搜索标签，左栏仍展开，列表滚到实际浏览过的上一张仍匹配的卡片。下方详情和背后的九宫格仍指向刚保存的 `335.2`，用户再次点卡时才切换它们。

| 编辑前 | 保存后的结果 | 移动端左栏落点 |
| --- | --- | --- |
| 点 `334.4 → 335.2` | `335.2` 退出列表 | `334.4` |
| 点 `336.1 → 335.2` | `335.2` 退出列表，`336.1` 仍在 | `336.1`，即使它在列表下方 |
| 点 `334.4 → 335.2 → 335.2` | `335.2` 退出列表 | `334.4`，重复点同一张保留之前的记录 |
| 点 `335.2` | 改正文后仍有 ⭕️ | `335.2`，尽量保留原可见位置 |
| 直接点 `335.2`，或上一张也退出了列表 | `335.2` 退出列表，还有其他结果 | 从编辑前的显示顺序找上方最近的幸存卡，再找下方 |
| 筛选结果全空 | 没有可回去的卡片 | 保留当前标签，显示现有「无匹配结果」 |

只把用户实际成功点开的卡片计入各标签的历史。返回滚动属于浏览位置恢复。桌面仍由 Esc 把键盘焦点交回列表，手机在保存返回后滚动列表容器。

## 2. 当前代码为什么会回到顶部

1. 手机点卡走 `handleClick → confirmItem → navigateToSearchResult → recordBrowse`。定位成功会更新九宫格和详情，但 `recordBrowse` 的第一条守卫就排除了手机，`browseState.history` 因此没有记录。桌面点击预览和上下键会走 `previewItem` 记录，Enter 走确认入口。[点卡、记录和预览](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L258)
2. 下方详情双击经 `openNodeEditor` 打开临时 Markdown，替换同一个窗格的九宫格页面。原组件被卸载，组件内的浏览记录和滚动容器一起销毁。原生编辑会话目前只带回模式、全文、格子排序和搜索词。返回时 `eState.line` 定位编辑过的格子，四个侧栏字段恢复标签和显示选项。[详情双击](../src/ui/sidebar/mandala-detail-sidebar.svelte#L144) · [打开临时文件](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L512) · [卸载组件](../src/view/view.ts#L1108) · [返回原文件](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L225)
3. 重新挂载的 `.saved-search-list` 从初始滚动位置开始，固定搜索卡片自己的 `scrollTarget` 为 `false`。桌面用 `data-return-node-id` 和已有回焦事件处理这件事，手机端在事件处理入口直接返回。现有原生编辑测试只断言那四个字段和行号被传了回来。[结果列表与卡片](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L357) · [桌面回焦入口](../src/ui/sidebar/left-sidebar/left-sidebar.svelte#L86) · [现有返回测试](../src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts#L668)

## 3. 实施步骤

### 3.1 让手机点卡也写入已有的浏览历史

在 `saved-searches-sidebar.svelte` 的 `recordBrowse` 去掉 `Platform.isMobile` 守卫，保留当前文件、搜索模式、选中搜索词及卡片属于当前结果的检查。手机已有的 `confirmItem` 在 `navigateToSearchResult` 成功后调用这个函数，沿用该调用。桌面的预览和 Enter 调用、移动端点卡定位及 `setActiveSidebarNode` 保持现有职责。

继续使用组件内 `browseState.history`。每个键用 `getSavedSearchKey(query)` 规范化，值为 `{ latest, previous }`。两个值存 `section` 字符串。再次点同一 section 时保持历史，点新 section 时才把原 `latest` 移到 `previous`。恢复滚动、切标签、自动聚焦和渲染完成都无需调用 `recordBrowse`。仍在切换文件时清空历史，删除某个已固定标签时清掉对应条目。[现有历史](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L155) · [搜索键归一化](../src/mandala-settings/state/saved-searches.ts#L6)

### 3.2 在进入独立编辑窗口前捕获列表位置

给现有 `LeftSidebarStateSnapshot` 增加一个可选的手机固定搜索返回字段，例如 `mobileSavedSearchReturn`。类型跟现有快照放在一起，可复用 `SavedSearchBrowseHistory` 的类型定义。字段建议如下。

| 字段 | 采集方式和用途 |
| --- | --- |
| `filePath`、`searchKey` | 源文件路径和规范化标签键，返回时校验上下文 |
| `editedSection` | 原生编辑已解析出的 section；当没有实际浏览历史时可作为临时定位依据 |
| `historyBySearch` | 拷贝当前文件有效标签的 `{ key, latest, previous }` 数组，恢复切回其他标签时的真实点卡历史 |
| `previousSections` | 当前标签的 `sidebarResults.map(result => result.section)`，保留编辑前**实际显示顺序** |
| `lastTargetSection` | 当前查询已有的候选，对应共享规则的第四个参数 |
| `scrollTop`、可选 `visibleAnchor` | 当前列表滚动值，以及可见定位卡的 `{ section, offsetTop }`。偏移取卡片与列表相对位置，允许负值，适配全文长卡片 |

由 `SavedSearches` 提供一次同步采集函数，读取自己的 `browseState`、`sidebarResults` 和 `listElement`。推荐在 `MandalaView` 暴露一个窄范围的可选采集回调，由组件挂载时注册、销毁时仅清掉自己注册的回调。同一窗格只会有一个有效采集端。调用时确认手机端、左栏打开、当前模式为搜索，且文件与标签和已渲染列表一致。优先采集 `latest` 对应卡片的相对偏移，若没有历史，可采集编辑格自身的偏移。卡片当时需与列表视口有交集。悬浮层内只有 `.saved-search-list` 的几何位置参与计算，右侧标签列独立。

采集放在 `startSectionNativeEditorSession` 构造现有左栏快照处，传入已识别的 `section`，在 `leaf.openFile(tempFile)` 之前完成。复制历史条目和数组，快照只含普通值。把它留在现有 `SectionEditSession` 的内存数据里，再由成功保存后的 `switchBackToMandala` 随 `eState.leftSidebarState` 原路传回。配置文件 `data.json`、临时会话恢复用的 `.session.json` 和源 Markdown 各自沿用已有写入结构。[快照类型](../src/stores/view/view-state-type.ts#L63) · [会话采集和挂载切换](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L512) · [保存后返回顺序](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts#L377)

### 3.3 在源文件和列表就绪后只消费一次

1. 扩充 `readLeftSidebarState`，保留四个原字段的校验，对新增的可选字段单独检查结构、路径与标签键、section 数组和有限的滚动数值。旧快照或损坏的可选字段仍可恢复原有四项。使用已有 section 校验或同等检查，保留点号，避免将 `335.2` 当作数值处理。
2. `setEphemeralState` 继续恢复原有四项，并将新字段交给接收端。接收端可用一个视图实例内的可订阅待处理值。等现有 `documentLoaded` 判断成立再交付。若首次回调时文件未加载，沿用 `pendingEphemeralState`，由 `loadInitialData` 挂载后再消费。若初始定位已消费 `line`，现有 `consumePendingEphemeralState` 会保留其他字段，新增数据仍从剩余状态到达。保留行跳转对九宫格和详情的定位。
3. 在 `SavedSearches` 接收快照，等 `tick()` 让已恢复的搜索标签和新结果渲染。实际执行前检查组件仍挂载、请求仍是这一次、原窗格文件匹配、左栏仍打开、当前模式及标签仍匹配。进入其他文件、关闭侧栏、切换标签或模式时取消未完成的恢复。用户主动点卡后，该次返回也不得再覆盖新的浏览位置。
4. 恢复快照中仍存在的标签历史，再用编辑后的结果算本次位置。接入点应在组件已处理文件路径切换、搜索键切换及其初始清理之后，避免同一轮把刚恢复的历史清空。消费完成即清除本次待处理值，只有同一请求仍有效时才清除，避免清掉后来排入的请求。结果已确定为空时照常导入有效标签历史并消费本次请求，留在原空态。
5. 初始化就绪以现有文档加载和 Svelte 渲染边界为准。源文件重开时搜索读取已保存内容，沿用 `searchSaved` 与当前结果排序。保存失败仍停在独立编辑器，继续允许重试，恢复请求仅在成功写入并返回源文件时生效。

[状态读取与恢复](../src/view/view.ts#L1054) · [延期接收入口](../src/view/view.ts#L1188) · [挂载和消费顺序](../src/view/view.ts#L1457) · [保留剩余临时状态](../src/view/helpers/consume-pending-ephemeral-state.ts#L16) · [已保存内容搜索](../src/stores/view/subscriptions/effects/document-search/document-search.ts#L340)

### 3.4 复用候选算法，只滚动固定搜索列表

取恢复标签的真实历史、快照内 `previousSections`、本次 `sidebarResults` 的 section 顺序和 `lastTargetSection`，调用已有 `resolveSavedSearchReturnSection`。当前卡仍在就回它，当前卡消失就回实际浏览过的上一张。两者都失效时由该函数沿旧可见顺序找附近的结果。升序和降序都按旧列表屏幕顺序处理。

若该标签暂无真实历史，但编辑格在旧结果里，用临时 `{ latest: editedSection, previous: null }` 算本次落点。这个临时值只用于计算。若连编辑格都未出现在旧结果，恢复原滚动值并限制在新列表可滚动范围内。选择返回目标只使用 section，在新的列表 DOM 里找 `data-section` 对应的卡片。

滚动时以 `.saved-search-list` 为唯一目标，尺寸以新列表为准。可按下列顺序计算一次最终 `scrollTop`。

1. 目标恰是采集到的可见锚点时，按新卡在列表内容中的位置减去旧相对偏移，得到期望滚动值，并限制到 `[0, scrollHeight - clientHeight]`。
2. 其他情况先按原 `scrollTop` 估算还原后的视口。目标已在视口内时尽量保持；目标露不出来时做最少滚动以让它可见。全文卡比列表还高且完全在视口外时，对齐卡片开头，让用户从正文开头看。
3. 只调整列表自己的 `scrollTop`，使用即时滚动。卡片点击、`focusSidebarItem`、`scrollIntoView` 和 `navigateToSearchResult` 继续服务各自的原入口。保存返回滚动无需触发卡片点击、DOM 聚焦、九宫格导航或设置保存。

桌面 `data-return-node-id` 的消费和移动端各自从原触发点进，但共用这一个候选算法，以及同一组真实浏览记录的更新逻辑。[候选函数](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.ts#L79) · [卡片 section 标识](../src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-card-item.svelte#L67) · [列表的滚动样式](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte#L478)

## 4. 测试与验收

### 自动化

- 在 [原生编辑会话测试](../src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts#L668) 扩充「带回左栏状态」的用例。让采集回调产生一份带历史、旧顺序和滚动数据的合法快照，断言它在打开临时文件前取得，保存成功后与原来的 `eState.line` 一起交给同一窗格。继续覆盖无快照时的旧返回格式，以及保存失败留在编辑窗口。
- 覆盖视图的延期状态传递。输入 `{ line, leftSidebarState }`，模拟引导定位消费了 `line`，断言新增的返回数据仍到达渲染后的组件，且只生效一次。[已有延期消费测试](../src/view/helpers/consume-pending-ephemeral-state.spec.ts)
- 补一条真实组件接线回归。挂载手机固定搜索，分别点 `334.4` 和 `335.2`，采集快照，卸载后以不含 `335.2` 的结果重新挂载并传回快照。给测试列表与卡片设置可计算的尺寸，断言列表滚动到 `334.4` 且下方详情指向 `335.2`。可以对导航和外部容器滚动加 spy，确认恢复阶段没有第二次导航或滚动外层。加一个切换标签后取消旧请求的用例。可参考仓库现有 Svelte 编译挂载夹具。[运行时测试夹具](../src/shared/ui/svelte-runtime.spec.ts)
- 复用 [现有候选测试](../src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts#L84) 验证两种浏览方向、空结果和邻近项。若新增滚动算式，覆盖可见目标、越界收紧、长卡和目标消失。现有纯函数通过只能说明选卡规则有效，交付时以重新挂载后的实际目标和列表滚动断言为准。

```sh
npm test -- \
  src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus.spec.ts \
  src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts \
  src/view/helpers/consume-pending-ephemeral-state.spec.ts \
  src/stores/view/subscriptions/effects/document-search/document-search.spec.ts \
  src/view/actions/keyboard-shortcuts/view-hotkeys-action.spec.ts
```

把新增的组件测试加入命令。按 AGENTS.md 对改动文件做格式检查及 Lint，再按仓库流程提交、构建和同步插件。测试库验收使用已有的同步步骤。

### iPhone 与桌面验证

1. 准备至少一屏半的 ⭕️ 结果，列表首项用与目标不同的编号，确保 `334.4`、`335.2`、`336.1` 至少有一张在初始首屏之外。开启下方详情，按第 1 节两种方向点卡并分别保存。每轮恢复测试数据。检查列表实际可见的是 `334.4`／`336.1`，详情和九宫格仍在 `335.2`。点击另一张卡后照常更新详情。
2. 开启「全文」，修改正文并保留一个 ⭕️。返回后同一张长卡仍可见，原来露出的正文位置尽量保留。再关「全文」测一遍。本场景同时检查数量已刷新、选中的 ⭕️ 标签保留。
3. 直接点中列表中段的 `335.2`，从未点过其他卡，完成它后检查上方最近一张。再用只有一张匹配卡的标签验证空态，用两个查询验证历史隔离，并检查另一份日计划同名标签的历史独立。
4. 桌面重走一次 `336.1 → 335.2 → 保存 → Esc`。Esc 真正聚焦 `336.1`，返回前详情仍在编辑过的格子。手机打开侧栏的「格子」模式，抽查独立编辑保存返回和原有模式恢复。

交付时说明局部测试、构建同步和真机验证的实际结果。iPhone 的划动位置和全文长卡的可见范围以真机为准。
