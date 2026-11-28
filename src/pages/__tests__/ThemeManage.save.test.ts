import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublic, saveThemeSettings } from "@/services/api";
import { saveSettingsPatch } from "@/services/themeSettingsWrite";
import { buildManagedThemeSettingsPatch } from "@/pages/ThemeManage";
import { PublicConfigSchema } from "@/types/komari";

vi.mock("@/services/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/api")>()),
  getPublic: vi.fn(),
  saveThemeSettings: vi.fn(),
}));

function mockLatest(themeSettings: Record<string, unknown>, theme = "LuminaPlus") {
  vi.mocked(getPublic).mockResolvedValue(
    PublicConfigSchema.parse({ theme, theme_settings: themeSettings }),
  );
}

// 设置页保存 = saveSettingsPatch(theme, latest => buildManagedThemeSettingsPatch(latest, 基线, 草稿))。
function saveLikeThemeManage(
  baseline: Record<string, unknown>,
  draft: Record<string, unknown>,
) {
  return saveSettingsPatch("LuminaPlus", (latest) =>
    buildManagedThemeSettingsPatch(latest, baseline, draft),
  );
}

describe("设置页保存", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(saveThemeSettings).mockResolvedValue(undefined);
  });

  it("只写本页改过的键,保留期间别处写入的键,并清掉旧字段 homepagePingTask", async () => {
    mockLatest({
      homepagePingTask: 7,
      homepagePingBindings: { "1": ["a"] },
      homeGroupOrder: ["备份", "生产"], // 首页刚拖好的顺序
      metricColors: { cpu: "#ff0000" }, // 配色盘刚保存的
      showRegionBar: false, // 另一个页签刚改的
      showGroupTabs: true,
    });

    const written = await saveLikeThemeManage(
      { showRegionBar: true, showGroupTabs: true },
      { showRegionBar: true, showGroupTabs: false },
    );

    const expected = {
      homepagePingBindings: { "1": ["a"] },
      homeGroupOrder: ["备份", "生产"],
      metricColors: { cpu: "#ff0000" },
      showRegionBar: false,
      showGroupTabs: false,
    };
    expect(saveThemeSettings).toHaveBeenCalledWith("LuminaPlus", expected);
    expect(written).toEqual(expected);
  });

  it("映射字段只是键序不同时不算改动,不会覆盖远端值", async () => {
    mockLatest({ costPremiums: { b: { amount: 2 }, a: { amount: 1 }, c: { amount: 3 } } });

    await saveLikeThemeManage(
      { costPremiums: { a: { amount: 1 }, b: { amount: 2 } }, showGroupTabs: true },
      { costPremiums: { b: { amount: 2 }, a: { amount: 1 } }, showGroupTabs: false },
    );

    expect(saveThemeSettings).toHaveBeenCalledWith("LuminaPlus", {
      costPremiums: { b: { amount: 2 }, a: { amount: 1 }, c: { amount: 3 } },
      showGroupTabs: false,
    });
  });

  it("拉取最新配置失败时报错且不写入,不再退回本地缓存当 base", async () => {
    vi.mocked(getPublic).mockRejectedValue(new Error("offline"));

    await expect(
      saveLikeThemeManage({ showGroupTabs: true }, { showGroupTabs: false }),
    ).rejects.toThrow("offline");
    expect(saveThemeSettings).not.toHaveBeenCalled();
  });

  it("站点主题已切换时报错且不写入", async () => {
    mockLatest({ showGroupTabs: true }, "OtherTheme");

    await expect(
      saveLikeThemeManage({ showGroupTabs: true }, { showGroupTabs: false }),
    ).rejects.toThrow("站点主题已切换");
    expect(saveThemeSettings).not.toHaveBeenCalled();
  });
});
