# 年度日计划性能优化实施说明

实施起点是 `codex/day-plan-full-year-experiment` 的 `69670d15`。开始前读 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。如果分支已有更新，先用本文给出的函数名定位现行实现，再以现行调用链为准。

## 1. 范围和验收目标

年度文件仍以原有 Markdown 和 `section` 为数据源。新建平年一次写入 365 天、3285 个格子，闰年写入 366 天、3294 个格子。每天是一个中心 `N` 和八个直接子格 `N.1` 到 `N.8`。格子有 `section` 而正文为空，是有效数据。新版文件的正常浏览按日期定位读可见格子。旧文件按需执行「日计划 · 补齐全年格子」，已有内容逐字保留。模板保存、日期标题和周边标题的显式刷新沿用各自的入口和现有日期范围。

- 用 `resolveMandalaProfile(frontmatter)` 识别有效、已启用的年度日计划，并从 `profile.dayPlan.year` 得到文件年份。3×3 日计划场景和 `week-7x9` 场景可复用各自已有的判定。`default` 场景仍须按文档类型区分，因为年度 9×9 和关闭周功能时的年度 Nx9 也可能使用它。
- 普通九宫格调用既有解析、模板、补格、分页、预览、搜索和保存逻辑。需要触碰共享模块时，把年度分支显式接在已有入口上。用同样包含 `1`、`1.1` 等编号的普通文件做回归。
- 日期对比使用同一标签页内的双九宫格。现有同文件多标签页的共享状态、保存与冲突保护继续交给现有实现。本文的性能测试以一个日计划标签页为主。
- 日期以当前年度文件为界。未来年份首次进周视图沿用该年 1 月 1 日，历史年份沿用系统今天的月日并在该月必要时取月末。年初、年末允许不足七天的周，跨年位置复用现有占位与不可编辑规则。双九宫格的自由、周、月、锁定、焦点和按钮行为以现有产品逻辑为准。[日历规则](../src/mandala-display/logic/week-plan-context.ts) · [双九宫日期规则](../src/mandala-display/logic/day-plan-comparison.ts)
- 每次只提交所编辑的格子。未保存草稿只在编辑器内可见，主动退出时按现有规则丢弃。预览和收藏搜索以保存成功后的提交内容为准。

已有的 [年度生成](../src/obsidian/commands/helpers/create-day-plan-document.ts)、[补齐命令](../src/obsidian/commands/helpers/fill-day-plan-slots.ts)、[按日读取 `MandalaSourceRuntime.readDay()`](../src/mandala-document/runtime/source-document-runtime.ts) 和按可见范围初始化已在试验分支上。保留这些能力，优先消除进入共享组件后意外触发的全年扫描、格式化和索引重建。

「补齐全年格子」负责填缺失的周边 section。「修改模板标题…」更新模板配置及今天至 12 月 31 日的八格标题。「更新历史标题…」按所选历史范围单独更新标题。两个标题入口均保留日期中心和用户正文，验收时分别测一次有实质修改、一次重复执行及范围外日期。[日计划设置入口](../src/obsidian/modals/current-file-mandala-settings-modal.ts) · [八格标题更新](../src/obsidian/commands/helpers/day-plan-template-edit.ts)

| 批次 | 内容 | 交付检查 |
| --- | --- | --- |
| A | 日计划纯标题渲染、横向周历只加载显示行 | 比较 Obsidian 渲染调用数、工作集大小、首屏和翻周耗时 |
| B | 移除完整日块的补格热路径、年度 Nx9 固定日期行、周工具栏和 YAML 去重、跳到今日 | 常规开页和导航保持局部读取，日期与现有焦点行为一致 |
| C | 搜索按需建索引、收藏搜索侧栏按变动格刷新 | 关侧栏写一格时零全文搜索重建，已打开侧栏的结果和正文正确 |
| D | 原生编辑器按 section 返回、年度单格保存 | 晚年日期返回无需逐段重算行号，保存一次，真实冲突仍受保护 |

同一批也可以拆成独立提交。D 的跳转和写盘分别验收，便于定位焦点与数据问题。先落实操作次数目标，再测量单项和整页耗时。

## 2. A1 · 纯标题格跳过 Markdown 渲染器

`contentStore()` 把已提交的原文交给 `createViewMarkdownPreviewAction()`。目前 `renderMarkdownContent()` 会对任意非空文本调用 `formatText()` 和 `MarkdownRenderer.render()`。预填后，一个只有 `### 小TIPs` 的格子也会做这些工作。[格子接入](../src/mandala-cell/view/content/content.svelte) · [预览 action](../src/view/actions/markdown-preview/markdown-preview-action.ts) · [Markdown 渲染器](../src/view/actions/markdown-preview/helpers/render-markdown-content.ts)

