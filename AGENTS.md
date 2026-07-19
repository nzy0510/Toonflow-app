# ToonFlow 开发规范

本文件用于约束本 Fork 的日常开发和上游贡献。上游规则以
[HBAI-Ltd/Toonflow-app README](https://github.com/HBAI-Ltd/Toonflow-app#-%E5%BC%80%E5%8F%91%E6%B5%81%E7%A8%8B%E6%8C%87%E5%8D%97)
及 `LICENSE` 为准。

## 仓库与分支

- `origin`：`nzy0510/Toonflow-app`；`upstream`：`HBAI-Ltd/Toonflow-app`。
- 只向 `origin` 推送；未经明确授权，不向 `upstream` 推送或创建、合并 PR。
- 上游明确规定：`master` 不接受 PR，所有上游 PR 必须以 `develop` 为目标分支。
- 本地 `master` 仅同步 `upstream/master`，不直接开发。
- 上游贡献从最新 `upstream/develop` 创建；个人定制使用 `personal/*`，不得混入贡献分支。
- 一个分支只解决一个目标。推荐命名：`feat/*`、`fix/*`、`docs/*`、`refactor/*`、`personal/*`。

开始上游贡献：

```powershell
git fetch upstream
git switch -c feat/<name> upstream/develop
```

若工作区有未提交修改，先停止并说明，不得覆盖、移动或删除用户修改。

## 修改与提交

- 只改完成当前任务所必需的内容，不顺手重构、格式化或加入未要求的功能。
- 保持现有代码风格；只清理由本次修改产生的无用代码。
- 不提交 API Key、Token、密码、`.env`、用户数据或敏感日志。
- 每个提交只表达一个意图，使用 `feat:`、`fix:`、`docs:`、`refactor:`、`test:` 等清晰前缀。
- 可生成文件必须由对应脚本更新，不手工编辑；只提交与源文件变化对应的产物。

提交前检查：

```powershell
git status
git diff
git diff --check
```

## 环境与验证

上游要求 Node.js 23.11.1+，推荐 Yarn；本项目以 `yarn.lock` 为准。

```powershell
yarn install
yarn lint
```

- 修改 `data/vendor/` 后运行 `yarn vendor2json`，再运行 `yarn lint`。
- 涉及生产代码或构建产物时运行 `yarn build`。
- 接口适配优先用 mock 验证 URL、认证头、请求体、响应和错误路径。
- 没有自动化测试时记录手动验证步骤；既有失败应如实报告，不修改无关代码掩盖。
- `yarn dev` 仅启动后端；完整桌面环境使用 `yarn dev:gui`。
- 前端源码修改应提交到 `HBAI-Ltd/Toonflow-web`；本仓库只集成其构建后的 `data/web`。

## PR 要求

PR 必须比较：

```text
base: HBAI-Ltd/Toonflow-app:develop
head: nzy0510/Toonflow-app:<功能分支>
```

提交前执行：

```powershell
git fetch upstream
git rebase upstream/develop
yarn lint
git diff --check upstream/develop...HEAD
```

- 检查 GitHub `Files changed`，排除个人配置、密钥、调试文件和无关改动。
- PR 描述写清背景、改动、验证结果、未验证事项与风险；界面改动附截图。
- PR 分支后续新增的提交会自动进入该 PR，禁止加入无关内容。
- 混合改动时，从 `upstream/develop` 建干净分支并 `cherry-pick` 相关提交。
- rebase 后仅可在自己的功能分支使用 `git push --force-with-lease`；禁止强推 `master`/`develop`。

## 许可与代理行为

- 不得删除或修改 ToonFlow 标识、版权信息；对外分发或商业使用前核对 `LICENSE` 的补充协议。
- 自动化代理修改前必须检查分支和工作区，说明假设与验证标准。
- 新目标默认使用新分支；同一目标的修正才继续原分支。
- 完成后报告改动、验证、未验证事项、提交和推送状态。
- 未经明确授权，不创建/合并 PR、发布版本或删除远程分支。
