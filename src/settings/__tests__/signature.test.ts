import { describe, expect, it } from "vitest";
import { managedSettingsSignature } from "@/settings/signature";

describe("managedSettingsSignature", () => {
  it("与映射类键的顺序无关(编辑历史会让键序漂移)", () => {
    const a = {
      surfaceOpacity: 70,
      costPremiums: { "node-a": { amount: 10 }, "node-b": { amount: 20 } },
    };
    const b = {
      surfaceOpacity: 70,
      costPremiums: { "node-b": { amount: 20 }, "node-a": { amount: 10 } },
    };

    expect(managedSettingsSignature(a)).toBe(managedSettingsSignature(b));
  });

  it("忽略首页拖拽写入的两个顺序键", () => {
    // 否则管理员在首页拖一下分组顺序,设置页就会莫名其妙变成"有未保存改动"。
    expect(
      managedSettingsSignature({ homeGroupOrder: ["生产", "备份"], homeRegionOrder: ["US", "JP"] }),
    ).toBe(managedSettingsSignature({ homeGroupOrder: ["备份", "生产"], homeRegionOrder: ["JP"] }));
  });

  it("表单管理的键变化会改变签名", () => {
    expect(managedSettingsSignature({ showPingChart: false })).not.toBe(
      managedSettingsSignature({}),
    );
    expect(managedSettingsSignature({ surfaceOpacity: 40 })).not.toBe(
      managedSettingsSignature({ surfaceOpacity: 70 }),
    );
  });

  it("曾经的幽灵键现在参与签名", () => {
    // showPingChart / enableAdminButton 之前不在 pickManaged 里,改了既不脏也存不进去。
    expect(managedSettingsSignature({ enableAdminButton: false })).not.toBe(
      managedSettingsSignature({}),
    );
  });

  it("等价于手动归一化后的签名(不含拖拽键)", () => {
    const signature = managedSettingsSignature({ surfaceOpacity: 70 });
    expect(signature).not.toContain("homeGroupOrder");
    expect(signature).toContain('"surfaceOpacity":70');
  });
});
