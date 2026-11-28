import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_SETTINGS,
  HOME_WRITTEN_SETTINGS,
  MANAGED_SETTING_KEYS,
  SETTINGS_SPEC,
  pickManagedSettings,
  resolveSettings,
  type ResolvedThemeSettings,
} from "@/settings/schema";
import { SETTINGS_CASES, FULL_VALID } from "@/settings/__tests__/settingsCases";
import { normalizeThemeSettings } from "@/utils/themeSettings";
import type { ThemeSettings } from "@/types/komari";

/**
 * 这份文件锁住两件事,都是"设置项 schema 化"重构期间必须逐字节不变的:
 *
 * 1. `ResolvedThemeSettings` 的形状 —— 它是 Komari 里那份 theme_settings JSON 的消费契约。
 *    下面冻结了 55 个键的类型(上游 v1.3.7 新增 3 个);派生类型只要少一个键、或把字面量联合放宽成 string,编译就失败。
 * 2. 每个键的收敛结果 —— 用定点输入跑 normalizeThemeSettings 并快照逐个键比。
 *    27 条兼容规则(默认开的开关只认 false、未知视图档回落小卡、排序方向回落自然方向……)
 *    任何一条被改坏,这里都会红。
 *
 * 如果某个改动是**有意的**行为变更:先改实现,再 `npx vitest run -u` 更新快照,并在提交信息里
 * 写清哪条规则变了、老配置会怎样。
 */

// 冻结的存储契约(与 schema 化之前的接口逐字一致)。
type PersistedThemeSettings = {
  defaultAppearance: "system" | "light" | "dark";
  desktopNodeViewMode: "large" | "compact" | "mini" | "list";
  mobileNodeViewMode: "large" | "compact" | "mini" | "list";
  enableAdminButton: boolean;
  hideAdminEntryWhenLoggedOut: boolean;
  showPingChart: boolean;
  homepagePingBindings: Record<string, string[]>;
  enableHomepageMultiPing: boolean;
  homepageMultiPingTaskIds: number[];
  homepageMultiPingNodeTaskIds: Record<string, number[]>;
  fakePingForUnbound: boolean;
  enableHomeHeaderAutoHide: boolean;
  homeHeaderVisibleSeconds: number;
  showHomeOverview: boolean;
  showGroupTabs: boolean;
  showRegionBar: boolean;
  showCardGroup: boolean;
  homeGroupOrder: string[];
  homeRegionOrder: string[];
  enableHomeSort: boolean;
  homeSortField: "default" | "name" | "speed" | "traffic" | "price";
  homeSortDirection: "asc" | "desc";
  showCostsToGuests: boolean;
  showCostSummary: boolean;
  showCostSummaryFloatingButton: boolean;
  showOverviewRatings: boolean;
  showTrafficRating: boolean;
  showBandwidthRating: boolean;
  showAssetRating: boolean;
  trafficRatingLabels: string;
  bandwidthRatingLabels: string;
  assetRatingLabels: string;
  compactShowTrafficTotal: boolean;
  compactShowBilling: boolean;
  compactShowUptime: boolean;
  showConnections: boolean;
  showTodayTrafficPopover: boolean;
  // 上游 v1.3.7 新增:商家跳转链接(默认关闭)。
  showMerchantLinks: boolean;
  nodeMerchantLinks: Record<string, { url: string; iconUrl: string }>;
  trafficResetDays: Record<string, number>;
  hiddenNodes: string[];
  costIgnoredNodes: string[];
  costPremiums: Record<string, { amount: number; paidCny?: number; acquiredAt?: string }>;
  costRateApiUrl: string;
  enableBackgroundImage: boolean;
  // 上游 v1.3.7 新增:首页地图背景(默认关闭)。
  enableMapBackground: boolean;
  backgroundMediaType: "image" | "video";
  backgroundImage: string;
  backgroundImageMobile: string;
  backgroundVideo: string;
  backgroundVideoDark: string;
  backgroundAlignment: string;
  surfaceOpacity: number;
  enableAmbientEffect: boolean;
  ambientEffect: "sakura" | "rain" | "snow" | "leaves" | "confetti" | "fireworks";
};

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type ShapeMatchesPersistedContract = Equal<ResolvedThemeSettings, PersistedThemeSettings>;

