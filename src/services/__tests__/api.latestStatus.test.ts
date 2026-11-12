import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcCallMock, MockRpcResponseError } = vi.hoisted(() => ({
  rpcCallMock: vi.fn(),
  MockRpcResponseError: class MockRpcResponseError extends Error {
    constructor(
      message: string,
      public readonly code?: number,
    ) {
      super(message);
    }
  },
}));

vi.mock("@/services/rpc2Client", () => ({
  getRpc2Client: () => ({ call: rpcCallMock }),
  RpcResponseError: MockRpcResponseError,
}));

import {
  getNodesLatestStatus,
  LatestStatusPayloadError,
  normalizeRpcLatestStatus,
} from "@/services/api";

const NODE_A = "0f8c2b1a-1111-4111-8111-111111111111";
const NODE_B = "0f8c2b1a-2222-4222-8222-222222222222";

describe("normalizeRpcLatestStatus", () => {
  it("accepts a direct uuid map", () => {
    const payload = { [NODE_A]: { online: true } };
    expect(normalizeRpcLatestStatus(payload, [NODE_A])).toEqual(payload);
  });

  it("unwraps the legacy records container", () => {
    const payload = { records: { [NODE_A]: { online: true } } };
    expect(normalizeRpcLatestStatus(payload, [NODE_A])).toEqual({ [NODE_A]: { online: true } });
  });

  it.each(["nodes", "data", "items", "status"])(
    "unwraps a %s container instead of treating the wrapper key as a node",
    (key) => {
      const payload = { [key]: { [NODE_A]: { online: true }, [NODE_B]: { online: false } } };
      const records = normalizeRpcLatestStatus(payload, [NODE_A, NODE_B]);
      expect(records).toEqual({ [NODE_A]: { online: true }, [NODE_B]: { online: false } });
      expect(records[key]).toBeUndefined();
    },
  );

  it("throws when none of the requested nodes is present", () => {
    // 结构又变了一层:以前这里会被原样当成 map,每个 uuid 取不到记录 → 全站判成离线。
    expect(() => normalizeRpcLatestStatus({ nodes2: { [NODE_A]: { online: true } } }, [NODE_A]))
      .toThrow(LatestStatusPayloadError);
  });

  it("throws on an empty payload for a non-empty request", () => {
    expect(() => normalizeRpcLatestStatus({}, [NODE_A])).toThrow(
      /matched none of 1 requested nodes/,
    );
  });

  it("throws on a non-object payload", () => {
    expect(() => normalizeRpcLatestStatus([], [NODE_A])).toThrow(LatestStatusPayloadError);
    expect(() => normalizeRpcLatestStatus(null, [NODE_A])).toThrow(LatestStatusPayloadError);
  });

  it("still accepts a partial payload (a node may have just been deleted)", () => {
    const payload = { [NODE_B]: { online: true } };
    expect(normalizeRpcLatestStatus(payload, [NODE_A, NODE_B])).toEqual(payload);
  });

  it("skips the match check when the caller requested nothing specific", () => {
    const payload = { [NODE_A]: { online: true } };
    expect(normalizeRpcLatestStatus(payload)).toEqual(payload);
  });
});

describe("getNodesLatestStatus", () => {
  beforeEach(() => {
    rpcCallMock.mockReset();
  });

  it("passes the requested uuids for the shape check and returns the map", async () => {
    rpcCallMock.mockResolvedValue({ [NODE_A]: { online: true } });

    await expect(getNodesLatestStatus([NODE_A])).resolves.toEqual({
      [NODE_A]: { online: true },
    });
    expect(rpcCallMock).toHaveBeenCalledWith(
      "common:getNodesLatestStatus",
      { uuids: [NODE_A] },
      undefined,
    );
  });

  it("accepts a wrapped payload from a newer backend", async () => {
    rpcCallMock.mockResolvedValue({ nodes: { [NODE_A]: { online: true } } });

    await expect(getNodesLatestStatus([NODE_A])).resolves.toEqual({
      [NODE_A]: { online: true },
    });
  });

  it("rejects so the caller can keep the previous snapshot and raise the sync warning", async () => {
    // 关键回归:不能"成功地"返回一份匹配不上的 payload。wsStore 的 catch 依赖这个抛出
    // 来决定 failureStreak++,从而让浮动控件上的"实时状态同步异常"提示出现。
    rpcCallMock.mockResolvedValue({ unexpected: { [NODE_A]: { online: true } } });

    await expect(getNodesLatestStatus([NODE_A])).rejects.toBeInstanceOf(
      LatestStatusPayloadError,
    );
  });
});
