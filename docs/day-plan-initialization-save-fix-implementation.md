# 日计划补格保存冲突修复实施说明

实施前阅读 [AGENTS.md](../AGENTS.md) 和 [使用场景与数据规则](design-guide.md)。本次修复的目标是让自动补格可重复执行。最新 Markdown 已有的格子保留原文，只有缺失的格子才创建为空格。随后的标题写入仍按现有规则检查并发修改。

## 1. 问题与复现条件

有效且启用的日计划文件进入某天的 3×3 视图时，会检查周边格是否齐全，并按需准备日期标题和每日模板标题。普通九宫格也复用补格动作，进入普通格时沿用其原有行为。显式应用普通模板仍可以依照现有设计替换周边格。

1. 视图根据手上的文档状态判定某天缺少周边格，派发 `document/mandala/ensure-children`。结构保存排入队列，准备为缺失位置创建空格。
2. `applyDayPlanToCore()` 随后派发 `document/update-multiple-node-content`。填标题作为后一笔内容保存排入同一队列。队列会延迟执行，也可能在用户主动保存等路径中提前提交。
3. 如果补格任务执行时磁盘上该格已经存在且有内容，结构合并会看到 `before === undefined`、`next === ''`、`current` 为现有内容。通用更新校验因此抛出「section 已被修改，无法安全更新」。
4. 队列备份失败项并标记受影响的 section，随后的标题任务因涉及同一批 section 被直接拦下。它本来可以通过 `current === after` 确认目标标题已写入。

现场两份备份分别记录了 11 月 29 日的八个空格和这八格的模板标题。现场 Markdown 对应标题与第二份备份的目标逐字相同。两条独立队列重复初始化可以复现该时序。现场先写入的一方没有确认，同一 Obsidian 实例内共享文档状态的窗格共用保存队列。

相关入口见 [日计划场景初始化](../src/mandala-scenes/view-3x3-day-plan/scene-state.ts)、[日期和模板标题生成](../src/mandala-display/logic/apply-day-plan-to-core.ts)、[保存任务分流](../src/stores/view/subscriptions/on-document-state-update.ts) 和 [保存队列](../src/view/helpers/persist-snapshot-queue.ts)。

## 2. 实施步骤

### 记录空格占位的意图

在 `DocumentState.meta.mandalaV2.lastStructuralMutation` 上增加一个可选的内存字段，可命名为 `emptyPlaceholderSections?: string[]`。在 reducer 生成结构变更时，先算出 `addedSections`，对 `document/mandala/ensure-children` 和 `document/mandala/ensure-core-theme`，从新增 section 中选出对应节点实际内容严格等于 `''` 的项，记录到该字段。字段缺省时沿用当前结构保存语义。空格占位也适用于 `ensure-core-theme` 创建的空中心格。

判定应在 reducer 中完成。`reconcileStructuralMutation()` 先用于 `MandalaView.saveDocument()` 的内存合并，随后又在 `DocumentPersistence.persistSnapshot()` 中基于 `vault.process()` 读取到的最新 Markdown 执行。后者会从**已经合并过的快照**重新提取待写内容，此时快照中可能已包含内存合并时保留的正文。若到这里才根据 `next === ''` 辨认空格，原始占位意图可能已经无法判断。现有队列会传递整份 `StructuralMutation`，字段随之到达落盘阶段。该字段只在运行时使用，Markdown、YAML 与备份格式沿用现状。

落点见 [文档状态类型](../src/mandala-document/state/document-state-type.ts)、[结构变更生成](../src/mandala-document/state/document-reducer.ts)、[内存合并与入队](../src/view/view.ts) 和 [基于最新 Markdown 落盘](../src/view/helpers/document-persistence.ts)。

### 在共享合并函数中应用占位语义

在 `reconcileStructuralMutation()` 处理新增或修改的循环内，保留现有的待保存节点和内容有效性检查。在通用 `before/current/next` 冲突判断前处理已标记的空格占位。

| 输入 | 处理 |
| --- | --- |
| 标记的占位格已存在，内容为空或非空 | 保留从最新 Markdown 初始化到 `desired` 的原内容，跳过该项 |
| 标记的占位格缺失 | 向 `desired` 加入该 section，内容固定为 `''` |
| 其他新增、修改或删除 | 继续走现有结构合并与冲突校验 |

业务分支可以写成下述形式，放在读取 `current` 后。标记只由 reducer 从新增空格生成。

```ts
if (mutation.emptyPlaceholderSections?.includes(section)) {
    if (current === null) desired.set(section, '');
    continue;
}
```

空格占位处理后，继续调用现有 `reconcileDocumentState()`，保留重复标记、父节点缺失和最终 section 集合校验。交换子树会新增承载原正文的 section，原有保护必须覆盖这类新增。清理子宫时也继续检查正文是否被改动、是否有并发新增的后代。[结构合并](../src/mandala-document/runtime/reconcile-structural-mutation.ts) · [结构校验](../src/mandala-document/engine/validate-structure.ts)