1. 把年度计划的快速渲染资格接在日计划卡片预览入口，复用本文第 1 节的文件识别。`createMarkdownPreviewAction()` 通用入口默认走原渲染流程。侧栏全文、弹层预览、嵌入、导出仍调用自己的现有预览入口。
2. 第一版只匹配实际年度模板生成的单行纯文字二级或三级标题。比如 `## 2026-12-07 周一`、`### 9-12 深度工作`。按 `contentStore()` 的实际返回处理 LF、CRLF 和结尾换行。确认空白行在 `formatText()` 中是否产生可见间距，只有 DOM 等价的写法才进快路径。标题正文使用保守白名单，覆盖汉字、日期和模板实际用到的安全字符。包含链接、强调、行内代码、HTML、实体、注释、块 ID、Markdown 转义、标题关闭标记或额外正文时走 `renderMarkdownContent()`。无法确定语义的定制模板按原样交给 Obsidian。
3. 用安全的 DOM 文本 API 创建同级 `h2` / `h3`，填 `textContent`。在测试 Vault 对照原渲染 DOM，补齐项目实际依赖的容器和属性，包括标题排版、卡片高度、点击焦点及预览元数据。共享 `renderMarkdownContent()` 的 `onAfterRender`、隐藏元素处理、渲染登记语义继续保留。快路径切到完整 Markdown 或切回纯标题时，清除旧 DOM，核对异步旧渲染不会覆盖刚切换的格子。沿用 action 的订阅、更新和销毁生命周期。
4. 自动化测试直接数 `MarkdownRenderer.render()` 的调用。这样的标题格仍渲染标题，但调用数为零。相同内容放进普通九宫格，调用数与原实现一致。另测带正文和含特殊 Markdown 的标题，以及同一位置在纯标题和正文之间切换。确认编辑、撤销编辑或换日期后展示的版本正确。

全屏格子均为合格标题时，单九宫、双九宫、完整 7×9 分别可省 9、18、63 次调用。带正文的真实文件应按合格卡片数记录节省量。[预览 action 测试](../src/view/actions/markdown-preview/markdown-preview-action.spec.ts) · [格式化测试](../src/view/actions/markdown-preview/helpers/format-text.spec.ts)

## 3. A2 · 横向周历按显示行加载

`MandalaView.materializeModeWorkingSet()` 为每个周内日期取九格，周场景 runtime 再创建九格的描述符，最后 `layout.svelte` 才按 `calendarSlots` 做过滤。把行筛选提前到工作集和描述符两处，并复用同一套行号含义。[视图工作集](../src/view/view.ts) · [周场景控制器](../src/mandala-scenes/view-nx9-week-7x9/controller.ts) · [描述符](../src/mandala-scenes/view-nx9-week-7x9/assemble-cell-view-model.ts) · [周布局](../src/mandala-scenes/view-nx9-week-7x9/layout.svelte)

1. 在 `week-7x9` 且布局为 `calendar` 时，用 `getMandalaWeekCalendarSlots()` 提供的显示行号和 `weekContext.sectionForCell(dayIndex, slot)` 生成 section。`dayIndex` 为周内 `0–6`，`slot` 为 `0–8`，`0` 是中心。按配置的显示顺序生成，跨年映射为 `null` 的日期不请求 section。周历的日期表头仍从 `weekContext.rows` 取。
2. 把同一组 slot 传给 `createNx9WeekController()`、`runtime.resolveCells()` 与 `buildWeekPlanBaseCells()`。只有横向周历传显示行列表。`[]` 表示零个可见行，原 7×9 未传该列表时保留九个 slot。描述符保留原 `dayIndex:slot` key 与坐标，跨年日期仍可按原布局生成占位。把布局和 slot 值序列纳入静态描述符缓存的区分条件，避免在切换顺序或布局后复用上一组描述符。[坐标映射](../src/mandala-display/logic/week-plan-context.ts) · [周场景缓存](../src/mandala-scenes/view-nx9-week-7x9/runtime.ts)
3. 核对工具栏 `toggleWeekLayout()`、`toggleCalendarSlot()`、周导航、首次打开和恢复日历设置。切换布局已有 `materializeWeekPlanWorkingSet()` 调用。点击显示行当前只派发 `view/mandala/week-calendar-slots/set`，须让新增显示行在已有更新流程内完成材料化。检查布局切换和状态恢复的 action 顺序，按最终布局和行设置重算一次。测试新增显示行时无需重新翻周就能看到正文。
4. `materializeSections()` 会保留活动格、正在编辑的格、选中格、置顶格和上级。保留这层保护。测量时分开记录「这周可见描述符」「筛选请求的日期格」和「附带保留的节点」，避免把必须保留的父节点误认为多读了完整隐藏行。隐藏活动行时保留现有关闭编辑、清理高亮和使用可见行导航的动作顺序。

