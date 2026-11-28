import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getNodes: vi.fn(),
  getNodesLatestStatus: vi.fn(),
}));

vi.mock("@/services/api", () => api);

const NODE = { uuid: "node-a", name: "Node A", weight: 0 };

let hidden = false;
let visibilityListeners: Array<() => void> = [];

// node 环境没有 DOM:给 store 一个最小可用的 window/document 壳,并把定时器转发到全局,
// 这样 vi.useFakeTimers() 依然能驱动它。
function installDomStubs() {
  vi.stubGlobal("document", {
    get hidden() {
      return hidden;
    },
    addEventListener(type: string, handler: () => void) {
      if (type === "visibilitychange") visibilityListeners.push(handler);
    },
    removeEventListener(type: string, handler: () => void) {
      if (type !== "visibilitychange") return;
      visibilityListeners = visibilityListeners.filter((entry) => entry !== handler);
    },
  });
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setInterval: (handler: () => void, ms: number) => globalThis.setInterval(handler, ms),
    clearInterval: (id: ReturnType<typeof setInterval>) => globalThis.clearInterval(id),
    setTimeout: (handler: () => void, ms: number) => globalThis.setTimeout(handler, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
  });
}

async function startStore() {
  const store = await import("@/services/wsStore");
  const release = store.retainStore();
  // bootstrap 里是 syncNodeInfo → refreshLatestStatus 两段 await,多推一点时间把微任务冲干净。
  await vi.advanceTimersByTimeAsync(10);
  return release;
}

describe("wsStore 的后台轮询闸门", () => {
  beforeEach(() => {
    vi.resetModules();
    api.getNodes.mockReset().mockResolvedValue([NODE]);
    api.getNodesLatestStatus.mockReset().mockResolvedValue({ [NODE.uuid]: { online: true } });
    hidden = false;
    visibilityListeners = [];
    vi.useFakeTimers();
    installDomStubs();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("polls once bootstrap settles, then stops on every tick while hidden", async () => {
    const release = await startStore();
    const afterBootstrap = api.getNodesLatestStatus.mock.calls.length;
    expect(afterBootstrap).toBeGreaterThan(0);

    await vi.advanceTimersByTimeAsync(4_000);
    expect(api.getNodesLatestStatus.mock.calls.length).toBe(afterBootstrap + 2);

    hidden = true;
    await vi.advanceTimersByTimeAsync(20_000);
    // 隐藏 20s = 10 个 tick,一个请求都不该发出(以前是 10 次)。
    expect(api.getNodesLatestStatus.mock.calls.length).toBe(afterBootstrap + 2);
    expect(api.getNodes.mock.calls.length).toBe(1);

    release();
    await vi.advanceTimersByTimeAsync(10);
  });

  it("refreshes immediately when the tab becomes visible again", async () => {
    const release = await startStore();
    const before = api.getNodesLatestStatus.mock.calls.length;

    hidden = true;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(api.getNodesLatestStatus.mock.calls.length).toBe(before);

    hidden = false;
    expect(visibilityListeners).toHaveLength(1);
    visibilityListeners[0]?.();
    await vi.advanceTimersByTimeAsync(0);

    // 不等下一个 2s tick:切回前台就补一次实时状态。
    expect(api.getNodesLatestStatus.mock.calls.length).toBe(before + 1);
    // 隐藏期间没错过 30s 的节点信息同步,就不额外补节点信息(上游 v1.3.8 的 dirty 标记语义)。
    expect(api.getNodes.mock.calls.length).toBe(1);

    release();
    await vi.advanceTimersByTimeAsync(10);
  });

  it("resyncs node info on return only if a sync was skipped while hidden", async () => {
    const release = await startStore();
    const before = api.getNodesLatestStatus.mock.calls.length;

    hidden = true;
    // 越过一个 30s 节点信息周期:这次同步被闸门跳过并记为 dirty。
    await vi.advanceTimersByTimeAsync(35_000);
    expect(api.getNodesLatestStatus.mock.calls.length).toBe(before);
    expect(api.getNodes.mock.calls.length).toBe(1);

    hidden = false;
    visibilityListeners[0]?.();
    await vi.advanceTimersByTimeAsync(0);

    expect(api.getNodesLatestStatus.mock.calls.length).toBe(before + 1);
    expect(api.getNodes.mock.calls.length).toBe(2);

    release();
    await vi.advanceTimersByTimeAsync(10);
  });

  it("still refreshes while the tab stays visible", async () => {
    const release = await startStore();
    const before = api.getNodesLatestStatus.mock.calls.length;

    await vi.advanceTimersByTimeAsync(2_000);

    expect(api.getNodesLatestStatus.mock.calls.length).toBe(before + 1);
    release();
    await vi.advanceTimersByTimeAsync(10);
  });
});