### 标题提交使用现有流程

保持「结构后内容」的队列顺序。补格成功后，`patchSectionContents()` 比较最新内容。磁盘已等于目标标题则原样返回，仍等于保存前内容则应用更新，内容与两者都不同则走现有整批冲突和备份。这样截图中的连锁报错随第一笔误判消失，真实冲突仍会保留用户内容和备份。[内容补丁](../src/mandala-document/runtime/patch-section-contents.ts) · [冲突备份](../src/view/helpers/document-persistence.ts)

## 3. 回归测试与验收

用合成 Markdown 和现有测试里的 Vault 模拟写入。在测试中先让迟到队列入队，再模拟另一条队列完成写盘，最后显式 `flush()`。断言最终 Markdown 和备份调用次数，避免依赖睡眠或系统同步的时序。

| 用例 | 断言 |
| --- | --- |
| 从缺失周边格的日期开始，较早的初始化已写入相同八格标题，随后提交迟到队列 | 修复前复现两条错误。修复后两笔任务完成，Markdown 逐字相同，恢复备份为零 |
| 磁盘只存在部分周边格，其中一格有自定义标题和正文 | 结构阶段只补齐缺格，已有标题和正文逐字保留。父格、邻近日期和 YAML 原样保留 |
| 内存合并后的快照已有某占位格的内容，磁盘内容更新或该格缺失 | 有格时以最新磁盘内容为准；缺格时只补空格，不把快照中的正文写回 |
| 标题任务执行时，某目标格已被写入与 `before`、`after` 都不同的正文 | 空格补建阶段保留磁盘正文；内容阶段仍报冲突并备份，整批内容更新不部分写入 |
| 结构交换新增同一位置时已有其他正文，或清理子宫时已有内容变化、并发新增后代 | 保留现有冲突保护与原文 |
| `ensure-children`、`ensure-core-theme` 生成新空节点；另一动作新增有正文的节点 | 只有前两种动作实际新增的空节点携带占位标记 |

建议在 [结构合并测试](../src/mandala-document/runtime/reconcile-structural-mutation.spec.ts) 覆盖补格和真实冲突边界，在 [视图保存测试](../src/view/view.working-set.spec.ts) 复用 `DocumentPersistence` 与 Vault 模拟，覆盖两笔任务和快照内容的交互。

```sh
npm test -- \
  src/mandala-document/runtime/reconcile-structural-mutation.spec.ts \
  src/mandala-document/runtime/patch-section-contents.spec.ts \
  src/mandala-document/state/document-reducer.content-revision.spec.ts \
  src/mandala-document/state/reducers/mandala/swap-mandala-nodes.spec.ts \
  src/view/helpers/persist-snapshot-queue.spec.ts \
  src/view/view.working-set.spec.ts
```

在测试 Vault 实机核对同一年度文件双窗格。左边停在过去某天，右边打开尚未准备完周边格的日期。确认标题按需生成，重复打开时已有内容保留，两个窗格各自保留所选日期和选中格。再核对普通九宫格补格、显式应用模板和单格保存。并发写入时序以自动化用例为准。代码交付按 [AGENTS.md](../AGENTS.md) 执行，包括相关测试、改动文件格式化与 Lint、提交、构建和插件同步。

## 4. 可复制的编码提示词

```text
请在当前 Mandala Grid 仓库实施日计划补格保存冲突修复。先读 AGENTS.md、docs/design-guide.md 和 docs/day-plan-initialization-save-fix-implementation.md。按实施说明追踪 reducer、结构合并、DocumentPersistence 和保存队列，完成最小可验证补丁。

用合成 Markdown 建立回归。先让两条独立队列为同一天排入相同的「补八个空格、填模板标题」任务，再依次 flush，让第一条完成落盘后才执行迟到队列。当前代码会把已存在且有标题的格子报为结构冲突，随后拦截标题任务。修复后迟到队列应成功完成，最终 Markdown 逐字一致，且不生成恢复备份。

在 reducer 生成 StructuralMutation 时，仅把 ensure-children 和 ensure-core-theme 实际新增的空内容 section 标记为空格占位，并将标记随现有 mutation 传到落盘阶段。在 reconcileStructuralMutation() 里，使用最新 Markdown 判断占位 section 是否存在。存在就保留原文，缺失就用空串创建。即使内存合并快照里含有已保留的内容，也应遵守最初的空格占位意图。保持现有队列顺序、标题生成条件、内容冲突、备份及结构校验。交换子树与清理子宫继续使用现有保护。

补充覆盖只缺部分格子、快照中占位格已有正文、磁盘出现真实内容冲突的回归用例。按实施文档和 AGENTS.md 执行范围内的测试和交付。用合成数据或测试 Vault 验证，勿改动实际日计划和恢复备份。最终说明改动落点、验证结果及实机验收情况。
```