验收样例使用 `calendarSlots = [2, 4]`。完整周只生成 14 个可见描述符，并按这 14 个位置请求；工作集允许为上级和交互状态多保留必要节点。另测无显示行、重新显示、行顺序变化、切回 7×9、侧栏打开、方向键和边界周。横向周历左右按天、上下按可见行，坐标与原交互测试相同。[周场景 runtime 测试](../src/mandala-scenes/view-nx9-week-7x9/runtime.spec.ts) · [周方向键测试](../src/mandala-interaction/keyboard/try-mandala-week-7x9-navigation.spec.ts) · [现有横向周历规则](day-plan-horizontal-week-calendar-implementation.md)

## 4. B1 · 完整日期不再进入补格热路径

单九宫 `syncThreeByThreeDayPlanSceneState()` 先进入共享子宫同步，再检查八格并跑 `applyDayPlanToCore()`。双九宫 `materializeDayPlanComparisonWorkingSet()` 也逐天检查并应用模板。另有点中心进入下一天时无条件确保子格的入口。`readDay()` 已经检查它所读的日块是否包含 `N`、`N.1` 至 `N.8`，应复用这个结果。[单九宫场景](../src/mandala-scenes/view-3x3-day-plan/scene-state.ts) · [双九宫工作集](../src/view/view.ts) · [进入下一天](../src/mandala-scenes/view-3x3/subgrid-lifecycle.ts) · [模板和标题](../src/mandala-display/logic/apply-day-plan-to-core.ts)

1. 在现有 runtime 提供「本次 source revision 已验证该日九格齐全」的查询。对冷的目标日可复用当次 `readDay()` 的验证结果。对已建全索引的文档，可复用有效索引里的根和 `childrenSlotsByParent`，在该日首次访问时缓存证据。以 runtime/source revision 为边界，外部修改、结构变化和换文件后旧证据失效。查询本身不读取 `.index` getter 来强建全年索引。单纯有一个中心 node 或 YAML 启用，均只能说明进入了日计划，不能证明周边格式。
2. 在单、双九宫日期准备中，完整的日块直接使用工作集里的格子，跳过重复存在检查、自动结构写入和周边模板重应用。`section` 存在但内容为空的格子依然参与渲染和编辑。保持显式模板的范围语义，旧标题也不会因为进出视图被批量改写。设计约定允许进入当天时补日期标题，对于第一行确实缺失、需规范化的日期中心，使用既有的标题生成和正文保留逻辑，仅补中心；正常的中心标题可在当天准备时快速比较一次。明确的日期格式更新仍走已有命令/设置入口。
3. 对未能证明完整的目标日才读取实际 section 并沿用旧文件的安全兼容路径。保持既有的「日计划 · 补齐全年格子」命令可重复执行、有改动才写盘。显式更新历史标题继续只改选定范围的标题。通用的 `ensureChildrenForSection()` 及结构校验仍服务普通九宫格、真实子宫和显式修复。双九宫两侧同一天时只检查/准备一次，焦点仍区分左右。
4. 把 12 月 31 日的越界判定移到查询下一 section、材料化和 full hydrate 之前。年内的目标日走上述流程。年尾边界沿用现有拦截提示；只因切换日期、焦点或锁定状态产生的新增提示均属回归。回查 `applyDayPlanToCore()` 所有调用，保留真正需要初始化、补齐或更新标题的调用。

验收要数 `ensureChildrenForSection()`、自动模板写入和全索引构建。完整文件首次进日、左右单独换日、两侧同日、反复焦点切换和翻过年末，均应避免上述重复工作。用旧文件只缺一格、周边空正文、日期中心仅有正文、闰年 2 月 29 日覆盖兼容。断言已有正文和自定义周边标题仍在。[现有单日场景测试](../src/mandala-scenes/view-3x3-day-plan/scene-state.spec.ts) · [双九宫工作集测试](../src/view/view.day-plan-comparison-working-set.spec.ts) · [补格命令测试](../src/obsidian/commands/helpers/fill-day-plan-slots.spec.ts)

## 5. B2 · 年度 Nx9 按日期行分页，周工具栏按需计算

