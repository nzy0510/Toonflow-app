# Emily2040/seedance-2.0 能力核对

- 核对日期：2026-07-22
- 核对版本：`57d01dc66f93ecb03c2475be5f22dc416d9b701d`
- 上游仓库：https://github.com/Emily2040/seedance-2.0

## 结论

该仓库不是 Seedance 2.0 模型、视频生成服务或可直接运行的 Web 产品。它是一个可安装到 Codex、Claude Code 等 Agent 客户端中的 **Agent Skill/知识与工作流包**：让通用大模型按一套较完整的导演、提示词、连续性和交付流程来辅助 Seedance 2.0 创作。

## 能做什么

1. 把模糊创意整理为创作简报和 Seedance 提示词，覆盖 T2V、I2V、V2V、R2V、首尾帧、编辑、延长和音频相关流程。
2. 为多片段故事建立故事状态、分镜/片段合同和连续性记录，并根据已接受成片的真实结尾续写下一段提示词。
3. 为图片、视频和音频参考分配身份、环境、运动、镜头、节奏、风格等角色，减少参考信息互相污染。
4. 诊断跑偏、模糊、动作异常、连续性失败或被过滤等问题，并给出单变量重试建议。
5. 生成镜头表、连续性台账、字幕/本地化、音频后期、色彩和交付 QC 等制作文档。
6. 提供中、英、日、韩、西、俄语提示词词汇与示例，以及 IP、名人、品牌、声音等请求的安全改写规则。
7. 提供不同 Seedance 接入面的资料与操作清单，但平台、价格、模型 ID 和能力仍需按日期重新核验。

## 实际代码边界

仓库中的 Python 脚本主要用于：安装 Skill、验证 Markdown/Schema/评测数据、运行 Anthropic 模型评测，以及通过 ffmpeg 抽取视频首帧或尾帧。源码树中没有发现向 Seedance、火山引擎、BytePlus、Runway 或 fal 提交生成任务的客户端，也没有应用服务、前端或模型权重。

因此，使用者仍需自行取得 Seedance 的平台/API 权限并完成实际生成，或把这个 Skill 另行接入已有生产系统。

## 对 ToonFlow 的意义

它适合作为提示词规划、参考素材角色映射、多片段连续性和失败诊断的规则参考；不适合直接替代 ToonFlow 现有的视频供应商适配层。若要集成，应挑选其中的规则、Schema 和连续性状态设计，而不是把整个仓库当作生成后端。

## 一手资料

- [README：项目定位、能力和安装说明](https://github.com/Emily2040/seedance-2.0/blob/main/README.md)
- [根 SKILL：路由、模式、连续性和安全工作流](https://github.com/Emily2040/seedance-2.0/blob/main/SKILL.md)
- [scripts 目录：实际可执行工具](https://github.com/Emily2040/seedance-2.0/tree/main/scripts)
- [首尾帧提取脚本](https://github.com/Emily2040/seedance-2.0/blob/main/scripts/extract_last_frame.py)
- [模型评测脚本](https://github.com/Emily2040/seedance-2.0/blob/main/scripts/eval_run.py)
