/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import {
  decodeBase64,
  decodeBase64BigInt,
  decodeBase64Standard,
  decodeBase64UrlSafe,
  decodeHex,
  encodeBase64,
  encodeBase64BigInt,
  encodeBase64UrlSafe,
  encodeHexString,
  isBase64,
  isBase64Standard,
  isBase64UrlSafe,
} from "@/encoding";

const HELLO = [104, 101, 108, 108, 111];

describe("encodeBase64", () => {
  it("使用标准字母表并带补齐", () => {
    expect(encodeBase64(new Uint8Array(HELLO))).toBe("aGVsbG8=");
    expect(encodeBase64(new Uint8Array([104, 105]))).toBe("aGk=");
  });

  it("空输入返回空串", () => {
    expect(encodeBase64(new Uint8Array())).toBe("");
  });
});

describe("encodeBase64UrlSafe", () => {
  it("替换 +/ 为 -_ 并默认省略补齐", () => {
    expect(encodeBase64UrlSafe(new Uint8Array([104, 105]))).toBe("aGk");
    expect(encodeBase64UrlSafe(new Uint8Array([251, 255]))).toBe("-_8");
  });

  it("padding 为 true 时保留补齐", () => {
    expect(
      encodeBase64UrlSafe(new Uint8Array([104, 105]), { padding: true }),
    ).toBe("aGk=");
  });

  it("空输入返回空串", () => {
    expect(encodeBase64UrlSafe(new Uint8Array())).toBe("");
  });
});

describe("decodeBase64", () => {
  it("解码标准与 URL-safe 两种字母表", () => {
    expect(decodeBase64("aGVsbG8=")).toEqual(new Uint8Array(HELLO));
    expect(decodeBase64("-_8")).toEqual(new Uint8Array([251, 255]));
  });

  it("宽容处理：跳过无关字符、容忍缺补齐、丢弃 = 之后的内容", () => {
    expect(decodeBase64("aGVs!bG8=")).toEqual(new Uint8Array(HELLO));
    expect(decodeBase64("aGVsbG8")).toEqual(new Uint8Array(HELLO));
    expect(decodeBase64("aGVsbG8=extra")).toEqual(new Uint8Array(HELLO));
    expect(decodeBase64("aGk")).toEqual(new Uint8Array([104, 105]));
  });

  it("没有任何有效字符时返回空字节序列", () => {
    expect(decodeBase64("!!!!")).toEqual(new Uint8Array());
    expect(decodeBase64("")).toEqual(new Uint8Array());
  });

  it("与 encodeBase64 往返一致", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 255]);
    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
    expect(decodeBase64UrlSafe(encodeBase64UrlSafe(bytes))).toEqual(bytes);
  });
});

describe("decodeBase64Standard / decodeBase64UrlSafe", () => {
  it("标准字母表跳过 - 与 _", () => {
    expect(decodeBase64Standard("a+b/")).toEqual(
      new Uint8Array([107, 230, 255]),
    );
    expect(decodeBase64Standard("a-b_")).toEqual(new Uint8Array([105]));
  });

  it("URL-safe 字母表跳过 + 与 /", () => {
    expect(decodeBase64UrlSafe("_-8")).toEqual(new Uint8Array([255, 239]));
    expect(decodeBase64UrlSafe("a+b/")).toEqual(new Uint8Array([105]));
  });
});

describe("encodeBase64BigInt / decodeBase64BigInt", () => {
  it("按字节对齐编码", () => {
    expect(encodeBase64BigInt(255n)).toBe("/w==");
    expect(encodeBase64BigInt(256n)).toBe("AQA=");
    expect(encodeBase64BigInt(1n)).toBe("AQ==");
    expect(encodeBase64BigInt(0n)).toBe("");
  });

  it("按无符号大端解码", () => {
    expect(decodeBase64BigInt("/w==")).toBe(255n);
    expect(decodeBase64BigInt("AQA=")).toBe(256n);
    expect(decodeBase64BigInt("")).toBe(0n);
    expect(decodeBase64BigInt("!!!!")).toBe(0n);
  });

  it("负数按补码位长度截取低位字节", () => {
    expect(encodeBase64BigInt(-1n)).toBe("");
    expect(encodeBase64BigInt(-255n)).toBe("AQ==");
  });

  it("非负整数往返一致", () => {
    for (const value of [
      0n,
      1n,
      255n,
      256n,
      65535n,
      2n ** 64n - 1n,
      2n ** 130n + 7n,
    ]) {
      expect(decodeBase64BigInt(encodeBase64BigInt(value))).toBe(value);
    }
  });
});

describe("isBase64 系列", () => {
  it("只做字符集检查", () => {
    expect(isBase64("aGVsbG8=")).toBe(true);
    expect(isBase64("a+b-")).toBe(true);
    expect(isBase64("aGVs bG8=")).toBe(true);
    expect(isBase64("")).toBe(true);
    expect(isBase64("a")).toBe(true);
    expect(isBase64("====")).toBe(true);
    expect(isBase64("!!!!")).toBe(false);
  });

  it("标准与 URL-safe 各自排除对方字母表", () => {
    expect(isBase64Standard("a+b/")).toBe(true);
    expect(isBase64Standard("a+b-")).toBe(false);
    expect(isBase64UrlSafe("_-8")).toBe(true);
    expect(isBase64UrlSafe("a+b/")).toBe(false);
  });
});

describe("encodeHexString", () => {
  it("默认小写、每字节两位", () => {
    expect(encodeHexString(new Uint8Array([222, 173, 190, 239]))).toBe(
      "deadbeef",
    );
    expect(encodeHexString(new Uint8Array([10]))).toBe("0a");
    expect(encodeHexString(new Uint8Array())).toBe("");
  });

  it("lowerCase 为 false 时输出大写", () => {
    expect(
      encodeHexString(new Uint8Array([222, 173, 190, 239]), {
        lowerCase: false,
      }),
    ).toBe("DEADBEEF");
  });
});

describe("decodeHex", () => {
  it("大小写等价，逐字节还原", () => {
    expect(decodeHex("deadbeef")).toEqual(new Uint8Array([222, 173, 190, 239]));
    expect(decodeHex("DEADBEEF")).toEqual(new Uint8Array([222, 173, 190, 239]));
    expect(decodeHex("")).toEqual(new Uint8Array());
  });

  it("长度为奇数抛 SyntaxError", () => {
    expect(() => decodeHex("abc")).toThrow(SyntaxError);
  });

  it("含非十六进制字符抛 SyntaxError", () => {
    expect(() => decodeHex("de ad")).toThrow(SyntaxError);
    expect(() => decodeHex("0x12")).toThrow(SyntaxError);
  });

  it("与 encodeHexString 往返一致", () => {
    const bytes = new Uint8Array([0, 15, 16, 127, 128, 255]);
    expect(decodeHex(encodeHexString(bytes))).toEqual(bytes);
  });
});