`collectEffectiveNx9CoreSections()` 会读取所有 section 内容判定末尾空中心，`buildNx9Rows()` 还会为普通笔记生成新增一行。年度 Nx9 的真实行数由年份决定，尾部尚未写正文的日期照常是有效日期。另一个入口是 `toolbar-center.svelte` 的 `nx9Context`，它在年度周视图也可能跑通用 Nx9 计算，虽然模板用的是周导航组。[通用 Nx9 结构逻辑](../src/mandala-scenes/view-nx9/context.ts) · [结构与分页缓存](../src/mandala-scenes/view-nx9/context-runtime.ts) · [中心工具栏](../src/ui/toolbar/main/toolbar-center.svelte)

1. 给现有 Nx9 结构解析入口传年度文件的明确日期行数，复用 `daysInYear()`、`real-core-row` 和现成的分页、坐标、活动格映射。按 `1…365/366` 生成年度行。年度最后一页的尾部仍可用现有 `padding-row` 填版面。年度日期范围优先于通用 `coreSectionMax` 和幽灵创建行。缺失的旧文件 section 由既有查找和修复逻辑处理，日期行占位不等于可编辑 node。
2. 检查 [控制器](../src/mandala-scenes/view-nx9/controller.ts)、[导航](../src/mandala-scenes/view-nx9/navigation.ts)、[布局](../src/mandala-scenes/view-nx9/layout.svelte)、工具栏和 `materializeModeWorkingSet()`。用于算活动页、页数和请求工作集的入口必须采用同一份年度日期映射。日期结构缓存可按年份和每页行数等结构输入复用，正文修订和高亮变更不应使它执行全年正文扫描。切页只加载当前工作集和原流程所需的少量保留格。真实新增子宫的交互仍进入既有入口。
3. 用显示通用 Nx9 分页栏的同一个条件保护 `toolbar-center.svelte` 里的 `nx9Context` 计算。`week-7x9` 只计算周导航所用数据；切回真实 Nx9 时恢复分页参数。普通 Nx9 沿用 `collectTrailingEmptyCoreSections()` 和幽灵新增行。

测试断言年度 Nx9 结构计算访问 `getSectionIds()` 和 `getContent()` 的次数均为零，普通 Nx9 原用例继续通过。覆盖第一页、末页、闰年、未写正文的未来日期和变更每页行数。[Nx9 结构测试](../src/mandala-scenes/view-nx9/context.spec.ts) · [工作集测试](../src/view/view.working-set.spec.ts)

## 6. B3 · 缓存年度 YAML 并移除可立即完成的跳转等待

### YAML 只解析变化的文本

`getEffectiveMandalaSettings()` 调 `resolveEffectiveMandalaSettings()`，后者每次调用 `parseMandalaFrontmatterSettings()`。`readDayPlanConfiguration()` 已有自己的文本缓存，应复用现状。[视图设置入口](../src/view/view.ts) · [设置合并](../src/mandala-settings/state/frontmatter/mandala-frontmatter-settings.ts) · [年度 YAML 读取](../src/mandala-display/logic/day-plan.ts)

- 缓存范围为当前 view 内有效年度文件的最近一次原始 frontmatter 文本及其解析结果。切文件、外部改 YAML 或设置界面保存新 YAML 时重新解析。只改正文可命中缓存。
- 每次仍合并本次传入的全局 settings 和文件覆盖。settings reducer 可能就地更新对象，不能单凭引用相同复用最终配置。当前合并会给 `overrides.general` 赋值；若复用已解析覆盖，先改为在本次合并创建局部覆盖结果，避免把动态值写进缓存。检查现代和 legacy YAML、子宫深度与布局默认值。
- 测试同一年度 YAML 连读只解析一次，换 YAML 再解析，同一个 settings 引用里的默认配置被修改后配置立即生效。普通文件维持现有入口。[配置测试](../src/mandala-settings/state/frontmatter/mandala-frontmatter-settings.spec.ts)

### 跳到今日的年度单九宫入口

`focusDayPlanToday()` 已验证目标，双九宫传 `comparisonSide` 后立即执行，单九宫目前先固定等待 80 ms。给已验证且具备同步材料化条件的年度单九宫按钮/命令入口启用立即首次尝试。继续用 `focusMandalaSection()` 的请求编号、取消、材料化以及找不到 node 时的必要重试。锁定和实际导航计算交回现有双九宫逻辑。普通链接、工作区尚未就绪的跳转保留各自时序。[跳到今日入口与焦点重试](../src/view/view.ts)

