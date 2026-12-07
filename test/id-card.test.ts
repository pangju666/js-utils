/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import { getSex, isValidIdCard, parseIdCardBirthDate } from "@/id-card";

const WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2] as const;
const CHECK_CODES = "10X98765432";

/** 给 17 位本体补上模 11 校验码，用于构造边界样本。 */
function withCheckDigit(base17: string): string {
  let sum = 0;
  for (let index = 0; index < 17; index += 1) {
    sum += Number(base17[index]) * (WEIGHTS[index] ?? 0);
  }
  return base17 + CHECK_CODES.charAt(sum % 11);
}

describe("isValidIdCard", () => {
  it("通过格式、校验码与出生日期检查的 18 位号码为 true", () => {
    expect(isValidIdCard("11010519491231002X")).toBe(true);
  });

  it("末位 x 与 X 等价", () => {
    expect(isValidIdCard("11010519491231002x")).toBe(true);
  });

  it("校验码不符时为 false", () => {
    expect(isValidIdCard("110105194912310021")).toBe(false);
  });

  it("15 位号码一律为 false", () => {
    expect(isValidIdCard("130503670401001")).toBe(false);
  });

  it("出生日期不存在的号码为 false", () => {
    expect(isValidIdCard("11010520240230002X")).toBe(false);
    expect(isValidIdCard(withCheckDigit("11010520240230002"))).toBe(false);
  });

  it("出生日期早于 1920 年为 false", () => {
    const idCard = withCheckDigit("11010519191231002");
    expect(isValidIdCard(idCard)).toBe(false);
    expect(parseIdCardBirthDate(idCard)?.getFullYear()).toBe(1919);
  });

  it("出生日期晚于今天为 false", () => {
    const idCard = withCheckDigit("11010520991231002");
    expect(isValidIdCard(idCard)).toBe(false);
    expect(parseIdCardBirthDate(idCard)?.getFullYear()).toBe(2099);
  });

  it("长度、字符或空白不合法时为 false", () => {
    expect(isValidIdCard("")).toBe(false);
    expect(isValidIdCard("   ")).toBe(false);
    expect(isValidIdCard("123")).toBe(false);
    expect(isValidIdCard("11010519491231002")).toBe(false);
    expect(isValidIdCard("11010519491231002XX")).toBe(false);
    expect(isValidIdCard("1101051949123100AX")).toBe(false);
  });
});

describe("getSex", () => {
  it("18 位取第 17 位奇偶", () => {
    expect(getSex("11010519491231002X")).toBe("女");
    expect(getSex(withCheckDigit("11010519491231003"))).toBe("男");
  });

  it("15 位取第 15 位奇偶", () => {
    expect(getSex("130503670401001")).toBe("男");
    expect(getSex("130503670401002")).toBe("女");
  });

  it("不校验校验码，只判断形状", () => {
    expect(getSex("110105194912310021")).toBe("女");
  });

  it("位数不对或含非数字字符时返回 null", () => {
    expect(getSex("")).toBeNull();
    expect(getSex("  ")).toBeNull();
    expect(getSex("123")).toBeNull();
    expect(getSex("11010519491231002")).toBeNull();
    expect(getSex("1101051949123100AX")).toBeNull();
  });
});

describe("parseIdCardBirthDate", () => {
  it("解析 18 位号码的出生日期，返回本地零点", () => {
    const date = parseIdCardBirthDate("11010519491231002X");
    expect(date?.getTime()).toBe(new Date(1949, 11, 31).getTime());
    expect(date?.getHours()).toBe(0);
  });

  it("解析 15 位号码并把年份补成 19xx", () => {
    const date = parseIdCardBirthDate("130503670401001");
    expect(date?.getTime()).toBe(new Date(1967, 3, 1).getTime());
  });

  it("日期不存在时返回 null", () => {
    expect(
      parseIdCardBirthDate(withCheckDigit("11010520240230002")),
    ).toBeNull();
    expect(
      parseIdCardBirthDate(withCheckDigit("11010520241301002")),
    ).toBeNull();
  });

  it("位数或字符不合法时返回 null", () => {
    expect(parseIdCardBirthDate("")).toBeNull();
    expect(parseIdCardBirthDate("   ")).toBeNull();
    expect(parseIdCardBirthDate("123")).toBeNull();
    expect(parseIdCardBirthDate("1101051949123100AX")).toBeNull();
  });

  it("只校验日期是否成立，不限制年份区间", () => {
    expect(
      parseIdCardBirthDate(withCheckDigit("11010519191231002"))?.getFullYear(),
    ).toBe(1919);
    expect(
      parseIdCardBirthDate(withCheckDigit("11010520991231002"))?.getFullYear(),
    ).toBe(2099);
  });
});
