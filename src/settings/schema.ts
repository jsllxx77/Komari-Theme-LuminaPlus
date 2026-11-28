import {
  DEFAULT_BACKGROUND_ALIGNMENT,
  DEFAULT_BACKGROUND_VIDEO_URL,
  DEFAULT_SURFACE_OPACITY,
  normalizeBackgroundAlignment,
  normalizeBackgroundUrl,
  normalizeBackgroundVideoUrl,
  normalizeSurfaceOpacity,
} from "@/utils/background";
import {
  DEFAULT_COST_RATE_API_URL,
  normalizeCostIgnoredNodes,
  normalizeCostPremiums,
  normalizeCostRateApiUrl,
  type CostPremiumEntry,
} from "@/utils/cost";
import { normalizeHomeGroupOrder, normalizeHomeRegionOrder } from "@/utils/homeNodes";
import { normalizeNodeMerchantLinks, type NodeMerchantLinks } from "@/utils/merchantLinks";
import {
  HOME_SORT_NATURAL_DIRECTION,
  isHomeSortDirection,
  isHomeSortField,
  type HomeSortDirection,
  type HomeSortField,
} from "@/utils/homeSort";
import { normalizeNodeIdentityList } from "@/utils/nodeIdentity";
import {
  normalizeHomepageMultiPingNodeTaskIds,
  normalizeHomepageMultiPingTaskIds,
  normalizeHomepagePingTaskBindings,
  type HomepageMultiPingNodeTaskIds,
  type HomepagePingTaskBindings,
} from "@/utils/pingTasks";
import { normalizeTrafficResetDays } from "@/utils/trafficReset";

/**
 * 主题设置的单一真相源。
 *
 * 一个键只在这里出现一次:默认值、类型、以及"脏数据怎么收敛"全都由 spec 定义,
 * ResolvedThemeSettings / DEFAULT_THEME_SETTINGS / normalizeThemeSettings 都是从它派生的。
 * 新增一项设置只需要在这里加一条(表单控件仍由 ThemeManage 提供,等 schema 化第二步接管)。
 *
 * `coerce` 必须容忍任何输入:设置存在 Komari 后端的一份 JSON blob 里,可能来自上一个版本、
 * 手动改过的数据库、或者别的主题留下的键。所有针对旧值的兼容规则都写在这里,不要散到消费方。
 */

export type Appearance = "system" | "light" | "dark";
export type NodeViewMode = "large" | "compact" | "mini" | "list";
export type BackgroundMediaType = "image" | "video";
export type AmbientEffect =
  | "sakura"
  | "rain"
  | "snow"
  | "leaves"
  | "confetti"
  | "fireworks";

export const AMBIENT_EFFECTS: readonly AmbientEffect[] = [
  "sakura",
  "rain",
  "snow",
  "leaves",
  "confetti",
  "fireworks",
];

/** 一个设置项的规格。`default` 同时决定派生出来的 TS 类型。 */
interface SettingSpec<V> {
  default: V;
  /**
   * 原始存储值 → 可信值。
   * 第二个参数是整份原始设置,只有需要跨键推导的项(排序方向取决于排序字段)才会用到。
   */
  coerce: (value: unknown, raw: Record<string, unknown>) => V;
  /**
   * 谁负责写这个键。省略 = 主题管理页表单。
   * "home-drag" = 首页拖拽排序写入:表单不渲染它,保存时也不覆盖,否则一次保存就把拖拽结果盖掉。
   */
  writeVia?: "home-drag";
}

// ---------------------------------------------------------------------------
// 通用收敛规则
// ---------------------------------------------------------------------------

export function isAppearance(value: unknown): value is Appearance {
  return value === "system" || value === "light" || value === "dark";
}

function normalizeAppearance(value: unknown): Appearance {
  return isAppearance(value) ? value : "system";
}

export function isNodeViewMode(value: unknown): value is NodeViewMode {
  return value === "large" || value === "compact" || value === "mini" || value === "list";
}

