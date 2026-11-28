import { DEFAULT_THEME_SETTINGS } from "@/settings/schema";

/**
 * 定点输入。供 settingsSchema.test.ts 做逐键快照,也供一次性 A/B 校验复用。
 * 这里只依赖公开入口(DEFAULT_THEME_SETTINGS),不碰内部实现细节。
 */

// 每个键一个"合法但非默认"的值:验证非默认值不会被吃掉。
export const FULL_VALID: Record<string, unknown> = {
  defaultAppearance: "dark",
  desktopNodeViewMode: "compact",
  mobileNodeViewMode: "mini",
  enableAdminButton: false,
  hideAdminEntryWhenLoggedOut: true,
  showPingChart: false,
  homepagePingBindings: { "node-a": ["1", "2"] },
  enableHomepageMultiPing: true,
  homepageMultiPingTaskIds: [3, 1, 2],
  homepageMultiPingNodeTaskIds: { "node-a": [4, 5, 6] },
  fakePingForUnbound: true,
  enableHomeHeaderAutoHide: true,
  homeHeaderVisibleSeconds: 42,
  showHomeOverview: false,
  showGroupTabs: false,
  showRegionBar: false,
  showCardGroup: false,
  homeGroupOrder: ["g-b", "g-a"],
  homeRegionOrder: ["JP", "US"],
  enableHomeSort: false,
  homeSortField: "speed",
  homeSortDirection: "asc",
  showCostsToGuests: false,
  showCostSummary: false,
  showCostSummaryFloatingButton: false,
  showOverviewRatings: false,
  showTrafficRating: false,
  showBandwidthRating: false,
  showAssetRating: false,
  trafficRatingLabels: "甲,乙,丙",
  bandwidthRatingLabels: "丁,戊,己",
  assetRatingLabels: "庚,辛,壬",
  compactShowTrafficTotal: false,
  compactShowBilling: false,
  compactShowUptime: false,
  showConnections: true,
  showTodayTrafficPopover: false,
  showMerchantLinks: true,
  nodeMerchantLinks: {
    "node-a": { url: "https://merchant.example/cart", iconUrl: "/merchant.png" },
  },
  trafficResetDays: { "node-a": 15 },
  hiddenNodes: ["hidden-1"],
  costIgnoredNodes: ["ignored-1"],
  costPremiums: { "node-a": { amount: 30, paidCny: 200, acquiredAt: "2025-01-01" } },
  costRateApiUrl: "https://rates.example/api",
  enableBackgroundImage: false,
  enableMapBackground: true,
  backgroundMediaType: "video",
  backgroundImage: "https://cdn.example/day.webp",
  backgroundImageMobile: "/mobile.webp",
  backgroundVideo: "/loop.mp4",
  backgroundVideoDark: "/loop-dark.mp4",
  backgroundAlignment: "top",
  surfaceOpacity: 62,
  enableAmbientEffect: true,
  ambientEffect: "snow",
};

function firstWrongValue(defaultValue: unknown): unknown {
  if (Array.isArray(defaultValue)) return "not-a-list";
  switch (typeof defaultValue) {
    case "boolean":
      return "false";
    case "number":
      return "not-a-number";
    case "string":
      return 12345;
    default:
      return [];
  }
}

function keysOfType(predicate: (value: unknown) => boolean) {
  return Object.entries(DEFAULT_THEME_SETTINGS)
    .filter(([, value]) => predicate(value))
    .map(([key]) => key);
}

const WRONG_TYPES = Object.fromEntries(
  Object.entries(DEFAULT_THEME_SETTINGS).map(([key, value]) => [key, firstWrongValue(value)]),
);

const FALSY_STRINGS = Object.fromEntries([
  ...keysOfType((value) => typeof value === "boolean").map((key) => [key, "false"]),
  ...keysOfType((value) => typeof value === "number").map((key) => [key, 0]),
]);

const NULLS = Object.fromEntries(
  Object.keys(DEFAULT_THEME_SETTINGS).map((key) => [key, null]),
);

const EMPTY_STRINGS = Object.fromEntries(
  keysOfType((value) => typeof value === "string").map((key) => [key, ""]),
);

const LEGACY = {
  // 已删除的旧键(现在只应被忽略)
  homepagePingTask: 7,
  nodeViewMode: "mini",
  traffic_reset_day: 20,
  // 旧版溢价是纯数字
  costPremiums: { "node-a": 12, "node-b": { amount: 30, paidCny: 200 } },
  // 旧版用竖线拼两个视频地址:必须整串判非法并回落默认
  backgroundVideo: "/light.mp4|/dark.mp4",
  homeRegionOrder: [" us ", "JP", "US", "ZZ"],
  hiddenNodes: "node-a, node-b\nnode-a；node-c",
  // 危险协议 / protocol-relative 图标必须被过滤;两项都无效的条目整体丢弃
  nodeMerchantLinks: {
    "node-a": { url: "javascript:alert(1)", iconUrl: "//evil.example/x.png" },
    " node-b ": { url: "https://ok.example", iconUrl: "data:image/png;base64,AAAA" },
  },
};

const UNKNOWN_ENUMS = {
  defaultAppearance: "sepia",
  desktopNodeViewMode: "retired-view",
  mobileNodeViewMode: "list",
  backgroundMediaType: "animation",
  ambientEffect: "fireflies",
  homeSortField: "nope",
  homeSortDirection: "sideways",
};

const OUT_OF_RANGE_LOW = {
  surfaceOpacity: -10,
  homeHeaderVisibleSeconds: 0,
};

const OUT_OF_RANGE_HIGH = {
  surfaceOpacity: 1e9,
  homeHeaderVisibleSeconds: 9999,
};

const NOT_A_NUMBER = {
  surfaceOpacity: Number.NaN,
  homeHeaderVisibleSeconds: Number.NaN,
};

export const SETTINGS_CASES: Array<[string, unknown]> = [
  ["空配置", {}],
  ["undefined", undefined],
  ["null", null],
  ["全部合法非默认值", FULL_VALID],
  ["全部类型错误", WRONG_TYPES],
  ["布尔给 'false'、数值给 0", FALSY_STRINGS],
  ["全部 null", NULLS],
  ["字符串全空", EMPTY_STRINGS],
  ["旧版本遗留字段", LEGACY],
  ["未知枚举值", UNKNOWN_ENUMS],
  ["数值低于下限", OUT_OF_RANGE_LOW],
  ["数值超出上限", OUT_OF_RANGE_HIGH],
  ["数值为 NaN", NOT_A_NUMBER],
];
