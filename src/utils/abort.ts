interface ManagedTimeoutSignal {
  signal: AbortSignal;
  cleanup: () => void;
}

function createTimeoutSignal(
  sources: readonly (AbortSignal | null | undefined)[],
  ms: number,
): ManagedTimeoutSignal {
  const controller = new AbortController();
  const upstreams = [...new Set(sources.filter((source): source is AbortSignal => Boolean(source)))];
  const delay = Math.max(0, Number.isFinite(ms) ? ms : 0);
  let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
  let cleaned = false;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (timer !== undefined) globalThis.clearTimeout(timer);
    for (const upstream of upstreams) {
      upstream.removeEventListener("abort", onUpstreamAbort);
    }
  };

  function onUpstreamAbort(event: Event) {
    const upstream = event.currentTarget as AbortSignal;
    cleanup();
    if (!controller.signal.aborted) controller.abort(upstream.reason);
  }

  const abortedSource = upstreams.find((upstream) => upstream.aborted);
  if (abortedSource) {
    controller.abort(abortedSource.reason);
  } else {
    timer = globalThis.setTimeout(() => {
      cleanup();
      if (!controller.signal.aborted) controller.abort();
    }, delay);
    for (const upstream of upstreams) {
      upstream.addEventListener("abort", onUpstreamAbort, { once: true });
    }
  }

  return { signal: controller.signal, cleanup };
}

export async function withTimeoutSignal<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  ms: number,
  upstream?: AbortSignal,
): Promise<T> {
  const managed = createTimeoutSignal([upstream], ms);
  try {
    return await operation(managed.signal);
  } finally {
    managed.cleanup();
  }
}

// 这些状态码的定义就是"没有 body",重建 Response 时必须传 null,否则构造会抛错。
const NULL_BODY_STATUS = new Set([204, 205, 304]);
// body 已经解码过,这两个头继续挂在新 Response 上会让下游误判(以为还是压缩/原长)。
const DROPPED_BODY_HEADERS = ["content-encoding", "content-length"];

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  ms: number,
  upstream?: AbortSignal,
): Promise<Response> {
  const requestSignal =
    typeof Request !== "undefined" && input instanceof Request ? input.signal : undefined;
  const effectiveRequestSignal =
    init?.signal !== undefined ? init.signal : requestSignal;
  const { signal, cleanup } = createTimeoutSignal([upstream, effectiveRequestSignal], ms);
  try {
    const response = await fetch(input, { ...init, signal });
    // status 0 只出现在 opaque(no-cors)响应上,Response 构造器不接受这种状态码;
    // 这类响应的 body 本来就读不到,原样交回即可。
    if (response.status < 200) {
      cleanup();
      return response;
    }
    // fetch() 在收到响应头时就 settle,body 仍可能永久挂住(半开连接、发完头就不再发数据的
    // 代理)。若在这里就把超时清掉,调用方的 resp.json() 会永远不 settle,它的 in-flight
    // 标志(例如 wsStore 的 refreshInFlight)再也无法复位 —— 实时数据会静默停更。
    // 因此把整个 body 读取留在同一个超时域里:超时与上游 abort 在读取期间依然能打断它。
    const body = await response.arrayBuffer();
    cleanup();
    const headers = new Headers(response.headers);
    for (const name of DROPPED_BODY_HEADERS) headers.delete(name);
    return new Response(
      NULL_BODY_STATUS.has(response.status) || body.byteLength === 0 ? null : body,
      { status: response.status, statusText: response.statusText, headers },
    );
  } catch (error) {
    cleanup();
    throw error;
  }
}

/** 独立取消/限时等待共享请求；已取消或预算耗尽时不启动底层请求。 */
export function waitForSharedRequest<T>(
  getRequest: () => Promise<T>,
  signal?: AbortSignal,
  timeout?: number,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  }
  if (timeout !== undefined && timeout <= 0) {
    return Promise.reject(new DOMException("Request timed out", "TimeoutError"));
  }
  const request = getRequest();
  if (!signal && timeout === undefined) return request;

  return new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
    const cleanup = () => {
      if (timer !== undefined) globalThis.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    if (timeout !== undefined) {
      timer = globalThis.setTimeout(() => {
        cleanup();
        reject(new DOMException("Request timed out", "TimeoutError"));
      }, timeout);
    }
    // 即使等待方先取消，也始终消费共享请求的最终失败。
    request.then(
      (value) => { cleanup(); resolve(value); },
      (error) => { cleanup(); reject(error); },
    );
    if (signal?.aborted) onAbort();
  });
}
