/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import {
  sha256,
  sha256Hex,
  sha512,
  sha512Hex,
} from "@/digest";

describe("sha256", () => {
  it("输出 32 字节", () => {
    expect(sha256("abc")).toHaveLength(32);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("十六进制为小写、无前缀、固定 64 字符", () => {
    const hex = sha256Hex("hello 世界");
    expect(hex).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("sha512", () => {
  it("输出 64 字节", () => {
    expect(sha512("abc")).toHaveLength(64);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha512Hex("")).toBe(
      "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce" +
        "47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e",
    );
    expect(sha512Hex("abc")).toHaveLength(128);
  });

  it("字符串按 UTF-8 编码", () => {
    expect(sha512Hex("世")).toBe(sha512Hex(new TextEncoder().encode("世")));
  });
});
