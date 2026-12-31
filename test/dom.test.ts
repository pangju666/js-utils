// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  copyToClipboard,
  downloadBlob,
  downloadFile,
  readBatchLinesFromBlob,
  readBatchLinesFromResponse,
  readBatchLinesFromStream,
  readLinesFromBlob,
  readLinesFromResponse,
  readLinesFromStream,
  readResponseBytes,
} from "@/dom";

/** 记录 `document.createElement` 产出的元素，便于在函数返回后断言。 */
function trackCreateElement(): {
  anchors: HTMLAnchorElement[];
  textareas: HTMLTextAreaElement[];
} {
  const anchors: HTMLAnchorElement[] = [];
  const textareas: HTMLTextAreaElement[] = [];
  const create = document.createElement.bind(document);

  vi.spyOn(document, "createElement").mockImplementation(((
    tagName: string,
    options?: ElementCreationOptions,
  ) => {
    const element = create(tagName, options);
    if (tagName === "a") {
      anchors.push(element as HTMLAnchorElement);
    } else if (tagName === "textarea") {
      textareas.push(element as HTMLTextAreaElement);
    }
    return element;
  }) as typeof document.createElement);

  return { anchors, textareas };
}

/** 拦截 `click()`，同时记录被点击元素是否已挂载到文档。 */
function spyClick(): { clicked: HTMLAnchorElement[]; attached: boolean[] } {
  const clicked: HTMLAnchorElement[] = [];
  const attached: boolean[] = [];

  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this);
    attached.push(this.isConnected);
  });

  return { clicked, attached };
}

/** 替换 `navigator.clipboard`；传 `undefined` 表示该 API 不存在。 */
function stubClipboard(
  clipboard: { writeText: (text: string) => Promise<void> } | undefined,
): void {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: clipboard,
  });
}

/** 替换 `document.execCommand`，jsdom 未实现此方法。 */
function stubExecCommand(returnValue: boolean): ReturnType<typeof vi.fn> {
  const execCommand = vi.fn(() => returnValue);
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: execCommand,
  });
  return execCommand;
}

/** 替换 `URL.createObjectURL` / `revokeObjectURL`，jsdom 未实现这两个方法。 */
function stubObjectUrl(): {
  create: ReturnType<typeof vi.fn>;
  revoke: ReturnType<typeof vi.fn>;
} {
  const create = vi.fn(() => "blob:mock-url");
  const revoke = vi.fn();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: create,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: revoke,
  });
  return { create, revoke };
}

/** 构造最小 Response 替身：逐块产出给定字节，可指定 Content-Length 头。 */
function fakeResponse(chunks: Uint8Array[], contentLength?: string): Response {
  let index = 0;
  return {
    body: {
      getReader: () => ({
        read: async () =>
          index < chunks.length
            ? { done: false, value: chunks[index++] }
            : { done: true, value: undefined },
        releaseLock: () => {},
      }),
    },
    headers: {
      get: (name: string) =>
        name.toLowerCase() === "content-length"
          ? (contentLength ?? null)
          : null,
    },
  } as unknown as Response;
}

/** 构造最小字节流替身：逐块产出给定块，并记录 reader 锁的释放。 */
function fakeStream(chunks: Array<Uint8Array | ArrayBuffer>): {
  stream: ReadableStream<ArrayBuffer | Uint8Array>;
  releaseLock: ReturnType<typeof vi.fn>;
} {
  let index = 0;
  const releaseLock = vi.fn();
  const stream = {
    getReader: () => ({
      read: async () =>
        index < chunks.length
          ? { done: false, value: chunks[index++] }
          : { done: true, value: undefined },
      releaseLock,
    }),
  } as unknown as ReadableStream<ArrayBuffer | Uint8Array>;
  return { stream, releaseLock };
}

/** UTF-8 编码文本为字节块。 */
function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** 按固定字节数切块，模拟网络分块在引号与 \r\n 中间截断的场景。 */
function chunked(bytes: Uint8Array, size: number): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) {
    chunks.push(new Uint8Array(bytes.subarray(i, i + size)));
  }
  return chunks;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "execCommand");
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(URL, "createObjectURL");
  Reflect.deleteProperty(URL, "revokeObjectURL");
  document.body.innerHTML = "";
});

