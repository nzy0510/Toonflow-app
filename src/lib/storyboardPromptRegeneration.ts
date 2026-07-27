export interface StoryboardPromptAsset {
  id: number;
  type: string | null;
  name: string | null;
  describe?: string | null;
  prompt?: string | null;
  hasReferenceImage: boolean;
}

export interface StoryboardPromptInput {
  videoDesc: string;
  artStylePrompt: string;
  assets: StoryboardPromptAsset[];
}

export type StoryboardPromptTextGenerator = (request: { system: string; user: string }) => Promise<string>;

export async function regenerateStoryboardImagePrompt(
  input: StoryboardPromptInput,
  generateText: StoryboardPromptTextGenerator,
): Promise<string> {
  const references = input.assets
    .filter((asset) => asset.hasReferenceImage)
    .map((asset, index) => ({
      referenceLabel: `@图${index + 1}`,
      id: asset.id,
      type: asset.type ?? "",
      name: asset.name ?? "",
      fixedDescription: asset.describe?.trim() || "未提供",
      assetPrompt: asset.prompt?.trim() || "未提供",
    }));

  const system = [
    input.artStylePrompt,
    "你负责重新生成一条分镜图提示词，只输出最终提示词，不解释。",
    "输出必须描述单一静态首镜：保留文字分镜首镜明确给出的主体、景别、站位、朝向、姿态、道具状态和空间关系。",
    "不得包含时间推进、连续动作、运镜、台词、音效、音乐、光影方向、色温、明暗或色调；不得补写文字分镜未提供的事实。",
    "有参考图的资产必须使用给定 @图N 标签绑定；标签按真实参考图上传顺序提供，不得重编号。",
  ]
    .filter(Boolean)
    .join("\n\n");
  const user = [
    `文字分镜：${input.videoDesc}`,
    `有序资产参考：${JSON.stringify(references)}`,
    "请重新生成与旧提示词独立的新版本。",
  ].join("\n");

  const text = (await generateText({ system, user })).trim();
  if (!text) throw new Error("提示词生成结果为空");
  return text;
}
