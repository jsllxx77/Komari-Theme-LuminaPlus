import { saveSettingsPatch } from "@/services/themeSettingsWrite";
import type { ThemeSettings } from "@/types/komari";
import {
  mergeHomeOptionOrder,
  normalizeHomeGroupOrder,
  normalizeHomeRegionOrder,
  sortHomeGroupOptions,
} from "@/utils/homeNodes";

export type HomeFilterOrderField = "homeGroupOrder" | "homeRegionOrder";

export interface HomeFilterOrderChange {
  field: HomeFilterOrderField;
  visibleOrder: readonly string[];
  availableOrder: readonly string[];
}

export function buildHomeFilterOrderSettings(
  settings: (ThemeSettings & Record<string, unknown>) | null | undefined,
  { field, visibleOrder, availableOrder }: HomeFilterOrderChange,
): ThemeSettings & Record<string, unknown> {
  const normalize = field === "homeGroupOrder"
    ? normalizeHomeGroupOrder
    : normalizeHomeRegionOrder;
  const stored = normalize(settings?.[field]);
  // 首次在某个分组内排序时，也保留其他分组的地区在全站顺序里的位置。
  const available = sortHomeGroupOptions(normalize(availableOrder), stored);
  const completeOrder = mergeHomeOptionOrder(stored, available);
  return {
    ...settings,
    [field]: mergeHomeOptionOrder(completeOrder, normalize(visibleOrder)),
  };
}

export async function persistHomeFilterOrder(
  theme: string,
  change: HomeFilterOrderChange,
): Promise<string[]> {
  // 只提交这一个键:schema 里的 writeVia="home-drag" 保证设置页不会带着它保存,
  // 而 saveSettingsPatch 会先取服务端最新值再合并,避免覆盖其他页面刚保存的配置。
  let nextOrder: string[] = [];
  await saveSettingsPatch(theme, (latest) => {
    const settings = buildHomeFilterOrderSettings(latest, change);
    nextOrder = settings[change.field] ?? [];
    return { [change.field]: nextOrder };
  });
  return nextOrder;
}