const normalize = (raw: unknown) =>
  normalizeThemeSettings(raw as ThemeSettings & Record<string, unknown>);

describe("设置规格表", () => {
  it("派生出的 ResolvedThemeSettings 与既有存储契约逐键一致", () => {
    // 类型不相等时这一行编译不过(而不是运行时失败)。
    const shape: ShapeMatchesPersistedContract = true;
    expect(shape).toBe(true);
  });

  it("规格表覆盖的键与默认值对象完全一致", () => {
    expect(Object.keys(SETTINGS_SPEC).sort()).toEqual(
      Object.keys(DEFAULT_THEME_SETTINGS).sort(),
    );
    expect(Object.keys(DEFAULT_THEME_SETTINGS)).toHaveLength(55);
  });

  it("空配置的收敛结果就是默认值", () => {
    expect(normalize({})).toEqual(DEFAULT_THEME_SETTINGS);
  });

  it("默认值互不共享引用,调用方改结果不会污染默认值", () => {
    expect(DEFAULT_THEME_SETTINGS.hiddenNodes).not.toBe(SETTINGS_SPEC.hiddenNodes.default);
    expect(DEFAULT_THEME_SETTINGS.costPremiums).not.toBe(SETTINGS_SPEC.costPremiums.default);

    const resolved = normalize({});
    resolved.hiddenNodes.push("polluted");
    resolved.costPremiums.polluted = { amount: 1 };
    resolved.homepagePingBindings.polluted = ["1"];

    expect(DEFAULT_THEME_SETTINGS.hiddenNodes).toEqual([]);
    expect(DEFAULT_THEME_SETTINGS.costPremiums).toEqual({});
    expect(DEFAULT_THEME_SETTINGS.homepagePingBindings).toEqual({});
    expect(normalize({}).hiddenNodes).toEqual([]);
  });

  it("resolveSettings 与 normalizeThemeSettings 等价", () => {
    expect(resolveSettings(FULL_VALID)).toEqual(normalize(FULL_VALID));
  });

  describe("逐键收敛结果(有意改动时用 -u 更新快照)", () => {
    it.each(SETTINGS_CASES)("%s", (_name, raw) => {
      expect(normalize(raw)).toMatchSnapshot();
    });
  });

  describe("设置页管理的键", () => {
    it("排除由首页拖拽写入的两个顺序键", () => {
      expect(MANAGED_SETTING_KEYS).not.toContain("homeGroupOrder");
      expect(MANAGED_SETTING_KEYS).not.toContain("homeRegionOrder");
      expect(MANAGED_SETTING_KEYS).toHaveLength(Object.keys(SETTINGS_SPEC).length - 2);
    });

    it("把曾经的幽灵键纳入管理范围", () => {
      // 之前它们既不在 pickManaged 里、也没有表单控件:存了 false 的站点既看不到开关,
      // 也改不回来(showPingChart=false 会让实例页 Ping 图永久消失)。
      expect(MANAGED_SETTING_KEYS).toEqual(
        expect.arrayContaining(["showPingChart", "enableAdminButton"]),
      );
    });

    it("writeVia 标注与 HOME_WRITTEN_SETTINGS 保持一致", () => {
      const annotated = Object.entries(SETTINGS_SPEC)
        .filter(([, spec]) => (spec as { writeVia?: string }).writeVia === "home-drag")
        .map(([key]) => key)
        .sort();

      expect(annotated).toEqual([...HOME_WRITTEN_SETTINGS].sort());
    });

    it("pickManagedSettings 覆盖且只覆盖表单键", () => {
      const picked = pickManagedSettings(DEFAULT_THEME_SETTINGS);

      expect(Object.keys(picked).sort()).toEqual([...MANAGED_SETTING_KEYS].sort());
      expect(picked).not.toHaveProperty("homeGroupOrder");
      expect(picked).not.toHaveProperty("homeRegionOrder");
      // 默认值可以直接当表单初值用。
      expect(picked.showPingChart).toBe(true);
      expect(picked.enableAdminButton).toBe(true);
    });
  });
});