测试用 fake timers，在已就绪年度单九宫点按钮后，不推进 80 ms 就应有正确焦点；缺失目标仍按现有路径退出。用双九宫测试覆盖点击指定侧、两边自由同日、锁定时另一侧按原规则跟随、连续点击和年份边界。一次点击应只有一次有效跳转。

## 7. C · 搜索按使用时机付开销

`DocumentSearch.applyCommittedEdits()` 先 `ensureCollection()`，这会创建实时搜索和已提交搜索两套集合。已有索引时，`updateFuseCollection()` 和提交回调会重新调用 `setCollection()`。但 `updateCachedSection()` 已能按一个 section 更新收藏查询的命中。侧栏接到 revision 后又重新排序并计算所有项目的摘要。[搜索运行时](../src/stores/view/subscriptions/effects/document-search/document-search.ts) · [收藏搜索侧栏](../src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte)

### 搜索集合和索引延迟到相关查询

1. 在年度计划分支，未初始化的搜索集合不因保存首次初始化。下一次查询从当时的已提交源建立所需集合。分开处理实时和已提交两类集合的就绪状态，已存在的一类就地更新对应 section，另一类继续按需加载。自动化测试需区分打开普通全文搜索、打开字面收藏搜索和打开模糊收藏搜索。
2. 集合已存在时按 section 更新 Map。在年度分支把失效的 Fuse 索引移除或标记过期，等 `ensureFuse()` / `ensureCommittedFuse()` 的下一次真实查询重建。索引失效有实时与已提交之分。已经缓存的收藏查询继续走 `updateCachedSection()`，保存后新的命中可立即展示，尤其要测字面、模糊两种模式。没有活跃查询的多次编辑无需构造整年数组或调用 `setCollection()`。
3. 保存失败和丢弃草稿都不能污染已提交集合或已提交预览。确认磁盘外部改变、显式结构改动、切文件、索引模式切换、新查询和任一缓存重置都可得到最新内容。当前与普通九宫共享的索引更新入口，按文件类型保留各自行为。

### 收藏搜索只重算变动格子的摘要

1. 复用当前提交的 section 列表和结果 Map。页内追踪当前文件、收藏查询 key、匹配方式、排序方式和已提交版本。`getCurrentFileSavedSearches()` 经 `normalizeSavedSearches()` 可能重建对象，按有效查询参数识别变更。无关文档更新无需重算当前收藏搜索。
2. 在年度分支，已有命中更新本格的 `parseSidebarItemContent()` 并保留原排序位置；新命中按既有 `compareSectionIds()` 规则插入；移除命中只删除对应项。更换查询、匹配模式、排序、文件或结构变更时完整重建一次。若 Svelte 需要发布新的数组引用，复用其余条目对象即可。不要把「可见列表发布」计成「重算摘要」，分别测量。
3. 检查列表键值、选中项、左右箭头、侧栏全文预览及手机原生编辑返回时滚动/焦点恢复。验证草稿无变化、成功保存后变化、某项退出或加入命中，以及批量编辑和显式结构变更。普通九宫格仍走原派生和排序入口。

验收在合成年度文件用 365 个命中，单次修改一格且命中集合不变时，摘要解析应从 365 次到 1 次，整表排序从一次到零。此前局部基准仅测「排序加摘要」，约 0.75 ms 到 0.002 ms。已启用的单个 Fuse 索引在 3285 格样例上约需 1.4 ms 重建；推迟建索引可以把这段工作移出无查询的保存时刻，下一次查询仍有建索引开销。[搜索测试](../src/stores/view/subscriptions/effects/document-search/document-search.spec.ts) · [摘要解析测试](../src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content.spec.ts)

## 8. D1 · 原生编辑返回时按 section 聚焦，行号跳转只扫描一次

`section-native-editor-session.ts` 保存时已有 `session.section`，`switchBackToMandala()` 当前只传行号。`MandalaView.resolvePendingExplicitTarget()` 扫全年索引时，为每个前置 section 重新 `slice(0, markerOffset).split('\n')`。越接近年底，重复扫描越多。[原生编辑返回](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts) · [视图显式跳转](../src/view/view.ts) · [消费临时状态](../src/view/helpers/consume-pending-ephemeral-state.ts)

