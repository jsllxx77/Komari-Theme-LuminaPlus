import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublic, saveThemeSettings } from "@/services/api";
import { saveSettingsPatch } from "@/services/themeSettingsWrite";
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

describe("saveSettingsPatch", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(saveThemeSettings).mockResolvedValue(undefined);
  });

  it("只合并本方的键,其余键取自最新一次读取", async () => {
    mockLatest({ showPingChart: false, surfaceOpacity: 70, futureSetting: { nested: true } });

    await saveSettingsPatch("LuminaPlus", { surfaceOpacity: 40 });

    expect(saveThemeSettings).toHaveBeenCalledWith("LuminaPlus", {
      showPingChart: false,
      surfaceOpacity: 40,
      futureSetting: { nested: true },
    });
  });

  it("值为 undefined 表示把这个键从存储里删掉", async () => {
    mockLatest({ legacyHomepagePingTask: 7, surfaceOpacity: 70 });

    await saveSettingsPatch("LuminaPlus", {
      legacyHomepagePingTask: undefined,
      surfaceOpacity: 55,
    });

    expect(saveThemeSettings).toHaveBeenCalledWith("LuminaPlus", { surfaceOpacity: 55 });
  });

  it("函数形式能拿到服务端最新值再决定写什么", async () => {
    mockLatest({ homeRegionOrder: ["JP"] });

    const written = await saveSettingsPatch("LuminaPlus", (base) => ({
      homeRegionOrder: [...(base.homeRegionOrder as string[]), "US"],
    }));

    expect(saveThemeSettings).toHaveBeenCalledWith("LuminaPlus", { homeRegionOrder: ["JP", "US"] });
    expect(written.homeRegionOrder).toEqual(["JP", "US"]);
  });

  it("站点主题已切换时拒绝写入,避免污染另一个主题的配置", async () => {
    mockLatest({ surfaceOpacity: 70 }, "OtherTheme");

    await expect(saveSettingsPatch("LuminaPlus", { surfaceOpacity: 40 })).rejects.toThrow(
      "站点主题已切换",
    );
    expect(saveThemeSettings).not.toHaveBeenCalled();
  });

  it("读取失败时不写入", async () => {
    vi.mocked(getPublic).mockRejectedValue(new Error("offline"));

    await expect(saveSettingsPatch("LuminaPlus", { surfaceOpacity: 40 })).rejects.toThrow("offline");
    expect(saveThemeSettings).not.toHaveBeenCalled();
  });

  it("后端拒绝时把错误原样抛给调用方(用于回滚乐观更新)", async () => {
    mockLatest({ surfaceOpacity: 70 });
    const error = new Error("Forbidden");
    vi.mocked(saveThemeSettings).mockRejectedValue(error);

    await expect(saveSettingsPatch("LuminaPlus", { surfaceOpacity: 40 })).rejects.toBe(error);
  });
});
