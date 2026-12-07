/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import { booleanToInteger, booleanToString, parseBoolean } from "@/boolean";

describe("booleanToInteger", () => {
  it("默认映射为 1 与 0", () => {
    expect(booleanToInteger(true)).toBe(1);
    expect(booleanToInteger(false)).toBe(0);
  });

  it("支持自定义映射，省略单个参数时取默认值", () => {
    expect(booleanToInteger(true, 10, 20)).toBe(10);
    expect(booleanToInteger(false, 10, 20)).toBe(20);
    expect(booleanToInteger(true, 10)).toBe(10);
    expect(booleanToInteger(false, 10)).toBe(0);
  });

  it("负数与 0 是合法映射值", () => {
    expect(booleanToInteger(true, -1, -2)).toBe(-1);
    expect(booleanToInteger(false, 0, 0)).toBe(0);
  });

  it("映射值非整数时返回 null", () => {
    expect(booleanToInteger(true, 1.5)).toBeNull();
    expect(booleanToInteger(true, Number.NaN)).toBeNull();
    expect(booleanToInteger(false, 1, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("非布尔的 value 与非数字的映射值返回 null", () => {
    expect(booleanToInteger(1 as unknown as boolean)).toBeNull();
    expect(booleanToInteger("true" as unknown as boolean)).toBeNull();
    expect(booleanToInteger(true, "1" as unknown as number)).toBeNull();
    expect(booleanToInteger(true, null as unknown as number)).toBeNull();
  });
});

describe("booleanToString", () => {
  it('默认映射为 "true" 与 "false"', () => {
    expect(booleanToString(true)).toBe("true");
    expect(booleanToString(false)).toBe("false");
  });

  it("支持自定义映射，省略单个参数时取默认值", () => {
    expect(booleanToString(true, "是", "否")).toBe("是");
    expect(booleanToString(false, "是", "否")).toBe("否");
    expect(booleanToString(true, "Y")).toBe("Y");
    expect(booleanToString(false, "Y")).toBe("false");
  });

  it("映射值原样输出，不 trim、不改大小写", () => {
    expect(booleanToString(true, " YES ")).toBe(" YES ");
    expect(booleanToString(false, "N", "n")).toBe("n");
  });

  it("空字符串是合法映射值", () => {
    expect(booleanToString(true, "", "x")).toBe("");
    expect(booleanToString(false, "x", "")).toBe("");
  });

  it("非布尔的 value 与非字符串的映射值返回 null", () => {
    expect(booleanToString("true" as unknown as boolean)).toBeNull();
    expect(booleanToString(true, 1 as unknown as string)).toBeNull();
    expect(booleanToString(false, "x", null as unknown as string)).toBeNull();
  });
});

describe("parseBoolean", () => {
  it("内置词表：真值词忽略大小写", () => {
    for (const value of ["yes", "Y", "on", "TRUE", "t", "1"]) {
      expect(parseBoolean(value)).toBe(true);
    }
  });

  it("内置词表：假值词忽略大小写", () => {
    for (const value of ["no", "N", "off", "False", "f", "0"]) {
      expect(parseBoolean(value)).toBe(false);
    }
  });

  it("内置词表：其它字符串返回 null", () => {
    expect(parseBoolean("")).toBeNull();
    expect(parseBoolean("abc")).toBeNull();
    expect(parseBoolean("2")).toBeNull();
    expect(parseBoolean("yes!")).toBeNull();
  });

  it("字符串不做 trim", () => {
    expect(parseBoolean(" true ")).toBeNull();
    expect(parseBoolean("0 ")).toBeNull();
  });

  it("数字按整数区间判定", () => {
    expect(parseBoolean(1)).toBe(true);
    expect(parseBoolean(5)).toBe(true);
    expect(parseBoolean(0)).toBe(false);
    expect(parseBoolean(-1)).toBe(false);
    expect(parseBoolean(1.5)).toBeNull();
    expect(parseBoolean(Number.NaN)).toBeNull();
  });

  it("提供成对映射时按等值比较（数字）", () => {
    expect(parseBoolean(1, 1, 0)).toBe(true);
    expect(parseBoolean(0, 1, 0)).toBe(false);
    expect(parseBoolean(2, 1, 0)).toBeNull();
    expect(parseBoolean(5, 1, 0)).toBeNull();
  });

  it("提供成对映射时按等值比较（字符串，忽略大小写）", () => {
    expect(parseBoolean("y", "y", "n")).toBe(true);
    expect(parseBoolean("Y", "y", "n")).toBe(true);
    expect(parseBoolean("N", "y", "n")).toBe(false);
    expect(parseBoolean("maybe", "y", "n")).toBeNull();
  });

  it("只提供一侧映射时返回 null", () => {
    expect(parseBoolean(1, 1)).toBeNull();
    expect(parseBoolean(0, undefined, 0)).toBeNull();
    expect(parseBoolean("y", "y")).toBeNull();
  });

  it("传入布尔值时原样返回并忽略映射", () => {
    expect(parseBoolean(true as unknown as string)).toBe(true);
    expect(parseBoolean(false as unknown as string, "y", "n")).toBe(false);
  });
});
