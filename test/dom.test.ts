// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import { copyToClipboard, downloadFile } from "@/dom";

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

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "execCommand");
  Reflect.deleteProperty(navigator, "clipboard");
  document.body.innerHTML = "";
});

describe("downloadFile", () => {
  it("非浏览器环境抛出异常", () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);

    expect(() => downloadFile("/api/export/report.xlsx", "报表.xlsx")).toThrow(
      "只能在浏览器环境调用",
    );

    vi.unstubAllGlobals();
  });

  it("地址为空白字符串时直接返回，不创建元素", () => {
    const { anchors } = trackCreateElement();
    const { clicked } = spyClick();

    downloadFile("");
    downloadFile("   ");

    expect(anchors).toHaveLength(0);
    expect(clicked).toHaveLength(0);
  });

  it("点击挂载到文档后的链接，结束后从文档移除", () => {
    const { anchors } = trackCreateElement();
    const { clicked, attached } = spyClick();

    downloadFile("/api/export/report.xlsx", "报表.xlsx");

    expect(clicked).toHaveLength(1);
    expect(attached[0]).toBe(true);
    expect(anchors[0].isConnected).toBe(false);
    expect(document.querySelectorAll("a")).toHaveLength(0);
  });

  it("设置 href、download、target 与隐藏样式", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", "报表.xlsx");

    const anchor = anchors[0];
    expect(anchor.getAttribute("href")).toBe("/api/export/report.xlsx");
    expect(anchor.getAttribute("download")).toBe("报表.xlsx");
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.style.display).toBe("none");
  });

  it("去掉文件名首尾空白", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", "  报表.xlsx  ");

    expect(anchors[0].getAttribute("download")).toBe("报表.xlsx");
  });

  it("未传文件名时 download 为 null", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx");

    expect(anchors[0].getAttribute("download")).toBe(null);
  });

  it("设置 type 属性为传入的 MIME 类型，并去掉首尾空白", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", "报表.xlsx", "  text/csv  ");

    expect(anchors[0].getAttribute("type")).toBe("text/csv");
  });

  it("未传或传入空白 MIME 类型时不设置 type 属性", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("/api/export/report.xlsx", "报表.xlsx");
    expect(anchors[0].getAttribute("type")).toBeNull();

    downloadFile("/api/export/report.xlsx", "报表.xlsx", "   ");
    expect(anchors[1].getAttribute("type")).toBeNull();
  });

  it("接受 blob URL", () => {
    const { anchors } = trackCreateElement();
    spyClick();

    downloadFile("blob:http://localhost:3000/9f8e7d", "导出.csv");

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
