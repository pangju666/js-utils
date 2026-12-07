/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { beforeAll, describe, expect, it } from "vitest";

import { decodeBase64 } from "@/encoding";
import {
  exportRsaPrivateKey,
  exportRsaPublicKey,
  generateRsaKeyPair,
  parseRsaPrivateKey,
  parseRsaPublicKey,
  pbeDecrypt,
  pbeDecryptBase64,
  pbeDecryptHex,
  pbeEncrypt,
  pbeEncryptBase64,
  pbeEncryptHex,
  rsaDecryptOaep,
  rsaDecryptOaepBase64,
  rsaDecryptOaepHex,
  rsaDecryptPkcs1,
  rsaDecryptPkcs1Base64,
  rsaDecryptPkcs1Hex,
  rsaEncryptOaep,
  rsaEncryptOaepBase64,
  rsaEncryptOaepHex,
  rsaEncryptPkcs1,
  rsaEncryptPkcs1Base64,
  rsaEncryptPkcs1Hex,
} from "@/crypto";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

let keyPair: ReturnType<typeof generateRsaKeyPair>;
let publicPem: string;
let privatePem: string;

beforeAll(() => {
  keyPair = generateRsaKeyPair(1024);
  publicPem = exportRsaPublicKey(keyPair.publicKey);
  privatePem = exportRsaPrivateKey(keyPair.privateKey);
});

describe("generateRsaKeyPair", () => {
  it("默认生成 2048 位密钥", () => {
    const pair = generateRsaKeyPair();
    expect(pair.publicKey.n.bitLength()).toBe(2048);
  });

  it("支持 1024 与 2048 两种常用长度", () => {
    expect(generateRsaKeyPair(1024).publicKey.n.bitLength()).toBe(1024);
    expect(generateRsaKeyPair(2048).privateKey.n.bitLength()).toBe(2048);
  });

  it("其它位数抛 RangeError", () => {
    expect(() => generateRsaKeyPair(1000 as unknown as 1024)).toThrow(
      RangeError,
    );
    expect(() => generateRsaKeyPair(512 as unknown as 1024)).toThrow(
      RangeError,
    );
  });
});

describe("密钥导出与解析", () => {
  it("公钥导出为 X.509 PEM，可被解析回同一位数", () => {
    expect(publicPem.startsWith("-----BEGIN PUBLIC KEY-----")).toBe(true);
    expect(publicPem).toContain("-----END PUBLIC KEY-----");
    expect(parseRsaPublicKey(publicPem).n.bitLength()).toBe(1024);
  });

  it("私钥导出为 PKCS#8 PEM，可被解析回同一位数", () => {
    expect(privatePem.startsWith("-----BEGIN PRIVATE KEY-----")).toBe(true);
    expect(privatePem).toContain("-----END PRIVATE KEY-----");
    expect(parseRsaPrivateKey(privatePem).n.bitLength()).toBe(1024);
  });

  it("PEM 行尾为 LF，正文每行不超过 64 字符", () => {
    expect(publicPem).not.toContain("\r\n");
    const body = publicPem
      .split("\n")
      .filter((line) => line && !line.startsWith("-----"));
    for (const line of body) {
      expect(line.length).toBeLessThanOrEqual(64);
    }
  });

  it("接受 Base64 文本与 DER 字节序列", () => {
    const base64 = publicPem
      .replace(/-----[^-]+-----/g, "")
      .replace(/\s+/g, "");
    expect(parseRsaPublicKey(base64).n.bitLength()).toBe(1024);
    expect(parseRsaPublicKey(decodeBase64(base64)).n.bitLength()).toBe(1024);
  });

  it("无法解析的密钥抛 Error", () => {
    expect(() => parseRsaPublicKey("not-base64!!")).toThrow(Error);
    expect(() => parseRsaPrivateKey("not-base64!!")).toThrow(Error);
  });

  it("公钥与私钥不能混用", () => {
    expect(() => parseRsaPrivateKey(publicPem)).toThrow(Error);
    expect(() => parseRsaPublicKey(privatePem)).toThrow(Error);
  });
});

describe("PKCS#1 v1.5", () => {
  it("加解密往返，密文长度等于密钥字节数", () => {
    const cipher = rsaEncryptPkcs1(publicPem, "hello 世界");
    expect(cipher).toHaveLength(128);
    expect(decoder.decode(rsaDecryptPkcs1(privatePem, cipher))).toBe(
      "hello 世界",
    );
  });

  it("接受字节序列输入", () => {
    const cipher = rsaEncryptPkcs1(keyPair.publicKey, encoder.encode("bytes"));
    expect(decoder.decode(rsaDecryptPkcs1(keyPair.privateKey, cipher))).toBe(
      "bytes",
    );
  });

  it("Base64 与十六进制形态往返", () => {
    const base64 = rsaEncryptPkcs1Base64(publicPem, "hello");
    expect(decoder.decode(rsaDecryptPkcs1Base64(privatePem, base64))).toBe(
      "hello",
    );

    const hex = rsaEncryptPkcs1Hex(publicPem, "hello");
    expect(hex).toMatch(/^[0-9a-f]{256}$/);
    expect(decoder.decode(rsaDecryptPkcs1Hex(privatePem, hex))).toBe("hello");
  });

  it("明文上限为密钥字节数减 11", () => {
    const max = new Uint8Array(117);
    expect(() => rsaEncryptPkcs1(publicPem, max)).not.toThrow();
    expect(() => rsaEncryptPkcs1(publicPem, new Uint8Array(118))).toThrow();
  });

  it("错误公钥抛错", () => {
    expect(() => rsaEncryptPkcs1("bad-key", "hello")).toThrow(Error);
  });
});

