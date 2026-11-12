import { pickManagedSettings } from "@/settings/schema";
import type { ThemeSettings } from "@/types/komari";
import { normalizeThemeSettings } from "@/utils/themeSettings";

/**
 * 表单脏值 / 重新灌入判断用的内容签名。
 *
 * 两个约束:
 * 1. 只包含设置页管理的键。homeGroupOrder / homeRegionOrder 由首页拖拽写入,带上它们的话,
 *    管理员在首页拖一下顺序,设置页就会莫名其妙变成"有未保存改动"。
 * 2. 与键序无关。costPremiums / homepagePingBindings 这类映射的键序会随编辑历史漂移
 *    (删掉再加回同一键会排到最后),而比较的是字符串 —— 不排序就会把"内容相同、键序不同"
 *    误判成改过。
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, nested) => {
    if (!nested || typeof nested !== "object" || Array.isArray(nested)) return nested;
    const entries = Object.entries(nested as Record<string, unknown>);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries);
  });
}

export function managedSettingsSignature(settings: unknown): string {
  return stableStringify(
    pickManagedSettings(
      normalizeThemeSettings(settings as ThemeSettings & Record<string, unknown>),
    ),
  );
}