function normalizeNodeViewMode(value: unknown, fallback: NodeViewMode): NodeViewMode {
  if (isNodeViewMode(value)) return value;
  // 未知旧字符串统一落到小卡,避免升级后出现无选中项。
  return typeof value === "string" && value.length > 0 ? "compact" : fallback;
}

// 列表档仅桌面可用(见 useViewMode 的 MOBILE_VIEW_MODES)。移动端即便配置里存了 "list"
// (历史值/外部写入)也归一化回默认档,避免管理页无选中项、首页又强制回落 compact 的不一致。
function normalizeMobileNodeViewMode(value: unknown, fallback: NodeViewMode): NodeViewMode {
  const mode = normalizeNodeViewMode(value, fallback);
  return mode === "list" ? fallback : mode;
}

// 默认开的开关只在明确写入 false 时关闭。注意与 `=== true` 的区别:字符串 "false"、0、null
// 在这类键上仍然算"开"(存量配置里这些值出现过,收紧会静的改掉老站点的行为)。
function enabledUnlessFalse(value: unknown) {
  return value !== false;
}

export function isAmbientEffect(value: unknown): value is AmbientEffect {
  return typeof value === "string" && AMBIENT_EFFECTS.includes(value as AmbientEffect);
}

function normalizeAmbientEffect(value: unknown): AmbientEffect {
  return isAmbientEffect(value) ? value : "sakura";
}

function normalizePlainText(value: unknown) {
  return typeof value === "string" ? value : "";
}

function normalizeBackgroundMediaType(value: unknown): BackgroundMediaType {
  return value === "video" ? "video" : "image";
}

const DEFAULT_HEADER_VISIBLE_SECONDS = 10;

export function normalizeHomeHeaderVisibleSeconds(value: unknown) {
  const seconds =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseFloat(value)
        : Number.NaN;
  if (!Number.isFinite(seconds)) return DEFAULT_HEADER_VISIBLE_SECONDS;
  return Math.min(3600, Math.max(1, Math.round(seconds)));
}

// 字段非法回落 default;方向非法时回落该字段的自然方向(文本升、数值降)。
function resolveHomeSortField(value: unknown): HomeSortField {
  return isHomeSortField(value) ? value : "default";
}

function resolveHomeSortDirection(
  value: unknown,
  raw: Record<string, unknown>,
): HomeSortDirection {
  if (isHomeSortDirection(value)) return value;
  return HOME_SORT_NATURAL_DIRECTION[resolveHomeSortField(raw.homeSortField)];
}

// ---------------------------------------------------------------------------
// 规格表
// ---------------------------------------------------------------------------