describe("downloadFile", () => {
  it("非浏览器环境抛出异常", () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    expect(() =>
      downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" }),
    ).toThrow("只能在浏览器环境调用");

    vi.unstubAllGlobals();
  });

  it("地址为空白字符串时直接返回，不创建元素", () => {
    const { anchors } = trackCreateElement();
    const { clicked } = spyClick();

    downloadFile("", {});
    downloadFile("   ", {});

    expect(anchors).toHaveLength(0);
    expect(clicked).toHaveLength(0);
  });

  it("点击挂载到文档后的链接，结束后从文档移除", () => {
    const { anchors } = trackCreateElement();
    const { clicked, attached } = spyClick();

    downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" });

    expect(clicked).toHaveLength(1);
    expect(attached[0]).toBe(true);
    expect(anchors[0].isConnected).toBe(false);
    expect(document.querySelectorAll("a")).toHaveLength(0);
  });

  it("设置 href、download、target 与隐藏样式", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" });

    const anchor = anchors[0];
    expect(anchor.getAttribute("href")).toBe("/api/export/report.xlsx");
    expect(anchor.getAttribute("download")).toBe("报表.xlsx");
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.style.display).toBe("none");
  });

  it("去掉文件名首尾空白", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", { filename: "  报表.xlsx  " });

    expect(anchors[0].getAttribute("download")).toBe("报表.xlsx");
  });

  it("未传文件名时 download 为 null", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", {});

    expect(anchors[0].getAttribute("download")).toBe(null);
  });

  it("options 整体省略时正常触发下载，不设置 download 与 type", () => {
    const { anchors } = trackCreateElement();
    const { clicked } = spyClick();

    downloadFile("/api/export/report.xlsx");

    expect(clicked).toHaveLength(1);
    expect(anchors[0].getAttribute("download")).toBe(null);
    expect(anchors[0].getAttribute("type")).toBe(null);
  });

  it("设置 type 属性为传入的 MIME 类型，并去掉首尾空白", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", {
      filename: "报表.xlsx",
      mimeType: "  text/csv  ",
    });

    expect(anchors[0].getAttribute("type")).toBe("text/csv");
  });

  it("未传或传入空白 MIME 类型时不设置 type 属性", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" });
    expect(anchors[0].getAttribute("type")).toBeNull();

    downloadFile("/api/export/report.xlsx", {
      filename: "报表.xlsx",
      mimeType: "   ",
    });
    expect(anchors[1].getAttribute("type")).toBeNull();
  });

  it("接受 blob URL", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("blob:http://localhost:3000/9f8e7d", { filename: "导出.csv" });

    expect(anchors[0].getAttribute("href")).toBe(
      "blob:http://localhost:3000/9f8e7d",
    );
    expect(anchors[0].getAttribute("download")).toBe("导出.csv");
  });
});

