import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  md5,
  md5Hex,
  sha1,
  sha1Hex,
  sha224,
  sha224Hex,
  sha256,
  sha256Hex,
  sha384,
  sha384Hex,
  sha512,
  sha512_256,
  sha512_256Hex,
  sha512Hex,
} from "@/digest";

describe("md5", () => {
  it("输出 16 字节", () => {
    expect(md5("abc")).toHaveLength(16);
  });

  it("十六进制结果符合标准向量", () => {
    expect(md5Hex("abc")).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(md5Hex("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5Hex("hello 世界")).toBe("1aaa8e8010645fe4e3d44ad9745bb94e");
  });

  it("字符串与等价字节序列结果一致", () => {
    expect(md5Hex(new Uint8Array([97, 98, 99]))).toBe(md5Hex("abc"));
  });
});

describe("sha1", () => {
  it("输出 20 字节", () => {
    expect(sha1("abc")).toHaveLength(20);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha1Hex("abc")).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(sha1Hex("")).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
  });
});

describe("sha224", () => {
  it("输出 28 字节", () => {
    expect(sha224("abc")).toHaveLength(28);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha224Hex("abc")).toBe(
      "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7",
    );
    expect(sha224Hex("")).toBe(
      "d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f",
    );
    expect(sha224Hex("hello 世界")).toBe(
      "7f4636fb959b44edf6ecb0e6d941104c63aa418e001adba10e827b6a",
    );
  });

  it("与 OpenSSL 实现一致", () => {
    expect(sha224Hex("hello 世界")).toBe(
      createHash("sha224").update("hello 世界", "utf8").digest("hex"),
    );
  });

  it("不是 SHA-256 的截断结果", () => {
    expect(sha224Hex("abc")).not.toBe(sha256Hex("abc").slice(0, 56));
  });
});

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

describe("sha384", () => {
  it("输出 48 字节", () => {
    expect(sha384("abc")).toHaveLength(48);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha384Hex("abc")).toBe(
      "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed" +
        "8086072ba1e7cc2358baeca134c825a7",
    );
    expect(sha384Hex("")).toBe(
      "38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da" +
        "274edebfe76f65fbd51ad2f14898b95b",
    );
  });

  it("与 OpenSSL 实现一致", () => {
    expect(sha384Hex("hello 世界")).toBe(
      createHash("sha384").update("hello 世界", "utf8").digest("hex"),
    );
  });

  it("不是 SHA-512 的截断结果", () => {
    expect(sha384Hex("abc")).not.toBe(sha512Hex("abc").slice(0, 96));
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

describe("sha512_256", () => {
  it("输出 32 字节", () => {
    expect(sha512_256("abc")).toHaveLength(32);
  });

  it("十六进制结果符合标准向量", () => {
    expect(sha512_256Hex("abc")).toBe(
      "53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23",
    );
    expect(sha512_256Hex("")).toBe(
      "c672b8d1ef56ed28ab87c3622c5114069bdd3ad7b8f9737498d0c01ecef0967a",
    );
  });

  it("与 OpenSSL 实现一致", () => {
    expect(sha512_256Hex("hello 世界")).toBe(
      createHash("sha512-256").update("hello 世界", "utf8").digest("hex"),
    );
  });

  it("与同长度的 SHA-256 结果不同", () => {
    expect(sha512_256Hex("abc")).not.toBe(sha256Hex("abc"));
  });
});
