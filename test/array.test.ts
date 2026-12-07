/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import { findAllIndexes } from "@/array";

describe("findAllIndexes", () => {
  it("返回全部匹配下标，不在首个匹配处停止", () => {
    expect(findAllIndexes(["a", "b", "a"], "a")).toEqual([0, 2]);
    expect(findAllIndexes([1, 2, 1, 1], 1)).toEqual([0, 2, 3]);
  });

  it("无匹配时返回空数组", () => {
    expect(findAllIndexes(["a"], "b")).toEqual([]);
    expect(findAllIndexes([], "a")).toEqual([]);
  });

  it("按 SameValueZero 比较：NaN 与 NaN 相等", () => {
    expect(findAllIndexes([NaN, 1, NaN], NaN)).toEqual([0, 2]);
  });

  it("按 SameValueZero 比较：+0 与 -0 相等", () => {
    expect(findAllIndexes([0, -0, 1], 0)).toEqual([0, 1]);
    expect(findAllIndexes([0, -0, 1], -0)).toEqual([0, 1]);
  });

  it("对象按引用比较，不做深度比较", () => {
    const shared = { id: 1 };
    expect(findAllIndexes([shared, { id: 1 }], shared)).toEqual([0]);
    expect(findAllIndexes([{ id: 1 }], { id: 1 })).toEqual([]);
  });

  it("fromIndex 缩小搜索起点", () => {
    expect(findAllIndexes(["a", "b", "a"], "a", 1)).toEqual([2]);
    expect(findAllIndexes(["a", "b", "a"], "a", 4)).toEqual([]);
  });

  it("负 fromIndex 按 0 处理", () => {
    expect(findAllIndexes(["a", "b", "a"], "a", -5)).toEqual([0, 2]);
  });

  it("小数 fromIndex 向下截断，非数字按 0 处理", () => {
    expect(findAllIndexes(["a", "a"], "a", 1.9)).toEqual([1]);
    expect(findAllIndexes(["a", "a"], "a", Number.NaN)).toEqual([0, 1]);
  });

  it("非数组入参返回空数组而不抛错", () => {
    expect(findAllIndexes(null as unknown as string[], "a")).toEqual([]);
    expect(findAllIndexes(undefined as unknown as string[], "a")).toEqual([]);
    expect(
      findAllIndexes({ length: 1, 0: "a" } as unknown as string[], "a"),
    ).toEqual([]);
    expect(findAllIndexes("abc" as unknown as string[], "a")).toEqual([]);
  });
});
