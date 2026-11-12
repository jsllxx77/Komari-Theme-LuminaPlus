import { getPublic, saveThemeSettings } from "@/services/api";
import type { ThemeSettings } from "@/types/komari";

/**
 * 只提交本方的改动。
 *
 * 后端 `POST /api/admin/theme/settings` 是**整份覆盖写**,没有 ETag / 版本号;而主题设置有
 * 三个写入者:主题管理页、首页拖拽排序、卡片配色盘。谁拿自己手上的旧快照当 base,就会把
 * 这期间别人的改动整份盖掉(典型症状:在设置页停留几分钟再保存,首页刚拖好的分组顺序没了)。
 *
 * 这里统一成「读最新 → 只合并本方的键 → 写回」,把覆盖窗口缩到一次 GET+POST 往返。
 *
 * patch 里值为 `undefined` 的键表示「把这个键从存储里删掉」;
 * 传函数时可以拿到服务端最新值,用于需要基于当前值计算的改动(如拖拽排序的合并顺序)。
 */
export type ThemeSettingsPatch =
  | Record<string, unknown>
  | ((base: ThemeSettings & Record<string, unknown>) => Record<string, unknown>);

export async function saveSettingsPatch(
  theme: string,
  patch: ThemeSettingsPatch,
): Promise<ThemeSettings & Record<string, unknown>> {
  const latest = await getPublic();
  if (latest.theme !== theme) {
    throw new Error("站点主题已切换，请刷新页面后重试。");
  }

  const base = (latest.theme_settings ?? {}) as ThemeSettings & Record<string, unknown>;
  const changes = typeof patch === "function" ? patch(base) : patch;
  const next: ThemeSettings & Record<string, unknown> = { ...base, ...changes };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete next[key];
  }

  await saveThemeSettings(theme, next);
  return next;
}