export const SETTINGS_SPEC = {
  defaultAppearance: { default: "system" as Appearance, coerce: normalizeAppearance },
  desktopNodeViewMode: {
    default: "large" as NodeViewMode,
    coerce: (value: unknown) => normalizeNodeViewMode(value, "large"),
  },
  mobileNodeViewMode: {
    default: "compact" as NodeViewMode,
    coerce: (value: unknown) => normalizeMobileNodeViewMode(value, "compact"),
  },
  // enableAdminButton 是旧版隐藏字段,保留其"全局禁用"语义,由 shouldShowAdminEntry 消费。
  enableAdminButton: { default: true, coerce: enabledUnlessFalse },
  hideAdminEntryWhenLoggedOut: { default: false, coerce: (value: unknown) => value === true },
  showPingChart: { default: true, coerce: enabledUnlessFalse },
  homepagePingBindings: {
    default: {} as HomepagePingTaskBindings,
    coerce: normalizeHomepagePingTaskBindings,
  },
  // 保留开关原值,让管理页能呈现并修复不完整配置;首页消费方仅在任务恰好为三项时启用。
  enableHomepageMultiPing: { default: false, coerce: (value: unknown) => value === true },
  homepageMultiPingTaskIds: {
    default: [] as number[],
    coerce: normalizeHomepageMultiPingTaskIds,
  },
  homepageMultiPingNodeTaskIds: {
    default: {} as HomepageMultiPingNodeTaskIds,
    coerce: normalizeHomepageMultiPingNodeTaskIds,
  },
  // 默认关闭(需手动开启):给访客展示的是模拟数据,必须由站长显式决定。
  fakePingForUnbound: { default: false, coerce: (value: unknown) => value === true },
  enableHomeHeaderAutoHide: { default: false, coerce: (value: unknown) => value === true },
  homeHeaderVisibleSeconds: {
    default: DEFAULT_HEADER_VISIBLE_SECONDS,
    coerce: normalizeHomeHeaderVisibleSeconds,
  },
  showHomeOverview: { default: true, coerce: enabledUnlessFalse },
  showGroupTabs: { default: true, coerce: enabledUnlessFalse },
  showRegionBar: { default: true, coerce: enabledUnlessFalse },
  showCardGroup: { default: true, coerce: enabledUnlessFalse },
  homeGroupOrder: {
    default: [] as string[],
    coerce: normalizeHomeGroupOrder,
    writeVia: "home-drag",
  },
  homeRegionOrder: {
    default: [] as string[],
    coerce: normalizeHomeRegionOrder,
    writeVia: "home-drag",
  },
  enableHomeSort: { default: true, coerce: enabledUnlessFalse },
  homeSortField: { default: "default" as HomeSortField, coerce: resolveHomeSortField },
  homeSortDirection: {
    default: HOME_SORT_NATURAL_DIRECTION.default,
    coerce: resolveHomeSortDirection,
  },
  // 默认公开以保持存量站点升级后的展示行为;站长可显式关闭访客费用展示。
  showCostsToGuests: { default: true, coerce: enabledUnlessFalse },
  showCostSummary: { default: true, coerce: enabledUnlessFalse },
  showCostSummaryFloatingButton: { default: true, coerce: enabledUnlessFalse },
  showOverviewRatings: { default: true, coerce: enabledUnlessFalse },
  showTrafficRating: { default: true, coerce: enabledUnlessFalse },
  showBandwidthRating: { default: true, coerce: enabledUnlessFalse },
  showAssetRating: { default: true, coerce: enabledUnlessFalse },
  trafficRatingLabels: { default: "", coerce: normalizePlainText },
  bandwidthRatingLabels: { default: "", coerce: normalizePlainText },
  assetRatingLabels: { default: "", coerce: normalizePlainText },
  compactShowTrafficTotal: { default: true, coerce: enabledUnlessFalse },
  compactShowBilling: { default: true, coerce: enabledUnlessFalse },
  compactShowUptime: { default: true, coerce: enabledUnlessFalse },
  // 默认关闭(需手动开启):连接数是个小众指标,很多 agent 也不上报,所以只在显式启用时才显示。
  showConnections: { default: false, coerce: (value: unknown) => value === true },
  showTodayTrafficPopover: { default: true, coerce: enabledUnlessFalse },
  // 默认关闭:只有站长显式开启后,卡片标题操作区才展示商家入口。
  showMerchantLinks: { default: false, coerce: (value: unknown) => value === true },
  nodeMerchantLinks: { default: {} as NodeMerchantLinks, coerce: normalizeNodeMerchantLinks },
  trafficResetDays: { default: {} as Record<string, number>, coerce: normalizeTrafficResetDays },
  hiddenNodes: { default: [] as string[], coerce: normalizeNodeIdentityList },
  costIgnoredNodes: { default: [] as string[], coerce: normalizeCostIgnoredNodes },
  costPremiums: {
    default: {} as Record<string, CostPremiumEntry>,
    coerce: normalizeCostPremiums,
  },
  costRateApiUrl: { default: DEFAULT_COST_RATE_API_URL, coerce: normalizeCostRateApiUrl },
  // 默认开:让已配置背景图的存量站点升级后行为不变;关闭 = 保留 URL 但不加载背景图。
  enableBackgroundImage: { default: true, coerce: enabledUnlessFalse },
  // 首页地图背景默认关闭(仅桌面端生效)。
  enableMapBackground: { default: false, coerce: (value: unknown) => value === true },
  backgroundMediaType: {
    default: "image" as BackgroundMediaType,
    coerce: normalizeBackgroundMediaType,
  },
  backgroundImage: { default: "", coerce: normalizeBackgroundUrl },
  backgroundImageMobile: { default: "", coerce: normalizeBackgroundUrl },
  backgroundVideo: {
    default: DEFAULT_BACKGROUND_VIDEO_URL,
    coerce: (value: unknown) => normalizeBackgroundVideoUrl(value) || DEFAULT_BACKGROUND_VIDEO_URL,
  },
  backgroundVideoDark: { default: "", coerce: normalizeBackgroundVideoUrl },
  backgroundAlignment: {
    default: DEFAULT_BACKGROUND_ALIGNMENT,
    coerce: normalizeBackgroundAlignment,
  },
  surfaceOpacity: { default: DEFAULT_SURFACE_OPACITY, coerce: normalizeSurfaceOpacity },
  // 环境动效默认关闭;保存的预设仍会保留,方便站长关闭后再次开启。
  enableAmbientEffect: { default: false, coerce: (value: unknown) => value === true },
  ambientEffect: { default: "sakura" as AmbientEffect, coerce: normalizeAmbientEffect },
} satisfies Record<string, SettingSpec<unknown>>;

