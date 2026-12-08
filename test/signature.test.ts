import { runInNewContext } from "node:vm";

import { beforeAll, describe, expect, it } from "vitest";

import {
  exportRsaPrivateKey,
  exportRsaPublicKey,
  generateRsaKeyPair,
} from "@/crypto";
import { decodeBase64 } from "@/encoding";
import {
  DEFAULT_RSA_SIGNATURE_ALGORITHM,
  signWithRsa,
  verifyWithRsa,
} from "@/signature";
import type { RsaSignatureAlgorithm } from "@/signature";

/** 源码不再导出算法名列表，测试内固定一份用于参数化。 */
const ALGORITHMS: readonly RsaSignatureAlgorithm[] = [
  "SHA224withRSA",
  "SHA256withRSA",
  "SHA384withRSA",
  "SHA512withRSA",
];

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

/** 从 PEM 文本取出 DER 字节。 */
function pemToDer(pem: string): Uint8Array {
  return decodeBase64(pem.replace(/-----[^-]+-----/g, ""));
}

describe("DEFAULT_RSA_SIGNATURE_ALGORITHM", () => {
  it("取 SHA256withRSA", () => {
    expect(DEFAULT_RSA_SIGNATURE_ALGORITHM).toBe("SHA256withRSA");
  });
});

describe.each(ALGORITHMS)("signWithRsa / verifyWithRsa (%s)", (algorithm) => {
  it("签名长度等于密钥字节数", () => {
    expect(signWithRsa(privateKeyPem, "hello", algorithm)).toHaveLength(128);
  });

  it("签名与验签往返成功", () => {
    const signature = signWithRsa(privateKeyPem, "hello", algorithm);
    expect(verifyWithRsa(publicKeyPem, "hello", signature, algorithm)).toBe(
      true,
    );
  });

  it("数据被篡改时验签失败", () => {
    const signature = signWithRsa(privateKeyPem, "hello", algorithm);
    expect(verifyWithRsa(publicKeyPem, "hello!", signature, algorithm)).toBe(
      false,
    );
  });

  it("签名被篡改时验签失败", () => {
    const signature = signWithRsa(privateKeyPem, "hello", algorithm);
    signature[0] = (signature[0] ?? 0) ^ 0xff;
    expect(verifyWithRsa(publicKeyPem, "hello", signature, algorithm)).toBe(
      false,
    );
  });
});

describe("默认算法", () => {
  it("省略 algorithm 与显式 SHA256withRSA 产出的签名逐字节相同", () => {
    expect(signWithRsa(privateKeyPem, "hello")).toEqual(
      signWithRsa(privateKeyPem, "hello", "SHA256withRSA"),
    );
  });

  it("两侧都省略 algorithm 时可验签通过", () => {
    const signature = signWithRsa(privateKeyPem, "hello");
    expect(verifyWithRsa(publicKeyPem, "hello", signature)).toBe(true);
  });

  it("算法与签名端不一致时验签失败", () => {
    const signature = signWithRsa(privateKeyPem, "hello");
    expect(
      verifyWithRsa(publicKeyPem, "hello", signature, "SHA384withRSA"),
    ).toBe(false);
  });
});

describe("字符串与字节序列", () => {
  it("UTF-8 字符串按编码后的字节签名", () => {
    const signature = signWithRsa(privateKeyPem, "你好");
    expect(
      verifyWithRsa(publicKeyPem, new TextEncoder().encode("你好"), signature),
    ).toBe(true);
  });

  it("空数据可以签名并验证", () => {
    const signature = signWithRsa(privateKeyPem, "");
    expect(verifyWithRsa(publicKeyPem, "", signature)).toBe(true);
  });

  it("已解析的密钥对象可直接传入", () => {
    const signature = signWithRsa(privateKeyObject, "hello", "SHA512withRSA");
    expect(
      verifyWithRsa(publicKeyObject, "hello", signature, "SHA512withRSA"),
    ).toBe(true);
  });

  it("DER 字节序列可作为公钥与私钥", () => {
    const signature = signWithRsa(pemToDer(privateKeyPem), "hello");
    expect(verifyWithRsa(pemToDer(publicKeyPem), "hello", signature)).toBe(
      true,
    );
  });
});

describe("跨 realm 的字节序列", () => {
  it("其它 realm 的 Uint8Array 公钥可验签", () => {
    const OtherRealmUint8Array = runInNewContext(
      "Uint8Array",
    ) as typeof Uint8Array;
    const foreignPublicKey = new OtherRealmUint8Array(pemToDer(publicKeyPem));
    expect(foreignPublicKey instanceof Uint8Array).toBe(false);

    const signature = signWithRsa(privateKeyPem, "hello");
    expect(verifyWithRsa(foreignPublicKey, "hello", signature)).toBe(true);
  });

  it("其它 realm 的 Uint8Array 私钥可签名", () => {
    const OtherRealmUint8Array = runInNewContext(
      "Uint8Array",
    ) as typeof Uint8Array;
    const foreignPrivateKey = new OtherRealmUint8Array(pemToDer(privateKeyPem));
    expect(foreignPrivateKey instanceof Uint8Array).toBe(false);

    const signature = signWithRsa(foreignPrivateKey, "hello");
    expect(verifyWithRsa(publicKeyPem, "hello", signature)).toBe(true);
  });
});

describe("异常路径", () => {
  it("不支持的算法名抛 RangeError", () => {
    expect(() =>
      signWithRsa(
        privateKeyPem,
        "hello",
        "MD5withRSA" as unknown as "SHA256withRSA",
      ),
    ).toThrow(RangeError);
  });

  it("无法解析的私钥抛错", () => {
    expect(() => signWithRsa("not-a-key", "hello")).toThrow();
  });

  it("无法解析的公钥抛错", () => {
    const signature = signWithRsa(privateKeyPem, "hello");
    expect(() => verifyWithRsa("not-a-key", "hello", signature)).toThrow();
  });

  it("长度不符的签名返回 false 而不抛错", () => {
    expect(
      verifyWithRsa(publicKeyPem, "hello", new Uint8Array([1, 2, 3])),
    ).toBe(false);
  });
});
