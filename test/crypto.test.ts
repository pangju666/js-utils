import { generateKeyPairSync } from "node:crypto";
import { runInNewContext } from "node:vm";

import { beforeAll, describe, expect, it } from "vitest";

import {
  DEFAULT_PBE_CRYPTO_OPTIONS,
  decryptWithOaep,
  decryptWithPbe,
  decryptWithPkcs1V15,
  decryptWithRsa,
  encryptWithOaep,
  encryptWithPbe,
  encryptWithPkcs1V15,
  encryptWithRsa,
  exportRsaPrivateKey,
  exportRsaPublicKey,
  generateRsaKeyPair,
  oaepSha256CryptoOptions,
  oaepSha256Mgf1Sha1CryptoOptions,
  parseRsaPrivateKey,
  parseRsaPublicKey,
  pbeSha512Aes256CryptoOptions,
  pkcs1V15CryptoOptions,
} from "@/crypto";
import {
  decodeBase64,
  decodeHex,
  encodeBase64,
  encodeHexString,
} from "@/encoding";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** jasypt StandardPBEStringEncryptor 产出的密文，password=abc123、iterations=10000。 */
const JASYPT_CIPHER =
  "KQYBCQQgrvThvA+XECY3cjrTjY5ryYe42IJ12jvfrYpptd1cbic67mOt/h9ZFldS";

/** 去掉 PEM 头尾与折行后的正文。 */
function pemBody(pem: string): string {
  return pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
}

let pair: ReturnType<typeof generateRsaKeyPair>;
let publicPem: string;
let privatePem: string;
let publicDer: Uint8Array;

beforeAll(() => {
  pair = generateRsaKeyPair(1024);
  publicPem = exportRsaPublicKey(pair.publicKey);
  privatePem = exportRsaPrivateKey(pair.privateKey);
  publicDer = decodeBase64(pemBody(publicPem));
});

describe("generateRsaKeyPair", () => {
  it("默认生成 2048 位密钥对", () => {
    const generated = generateRsaKeyPair();
    expect(generated.publicKey.n.bitLength()).toBe(2048);
    expect(generated.privateKey.n.bitLength()).toBe(2048);
  });

  it("支持 1024 与 2048", () => {
    expect(generateRsaKeyPair(1024).publicKey.n.bitLength()).toBe(1024);
    expect(generateRsaKeyPair(2048).publicKey.n.bitLength()).toBe(2048);
  });

  it("公钥与私钥的模数一致", () => {
    expect(pair.publicKey.n.toString(16)).toBe(pair.privateKey.n.toString(16));
  });

  it("公开指数固定为 65537", () => {
    expect(pair.publicKey.e.toString(16)).toBe("10001");
  });

  it("其它位数抛 RangeError 并带出实际入参", () => {
    expect(() => generateRsaKeyPair(512 as unknown as 1024)).toThrow(
      RangeError,
    );
    expect(() => generateRsaKeyPair(512 as unknown as 1024)).toThrow(
      "收到 512",
    );
    expect(() => generateRsaKeyPair(1000 as unknown as 1024)).toThrow(
      RangeError,
    );
  });
});

describe("parseRsaPublicKey", () => {
  it("接受 X.509 PEM", () => {
    expect(parseRsaPublicKey(publicPem).n.bitLength()).toBe(1024);
  });

  it("接受剥离头尾的 Base64 文本", () => {
    expect(parseRsaPublicKey(pemBody(publicPem)).n.bitLength()).toBe(1024);
  });

  it("接受 DER 字节序列", () => {
    expect(parseRsaPublicKey(publicDer).n.bitLength()).toBe(1024);
  });

  it("接受 ArrayBuffer", () => {
    const buffer = publicDer.buffer.slice(0) as ArrayBuffer;
    expect(parseRsaPublicKey(buffer).n.bitLength()).toBe(1024);
  });

  it("接受其它 realm 的 Uint8Array", () => {
    const foreign = runInNewContext("new Uint8Array(bytes)", {
      bytes: Array.from(publicDer),
    }) as Uint8Array;
    expect(foreign instanceof Uint8Array).toBe(false);
    expect(parseRsaPublicKey(foreign).n.bitLength()).toBe(1024);
  });

  it("解析结果可重复使用", () => {
    const parsed = parseRsaPublicKey(publicPem);
    const cipher = encryptWithOaep(parsed, "hello");
    expect(decoder.decode(decryptWithOaep(pair.privateKey, cipher))).toBe(
      "hello",
    );
  });

  it("无法解码或结构不符时抛 Error", () => {
    expect(() => parseRsaPublicKey("not-base64!!")).toThrow(Error);
    expect(() => parseRsaPublicKey("AAAA")).toThrow(Error);
  });

  it("传入私钥 PEM 时抛 Error", () => {
    expect(() => parseRsaPublicKey(privatePem)).toThrow(Error);
  });
});

