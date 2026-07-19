# ToonFlow 开发与贡献规范

本文件定义本仓库的默认开发流程。目标是让个人定制与可提交给上游的改动长期共存，并保证每个 Pull Request（PR）聚焦、可验证、易审查。

## 1. 仓库与远程地址

- `origin`：个人 Fork，`https://github.com/nzy0510/Toonflow-app.git`
- `upstream`：上游项目，`https://github.com/HBAI-Ltd/Toonflow-app.git`
- 只向 `origin` 推送。除非用户明确授权，否则禁止直接向 `upstream` 推送。
- `master` 必须保持为上游干净基线，不直接在 `master` 上开发。

## 2. 开始新任务

开始独立任务前，从最新的上游 `master` 创建分支：

```powershell
git switch master
git fetch upstream
git merge --ff-only upstream/master
git push origin master
git switch -c <分支名>
```

如果工作区存在未提交修改，不得擅自切换分支、覆盖、移动或删除这些修改；应先说明情况并确认处理方式。

推荐分支命名：

- `feat/<name>`：新增功能
- `fix/<name>`：缺陷修复
- `docs/<name>`：文档修改
- `refactor/<name>`：不改变行为的重构
- `test/<name>`：测试改进
- `personal/<name>`：不准备提交给上游的个人定制
- `experiment/<name>`：实验性修改

一个分支只解决一个目标，并原则上只对应一个 PR。不要向已经创建 PR 的分支加入无关修改。

## 3. 修改范围

- 只修改完成当前任务所必需的文件和代码。
- 不顺手重构、格式化或清理无关代码。
- 不加入用户未要求的功能、配置项或抽象。
- 保持现有代码风格和目录结构。
- 用户已有修改属于用户，不得擅自还原。
- 修改造成的未使用导入、变量或文件应一并清理，但不处理任务开始前就存在的无关问题。
- 个人定制必须放在 `personal/*` 分支，不能混入准备提交上游的功能分支。

## 4. 提交规范

每个提交只表达一个完整意图，推荐使用以下格式：

```text
feat: add image provider
fix: handle image request failure
docs: document provider setup
refactor: simplify response parsing
test: cover image request contract
```

避免使用 `update`、`修改一下`、`fix bug` 等无法说明意图的提交信息。

提交前至少检查：

```powershell
git status
git diff
git diff --check
```

不得提交 API Key、访问令牌、密码、`.env`、用户数据或包含敏感信息的日志和截图。

## 5. 依赖与验证

项目以 `yarn.lock` 为依赖锁文件，默认使用 Yarn，不得无故生成或提交其他包管理器的锁文件。

基础验证：

```powershell
yarn lint
```

修改 `data/vendor/` 下的供应商时：

```powershell
yarn vendor2json
yarn lint
```

涉及生产运行代码或构建产物时，尽量执行：

```powershell
yarn build
```

验证要求：

- 根据改动风险执行最小但充分的测试。
- 接口适配优先使用 mock 验证请求地址、认证头、请求体、响应解析和错误处理。
- 使用真实第三方 API 测试前必须确认密钥、费用和调用权限。
- 如果项目缺少对应自动化测试，应记录手动验证步骤。
- 如果验证因既有问题失败，应记录准确命令和错误；不得修改无关配置来掩盖失败。
- 生成文件只在其源文件确实发生相关变化时更新，不得手工编辑可由脚本生成的内容。

## 6. PR 前检查

提交 PR 前同步上游并重新验证：

```powershell
git fetch upstream
git rebase upstream/master
yarn lint
git diff --check upstream/master...HEAD
```

已经推送过的个人功能分支在 rebase 后使用：

```powershell
git push --force-with-lease
```

禁止对 `master` 使用强制推送，禁止使用普通的 `--force`。

在 GitHub 的 `Files changed` 页面确认 PR 不包含：

- 个人配置或私人定制
- 密钥及敏感数据
- 调试日志或临时文件
- 无关格式化或重构
- 意外生成的大文件
- 与 PR 目标无关的提交

## 7. PR 描述

PR 应至少包含：

```markdown
## 背景

说明问题或需求。

## 修改内容

- 列出关键改动。

## 验证

- [x] 执行过的检查
- [x] 手动测试步骤
- [ ] 未完成的验证及原因

## 风险

说明兼容性、配置、数据库、第三方 API 或回滚风险。
```

涉及界面变化时提供修改前后截图；涉及第三方接口时注明接口文档、测试范围以及尚未验证的真实账户条件。

PR 的目标和来源应为：

```text
base: HBAI-Ltd/Toonflow-app:master
head: nzy0510/Toonflow-app:<功能分支>
```

## 8. 混合修改的处理

PR 无法在创建时临时勾选部分文件；它包含源分支相对目标分支的全部差异。

如果目标改动与个人修改已经混在一起：

1. 从 `upstream/master` 创建干净分支。
2. 使用 `git cherry-pick` 选择只与目标相关的提交。
3. 如果单个提交也混合了多种修改，先拆分提交或在干净分支重新应用所需部分。
4. 验证最终的 `git diff upstream/master...HEAD` 后再提交 PR。

## 9. 代理协作约定

自动化代理参与开发时还必须遵守：

- 开始前说明假设、成功标准和计划。
- 默认将新的独立需求放到新的聚焦分支；只有同一目标的后续修正才继续使用原分支。
- 修改前检查工作区和当前分支，保护用户已有修改。
- 不因测试或构建失败擅自扩大任务范围。
- 完成后报告改动文件、验证结果、未验证事项、提交和推送状态。
- 没有明确授权时，不创建 PR、不合并 PR、不发布版本、不删除远程分支。