1. 年度原生编辑保存成功后，在同一个 `eState` 中传来源文件对应且已知的 section 值。用明确的专用字段，例如 `dayPlanSection`，并保留原来的 `line` 作为不匹配时的后备、保留 `leftSidebarState`。以此次打开的 `TFile` 和实际来源 YAML 为准，校验 section 字符串、所属文件、年份范围和 section 真实存在。普通原生编辑仍走原行号回跳。编辑器里光标的会话缓存以现行行为为准。
2. 在 `setEphemeralState()` 已加载分支、`resolvePendingExplicitTarget()` 冷启动分支和一次性消费逻辑都支持年度 section 目标。有效 section 先于它的后备行号，确保两个字段只完成一次聚焦。冷启动用 `resolveInitialTarget()` 的显式目标优先级，先材料化目标及当前必要格，再聚焦。保持左侧栏和移动收藏搜索返回状态，旧的请求和自动聚焦今日不能抢走显式焦点。保留普通 heading/subpath 与行号跳转逻辑。
3. 年度文件只有合法行号时，先取得该行对应的 Markdown 偏移，再用一个向前扫描定位最后一个不超过目标的 section 标记。可复用已有索引时，对标记偏移做查找；冷路径可一次扫描标记，避免为了行号而构建所有节点。沿用各入口现有的标记识别口径，兼容 YAML 前缀、CRLF、行 0、最后一行、section 前文字、无命中和无效行号。若保留已知的同一行多标记语义，优先测出当前行为后用同等规则实现。不能用 JS 字符串偏移直接充当行号，也不能在循环中重复行前缀 `split()`。

验收测试 12 月后段的某个周边格填写、保存、关闭原生编辑再回视图，应该聚焦该格，确认侧栏滚动状态和未激活页保持正确。年度显式 section 跳转不得通过行号回落路径建全年索引，失效 section 允许走合法行号。行号基准仅比较「行号定位」，以末段和文件实际可见时间分别报告。[原生编辑测试](../src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts) · [临时状态测试](../src/view/helpers/consume-pending-ephemeral-state.spec.ts) · [首次聚焦测试](../src/mandala-document/runtime/initial-target-resolver.spec.ts)

## 9. D2 · 单格保存按目标日处理，保留真实冲突保护

年度普通内容保存进入 `saveDocument()` 就读 `.index.rootIds` 检查全年缺失中心。随后还访问 `.index.diagnostics`、比较所有 section ID 并走索引补丁。`persistSectionEdits()` 已支持相同 Markdown 的 `prepared.before/after`，但桌面编辑器的立即保存没有利用同一份补丁结果。原生编辑另行创建原文和候选 runtime，之后又让 `patchSectionContents()` 建 runtime。三条入口需要对应同一规则。[`saveDocument()` 与立即提交](../src/view/view.ts) · [落盘和队列](../src/view/helpers/document-persistence.ts) · [内容补丁校验](../src/mandala-document/runtime/patch-section-contents.ts) · [原生编辑保存](../src/obsidian/helpers/inline-editor/section-native-editor-session.ts)

1. 将全年缺日期中心检查留给结构修改、全年修复和其他确实依赖全文件结构的入口。年度单格内容提交先核对当前文件、source revision、真实 section 标记及边界和该格原文。一次只变更一个中心或直接子格的正文，标题也是正文的一部分。局部快路径以 `readDay()` 已验证的日块为前提。如果已有全索引且 diagnostics 无效，交给原有校验和备份。
2. 用现有 section 规范化和范围提取规则定位目标，替换目标内容范围并保留首尾分隔符、外层 YAML 和其他字节。快路径还须证明目标标记在最新源文本里唯一，使用现有 parser 的标记口径，包括带空白的标记。仅逐字查找标准 marker 并不能排除其他位置有等价重复标记。如果当前源版本有已验证的索引，可以复用唯一性；否则以轻量查找验证目标，无法证明时回到通用校验。用现有 marker 规则检查候选目标日，确保新正文不能多出、少掉或移动 section 标记，也不能因为边界拼接形成新标记。快路径资格无法证明、涉及多个日期、深层 section、结构修改或遇到异常输入时，保守使用现有验证和写入流程。普通九宫仍调用 `patchSectionContents()` 的通用逻辑。
3. `vault.process()` 是并发判断的权威位置。已准备的写入只在磁盘最新全文等于 `prepared.before` 时直接用 `prepared.after`。文件变化时用最新文件重新验证：目标当前内容等于 `before` 时仅改目标格；已等于 `after` 时返回现文；目标消失或与两者都不同则按现有冲突流程退出。完整保留另一格、其他日期与 YAML 的并发改动。保留失败备份、结构校验和队列合并的原有边界。禁止在发现并发后写入旧的整份候选 Markdown。
4. 检查两个桌面入口。队列路径将已验证的候选交给既有 prepared 机制；`EditSessionService` 立即保存仍先 flush，成功后从实际写盘的 Markdown 同步 view/runtime，然后沿用 `alreadyPersisted` 通知。目标是同一编辑只生成一次补丁和一次磁盘写入，后续内存状态更新应消费这次成功结果。确保 file path、store、revision 仍对应原提交；刷新源与写入前之间如有本地待提交内容，沿用合法合并，防止用旧快照覆盖它。`replaceSourceFromExternal()` 当前会主动建全年索引；同步本地确认提交时，应复用年度按日 runtime 或通过明确的本地提交入口推进 revision 和失效范围，别从这个方法绕回索引重建。跨日期后也能读到更新的偏移和元数据。
5. 原生编辑保存可先做低风险去重。若安全候选和最终补丁共用同一个校验及索引结果，就复用它；后续再接年度局部路径。保持 `applySectionPatch()` 的正文格式和原生光标行为，按 `session.originalSourceContent` 判定冲突。写盘后执行 D1 的显式回跳，仍在成功返回后清理临时笔记。避免出现「少建索引」却绕过 section 顺序或冲突检查的补丁。