describe("OAEP", () => {
  it("加解密往返", () => {
    const cipher = rsaEncryptOaep(publicPem, "hello 世界");
    expect(cipher).toHaveLength(128);
    expect(decoder.decode(rsaDecryptOaep(privatePem, cipher))).toBe(
      "hello 世界",
    );
  });

  it("同一明文两次加密结果不同", () => {
    expect(rsaEncryptOaep(publicPem, "hello")).not.toEqual(
      rsaEncryptOaep(publicPem, "hello"),
    );
  });

  it("Base64 与十六进制形态往返", () => {
    const base64 = rsaEncryptOaepBase64(publicPem, "hello");
    expect(decoder.decode(rsaDecryptOaepBase64(privatePem, base64))).toBe(
      "hello",
    );

    const hex = rsaEncryptOaepHex(publicPem, "hello");
    expect(decoder.decode(rsaDecryptOaepHex(privatePem, hex))).toBe("hello");
  });

  it("明文上限为密钥字节数减 66", () => {
    const max = new Uint8Array(62);
    expect(() => rsaEncryptOaep(publicPem, max)).not.toThrow();
    expect(() => rsaEncryptOaep(publicPem, new Uint8Array(63))).toThrow();
  });

  it("密文被篡改时解密失败", () => {
    const cipher = rsaEncryptOaep(publicPem, "hello");
    cipher[0] = (cipher[0] ?? 0) ^ 0xff;
    expect(() => rsaDecryptOaep(privatePem, cipher)).toThrow();
  });
});

describe("PBE", () => {
  const options = { iterations: 1000 };

  it("加解密往返，布局为 salt || iv || ciphertext", () => {
    const cipher = pbeEncrypt("abc123", "hello", options);
    // salt 16 + iv 16 + 补齐到 16 的整数倍
    expect(cipher.length).toBe(48);
    expect(decoder.decode(pbeDecrypt("abc123", cipher, options))).toBe("hello");
  });

  it("同一明文两次加密结果不同（随机 salt 与 iv）", () => {
    expect(pbeEncrypt("abc123", "hello", options)).not.toEqual(
      pbeEncrypt("abc123", "hello", options),
    );
  });

  it("支持自定义 salt 长度", () => {
    const cipher = pbeEncrypt("abc123", "hello", {
      iterations: 1000,
      saltLength: 8,
    });
    expect(cipher.length).toBe(40);
    expect(
      decoder.decode(
        pbeDecrypt("abc123", cipher, { iterations: 1000, saltLength: 8 }),
      ),
    ).toBe("hello");
  });

  it("支持 UTF-8 明文与空明文", () => {
    const cipher = pbeEncrypt("密码", "你好世界", options);
    expect(decoder.decode(pbeDecrypt("密码", cipher, options))).toBe(
      "你好世界",
    );
    expect(
      decoder.decode(
        pbeDecrypt("密码", pbeEncrypt("密码", "", options), options),
      ),
    ).toBe("");
  });

  it("Base64 与十六进制形态往返", () => {
    const base64 = pbeEncryptBase64("abc123", "hello", options);
    expect(decoder.decode(pbeDecryptBase64("abc123", base64, options))).toBe(
      "hello",
    );

    const hex = pbeEncryptHex("abc123", "hello", options);
    expect(hex).toMatch(/^[0-9a-f]+$/);
    expect(decoder.decode(pbeDecryptHex("abc123", hex, options))).toBe("hello");
  });

  it("口令、迭代次数或 salt 长度不一致时抛 Error", () => {
    const cipher = pbeEncrypt("abc123", "hello", options);
    expect(() => pbeDecrypt("wrong", cipher, options)).toThrow(Error);
    expect(() => pbeDecrypt("abc123", cipher, { iterations: 1001 })).toThrow(
      Error,
    );
    expect(() =>
      pbeDecrypt("abc123", cipher, { iterations: 1000, saltLength: 8 }),
    ).toThrow(Error);
  });

  it("迭代次数或 salt 长度非正整数抛 RangeError", () => {
    expect(() => pbeEncrypt("abc123", "hello", { iterations: 0 })).toThrow(
      RangeError,
    );
    expect(() => pbeEncrypt("abc123", "hello", { iterations: 1.5 })).toThrow(
      RangeError,
    );
    expect(() =>
      pbeEncrypt("abc123", "hello", { iterations: 1000, saltLength: 0 }),
    ).toThrow(RangeError);
  });

  it("密文长度不足抛 RangeError", () => {
    expect(() => pbeDecrypt("abc123", new Uint8Array(32), options)).toThrow(
      RangeError,
    );
    expect(() => pbeDecrypt("abc123", new Uint8Array(0), options)).toThrow(
      RangeError,
    );
  });
});
