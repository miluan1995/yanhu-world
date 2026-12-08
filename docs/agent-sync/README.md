# YC 双 Agent 同步协议（Antigravity ↔ ChatGPT）

本目录是 YC 项目的共享任务交接点。Antigravity 在本地 IDE 执行；ChatGPT 负责独立审计、证据核验和验收。GitHub 是双方唯一共享事实源。

## 安全边界

1. 不自动切换分支、不覆盖本地未提交修改、不执行 reset/clean/rebase/merge。
2. 当前工作分支以用户明确指定为准；本协议落地时的审计分支为 `fix/special-building-classification-evidence`。如果本地分支不同，先报告，不自行切换。
3. 不直接改 `main`，不创建 PR 或合并，除非用户明确授权。
4. 不把“计划执行”写成“已完成”；不把未运行/取消/跳过的测试写成通过。
5. 对建筑身份审计，只有可追溯的直接证据才能支持建筑 ID 归属；不得仅凭相交、外观相似或项目宣传图改分类、footprint、facade 或 GLB。
6. 每次执行前先读取最新状态文件和当前 HEAD；发现远端领先、本地脏工作区或文件冲突，暂停并报告。

## 每轮执行流程

### Antigravity（执行端）

1. 开始任务前读取：
   - `docs/agent-sync/STATUS.md`
   - `docs/agent-sync/README.md`
   - 当前任务涉及的项目说明/审计文档。
2. 在状态文件的“当前任务”中登记任务 ID、目标、分支、起始 HEAD、开始时间。
3. 执行前检查 `git status --short`、`git branch --show-current`、`git rev-parse HEAD`。不要覆盖用户本地修改。
4. 完成一个可验证阶段后更新状态文件，列出实际改动文件、证据来源、测试命令和原始结果。
5. 只有在用户授权且工作区安全时才提交；提交后记录 commit SHA。不要擅自推送到 main。
6. 遇到阻塞、冲突、测试失败或证据不足，立即更新状态为 `blocked` 或 `failed`，写清楚原因和需要用户决定的事项。

### ChatGPT（审计端）

1. 读取 GitHub 上的 STATUS、当前分支 HEAD、差异和提交记录；不把本地未推送工作误认为已同步。
2. 独立核验引用、文件改动、测试结果和 Actions；区分 success、failure、cancelled、skipped、queued。
3. 对执行端的结论做审查；发现证据不足时提出补证任务，不替执行端虚报完成。
4. 将审计意见写在本轮回复或交接记录中；未经授权不覆盖 Antigravity 的状态内容。
5. 下一轮任务必须基于最新远端 HEAD 和状态文件，不重复已完成工作。

## 状态枚举

- `queued`：已登记，尚未开始
- `in_progress`：正在执行
- `blocked`：等待外部信息/授权/依赖
- `review`：执行完成，等待独立审计
- `done`：执行与验收均完成
- `failed`：执行失败
- `cancelled`：明确取消

## 状态更新要求

- 每次更新必须写 UTC 时间，使用 ISO 8601。
- 进度百分比只能是执行者估算，不可代替完成项列表。
- 每条证据写标题、发布方/作者、日期、URL或仓库路径，以及它支持/不能支持的结论。
- 测试逐项列命令、退出码、结果；没有运行写 `not_run`。
- Actions 记录 run URL/ID 和最终状态；尚未结束写 `in_progress`。
- 不写密钥、token、密码、个人隐私或本机敏感路径。

## 本地同步建议

在 Antigravity 的项目工作区打开同一 Git 仓库，先确认当前分支和工作区状态，再拉取本协议所在分支的最新提交。若本地存在未提交修改，不要 stash、丢弃或覆盖；先向用户报告。Antigravity 每完成一个阶段，提交/推送状态文件更新后，ChatGPT 才能从 GitHub 看到它。

## 任务交接模板

见同目录的 `STATUS.md`。每次只维护一个当前任务；历史任务放入“最近完成/阻塞”列表，保留 commit SHA。