describe("parseRsaPrivateKey", () => {
  it("接受 PKCS#8 PEM 与 Base64 文本", () => {
    expect(parseRsaPrivateKey(privatePem).n.bitLength()).toBe(1024);
    expect(parseRsaPrivateKey(pemBody(privatePem)).n.bitLength()).toBe(1024);
  });

  it("接受 DER 字节序列", () => {
    const der = decodeBase64(pemBody(privatePem));
    expect(parseRsaPrivateKey(der).n.bitLength()).toBe(1024);
  });

  it("无法解码或结构不符时抛 Error", () => {
    expect(() => parseRsaPrivateKey("not-base64!!")).toThrow(Error);
    expect(() => parseRsaPrivateKey("AAAA")).toThrow(Error);
  });

  it("传入公钥 PEM 时抛 Error", () => {
    expect(() => parseRsaPrivateKey(publicPem)).toThrow(Error);
  });
});

describe("PKCS#1 编码兼容", () => {
  it("解析 node:crypto 导出的 PKCS#1 公钥与私钥 DER", () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 1024,
    });
    const pkcs1Public = publicKey.export({
      type: "pkcs1",
      format: "der",
    }) as Buffer;
    const pkcs1Private = privateKey.export({
      type: "pkcs1",
      format: "der",
    }) as Buffer;
    expect(parseRsaPublicKey(pkcs1Public).n.bitLength()).toBe(1024);
    expect(parseRsaPrivateKey(pkcs1Private).n.bitLength()).toBe(1024);
  });
});

describe("exportRsaPublicKey / exportRsaPrivateKey", () => {
  it("公钥输出 X.509 头尾的 PEM", () => {
    expect(publicPem.startsWith("-----BEGIN PUBLIC KEY-----")).toBe(true);
    expect(publicPem).toContain("-----END PUBLIC KEY-----");
  });

  it("私钥输出 PKCS#8 头尾的 PEM", () => {
    expect(privatePem.startsWith("-----BEGIN PRIVATE KEY-----")).toBe(true);
    expect(privatePem).toContain("-----END PRIVATE KEY-----");
  });

  it("行尾为 LF，正文每行不超过 64 字符", () => {
    for (const pem of [publicPem, privatePem]) {
      expect(pem).not.toContain("\r\n");
      const body = pem
        .split("\n")
        .filter((line) => line && !line.startsWith("-----"));
      for (const line of body) {
        expect(line.length).toBeLessThanOrEqual(64);
      }
      expect(body.length).toBeGreaterThan(1);
    }
  });

  it("导出的 PEM 可被重新解析，模数保持稳定", () => {
    expect(parseRsaPublicKey(publicPem).n.toString(16)).toBe(
      pair.publicKey.n.toString(16),
    );
    expect(parseRsaPrivateKey(privatePem).n.toString(16)).toBe(
      pair.privateKey.n.toString(16),
    );
  });

  it("接受已解析的密钥对象", () => {
    expect(exportRsaPublicKey(pair.publicKey)).toBe(publicPem);
    expect(exportRsaPrivateKey(pair.privateKey)).toBe(privatePem);
  });

  it("入参无法解析时抛 Error", () => {
    expect(() => exportRsaPublicKey("bad-key")).toThrow(Error);
    expect(() => exportRsaPrivateKey("bad-key")).toThrow(Error);
  });
});

