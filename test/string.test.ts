/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import { getNotBlankStrings, getUniqueNotBlankStrings } from "@/string";

describe("getNotBlankStrings", () => {
  it("剔除空串与纯空白串，保留其余元素顺序", () => {
    expect(getNotBlankStrings(["a", "", "  ", "b", "\t\n", " c "])).toEqual([
      "a",
      "b",
      " c ",
    ]);
  });

  it("不修改入参数组", () => {
    const input = ["a", "", "b"];
    getNotBlankStrings(input);
    expect(input).toEqual(["a", "", "b"]);
  });

  it("全为空白时返回空数组", () => {
    expect(getNotBlankStrings(["", "   ", "\n"])).toEqual([]);
  });

  it("非数组入参返回空数组", () => {
    expect(getNotBlankStrings(null as unknown as string[])).toEqual([]);
    expect(getNotBlankStrings(undefined as unknown as string[])).toEqual([]);
    expect(getNotBlankStrings("a" as unknown as string[])).toEqual([]);
  });
});

describe("getUniqueNotBlankStrings", () => {
  it("先过滤后去重，保留首次出现顺序", () => {
    expect(getUniqueNotBlankStrings(["a", "", "b", "a", " ", "b"])).toEqual([
      "a",
      "b",
    ]);
  });

  it("去重按严格相等，大小写与空白差异不会被合并", () => {
    expect(getUniqueNotBlankStrings(["a", "A", "a ", "a"])).toEqual([
      "a",
      "A",
      "a ",
    ]);
  });

  it("不修改入参数组", () => {
    const input = ["a", "a"];
    expect(getUniqueNotBlankStrings(input)).toEqual(["a"]);
    expect(input).toEqual(["a", "a"]);
  });

  it("非数组入参返回空数组", () => {
    expect(getUniqueNotBlankStrings(null as unknown as string[])).toEqual([]);
  });
});
