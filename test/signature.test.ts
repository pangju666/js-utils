/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { beforeAll, describe, expect, it } from "vitest";

import {
  exportRsaPrivateKey,
  exportRsaPublicKey,
  generateRsaKeyPair,
} from "@/crypto";
import {
  RSA_SIGNATURE_ALGORITHMS,
  rsaSign,
  rsaSignBase64,
  rsaSignHex,
  rsaVerify,
  rsaVerifyBase64,
  rsaVerifyHex,
} from "@/signature";

let privateKeyPem: string;
let publicKeyPem: string;
let privateKeyObject: ReturnType<typeof generateRsaKeyPair>["privateKey"];
let publicKeyObject: ReturnType<typeof generateRsaKeyPair>["publicKey"];

beforeAll(() => {
  const pair = generateRsaKeyPair(1024);
  privateKeyObject = pair.privateKey;
  publicKeyObject = pair.publicKey;
  privateKeyPem = exportRsaPrivateKey(pair.privateKey);
  publicKeyPem = exportRsaPublicKey(pair.publicKey);
});

describe("RSA_SIGNATURE_ALGORITHMS", () => {
  it("按 Java 枚举顺序列出四种算法", () => {
    expect(RSA_SIGNATURE_ALGORITHMS).toEqual([
      "SHA224withRSA",
      "SHA256withRSA",
      "SHA384withRSA",
      "SHA512withRSA",
    ]);
  });
});

describe.each(RSA_SIGNATURE_ALGORITHMS)(
  "rsaSign / rsaVerify (%s)",
  (algorithm) => {
    it("签名长度等于密钥字节数", () => {
      expect(rsaSign(privateKeyPem, "hello", algorithm)).toHaveLength(128);
    });

    it("签名与验签往返成功", () => {
      const signature = rsaSign(privateKeyPem, "hello", algorithm);
      expect(rsaVerify(publicKeyPem, "hello", signature, algorithm)).toBe(true);
    });

    it("数据被篡改时验签失败", () => {
      const signature = rsaSign(privateKeyPem, "hello", algorithm);
      expect(rsaVerify(publicKeyPem, "hello!", signature, algorithm)).toBe(
        false,
      );
    });

    it("签名被篡改时验签失败", () => {
      const signature = rsaSign(privateKeyPem, "hello", algorithm);
      signature[0] = (signature[0] ?? 0) ^ 0xff;
      expect(rsaVerify(publicKeyPem, "hello", signature, algorithm)).toBe(
        false,
      );
    });
  },
);

describe("字符串与字节序列", () => {
  it("UTF-8 字符串按编码后的字节签名", () => {
    const signature = rsaSign(privateKeyPem, "你好", "SHA256withRSA");
    expect(
      rsaVerify(
        publicKeyPem,
        new TextEncoder().encode("你好"),
        signature,
        "SHA256withRSA",
      ),
    ).toBe(true);
  });

  it("空数据可以签名并验证", () => {
    const signature = rsaSign(privateKeyPem, "", "SHA256withRSA");
    expect(rsaVerify(publicKeyPem, "", signature, "SHA256withRSA")).toBe(true);
  });

  it("已解析的密钥对象可直接传入", () => {
    const signature = rsaSign(privateKeyObject, "hello", "SHA512withRSA");
    expect(
      rsaVerify(publicKeyObject, "hello", signature, "SHA512withRSA"),
    ).toBe(true);
  });
});

describe("Base64 与十六进制形态", () => {
  it("Base64 签名往返", () => {
    const signature = rsaSignBase64(privateKeyPem, "hello", "SHA256withRSA");
    expect(signature).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(
      rsaVerifyBase64(publicKeyPem, "hello", signature, "SHA256withRSA"),
    ).toBe(true);
  });

  it("十六进制签名往返", () => {
    const signature = rsaSignHex(privateKeyPem, "hello", "SHA256withRSA");
    expect(signature).toMatch(/^[0-9a-f]{256}$/);
    expect(
      rsaVerifyHex(publicKeyPem, "hello", signature, "SHA256withRSA"),
    ).toBe(true);
  });

  it("Base64 与十六进制表示同一份签名字节", () => {
    const signature = rsaSign(privateKeyPem, "hello", "SHA256withRSA");
    expect(
      rsaVerifyBase64(
        publicKeyPem,
        "hello",
        rsaSignBase64(privateKeyPem, "hello", "SHA256withRSA"),
        "SHA256withRSA",
      ),
    ).toBe(true);
    expect(
      rsaVerifyHex(
        publicKeyPem,
        "hello",
        rsaSignHex(privateKeyPem, "hello", "SHA256withRSA"),
        "SHA256withRSA",
      ),
    ).toBe(true);
    expect(signature).toHaveLength(128);
  });

  it("十六进制签名非法时抛错", () => {
    expect(() =>
      rsaVerifyHex(publicKeyPem, "hello", "zz", "SHA256withRSA"),
    ).toThrow();
    expect(() =>
      rsaVerifyHex(publicKeyPem, "hello", "abc", "SHA256withRSA"),
    ).toThrow();
  });
});

describe("异常路径", () => {
  it("不支持的算法名抛 RangeError", () => {
    expect(() =>
      rsaSign(
        privateKeyPem,
        "hello",
        "MD5withRSA" as unknown as "SHA256withRSA",
      ),
    ).toThrow(RangeError);
  });

  it("无法解析的私钥抛错", () => {
    expect(() => rsaSign("not-a-key", "hello", "SHA256withRSA")).toThrow();
  });

  it("无法解析的公钥抛错", () => {
    const signature = rsaSign(privateKeyPem, "hello", "SHA256withRSA");
    expect(() =>
      rsaVerify("not-a-key", "hello", signature, "SHA256withRSA"),
    ).toThrow();
  });

  it("长度不符的签名返回 false 而不抛错", () => {
    expect(
      rsaVerify(
        publicKeyPem,
        "hello",
        new Uint8Array([1, 2, 3]),
        "SHA256withRSA",
      ),
    ).toBe(false);
  });
});