describe("encryptWithRsa / decryptWithRsa", () => {
  it("省略 options 时按 PKCS#1 v1.5 处理", () => {
    const cipher = encryptWithRsa(publicPem, "hello");
    expect(cipher).toHaveLength(128);
    expect(
      decoder.decode(
        decryptWithRsa(privatePem, cipher, pkcs1V15CryptoOptions()),
      ),
    ).toBe("hello");
  });

  it("显式 PKCS#1 v1.5 配置与省略时行为一致", () => {
    const cipher = encryptWithRsa(publicPem, "hello", pkcs1V15CryptoOptions());
    expect(decoder.decode(decryptWithRsa(privatePem, cipher))).toBe("hello");
  });

  it("OAEP 预设可往返，含 UTF-8 明文", () => {
    for (const options of [
      oaepSha256CryptoOptions(),
      oaepSha256Mgf1Sha1CryptoOptions(),
    ]) {
      const cipher = encryptWithRsa(publicPem, "你好 世界", options);
      expect(cipher).toHaveLength(128);
      expect(decoder.decode(decryptWithRsa(privatePem, cipher, options))).toBe(
        "你好 世界",
      );
    }
  });

  it("MGF1 摘要不同时不能互解", () => {
    const webCrypto = encryptWithRsa(
      publicPem,
      "hello",
      oaepSha256CryptoOptions(),
    );
    expect(() =>
      decryptWithRsa(privatePem, webCrypto, oaepSha256Mgf1Sha1CryptoOptions()),
    ).toThrow(Error);

    const java = encryptWithRsa(
      publicPem,
      "hello",
      oaepSha256Mgf1Sha1CryptoOptions(),
    );
    expect(() =>
      decryptWithRsa(privatePem, java, oaepSha256CryptoOptions()),
    ).toThrow(Error);
  });

  it("PKCS#1 v1.5 的明文上限为密钥字节数减 11", () => {
    expect(() => encryptWithRsa(publicPem, new Uint8Array(117))).not.toThrow();
    expect(() => encryptWithRsa(publicPem, new Uint8Array(118))).toThrow(Error);
  });

  it("OAEP 的明文上限为密钥字节数减 66", () => {
    expect(() => encryptWithOaep(publicPem, new Uint8Array(62))).not.toThrow();
    expect(() => encryptWithOaep(publicPem, new Uint8Array(63))).toThrow(Error);
  });

  it("密钥无法解析时抛 Error", () => {
    expect(() => encryptWithRsa("bad-key", "hello")).toThrow(Error);
    expect(() => decryptWithRsa("bad-key", new Uint8Array(128))).toThrow(Error);
  });

  it("密文被篡改时抛 Error", () => {
    const cipher = encryptWithRsa(
      publicPem,
      "hello",
      oaepSha256CryptoOptions(),
    );
    cipher[0] = (cipher[0] ?? 0) ^ 0xff;
    expect(() =>
      decryptWithRsa(privatePem, cipher, oaepSha256CryptoOptions()),
    ).toThrow(Error);
  });

  it("接受 ArrayBuffer 形态的密文", () => {
    const cipher = encryptWithRsa(publicPem, "hello");
    const buffer = cipher.buffer.slice(0) as ArrayBuffer;
    expect(decoder.decode(decryptWithRsa(privatePem, buffer))).toBe("hello");
  });

  it("空明文可以往返", () => {
    expect(
      decryptWithRsa(privatePem, encryptWithRsa(publicPem, "")),
    ).toHaveLength(0);
  });
});

describe("encryptWithPkcs1V15 / decryptWithPkcs1V15", () => {
  it("字符串与字节序列均可往返", () => {
    expect(
      decoder.decode(
        decryptWithPkcs1V15(
          privatePem,
          encryptWithPkcs1V15(publicPem, "hello 世界"),
        ),
      ),
    ).toBe("hello 世界");
    expect(
      decoder.decode(
        decryptWithPkcs1V15(
          privatePem,
          encryptWithPkcs1V15(pair.publicKey, encoder.encode("bytes")),
        ),
      ),
    ).toBe("bytes");
  });

  it("与 encodeBase64 / decodeBase64 组合成文本形态", () => {
    const cipher = encodeBase64(encryptWithPkcs1V15(publicPem, "hello"));
    expect(cipher).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(
      decoder.decode(decryptWithPkcs1V15(privatePem, decodeBase64(cipher))),
    ).toBe("hello");
  });

  it("与 encodeHexString / decodeHex 组合成十六进制形态", () => {
    const cipher = encodeHexString(encryptWithPkcs1V15(publicPem, "hello"));
    expect(cipher).toMatch(/^[0-9a-f]{256}$/);
    expect(
      decoder.decode(decryptWithPkcs1V15(privatePem, decodeHex(cipher))),
    ).toBe("hello");
  });

  it("不能解密 OAEP 密文", () => {
    const cipher = encryptWithOaep(publicPem, "hello");
    expect(() => decryptWithPkcs1V15(privatePem, cipher)).toThrow(Error);
  });
});