describe("copyToClipboard", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(copyToClipboard("hello")).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("入参非字符串时返回 false，不调用剪贴板 API", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard({ writeText });

    expect(await copyToClipboard(null as unknown as string)).toBe(false);
    expect(await copyToClipboard(123 as unknown as string)).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it("剪贴板 API 可用时写入并返回 true", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard({ writeText });
    const { textareas } = trackCreateElement();

    expect(await copyToClipboard("hello")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
    expect(textareas).toHaveLength(0);
  });

  it("用户拒绝授权时不降级，返回 false", async () => {
    const writeText = vi.fn(() =>
      Promise.reject(new DOMException("denied", "NotAllowedError")),
    );
    stubClipboard({ writeText });
    const { textareas } = trackCreateElement();
    const execCommand = stubExecCommand(true);

    expect(await copyToClipboard("hello")).toBe(false);
    expect(textareas).toHaveLength(0);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("剪贴板 API 抛其它错误时降级到 execCommand", async () => {
    const writeText = vi.fn(() => Promise.reject(new Error("boom")));
    stubClipboard({ writeText });
    const execCommand = stubExecCommand(true);

    expect(await copyToClipboard("hello")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("剪贴板 API 不存在时降级到 execCommand", async () => {
    stubClipboard(undefined);
    const execCommand = stubExecCommand(true);

    expect(await copyToClipboard("hello")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("execCommand 返回 false 时返回 false", async () => {
    stubClipboard(undefined);
    stubExecCommand(false);

    expect(await copyToClipboard("hello")).toBe(false);
  });

  it("降级方案清空文本域并移除节点", async () => {
    stubClipboard(undefined);
    stubExecCommand(true);
    const { textareas } = trackCreateElement();
    const selectRange = vi.spyOn(
      HTMLTextAreaElement.prototype,
      "setSelectionRange",
    );

    expect(await copyToClipboard("你好 world")).toBe(true);

    const textArea = textareas[0];
    expect(textArea.value).toBe("你好 world");
    expect(textArea.hasAttribute("readonly")).toBe(true);
    expect(textArea.style.position).toBe("fixed");
    expect(textArea.style.top).toBe("0px");
    expect(textArea.style.left).toBe("0px");
    expect(textArea.style.opacity).toBe("0");
    expect(textArea.style.pointerEvents).toBe("none");
    expect(selectRange).toHaveBeenCalledWith(0, "你好 world".length);
    expect(textArea.isConnected).toBe(false);
    expect(document.querySelectorAll("textarea")).toHaveLength(0);
  });
});

describe("downloadBlob", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(downloadBlob(new Blob(["hi"]))).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("非 Blob 入参直接返回，不创建对象 URL", async () => {
    const { create } = stubObjectUrl();

    await downloadBlob(null as unknown as Blob);
    await downloadBlob("hi" as unknown as Blob);

    expect(create).not.toHaveBeenCalled();
  });

  it("生成对象 URL 触发下载，结束后回收", async () => {
    const { create, revoke } = stubObjectUrl();
    const { anchors } = trackCreateElement();
    const { clicked } = spyClick();
    const blob = new Blob(["hi"], { type: "text/plain" });

    await downloadBlob(blob, { filename: "导出.txt", delayMs: 0 });

    expect(create).toHaveBeenCalledWith(blob);
    expect(clicked).toHaveLength(1);
    expect(anchors[0].getAttribute("href")).toBe("blob:mock-url");
    expect(anchors[0].getAttribute("download")).toBe("导出.txt");
    expect(revoke).toHaveBeenCalledWith("blob:mock-url");
  });

  it("未传文件名时回退 File.name", async () => {
    stubObjectUrl();
    const { anchors } = trackCreateElement();
    spyClick();
    const file = new File(["hi"], "报告.txt", { type: "text/plain" });

    await downloadBlob(file, { delayMs: 0 });

    expect(anchors[0].getAttribute("download")).toBe("报告.txt");
  });

  it("普通 Blob 未传文件名时不设置 download 属性", async () => {
    stubObjectUrl();
    const { anchors } = trackCreateElement();
    spyClick();

    await downloadBlob(new Blob(["hi"]), { delayMs: 0 });

    expect(anchors[0].getAttribute("download")).toBe(null);
  });

  it("未传 MIME 类型时回退 blob.type，显式传入时优先", async () => {
    stubObjectUrl();
    const { anchors } = trackCreateElement();
    spyClick();
    const blob = new Blob(["hi"], { type: "text/plain" });

    await downloadBlob(blob, { filename: "a.txt", delayMs: 0 });
    await downloadBlob(blob, {
      filename: "a.txt",
      mimeType: "text/csv",
      delayMs: 0,
    });

    expect(anchors[0].getAttribute("type")).toBe("text/plain");
    expect(anchors[1].getAttribute("type")).toBe("text/csv");
  });

  it("等待 delayMs 后才回收对象 URL", async () => {
    vi.useFakeTimers();
    const { revoke } = stubObjectUrl();
    spyClick();

    const promise = downloadBlob(new Blob(["hi"]), {
      filename: "a.txt",
      delayMs: 1000,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(revoke).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    await promise;
    expect(revoke).toHaveBeenCalledWith("blob:mock-url");
  });

  it("delayMs 省略或非有限数字时按 1000 毫秒回收", async () => {
    vi.useFakeTimers();
    const { revoke } = stubObjectUrl();
    spyClick();

    const omitted = downloadBlob(new Blob(["hi"]), { filename: "a.txt" });
    const invalid = downloadBlob(new Blob(["hi"]), {
      filename: "b.txt",
      delayMs: NaN,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(revoke).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all([omitted, invalid]);
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it("options 整体省略时回退 File.name 与 blob.type，按 1000 毫秒回收", async () => {
    vi.useFakeTimers();
    const { revoke } = stubObjectUrl();
    const { anchors } = trackCreateElement();
    spyClick();
    const file = new File(["hi"], "报告.txt", { type: "text/plain" });

    const promise = downloadBlob(file);
    await vi.advanceTimersByTimeAsync(0);
    expect(revoke).not.toHaveBeenCalled();
    expect(anchors[0].getAttribute("download")).toBe("报告.txt");
    expect(anchors[0].getAttribute("type")).toBe("text/plain");

    await vi.advanceTimersByTimeAsync(1000);
    await promise;
    expect(revoke).toHaveBeenCalledWith("blob:mock-url");
  });

  it("回收失败仅打印警告，不抛出", async () => {
    const { revoke } = stubObjectUrl();
    revoke.mockImplementation(() => {
      throw new Error("revoke failed");
    });
    spyClick();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(
      downloadBlob(new Blob(["hi"]), { filename: "a.txt", delayMs: 0 }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});

describe("readResponseBytes", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(readResponseBytes(fakeResponse([]))).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("response 为 null/undefined 或 body 缺失时返回 null", async () => {
    expect(await readResponseBytes(null as unknown as Response)).toBeNull();
    expect(
      await readResponseBytes(undefined as unknown as Response),
    ).toBeNull();
    expect(
      await readResponseBytes({
        headers: { get: () => null },
      } as unknown as Response),
    ).toBeNull();
  });

  it("逐块读取并拼接为完整字节序列，按累计值报告进度", async () => {
    const progress: Array<[number, number]> = [];
    const response = fakeResponse(
      [new Uint8Array([1, 2]), new Uint8Array([3])],
      "3",
    );

    const bytes = await readResponseBytes(response, (processed, total) => {
      progress.push([processed, total]);
    });

    expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(progress).toEqual([
      [2, 3],
      [3, 3],
    ]);
  });

  it("显式传入有限 totalSize 时优先于 Content-Length", async () => {
    const progress: Array<[number, number]> = [];
    const response = fakeResponse([new Uint8Array([1])], "999");

    await readResponseBytes(response, (p, t) => progress.push([p, t]), 10);

    expect(progress).toEqual([[1, 10]]);
  });

  it("totalSize 非有限数字时回退 Content-Length", async () => {
    const progress: Array<[number, number]> = [];

    await readResponseBytes(
      fakeResponse([new Uint8Array([1])], "5"),
      (p, t) => progress.push([p, t]),
      NaN,
    );
    await readResponseBytes(
      fakeResponse([new Uint8Array([1])], "5"),
      (p, t) => progress.push([p, t]),
      Infinity,
    );

    expect(progress).toEqual([
      [1, 5],
      [1, 5],
    ]);
  });

  it("无 Content-Length 且未传 totalSize 时不触发进度回调", async () => {
    const onProgress = vi.fn();
    const response = fakeResponse([new Uint8Array([1])]);

    const bytes = await readResponseBytes(response, onProgress);

    expect(bytes).toEqual(new Uint8Array([1]));
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("空 body 流返回空字节序列，不触发进度回调", async () => {
    const onProgress = vi.fn();

    const bytes = await readResponseBytes(fakeResponse([]), onProgress);

    expect(bytes).toEqual(new Uint8Array(0));
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("读取中断时原样抛出 reader 的错误", async () => {
    const boom = new Error("network down");
    const response = {
      body: { getReader: () => ({ read: () => Promise.reject(boom) }) },
      headers: { get: () => null },
    } as unknown as Response;

    await expect(readResponseBytes(response)).rejects.toBe(boom);
  });
});

describe("readLinesFromStream", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    const { stream } = fakeStream([]);
    await expect(readLinesFromStream(stream, vi.fn())).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("stream 为 null/undefined 时直接返回", async () => {
    const callback = vi.fn();

    await readLinesFromStream(
      null as unknown as ReadableStream<Uint8Array>,
      callback,
    );
    await readLinesFromStream(
      undefined as unknown as ReadableStream<Uint8Array>,
      callback,
    );

    expect(callback).not.toHaveBeenCalled();
  });

  it("跨块切分、块内 \\r\\n 归一化，空行与末行残行均回调", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([
      encode("a\r\nb"),
      encode("\n\nc\n"),
      encode("d"),
    ]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(["a", "b", "", "c", "d"]);
  });

  it("以换行符结尾时不产生多余空行", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode("a\nb\n")]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(["a", "b"]);
  });

  it("跨块的多字节字符正确拼接", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([
      new Uint8Array([0xe4, 0xbd]),
      new Uint8Array([0xa0, 0x0a]),
    ]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(["你"]);
  });

  it("ArrayBuffer 块同样可解码", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode("hi\n").buffer as ArrayBuffer]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(["hi"]);
  });

  it("按指定 encoding 解码", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([new Uint8Array([0xd6, 0xd0, 0x0a])]);

    await readLinesFromStream(stream, (line) => lines.push(line), {
      encoding: "gbk",
    });

    expect(lines).toEqual(["中"]);
  });

  it("totalSize 有限时按原始字节数逐块报告进度", async () => {
    const lines: string[] = [];
    const progress: Array<[number, number]> = [];
    const { stream } = fakeStream([encode("a\n"), encode("bc")]);

    await readLinesFromStream(stream, (line) => lines.push(line), {
      totalSize: 4,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(lines).toEqual(["a", "bc"]);
    expect(progress).toEqual([
      [2, 4],
      [4, 4],
    ]);
  });

  it("totalSize 缺失或非有限数字时不触发进度回调", async () => {
    const onProgress = vi.fn();

    await readLinesFromStream(fakeStream([encode("a\n")]).stream, vi.fn(), {
      onProgress,
    });
    await readLinesFromStream(fakeStream([encode("a\n")]).stream, vi.fn(), {
      totalSize: NaN,
      onProgress,
    });

    expect(onProgress).not.toHaveBeenCalled();
  });

  it("callback 抛出异常时原样传播，reader 锁仍释放", async () => {
    const boom = new Error("callback failed");
    const { stream, releaseLock } = fakeStream([encode("a\nb\n")]);

    await expect(
      readLinesFromStream(stream, () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(releaseLock).toHaveBeenCalled();
  });

  it("读取结束后释放 reader 锁", async () => {
    const { stream, releaseLock } = fakeStream([encode("a\n")]);

    await readLinesFromStream(stream, vi.fn());

    expect(releaseLock).toHaveBeenCalled();
  });

  it("默认双引号内的换行不切分，引号字符保留在行内容中", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode('a,"b\nc",d\ne\n')]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(['a,"b\nc",d', "e"]);
  });

  it("引号状态跨块延续", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode('a,"b'), encode('\nc",d\n')]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(['a,"b\nc",d']);
  });

  it("未闭合引号使后续换行不切分，剩余内容在流结束时作为一行回调", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode('a\n"b\nc\n')]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(["a", '"b\nc\n']);
  });

  it("CSV 成对双引号转义不影响引号外切分", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode('"a""b"\nc\n')]);

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toEqual(['"a""b"', "c"]);
  });

  it("respectQuotes 为 false 时按纯 \\n 切分", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream([encode('a,"b\nc",d\n')]);

    await readLinesFromStream(stream, (line) => lines.push(line), {
      respectQuotes: false,
    });

    expect(lines).toEqual(['a,"b', 'c",d']);
  });
});

describe("readLinesFromResponse", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(
      readLinesFromResponse(fakeResponse([]), vi.fn()),
    ).rejects.toThrow("只能在浏览器环境调用");

    vi.unstubAllGlobals();
  });

  it("response 为 null/undefined 或 body 缺失时直接返回", async () => {
    const callback = vi.fn();

    await readLinesFromResponse(null as unknown as Response, callback);
    await readLinesFromResponse(undefined as unknown as Response, callback);
    await readLinesFromResponse(
      { headers: { get: () => null } } as unknown as Response,
      callback,
    );

    expect(callback).not.toHaveBeenCalled();
  });

  it("逐行读取并回退 Content-Length 报告进度", async () => {
    const lines: string[] = [];
    const progress: Array<[number, number]> = [];
    const response = fakeResponse([encode("a\n"), encode("b")], "3");

    await readLinesFromResponse(response, (line) => lines.push(line), {
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(lines).toEqual(["a", "b"]);
    expect(progress).toEqual([
      [2, 3],
      [3, 3],
    ]);
  });

  it("显式 totalSize 优先于 Content-Length", async () => {
    const progress: Array<[number, number]> = [];
    const response = fakeResponse([encode("a\n")], "999");

    await readLinesFromResponse(response, vi.fn(), {
      totalSize: 10,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(progress).toEqual([[2, 10]]);
  });

  it("总量均无效时不触发进度回调", async () => {
    const lines: string[] = [];
    const onProgress = vi.fn();

    await readLinesFromResponse(
      fakeResponse([encode("a\n")]),
      (line) => lines.push(line),
      { onProgress },
    );

    expect(lines).toEqual(["a"]);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("respectQuotes 透传：默认引号内换行不切分，false 时纯 \\n 切分", async () => {
    const quoted: string[] = [];
    const plain: string[] = [];

    await readLinesFromResponse(
      fakeResponse([encode('a,"b\nc",d\n')]),
      (line) => quoted.push(line),
    );
    await readLinesFromResponse(
      fakeResponse([encode('a,"b\nc",d\n')]),
      (line) => plain.push(line),
      { respectQuotes: false },
    );

    expect(quoted).toEqual(['a,"b\nc",d']);
    expect(plain).toEqual(['a,"b', 'c",d']);
  });
});

describe("readLinesFromBlob", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(readLinesFromBlob(new Blob(["a"]), vi.fn())).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("null 或非 Blob 入参直接返回", async () => {
    const callback = vi.fn();

    await readLinesFromBlob(null as unknown as Blob, callback);
    await readLinesFromBlob("hi" as unknown as Blob, callback);

    expect(callback).not.toHaveBeenCalled();
  });

  it("逐行读取，进度总量为 blob.size", async () => {
    const lines: string[] = [];
    const progress: Array<[number, number]> = [];
    const blob = new Blob(["a\nb"]);
    const { stream } = fakeStream([encode("a\n"), encode("b")]);
    Object.defineProperty(blob, "stream", { value: () => stream });

    await readLinesFromBlob(blob, (line) => lines.push(line), {
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(lines).toEqual(["a", "b"]);
    expect(progress).toEqual([
      [2, 3],
      [3, 3],
    ]);
  });

  it("按指定 encoding 解码", async () => {
    const lines: string[] = [];
    const bytes = new Uint8Array([0xd6, 0xd0, 0x0a]);
    const blob = new Blob([bytes]);
    const { stream } = fakeStream([bytes]);
    Object.defineProperty(blob, "stream", { value: () => stream });

    await readLinesFromBlob(blob, (line) => lines.push(line), {
      encoding: "gbk",
    });

    expect(lines).toEqual(["中"]);
  });

  it("默认双引号内的换行不切分，引号状态跨块延续", async () => {
    const lines: string[] = [];
    const blob = new Blob(['a,"b\nc",d\n']);
    const { stream } = fakeStream([encode('a,"b'), encode('\nc",d\n')]);
    Object.defineProperty(blob, "stream", { value: () => stream });

    await readLinesFromBlob(blob, (line) => lines.push(line));

    expect(lines).toEqual(['a,"b\nc",d']);
  });
});

describe("readBatchLinesFromStream", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    const { stream } = fakeStream([]);
    await expect(readBatchLinesFromStream(stream, vi.fn())).rejects.toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("stream 为 null/undefined 时直接返回", async () => {
    const callback = vi.fn();

    await readBatchLinesFromStream(
      null as unknown as ReadableStream<Uint8Array>,
      callback,
    );
    await readBatchLinesFromStream(
      undefined as unknown as ReadableStream<Uint8Array>,
      callback,
    );

    expect(callback).not.toHaveBeenCalled();
  });

  it("达到 batchSize 回调一批，末尾不足一批的剩余行再回调", async () => {
    const batches: string[][] = [];
    const { stream } = fakeStream([encode("a\nb\nc\nd\ne")]);

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      batchSize: 2,
    });

    expect(batches).toEqual([["a", "b"], ["c", "d"], ["e"]]);
  });

  it("batchSize 省略时默认 100", async () => {
    const batches: string[][] = [];
    const text =
      Array.from({ length: 105 }, (_, i) => `l${i}`).join("\n") + "\n";
    const { stream } = fakeStream([encode(text)]);

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines));

    expect(batches.map((lines) => lines.length)).toEqual([100, 5]);
    expect(batches[0][0]).toBe("l0");
    expect(batches[1][4]).toBe("l104");
  });

  it("无任何行时不回调", async () => {
    const callback = vi.fn();

    await readBatchLinesFromStream(fakeStream([]).stream, callback);
    await readBatchLinesFromStream(fakeStream([encode("")]).stream, callback);

    expect(callback).not.toHaveBeenCalled();
  });

  it("空行与末行残行计入批次，跨块 \\r\\n 归一化", async () => {
    const batches: string[][] = [];
    const { stream } = fakeStream([
      encode("a\r"),
      encode("\n\nb\n"),
      encode("c"),
    ]);

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      batchSize: 10,
    });

    expect(batches).toEqual([["a", "", "b", "c"]]);
  });

  it("totalSize 有限时按原始字节数逐块报告进度", async () => {
    const batches: string[][] = [];
    const progress: Array<[number, number]> = [];
    const { stream } = fakeStream([encode("a\n"), encode("bc")]);

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      totalSize: 4,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(batches).toEqual([["a", "bc"]]);
    expect(progress).toEqual([
      [2, 4],
      [4, 4],
    ]);
  });

  it("totalSize 缺失或非有限数字时不触发进度回调", async () => {
    const onProgress = vi.fn();

    await readBatchLinesFromStream(
      fakeStream([encode("a\n")]).stream,
      vi.fn(),
      {
        onProgress,
      },
    );
    await readBatchLinesFromStream(
      fakeStream([encode("a\n")]).stream,
      vi.fn(),
      {
        totalSize: NaN,
        onProgress,
      },
    );

    expect(onProgress).not.toHaveBeenCalled();
  });

  it("按指定 encoding 解码", async () => {
    const batches: string[][] = [];
    const { stream } = fakeStream([new Uint8Array([0xd6, 0xd0, 0x0a])]);

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      encoding: "gbk",
    });

    expect(batches).toEqual([["中"]]);
  });

  it("callback 抛出异常时原样传播，reader 锁仍释放", async () => {
    const boom = new Error("callback failed");
    const { stream, releaseLock } = fakeStream([encode("a\nb\n")]);

    await expect(
      readBatchLinesFromStream(
        stream,
        () => {
          throw boom;
        },
        { batchSize: 1 },
      ),
    ).rejects.toBe(boom);
    expect(releaseLock).toHaveBeenCalled();
  });

  it("读取结束后释放 reader 锁", async () => {
    const { stream, releaseLock } = fakeStream([encode("a\n")]);

    await readBatchLinesFromStream(stream, vi.fn());

    expect(releaseLock).toHaveBeenCalled();
  });

  it("引号内换行不切分，引号行按一行计入批次；false 时纯 \\n 切分", async () => {
    const quoted: string[][] = [];
    const plain: string[][] = [];

    await readBatchLinesFromStream(
      fakeStream([encode('a,"b\nc",d\ne\n')]).stream,
      (lines) => quoted.push(lines),
      { batchSize: 2 },
    );
    await readBatchLinesFromStream(
      fakeStream([encode('a,"b\nc",d\ne\n')]).stream,
      (lines) => plain.push(lines),
      { batchSize: 2, respectQuotes: false },
    );

    expect(quoted).toEqual([['a,"b\nc",d', "e"]]);
    expect(plain).toEqual([['a,"b', 'c",d'], ["e"]]);
  });
});

describe("readBatchLinesFromResponse", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(
      readBatchLinesFromResponse(fakeResponse([]), vi.fn()),
    ).rejects.toThrow("只能在浏览器环境调用");

    vi.unstubAllGlobals();
  });

  it("response 为 null/undefined 或 body 缺失时直接返回", async () => {
    const callback = vi.fn();

    await readBatchLinesFromResponse(null as unknown as Response, callback);
    await readBatchLinesFromResponse(
      undefined as unknown as Response,
      callback,
    );
    await readBatchLinesFromResponse(
      { headers: { get: () => null } } as unknown as Response,
      callback,
    );

    expect(callback).not.toHaveBeenCalled();
  });

  it("按批读取并回退 Content-Length 报告进度", async () => {
    const batches: string[][] = [];
    const progress: Array<[number, number]> = [];
    const response = fakeResponse([encode("a\nb\n"), encode("c")], "5");

    await readBatchLinesFromResponse(response, (lines) => batches.push(lines), {
      batchSize: 2,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(batches).toEqual([["a", "b"], ["c"]]);
    expect(progress).toEqual([
      [4, 5],
      [5, 5],
    ]);
  });

  it("显式 totalSize 优先于 Content-Length", async () => {
    const progress: Array<[number, number]> = [];
    const response = fakeResponse([encode("a\n")], "999");

    await readBatchLinesFromResponse(response, vi.fn(), {
      totalSize: 10,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(progress).toEqual([[2, 10]]);
  });

  it("总量均无效时不触发进度回调", async () => {
    const batches: string[][] = [];
    const onProgress = vi.fn();

    await readBatchLinesFromResponse(
      fakeResponse([encode("a\n")]),
      (lines) => batches.push(lines),
      { onProgress },
    );

    expect(batches).toEqual([["a"]]);
    expect(onProgress).not.toHaveBeenCalled();
  });
});

describe("readBatchLinesFromBlob", () => {
  it("非浏览器环境抛出异常", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    await expect(
      readBatchLinesFromBlob(new Blob(["a"]), vi.fn()),
    ).rejects.toThrow("只能在浏览器环境调用");

    vi.unstubAllGlobals();
  });

  it("null 或非 Blob 入参直接返回", async () => {
    const callback = vi.fn();

    await readBatchLinesFromBlob(null as unknown as Blob, callback);
    await readBatchLinesFromBlob("hi" as unknown as Blob, callback);

    expect(callback).not.toHaveBeenCalled();
  });

  it("按批读取，进度总量为 blob.size", async () => {
    const batches: string[][] = [];
    const progress: Array<[number, number]> = [];
    const blob = new Blob(["a\nb\nc"]);
    const { stream } = fakeStream([encode("a\nb\n"), encode("c")]);
    Object.defineProperty(blob, "stream", { value: () => stream });

    await readBatchLinesFromBlob(blob, (lines) => batches.push(lines), {
      batchSize: 2,
      onProgress: (p, t) => progress.push([p, t]),
    });

    expect(batches).toEqual([["a", "b"], ["c"]]);
    expect(progress).toEqual([
      [4, 5],
      [5, 5],
    ]);
  });

  it("默认双引号内的换行不切分，引号行按一行计入批次", async () => {
    const batches: string[][] = [];
    const blob = new Blob(['a,"b\nc",d\n']);
    const { stream } = fakeStream([encode('a,"b'), encode('\nc",d\n')]);
    Object.defineProperty(blob, "stream", { value: () => stream });

    await readBatchLinesFromBlob(blob, (lines) => batches.push(lines), {
      batchSize: 10,
    });

    expect(batches).toEqual([['a,"b\nc",d']]);
  });
});

describe("真实 CSV 文件回归（引号内换行 + 转义引号 + CRLF + 小分块）", () => {
  const csvBytes = readFileSync(
    resolve("test/fixtures/sample-data-100-rows-quoted.csv"),
  );

  it("64 字节分块逐行读取：101 行，引号内换行与转义引号保留在行内", async () => {
    const lines: string[] = [];
    const { stream } = fakeStream(chunked(csvBytes, 64));

    await readLinesFromStream(stream, (line) => lines.push(line));

    expect(lines).toHaveLength(101);
    expect(lines[0]).toBe(
      '"order_id","date","customer","region","product","category","quantity","unit_price","total","status","notes"',
    );
    for (let i = 1; i <= 100; i++) {
      expect(lines[i].startsWith(`"PB-${100000 + i}"`)).toBe(true);
      expect(lines[i].endsWith(`#${i - 1}"`)).toBe(true);
      expect(lines[i]).toContain("Line one\nline two");
      expect(lines[i]).toContain('""quotes""');
      expect(lines[i]).not.toContain("\r");
    }
  });

  it("64 字节分块按批读取：batchSize 10 时 10 批 10 行 + 1 批 1 行", async () => {
    const batches: string[][] = [];
    const { stream } = fakeStream(chunked(csvBytes, 64));

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      batchSize: 10,
    });

    expect(batches.map((lines) => lines.length)).toEqual([
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 1,
    ]);
    expect(batches[0][0]).toBe(
      '"order_id","date","customer","region","product","category","quantity","unit_price","total","status","notes"',
    );
    expect(batches[10][0].endsWith('#99"')).toBe(true);
  });
});

describe("内联 CSV 样本（表头 + 3 条引号内换行记录）", () => {
  const expected = [
    '"order_id","date","customer","region","product","category","quantity","unit_price","total","status","notes"',
    '"PB-100001","2025-08-27","Prairie Wind Farms","Alberta","Data Migration","Services","9","2400.0","21600.0","Paid","Line one\nline two, with ""quotes"" and a comma #0"',
    '"PB-100002","2025-11-11","Harbourfront Textiles","Quebec","Data Migration","Services","11","2400.0","26400.0","Pending","Line one\nline two, with ""quotes"" and a comma #1"',
    '"PB-100003","2025-02-16","Silverline Freight","Ontario","Label Printer","Hardware","3","185.5","556.5","Refunded","Line one\nline two, with ""quotes"" and a comma #2"',
  ];
  const lfText = expected.join("\n") + "\n";
  const crlfText = expected.join("\r\n") + "\r\n";

  it.each([64, 1])(
    "LF 行尾 %i 字节分块：切出表头 + 3 条完整记录，引号内换行保留",
    async (size) => {
      const lines: string[] = [];
      const { stream } = fakeStream(chunked(encode(lfText), size));

      await readLinesFromStream(stream, (line) => lines.push(line));

      expect(lines).toEqual(expected);
    },
  );

  it.each([64, 1])(
    "CRLF 行尾 %i 字节分块：跨块 \\r\\n 归一化，行内容与 LF 版一致",
    async (size) => {
      const lines: string[] = [];
      const { stream } = fakeStream(chunked(encode(crlfText), size));

      await readLinesFromStream(stream, (line) => lines.push(line));

      expect(lines).toEqual(expected);
    },
  );

  it("1 字节分块按批读取：batchSize 2 时两批各 2 行", async () => {
    const batches: string[][] = [];
    const { stream } = fakeStream(chunked(encode(crlfText), 1));

    await readBatchLinesFromStream(stream, (lines) => batches.push(lines), {
      batchSize: 2,
    });

    expect(batches).toEqual([expected.slice(0, 2), expected.slice(2)]);
  });
});
