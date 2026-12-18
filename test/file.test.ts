import { describe, expect, it } from "vitest";

import {
  formatByteSize,
  getExtension,
  getExtensionSync,
  getMimeType,
  getMimeTypeCharset,
  getMimeTypeCharsetSync,
  isAnyMimeType,
  isAnyMimeTypeSync,
  isMimeType,
  isMimeTypeSync,
  detectFileType,
} from "@/file";

/** 最小 PNG 头，足以让 file-type 按签名识别。 */
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

describe("formatByteSize", () => {
  it("按 1024 进制换算，数值与单位间加空格", () => {
    expect(formatByteSize(1024)).toBe("1 KB");
    expect(formatByteSize(1536)).toBe("1.5 KB");
    expect(formatByteSize(2048)).toBe("2 KB");
    expect(formatByteSize(1048576)).toBe("1 MB");
  });

  it("字节级不带小数", () => {
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(1)).toBe("1 B");
  });

  it("接受 Blob、Uint8Array 与 ArrayBuffer", () => {
    expect(formatByteSize(new Blob([]))).toBe("0 B");
    expect(formatByteSize(new Blob(["hello"]))).toBe("5 B");
    expect(formatByteSize(new Uint8Array(2048))).toBe("2 KB");
    expect(formatByteSize(new ArrayBuffer(512))).toBe("512 B");
  });

  it("舍入后达到 1024 时提升单位", () => {
    expect(formatByteSize(1023.5)).toBe("1 KB");
    expect(formatByteSize(1048575)).toBe("1 MB");
  });

  it("零、负数、NaN 返回 0 B", () => {
    expect(formatByteSize(0)).toBe("0 B");
    expect(formatByteSize(-1)).toBe("0 B");
    expect(formatByteSize(0.5)).toBe("0 B");
    expect(formatByteSize(Number.NaN)).toBe("0 B");
  });

  it("±Infinity 抛 RangeError", () => {
    expect(() => formatByteSize(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => formatByteSize(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
  });

  it("不支持的类型抛 TypeError", () => {
    expect(() => formatByteSize("1024" as unknown as number)).toThrow(
      TypeError,
    );
    expect(() => formatByteSize({} as unknown as number)).toThrow(TypeError);
    expect(() => formatByteSize([1] as unknown as number)).toThrow(TypeError);
  });

  it("null 与 undefined 返回 0 B", () => {
    expect(formatByteSize(null as unknown as number)).toBe("0 B");
    expect(formatByteSize(undefined as unknown as number)).toBe("0 B");
  });

  it("超过 TB 的输入以 TB 累计", () => {
    expect(formatByteSize(5 * 1024 ** 5)).toBe("5120 TB");
  });
});

describe("detectFileType", () => {
  it("按内容签名识别 PNG", async () => {
    await expect(detectFileType(PNG_BYTES)).resolves.toMatchObject({
      ext: "png",
      mime: "image/png",
    });
  });

  it("Blob 与 ArrayBuffer 路径结果一致", async () => {
    const fromBlob = await detectFileType(new Blob([PNG_BYTES]));
    const fromBuffer = await detectFileType(PNG_BYTES.buffer as ArrayBuffer);
    expect(fromBlob?.mime).toBe("image/png");
    expect(fromBuffer?.mime).toBe("image/png");
  });

  it("纯文本无法识别时返回 undefined", async () => {
    await expect(
      detectFileType(new TextEncoder().encode("hello")),
    ).resolves.toBeUndefined();
  });

  it("不支持的类型 reject TypeError", async () => {
    await expect(
      detectFileType("hello" as unknown as Uint8Array),
    ).rejects.toThrow(TypeError);
    await expect(
      detectFileType(null as unknown as Uint8Array),
    ).rejects.toThrow(TypeError);
  });
});

describe("getMimeType / getExtension", () => {
  it("识别 PNG 的 MIME 与扩展名", async () => {
    await expect(getMimeType(PNG_BYTES)).resolves.toBe("image/png");
    await expect(getExtension(PNG_BYTES)).resolves.toBe("png");
  });

  it("无法识别时分别回退到 octet-stream 与 undefined", async () => {
    const text = new TextEncoder().encode("hello");
    await expect(getMimeType(text)).resolves.toBe("application/octet-stream");
    await expect(getExtension(text)).resolves.toBe(undefined);
  });

  it("入参类型不符时 reject TypeError", async () => {
    await expect(getMimeType(123 as unknown as Uint8Array)).rejects.toThrow(
      TypeError,
    );
    await expect(getExtension({} as unknown as Uint8Array)).rejects.toThrow(
      TypeError,
    );
  });
});

describe("getExtensionSync", () => {
  it("普通文件名返回小写后缀", () => {
    expect(getExtensionSync("report.pdf")).toBe("pdf");
    expect(getExtensionSync("IMAGE.PNG")).toBe("png");
  });

  it("多级路径、query / hash 与多点后缀解析", () => {
    expect(getExtensionSync("/a/b/c/document.docx")).toBe("docx");
    expect(getExtensionSync("C:\\dir\\file.xlsx")).toBe("xlsx");
    expect(getExtensionSync("report.pdf?x=1#page=2")).toBe("pdf");
    expect(getExtensionSync("archive.tar.gz")).toBe("gz");
  });

  it("无后缀、隐藏文件、点在末尾与纯空白返回 undefined", () => {
    expect(getExtensionSync("README")).toBeUndefined();
    expect(getExtensionSync(".gitignore")).toBeUndefined();
    expect(getExtensionSync("foo.")).toBeUndefined();
    expect(getExtensionSync(".")).toBeUndefined();
    expect(getExtensionSync("..")).toBeUndefined();
    expect(getExtensionSync("")).toBeUndefined();
    expect(getExtensionSync("   ")).toBeUndefined();
  });
});


describe("getMimeTypeCharset", () => {
  it("载体输入拿不到 charset，返回默认值", async () => {
    await expect(getMimeTypeCharset(PNG_BYTES)).resolves.toBe("utf-8");
  });
});

describe("getMimeTypeCharsetSync", () => {
  it("从 MIME 串中提取 charset", () => {
    expect(getMimeTypeCharsetSync("text/html; charset=gbk")).toBe("gbk");
    expect(getMimeTypeCharsetSync('text/html; charset="UTF-8"')).toBe(
      "UTF-8",
    );
    expect(getMimeTypeCharsetSync("application/json;charset=utf-8")).toBe(
      "utf-8",
    );
  });

  it("未声明 charset 时返回默认值", () => {
    expect(getMimeTypeCharsetSync("text/html")).toBe("utf-8");
    expect(getMimeTypeCharsetSync("text/html", "gbk")).toBe("gbk");
    expect(getMimeTypeCharsetSync("image/png", "binary")).toBe("binary");
  });

  it("空白 MIME 返回默认值", () => {
    expect(getMimeTypeCharsetSync("  ", "gbk")).toBe("gbk");
    expect(getMimeTypeCharsetSync("")).toBe("utf-8");
  });
});

describe("isMimeType", () => {
  it("归一化后比较：截断参数、去空白、转小写", async () => {
    await expect(
      isMimeType("text/html; charset=utf-8", "text/html"),
    ).resolves.toBe(true);
    await expect(isMimeType("Text/HTML", "text/html")).resolves.toBe(true);
    await expect(
      isMimeType("  application/json  ", "APPLICATION/JSON"),
    ).resolves.toBe(true);
  });

  it("支持主类型通配与全通配", async () => {
    await expect(isMimeType("image/png", "image/*")).resolves.toBe(true);
    await expect(isMimeType("image/svg+xml", "image/*")).resolves.toBe(true);
    await expect(isMimeType("text/plain", "image/*")).resolves.toBe(false);
    await expect(isMimeType("text/html", "*/*")).resolves.toBe(true);
  });

  it("空白期望值直接判定为 false", async () => {
    await expect(isMimeType("text/html", "  ")).resolves.toBe(false);
    await expect(isMimeType("text/html", "")).resolves.toBe(false);
    await expect(isMimeType(123 as unknown as string, "  ")).resolves.toBe(
      false,
    );
  });

  it("空白 MIME 值为 false", async () => {
    await expect(isMimeType("", "text/html")).resolves.toBe(false);
    await expect(isMimeType("   ", "*/*")).resolves.toBe(false);
  });

  it("载体输入先嗅探再比较", async () => {
    await expect(isMimeType(PNG_BYTES, "image/*")).resolves.toBe(true);
    await expect(isMimeType(PNG_BYTES, "image/png")).resolves.toBe(true);
    await expect(isMimeType(PNG_BYTES, "video/*")).resolves.toBe(false);
  });

  it("期望值合法但载体类型不支持时 reject TypeError", async () => {
    await expect(
      isMimeType(123 as unknown as string, "text/html"),
    ).rejects.toThrow(TypeError);
  });
});

describe("isAnyMimeType", () => {
  it("命中列表中任一项时为 true（精确与通配混合）", async () => {
    await expect(
      isAnyMimeType("image/png", ["video/mp4", "image/*"]),
    ).resolves.toBe(true);
    await expect(
      isAnyMimeType("video/mp4", ["video/mp4", "audio/*"]),
    ).resolves.toBe(true);
  });

  it("列表全部不匹配时为 false", async () => {
    await expect(
      isAnyMimeType("text/plain", ["image/*", "audio/*"]),
    ).resolves.toBe(false);
  });

  it("空数组返回 false", async () => {
    await expect(isAnyMimeType("image/png", [])).resolves.toBe(false);
  });

  it("列表中的空白项被忽略", async () => {
    await expect(
      isAnyMimeType("image/png", ["  ", "image/*"]),
    ).resolves.toBe(true);
    await expect(isAnyMimeType("text/html", ["", "  "])).resolves.toBe(false);
  });

  it("载体输入先嗅探再匹配", async () => {
    await expect(
      isAnyMimeType(PNG_BYTES, ["image/*", "video/*"]),
    ).resolves.toBe(true);
    await expect(
      isAnyMimeType(PNG_BYTES, ["audio/*", "video/*"]),
    ).resolves.toBe(false);
  });

  it("期望值列表有效但载体类型不支持时 reject TypeError", async () => {
    await expect(
      isAnyMimeType(123 as unknown as string, ["image/*"]),
    ).rejects.toThrow(TypeError);
  });
});

describe("isMimeTypeSync", () => {
  it("归一化后比较：截断参数、去空白、转小写", () => {
    expect(isMimeTypeSync("text/html; charset=utf-8", "text/html")).toBe(true);
    expect(isMimeTypeSync("Text/HTML", "text/html")).toBe(true);
    expect(isMimeTypeSync("  application/json  ", "APPLICATION/JSON")).toBe(
      true,
    );
  });

  it("支持子类型通配与全通配", () => {
    expect(isMimeTypeSync("image/png", "image/*")).toBe(true);
    expect(isMimeTypeSync("image/svg+xml", "image/*")).toBe(true);
    expect(isMimeTypeSync("text/plain", "image/*")).toBe(false);
    expect(isMimeTypeSync("text/html", "*/*")).toBe(true);
  });

  it("空白 MIME 或空白期望值返回 false", () => {
    expect(isMimeTypeSync("", "text/html")).toBe(false);
    expect(isMimeTypeSync("text/html", "  ")).toBe(false);
    expect(isMimeTypeSync("text/html", "")).toBe(false);
  });
});

describe("isAnyMimeTypeSync", () => {
  it("命中列表中任一项时为 true", () => {
    expect(isAnyMimeTypeSync("image/png", ["video/mp4", "image/*"])).toBe(
      true,
    );
    expect(isAnyMimeTypeSync("video/mp4", ["video/mp4", "audio/*"])).toBe(
      true,
    );
  });

  it("列表全部不匹配时为 false", () => {
    expect(isAnyMimeTypeSync("text/plain", ["image/*", "audio/*"])).toBe(
      false,
    );
  });

  it("空数组与空白 MIME 返回 false", () => {
    expect(isAnyMimeTypeSync("image/png", [])).toBe(false);
    expect(isAnyMimeTypeSync("  ", ["image/*"])).toBe(false);
  });

  it("列表中的空白项被忽略", () => {
    expect(isAnyMimeTypeSync("image/png", ["  ", "image/*"])).toBe(true);
    expect(isAnyMimeTypeSync("text/html", ["", "  "])).toBe(false);
  });
});