验收用只改变一个格子的合成快照。测试首笔保存和连续保存、当天最后一格、正文新增/删除多行、空正文、LF/CRLF、重复/缺失 section、插入仿 section 标记、改动另一格或 YAML 的并发、同一格冲突和磁盘写失败。比较 Markdown 除目标范围之外的字节。断言结构保存校验与备份回归、保存成功前预览不出现草稿、同一提交只写一次、原生返回回到准确 section。正常的完整年度单格快路径应避免为 `rootIds` 或 `alreadyPersisted` 重建全年索引。[工作集和保存测试](../src/view/view.working-set.spec.ts) · [补丁测试](../src/mandala-document/runtime/patch-section-contents.spec.ts) · [保存队列测试](../src/view/helpers/persist-snapshot-queue.spec.ts) · [源运行时测试](../src/mandala-document/runtime/source-document-runtime.spec.ts)

## 10. 性能取样、回归和交付

在测试 Vault 生成平年和闰年。保留一份多数格子只有标题的样例、一份靠近年底且许多格子有正文的样例、一份未补齐的旧计划和一份普通九宫格。用同一台设备、同一 Obsidian 配置比较前后，时间测试不使用个人日计划内容。固定模拟时钟以验证未来年和历史年。例如系统日期 2026-12-07，2027 年周视图首先落在 2027 年内，2025 年历史日期按同月同日计算。

双九宫回归用以下现有场景。首次打开 2025 年计划，以系统 2026-12-07 计算出左侧 2025-12-06、右侧 2025-12-07。1 月 1 日处于左侧时，右侧可显示 1 月 2 日。自由且未锁时，两侧都可独立跳到今日。点锁当下日期对保持原值，之后使用用户配置的日期快捷键，以当前聚焦侧为基准。月对比从 2 月 28 日与 3 月 28 日开始，先走完 3 月 29、30、31 日，再到 3 月 1 日与 4 月 1 日。切换单九宫、双九宫、81 格和周视图后返回双九宫，核对比较模式及锁状态恢复。上述行为由现有日期和状态逻辑提供，用作优化回归。[日期对比测试](../src/mandala-display/logic/day-plan-comparison.spec.ts) · [双九宫实施约定](day-plan-dual-grid-implementation.md)

| 操作 | 计数与耗时口径 | 功能验收 |
| --- | --- | --- |
| 冷打开年度日计划 | 首个可用格子渲染完成前读取的日块、全索引构建次数、Markdown 渲染次数 | 当日/目标日正确，邻日正文不会提前成批渲染 |
| 单九宫前后切日、跳到今日 | 工作集请求、模板应用/补格分派、焦点开始到完成 | 日期和焦点正确，正常快路径无固定 80 ms 等待 |
| 双九宫切日期、切自由/周/月、切锁、方向键跨区 | 每次变化实际换了几个日块，是否重复准备同一日 | 两侧导航、焦点、同日和锁定语义正确，左右侧栏可共存 |
| 横向周历两行、翻周、切回 7×9 | 可见描述符、请求格数、实际材料化格数、到下一次可用绘制 | 14 个可见位置、恢复九行、边界周及导航正确 |
| 年度 Nx9 翻到末页 | 日块读取、全年正文读取、Nx9 结构计算 | 365/366 个日期，尾部无额外创建行，末页可正常导航 |
| 搜索打开后关闭，保存一格；再打开收藏搜索修改一格 | 全文索引重建次数、摘要解析次数、列表更新时间 | 结果和排序与实际文件一致，草稿未提交时结果保持原值 |
| 12 月原生返回、晚年日期单格保存 | 显式目标定位、全索引构建、落盘和整页返回分别计时 | 回到准确格；只写目标格；冲突、并发和备份行为正确 |

