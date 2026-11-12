import type { ResolvedThemeSettings } from "@/settings/schema";
import { resolveSettings } from "@/settings/schema";
import type { ThemeSettings } from "@/types/komari";

// 设置的单一真相源在 @/settings/schema:类型、默认值、逐键收敛规则都由那张规格表派生。
// 本文件保留原来的公开入口(7 个消费方按老路径 import),只放两类东西:
//   1. 规格表的 re-export;
//   2. 依赖"解析后设置"的策略判断(是否展示管理入口、访客能否看费用)。
export {
  AMBIENT_EFFECTS,
  DEFAULT_THEME_SETTINGS,
  isAmbientEffect,
  isAppearance,
  isNodeViewMode,
  normalizeHomeHeaderVisibleSeconds,
} from "@/settings/schema";
export type {
  AmbientEffect,
  Appearance,
  BackgroundMediaType,
  NodeViewMode,
  ResolvedThemeSettings,
} from "@/settings/schema";

export function shouldShowAdminEntry(
  settings: Pick<
    ResolvedThemeSettings,
    "enableAdminButton" | "hideAdminEntryWhenLoggedOut"
  >,
  loggedIn: boolean,
) {
  // enableAdminButton 是旧版隐藏字段，继续保留其全局禁用语义；新设置只对未登录访客生效。
  return (
    settings.enableAdminButton &&
    (loggedIn || !settings.hideAdminEntryWhenLoggedOut)
  );
}

export function canViewCosts(
  settings: Pick<ResolvedThemeSettings, "showCostsToGuests">,
  loggedIn: boolean,
) {
  return loggedIn || settings.showCostsToGuests;
}

export function normalizeThemeSettings(
  settings: (ThemeSettings & Record<string, unknown>) | null | undefined,
): ResolvedThemeSettings {
  return resolveSettings(settings);
}
