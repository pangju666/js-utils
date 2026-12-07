/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import { formatMoney, toChineseMoney } from "@/money";

describe("formatMoney", () => {
  it("整数部分加千位分隔符，保留两位小数", () => {
    expect(formatMoney(1234567.89)).toBe("1,234,567.89");
    expect(formatMoney("100200300.05")).toBe("100,200,300.05");
    expect(formatMoney(0)).toBe("0.00");
    expect(formatMoney(1)).toBe("1.00");
  });

  it("按 HALF_UP 舍入到分", () => {
    expect(formatMoney(0.005)).toBe("0.01");
    expect(formatMoney(2.675)).toBe("2.68");
    expect(formatMoney(1.999)).toBe("2.00");
    expect(formatMoney("0.004")).toBe("0.00");
  });

  it("负零保留符号", () => {
    expect(formatMoney(-0.001)).toBe("-0.00");
    expect(formatMoney(-1234.5)).toBe("-1,234.50");
  });

  it("缺失值与无法解析的字符串返回空串", () => {
    expect(formatMoney()).toBe("");
    expect(formatMoney(null as unknown as number)).toBe("");
    expect(formatMoney(undefined as unknown as number)).toBe("");
    expect(formatMoney("")).toBe("");
    expect(formatMoney("   ")).toBe("");
    expect(formatMoney("12a")).toBe("");
    expect(formatMoney("1.2.3")).toBe("");
  });

  it("NaN 与 ±Infinity 抛 RangeError", () => {
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
    expect(() => formatMoney(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => formatMoney(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
  });

  it("字符串带正负号与前后空白", () => {
    expect(formatMoney(" -1234.5 ")).toBe("-1,234.50");
    expect(formatMoney("+12")).toBe("12.00");
  });

  it("小数位不足两位时补齐", () => {
    expect(formatMoney("1.5")).toBe("1.50");
    expect(formatMoney("1.567")).toBe("1.57");
  });

  it("指数形式的数值先展开再格式化", () => {
    expect(formatMoney(1e-7)).toBe("0.00");
    expect(formatMoney(1e21)).toBe("1,000,000,000,000,000,000,000.00");
  });
});

describe("toChineseMoney", () => {
  it("整数与小数部分按中文大写输出", () => {
    expect(toChineseMoney(1234567.89)).toBe(
      "壹佰贰拾叁万肆仟伍佰陆拾柒元捌角玖分",
    );
    expect(toChineseMoney("100200300.05")).toBe("壹亿零贰拾万零叁佰元零伍分");
  });

  it("整元补「整」", () => {
    expect(toChineseMoney(10001)).toBe("壹万零壹元整");
    expect(toChineseMoney(0)).toBe("零元整");
  });

  it("负数带「负」前缀", () => {
    expect(toChineseMoney(-1234.5)).toBe("负壹仟贰佰叁拾肆元伍角");
  });

  it("角为零而分不为零时补「零」", () => {
    expect(toChineseMoney(0.05)).toBe("零元零伍分");
    expect(toChineseMoney(1.05)).toBe("壹元零伍分");
  });

  it("节内零只补一次", () => {
    expect(toChineseMoney(3050)).toBe("叁仟零伍拾元整");
    expect(toChineseMoney(100010000)).toBe("壹亿零壹万元整");
  });

  it("舍入可以进位到整数", () => {
    expect(toChineseMoney("1.999")).toBe("贰元整");
    expect(toChineseMoney("99999999.999")).toBe("壹亿元整");
  });

  it("舍入后为零时统一输出「零元整」", () => {
    expect(toChineseMoney(0)).toBe("零元整");
    expect(toChineseMoney("0.00")).toBe("零元整");
    expect(toChineseMoney(-0.004)).toBe("零元整");
  });

  it("舍入后为一分时保留负号", () => {
    expect(toChineseMoney(-0.005)).toBe("负零元零壹分");
  });

  it("缺失值与无法解析的字符串返回空串", () => {
    expect(toChineseMoney(null as unknown as number)).toBe("");
    expect(toChineseMoney(undefined as unknown as number)).toBe("");
    expect(toChineseMoney("")).toBe("");
    expect(toChineseMoney("abc")).toBe("");
  });

  it("NaN、±Infinity 与超出范围的金额抛 RangeError", () => {
    expect(() => toChineseMoney(Number.NaN)).toThrow(RangeError);
    expect(() => toChineseMoney(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => toChineseMoney("100000000000000000000")).toThrow(RangeError);
    expect(() => toChineseMoney(1e20)).toThrow(RangeError);
    expect(() => toChineseMoney(1e21)).toThrow(RangeError);
  });

  it("最大可表示金额不抛错", () => {
    const text = toChineseMoney("99999999999999999999");
    expect(text.endsWith("元整")).toBe(true);
    expect(text).not.toContain("undefined");
  });
});