复用 `MandalaView.recordPerfEvent()`、`recordPerfAfterNextPaint()` 及现有导出性能快照命令。常用事件包括 `document.working-set-materialized`、`document.section-index-built`、`document.source-patch`、`view.save-document` 和 `view.focus-section`。`document.section-index-built` 的记录位置只覆盖部分加载链路。测试用 `buildSectionIndex()` 的调用计数或检查 runtime 的 `builtIndex`，覆盖在保存、跳转和布局里通过 getter 隐式触发的情况。分别记冷开和热操作，建议每个热场景重复至少 20 次并报告中位与 P95。需要可复现时记录场景、年份、section 数、是否有正文和当前布局。计数可写成稳定自动化断言，真实耗时放在本地基准与 Obsidian 验收结果里。约 400 倍是收藏摘要局部结果，移除 63 次渲染是调用次数指标。整页提速按实测报告。[性能命令](../src/obsidian/commands/helpers/export-perf-snapshot.ts) · [已有运行时基准](../src/mandala-document/runtime/benchmark-document-runtime.spec.ts)

按批次运行涉及的 Vitest 文件。可用下列命令起步，视改动追加本说明各小节末尾所列测试。

```sh
npm test -- \
  src/view/actions/markdown-preview/markdown-preview-action.spec.ts \
  src/mandala-scenes/view-nx9-week-7x9/runtime.spec.ts \
  src/mandala-interaction/keyboard/try-mandala-week-7x9-navigation.spec.ts

npm test -- \
  src/view/view.working-set.spec.ts \
  src/view/view.day-plan-comparison-working-set.spec.ts \
  src/mandala-scenes/view-nx9/context.spec.ts \
  src/mandala-scenes/view-3x3-day-plan/scene-state.spec.ts \
  src/mandala-settings/state/frontmatter/mandala-frontmatter-settings.spec.ts

npm test -- \
  src/stores/view/subscriptions/effects/document-search/document-search.spec.ts \
  src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content.spec.ts

npm test -- \
  src/obsidian/helpers/inline-editor/section-native-editor-session.spec.ts \
  src/view/helpers/consume-pending-ephemeral-state.spec.ts \
  src/mandala-document/runtime/patch-section-contents.spec.ts \
  src/mandala-document/runtime/source-document-runtime.spec.ts
```

交付代码遵循 [AGENTS.md](../AGENTS.md) 中的按范围测试、改动文件格式化和 Lint、中英文提交说明、`npm run build` 与插件同步流程。同步到测试 Vault 后再做上表的 Obsidian 实机验收。记录每批实际改动、对照样本、计数、耗时、实机结果以及未跑的项目。分支合并、推送和发布按维护者当次授权执行。

## 11. 可直接复制给实施者的指令

```text
在当前 Mandala Grid 年度日计划试验分支实施 docs/day-plan-performance-implementation.md。开始前读 AGENTS.md、docs/design-guide.md、实施说明的范围和验收表。先记录同一 Vault 的改前计数和耗时，再按 A、B、C、D 分批改。每批只完成对应的日计划路径和需要的回归测试。

新建计划已经写入全年每天的九格。复用现有 Markdown section 与按日工作集。预填完整日期的浏览只取当前可见内容，跳过重复补格和模板应用；旧计划需要补格时沿用现有兼容或显式命令。普通九宫格要用自己的现有入口、模板和交互逻辑。同文件日期对比用插件内部双九宫格。

A 落实纯标题快渲染和横向周历显示行筛选，测 renderer 调用次数、两行周历实际请求和描述符数。B 落实完整日块准备、年度 Nx9 固定日期行、周工具栏按需计算、年度 YAML 缓存和单九宫今日跳转。C 推迟未使用的搜索索引，保存后只更新受影响的收藏搜索摘要。D 先修原生编辑的显式 section 回跳，再收窄单格保存并复用已校验的落盘结果。

保存验证要覆盖真实冲突、并发、外部更改、旧稀疏文件和不可安全解释的 section 边界。以 vault.process 取得的最新原文为准。只改目标 section，保留别处正文、YAML、结构、备份、编辑焦点和未提交草稿规则。用普通九宫格样本验证专项分支隔离。

参照验收表完成范围内测试、格式化、Lint、提交、构建和测试 Vault 同步。最终写出具体改动、每项前后计数和耗时、跑过的测试、Obsidian 实机情况。区分局部基准和整页耗时。
```
