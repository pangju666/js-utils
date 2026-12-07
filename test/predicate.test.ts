/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import {
  isNotBlankString,
  isNotEmptyArray,
  isNotEmptyString,
} from "@/predicate";

describe("isNotEmptyArray", () => {
  it("非空数组为 true", () => {
    expect(isNotEmptyArray([1])).toBe(true);
    expect(isNotEmptyArray([0])).toBe(true);
    expect(isNotEmptyArray([null])).toBe(true);
  });

  it("空数组、null、undefined 为 false", () => {
    expect(isNotEmptyArray([])).toBe(false);
    expect(isNotEmptyArray(null as unknown as string[])).toBe(false);
    expect(isNotEmptyArray(undefined)).toBe(false);
  });

  it("非数组值为 false：类数组、字符串、arguments", () => {
    expect(isNotEmptyArray({ length: 1, 0: 1 } as unknown as number[])).toBe(
      false,
    );
    expect(isNotEmptyArray("ab" as unknown as string[])).toBe(false);
    function probe(..._args: number[]) {
      return isNotEmptyArray(arguments as unknown as number[]);
    }
    expect(probe(1, 2)).toBe(false);
  });

  it("可作为类型守卫收窄为非空元组", () => {
    const values: number[] | undefined = [1, 2];
    if (isNotEmptyArray(values)) {
      const [first, ...rest] = values;
      expect(first).toBe(1);
      expect(rest).toEqual([2]);
    }
  });
});

describe("isNotEmptyString", () => {
  it("非空字符串为 true，纯空白同样为 true（不 trim）", () => {
    expect(isNotEmptyString("a")).toBe(true);
    expect(isNotEmptyString("   ")).toBe(true);
    expect(isNotEmptyString("\t")).toBe(true);
  });

  it("空串、null、undefined 与非字符串为 false", () => {
    expect(isNotEmptyString("")).toBe(false);
    expect(isNotEmptyString(undefined)).toBe(false);
    expect(isNotEmptyString(null as unknown as string)).toBe(false);
    expect(isNotEmptyString(0 as unknown as string)).toBe(false);
    expect(isNotEmptyString(["a"] as unknown as string)).toBe(false);
  });
});

describe("isNotBlankString", () => {
  it("trim 后仍有内容为 true", () => {
    expect(isNotBlankString("a")).toBe(true);
    expect(isNotBlankString(" a ")).toBe(true);
  });

  it("纯空白、空串、null、undefined 为 false", () => {
    expect(isNotBlankString("   ")).toBe(false);
    expect(isNotBlankString("\t\n")).toBe(false);
    expect(isNotBlankString("")).toBe(false);
    expect(isNotBlankString(undefined)).toBe(false);
    expect(isNotBlankString(null as unknown as string)).toBe(false);
  });

  it("不修改原字符串", () => {
    const value = " a ";
    isNotBlankString(value);
    expect(value).toBe(" a ");
  });
});