describe("encryptWithOaep / decryptWithOaep", () => {
  it("加解密往返，含 UTF-8 明文", () => {
    const cipher = encryptWithOaep(publicPem, "你好 世界");
    expect(cipher).toHaveLength(128);
    expect(decoder.decode(decryptWithOaep(privatePem, cipher))).toBe(
      "你好 世界",
    );
  });

  it("同一明文两次加密结果不同", () => {
    expect(encryptWithOaep(publicPem, "hello")).not.toEqual(
      encryptWithOaep(publicPem, "hello"),
    );
  });

  it("不能解密 PKCS#1 v1.5 密文", () => {
    const cipher = encryptWithPkcs1V15(publicPem, "hello");
    expect(() => decryptWithOaep(privatePem, cipher)).toThrow(Error);
  });
});

describe("PBE", () => {
  const jasypt = pbeSha512Aes256CryptoOptions({ iterations: 1000 });

  it("预设密文长度为 salt 16 + iv 16 + 一个分组", () => {
    expect(encryptWithPbe("abc123", "hello", jasypt)).toHaveLength(48);
  });

  it("省略 options 时使用迭代 1000 次的默认参数", () => {
    const cipher = encryptWithPbe("abc123", "hello");
    expect(cipher).toHaveLength(48);
    expect(Object.isFrozen(DEFAULT_PBE_CRYPTO_OPTIONS)).toBe(true);
    expect(DEFAULT_PBE_CRYPTO_OPTIONS.iterations).toBe(1000);
    expect(decoder.decode(decryptWithPbe("abc123", cipher))).toBe("hello");
    expect(decoder.decode(decryptWithPbe("abc123", cipher, jasypt))).toBe(
      "hello",
    );
  });

  it("空明文同样补齐到一整块", () => {
    expect(encryptWithPbe("abc123", "", jasypt)).toHaveLength(48);
  });

  it("加解密往返，含 UTF-8 明文与字节序列", () => {
    const cipher = encryptWithPbe("abc123", "hello 世界", jasypt);
    expect(decoder.decode(decryptWithPbe("abc123", cipher, jasypt))).toBe(
      "hello 世界",
    );
    expect(
      decoder.decode(
        decryptWithPbe(
          "abc123",
          encryptWithPbe("abc123", encoder.encode("bytes"), jasypt),
          jasypt,
        ),
      ),
    ).toBe("bytes");
  });

  it("多分组明文按 16 字节补齐", () => {
    expect(encryptWithPbe("abc123", "a".repeat(33), jasypt)).toHaveLength(
      16 + 16 + 48,
    );
  });

  it("每次加密使用随机 salt 与 IV，密文不同", () => {
    const first = encryptWithPbe("abc123", "hello", jasypt);
    const second = encryptWithPbe("abc123", "hello", jasypt);
    expect(first).not.toEqual(second);
    expect(decoder.decode(decryptWithPbe("abc123", second, jasypt))).toBe(
      "hello",
    );
  });

  it("支持自定义 salt 长度", () => {
    const options = pbeSha512Aes256CryptoOptions({
      iterations: 1000,
      saltLength: 8,
    });
    const cipher = encryptWithPbe("abc123", "hello", options);
    expect(cipher).toHaveLength(8 + 16 + 16);
    expect(decoder.decode(decryptWithPbe("abc123", cipher, options))).toBe(
      "hello",
    );
  });

  it("与 encodeBase64 / decodeBase64 组合成文本形态", () => {
    const cipher = encodeBase64(encryptWithPbe("abc123", "hello", jasypt));
    expect(cipher).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(
      decoder.decode(decryptWithPbe("abc123", decodeBase64(cipher), jasypt)),
    ).toBe("hello");
  });

  it("与 encodeHexString / decodeHex 组合成十六进制形态", () => {
    const cipher = encodeHexString(encryptWithPbe("abc123", "hello", jasypt));
    expect(cipher).toMatch(/^[0-9a-f]{96}$/);
    expect(
      decoder.decode(decryptWithPbe("abc123", decodeHex(cipher), jasypt)),
    ).toBe("hello");
  });

  it("可解密 Java jasypt 的密文", () => {
    const cipher = decodeBase64(JASYPT_CIPHER);
    expect(cipher).toHaveLength(48);
    const options = pbeSha512Aes256CryptoOptions({ iterations: 10000 });
    expect(decoder.decode(decryptWithPbe("abc123", cipher, options))).toBe(
      "hello 世界",
    );
  });

  it("口令、迭代次数或 salt 长度不一致时抛 Error", () => {
    const cipher = encryptWithPbe("abc123", "hello", jasypt);
    expect(() => decryptWithPbe("wrong", cipher, jasypt)).toThrow(
      /PBE 解密失败/,
    );
    expect(() =>
      decryptWithPbe(
        "abc123",
        cipher,
        pbeSha512Aes256CryptoOptions({ iterations: 999 }),
      ),
    ).toThrow(/PBE 解密失败/);
    expect(() =>
      decryptWithPbe(
        "abc123",
        cipher,
        pbeSha512Aes256CryptoOptions({ iterations: 1000, saltLength: 8 }),
      ),
    ).toThrow(Error);
  });

  it("密文长度不足时抛 RangeError", () => {
    expect(() => decryptWithPbe("abc123", new Uint8Array(0), jasypt)).toThrow(
      RangeError,
    );
    expect(() => decryptWithPbe("abc123", new Uint8Array(32), jasypt)).toThrow(
      RangeError,
    );
    expect(() => decryptWithPbe("abc123", new Uint8Array(32), jasypt)).toThrow(
      "至少为 33 字节",
    );
  });

  it("参数不是正整数时抛 RangeError", () => {
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, iterations: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, iterations: 1.5 }),
    ).toThrow(RangeError);
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, saltLength: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, keyLength: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, ivLength: -1 }),
    ).toThrow(RangeError);
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, tagLength: 1.5 }),
    ).toThrow(RangeError);
    expect(() =>
      decryptWithPbe("abc123", new Uint8Array(48), {
        ...jasypt,
        iterations: -1,
      }),
    ).toThrow(RangeError);
  });

  it("可换 AES-128-CBC", () => {
    const options = { ...jasypt, keyLength: 16 };
    const cipher = encryptWithPbe("abc123", "hello", options);
    expect(cipher).toHaveLength(16 + 16 + 16);
    expect(decoder.decode(decryptWithPbe("abc123", cipher, options))).toBe(
      "hello",
    );
  });

  it("可换 AES-256-GCM，标签接在密文之后", () => {
    const options = {
      ...jasypt,
      cipher: "AES-GCM" as const,
      ivLength: 12,
      tagLength: 16,
    };
    const cipher = encryptWithPbe("abc123", "hello", options);
    expect(cipher).toHaveLength(16 + 12 + 5 + 16);
    expect(decoder.decode(decryptWithPbe("abc123", cipher, options))).toBe(
      "hello",
    );

    const tampered = new Uint8Array(cipher);
    tampered[cipher.length - 1] = (tampered[cipher.length - 1] ?? 0) ^ 0xff;
    expect(() => decryptWithPbe("abc123", tampered, options)).toThrow(
      /PBE 解密失败/,
    );
  });

  it("认证模式漏掉 tagLength 时解密失败", () => {
    const options = { ...jasypt, cipher: "AES-GCM" as const, ivLength: 12 };
    const cipher = encryptWithPbe("abc123", "hello", options);
    expect(() => decryptWithPbe("abc123", cipher, options)).toThrow(Error);
  });

  it("算法与密钥长度不匹配时抛 Error", () => {
    expect(() =>
      encryptWithPbe("abc123", "hello", { ...jasypt, keyLength: 20 }),
    ).toThrow(/无法用当前密钥初始化/);
  });
});