/** 解析后的设置(所有键都必填且可信)。 */
export type ResolvedThemeSettings = {
  [K in keyof typeof SETTINGS_SPEC]: (typeof SETTINGS_SPEC)[K]["default"];
};

const SPEC_ENTRIES = SETTINGS_SPEC as Record<string, SettingSpec<unknown>>;

/**
 * 按 spec 逐键收敛。默认值本身也要深拷贝:spec.default 是模块级常量,直接共享数组/对象
 * 会让一次误改污染此后所有"默认设置"。
 */
export const DEFAULT_THEME_SETTINGS: ResolvedThemeSettings = Object.fromEntries(
  Object.entries(SPEC_ENTRIES).map(([key, spec]) => [key, structuredClone(spec.default)]),
) as ResolvedThemeSettings;

export function resolveSettings(raw: unknown): ResolvedThemeSettings {
  const source = (raw ?? {}) as Record<string, unknown>;
  const resolved: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(SPEC_ENTRIES)) {
    resolved[key] = spec.coerce(source[key], source);
  }
  return resolved as ResolvedThemeSettings;
}

// ---------------------------------------------------------------------------
// 设置页表单管理的键
//
// 由首页拖拽写入的两个顺序键必须排除在外:表单一旦带它们保存,就会把首页刚拖好的顺序盖掉。
// 之前的实现靠"手抄一份 48 个键的清单"做到这点,漏抄的键(showPingChart / enableAdminButton)
// 于是变成了既看不见、也存不进去的幽灵设置。
// ---------------------------------------------------------------------------

/** 由首页拖拽排序写入、不由设置页表单维护的键。 */
export const HOME_WRITTEN_SETTINGS = ["homeGroupOrder", "homeRegionOrder"] as const;

export type ManagedSettingKey = Exclude<
  keyof ResolvedThemeSettings,
  (typeof HOME_WRITTEN_SETTINGS)[number]
>;

const HOME_WRITTEN = new Set<string>(HOME_WRITTEN_SETTINGS);

export const MANAGED_SETTING_KEYS = (
  Object.keys(SETTINGS_SPEC) as Array<keyof ResolvedThemeSettings>
).filter((key): key is ManagedSettingKey => !HOME_WRITTEN.has(key));

/** 表单要读写的子集:脏值签名与草稿都基于它。 */
export function pickManagedSettings(
  settings: ResolvedThemeSettings,
): Pick<ResolvedThemeSettings, ManagedSettingKey> {
  // 用 Record 中转:直接写 picked[key] 时 key 是联合类型,TS 要求写入值同时满足所有键的类型。
  const picked: Record<string, unknown> = {};
  for (const key of MANAGED_SETTING_KEYS) picked[key] = settings[key];
  return picked as Pick<ResolvedThemeSettings, ManagedSettingKey>;
}
