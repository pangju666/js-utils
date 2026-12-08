/*
 *   Copyright 2026 pangju666
 *
 *    Licensed under the Apache License, Version 2.0 (the "License");
 *    you may not use this file except in compliance with the License.
 *    You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *    Unless required by applicable law or agreed to in writing, software
 *    distributed under the License is distributed on an "AS IS" BASIS,
 *    WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *    See the License for the specific language governing permissions and
 *    limitations under the License.
 */

import forge from "node-forge";

import { decodeBase64 } from "./encoding";

/** 公钥，接受 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象。 */
export type RsaPublicKey =
  string | Uint8Array | ArrayBuffer | forge.pki.rsa.PublicKey;

/** 私钥，接受 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象。 */
export type RsaPrivateKey =
  string | Uint8Array | ArrayBuffer | forge.pki.rsa.PrivateKey;

/** 支持的密钥长度。 */
const RSA_KEY_BITS = [1024, 2048, 4096] as const;

/** 密钥长度取值。 */
export type RsaKeyBits = (typeof RSA_KEY_BITS)[number];

/** RSA 密钥对。 */
export interface RsaKeyPair {
  publicKey: forge.pki.rsa.PublicKey;
  privateKey: forge.pki.rsa.PrivateKey;
}

/* -------------------- 二进制转换 -------------------- */

/** 字符串转 UTF-8 字节用的编码器。 */
const utf8Encoder = new TextEncoder();

/**
 * 把字节序列转成 forge 接受的二进制字符串，每个字节对应一个码元。
 */
function bytesToBinaryString(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return text;
}

/**
 * 把 forge 返回的二进制字符串还原成字节序列。
 */
function binaryStringToBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i);
  }
  return bytes;
}

/**
 * 判断入参是二进制数据而不是已解析的密钥对象。
 *
 * jsdom、Worker 等不同 realm 的 `Uint8Array` 构造器不同源，`instanceof` 会失配，
 * 故按视图判断。
 */
function isBytes(value: object): value is Uint8Array | ArrayBuffer {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

/**
 * 把二进制入参统一成 `Uint8Array`。
 *
 * 其它 realm 的 `Uint8Array` 与 `DataView` 在这里按底层缓冲区重新包装，不复制数据。
 */
function toUint8Array(
  value: Uint8Array | ArrayBuffer | ArrayBufferView,
): Uint8Array {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

/**
 * 把明文统一成字节序列，字符串按 UTF-8 编码。
 */
function toBytes(plaintext: Uint8Array | ArrayBuffer | string): Uint8Array {
  return typeof plaintext === "string"
    ? utf8Encoder.encode(plaintext)
    : toUint8Array(plaintext);
}

/**
 * 把密钥入参还原成 DER 二进制字符串。
 *
 * 字节序列直接使用，文本按 Base64 解码，带 PEM 头尾时先剥离。
 */
function toDerBinary(key: Uint8Array | ArrayBuffer | string): string {
  if (typeof key !== "string") {
    return bytesToBinaryString(toUint8Array(key));
  }
  const body = key.includes("-----BEGIN")
    ? key.replace(/-----[^-]+-----/g, "")
    : key;
  return bytesToBinaryString(decodeBase64(body));
}

/**
 * 把密钥入参统一成公钥对象。
 *
 * 文本与字节序列交给 `parseRsaPublicKey` 解析，密钥对象原样返回。
 */
function resolvePublicKey(key: RsaPublicKey): forge.pki.rsa.PublicKey {
  return typeof key === "string" || isBytes(key) ? parseRsaPublicKey(key) : key;
}

/**
 * 把密钥入参统一成私钥对象。
 *
 * 文本与字节序列交给 `parseRsaPrivateKey` 解析，密钥对象原样返回。
 */
function resolvePrivateKey(key: RsaPrivateKey): forge.pki.rsa.PrivateKey {
  return typeof key === "string" || isBytes(key)
    ? parseRsaPrivateKey(key)
    : key;
}

/* -------------------- 填充配置 -------------------- */

/**
 * OAEP 的填充参数。
 *
 * `md` 与 `mgf1.md` 是带内部状态的摘要实例，每次加密或解密须新建，
 * 跨调用复用会算出错误的掩码。
 */
export interface OaepSchemeOptions {
  /** 主摘要。 */
  md: forge.md.MessageDigest;
  /** MGF1 使用的摘要。 */
  mgf1: { md: forge.md.MessageDigest };
  /** OAEP 标签，省略等同于空串。 */
  label?: string;
}

/**
 * RSA 的填充配置。
 *
 * 省略 `scheme` 时按 PKCS#1 v1.5 处理；OAEP 必须同时给出 `schemeOptions`，
 * 否则会落到 forge 默认的 OAEP-SHA1。
 */
export type RsaCryptoOptions =
  | { scheme?: "RSAES-PKCS1-V1_5"; schemeOptions?: undefined }
  | { scheme: "RSA-OAEP"; schemeOptions: OaepSchemeOptions };

/**
 * PKCS#1 v1.5 的填充配置。
 *
 * 无需附加参数。
 *
 * @returns 填充配置对象
 */
export function pkcs1V15CryptoOptions(): RsaCryptoOptions {
  return { scheme: "RSAES-PKCS1-V1_5", schemeOptions: undefined };
}

/**
 * OAEP 的填充配置：主摘要 SHA-256，MGF1 摘要 SHA-1。
 *
 * Node、OpenSSL 与 WebCrypto 的 `RSA-OAEP` 把 MGF1 摘要固定为主摘要，与这些实现
 * 互通时改用 {@link oaepSha256CryptoOptions}。
 *
 * @returns 填充配置对象，摘要实例每次调用新建
 */
export function oaepSha256Mgf1Sha1CryptoOptions(): RsaCryptoOptions {
  return {
    scheme: "RSA-OAEP",
    schemeOptions: {
      md: forge.md.sha256.create(),
      mgf1: { md: forge.md.sha1.create() },
    },
  };
}

/**
 * OAEP 的填充配置：主摘要与 MGF1 摘要均为 SHA-256。
 *
 * 与 Node `crypto.publicEncrypt` 的 `oaepHash: "sha256"` 及 WebCrypto 的 `RSA-OAEP`
 * 一致。对端可单独配置 MGF1 时，其 MGF1 摘要也须取 SHA-256。
 *
 * @returns 填充配置对象，摘要实例每次调用新建
 */
export function oaepSha256CryptoOptions(): RsaCryptoOptions {
  return {
    scheme: "RSA-OAEP",
    schemeOptions: {
      md: forge.md.sha256.create(),
      mgf1: { md: forge.md.sha256.create() },
    },
  };
}

/* -------------------- 密钥生成 -------------------- */

/**
 * 生成 RSA 密钥对。
 *
 * 公开指数固定为 65537。2048 位耗时约 50 ms，4096 位在 150 至 1300 ms 之间波动，
 * 中位数约 600 ms，波动来自素数搜索的随机性。生成过程同步执行，会占用调用线程。
 *
 * @param bits - 密钥位数，取 1024、2048、4096，省略时取 2048
 * @returns 公钥与私钥对象
 * @throws {RangeError} 位数不是 1024、2048、4096
 *
 * @example
 * ```ts
 * const { publicKey, privateKey } = generateRsaKeyPair();
 * const cipher = encryptWithOaep(publicKey, "hello");
 * new TextDecoder().decode(decryptWithOaep(privateKey, cipher));  // "hello"
 * ```
 */
export function generateRsaKeyPair(bits: RsaKeyBits = 2048): RsaKeyPair {
  if (!RSA_KEY_BITS.includes(bits)) {
    throw new RangeError(`密钥位数只支持 1024、2048、4096，收到 ${bits}`);
  }
  const keyPair = forge.pki.rsa.generateKeyPair({ bits, e: 0x10001 });
  return { publicKey: keyPair.publicKey, privateKey: keyPair.privateKey };
}

/* -------------------- 密钥解析 -------------------- */

/**
 * 解析 RSA 公钥。
 *
 * 接受 X.509 SubjectPublicKeyInfo 与 PKCS#1 RSAPublicKey 两种 DER 编码。
 *
 * @param key - DER 字节序列或 Base64 文本，文本带 PEM 头尾时先剥离
 * @returns 公钥对象，可重复传给加解密函数
 * @throws {Error} Base64 无法解码
 * @throws {Error} DER 结构不是 RSA 公钥，或模数位数小于 512
 *
 * @example
 * ```ts
 * const publicKey = parseRsaPublicKey(publicKeyDer);
 * encryptWithOaep(publicKey, "hello");
 * ```
 */
export function parseRsaPublicKey(
  key: Uint8Array | ArrayBuffer | string,
): forge.pki.rsa.PublicKey {
  let publicKey: forge.pki.rsa.PublicKey;
  try {
    publicKey = forge.pki.publicKeyFromAsn1(
      forge.asn1.fromDer(toDerBinary(key)),
    );
  } catch (error) {
    throw new Error("DER 结构不是 RSA 公钥", { cause: error });
  }
  if (!publicKey.n || publicKey.n.bitLength() < 512) {
    throw new Error("DER 结构不是 RSA 公钥");
  }
  return publicKey;
}

/**
 * 解析 RSA 私钥。
 *
 * 接受 PKCS#8 PrivateKeyInfo 与 PKCS#1 RSAPrivateKey 两种 DER 编码。
 *
 * @param key - DER 字节序列或 Base64 文本，文本带 PEM 头尾时先剥离
 * @returns 私钥对象，可重复传给加解密函数
 * @throws {Error} Base64 无法解码
 * @throws {Error} DER 结构不是 RSA 私钥
 *
 * @example
 * ```ts
 * const privateKey = parseRsaPrivateKey(privateKeyDer);
 * decryptWithOaep(privateKey, cipher);
 * ```
 */
export function parseRsaPrivateKey(
  key: Uint8Array | ArrayBuffer | string,
): forge.pki.rsa.PrivateKey {
  let privateKey: forge.pki.rsa.PrivateKey;
  try {
    privateKey = forge.pki.privateKeyFromAsn1(
      forge.asn1.fromDer(toDerBinary(key)),
    );
  } catch (error) {
    throw new Error("DER 结构不是 RSA 私钥", { cause: error });
  }
  if (!privateKey.n || privateKey.n.bitLength() < 512) {
    throw new Error("DER 结构不是 RSA 私钥");
  }
  return privateKey;
}

/* -------------------- 密钥导出 -------------------- */

/**
 * 导出 RSA 公钥。
 *
 * 输出 X.509 SubjectPublicKeyInfo 的 DER 经 Base64 包装后的 PEM 文本，每行 64 个
 * 字符，行尾为 LF。文本可以原样交给 `parseRsaPublicKey` 读回。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @returns PEM 文本，以 `-----BEGIN PUBLIC KEY-----` 开头
 * @throws {Error} 公钥无法解析
 *
 * @example
 * ```ts
 * const { publicKey } = generateRsaKeyPair();
 * const pem = exportRsaPublicKey(publicKey);
 * parseRsaPublicKey(pem).n.bitLength();  // 2048
 * ```
 */
export function exportRsaPublicKey(publicKey: RsaPublicKey): string {
  const der = forge.asn1
    .toDer(forge.pki.publicKeyToAsn1(resolvePublicKey(publicKey)))
    .getBytes();
  return forge.pem
    .encode({ type: "PUBLIC KEY", body: der })
    .replace(/\r\n/g, "\n");
}

/**
 * 导出 RSA 私钥。
 *
 * 输出 PKCS#8 PrivateKeyInfo 的 DER 经 Base64 包装后的 PEM 文本，每行 64 个字符，
 * 行尾为 LF。文本可以原样交给 `parseRsaPrivateKey` 读回。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @returns PEM 文本，以 `-----BEGIN PRIVATE KEY-----` 开头
 * @throws {Error} 私钥无法解析
 *
 * @example
 * ```ts
 * const { privateKey } = generateRsaKeyPair();
 * const pem = exportRsaPrivateKey(privateKey);
 * parseRsaPrivateKey(pem).n.bitLength();  // 2048
 * ```
 */
export function exportRsaPrivateKey(privateKey: RsaPrivateKey): string {
  const pkcs8 = forge.pki.wrapRsaPrivateKey(
    forge.pki.privateKeyToAsn1(resolvePrivateKey(privateKey)),
  );
  const der = forge.asn1.toDer(pkcs8).getBytes();
  return forge.pem
    .encode({ type: "PRIVATE KEY", body: der })
    .replace(/\r\n/g, "\n");
}

/* -------------------- 加解密 -------------------- */

/**
 * 使用 RSA 加密，填充方案由 `options` 决定，返回字节序列。
 *
 * 密文字节数等于密钥长度。`options` 省略时按 PKCS#1 v1.5 处理。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @param options - 填充配置，取 `pkcs1V15CryptoOptions()` 或两个 OAEP 预设之一
 * @returns 密文字节序列
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过当前填充允许的长度，PKCS#1 v1.5 为密钥字节数减 11，
 * OAEP-SHA256 为密钥字节数减 66
 *
 * @example
 * ```ts
 * const cipher = encryptWithRsa(publicKeyPem, "hello", oaepSha256CryptoOptions());
 * new TextDecoder().decode(decryptWithRsa(privateKeyPem, cipher, oaepSha256CryptoOptions()));
 * ```
 */
export function encryptWithRsa(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | ArrayBuffer | string,
  options: RsaCryptoOptions = pkcs1V15CryptoOptions(),
): Uint8Array {
  const cipher = resolvePublicKey(publicKey).encrypt(
    bytesToBinaryString(toBytes(plaintext)),
    options.scheme,
    options.schemeOptions,
  );
  return binaryStringToBytes(cipher);
}

/**
 * 使用 RSA 解密，填充方案由 `options` 决定，返回字节序列。
 *
 * `options` 省略时按 PKCS#1 v1.5 处理，取值须与加密端一致。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 密文字节序列
 * @param options - 填充配置，须与加密端相同
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败，或摘要、MGF1 摘要与加密端不一致
 *
 * @example
 * ```ts
 * const plain = decryptWithRsa(privateKeyPem, cipher, oaepSha256CryptoOptions());
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function decryptWithRsa(
  privateKey: RsaPrivateKey,
  ciphertext: Uint8Array | ArrayBuffer,
  options: RsaCryptoOptions = pkcs1V15CryptoOptions(),
): Uint8Array {
  const plain = resolvePrivateKey(privateKey).decrypt(
    bytesToBinaryString(toUint8Array(ciphertext)),
    options.scheme,
    options.schemeOptions,
  );
  return binaryStringToBytes(plain);
}

/**
 * 使用 PKCS#1 v1.5 填充加密，返回字节序列。
 *
 * 等价于 `encryptWithRsa(publicKey, plaintext, pkcs1V15CryptoOptions())`。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 密文字节序列
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 11
 *
 * @example
 * ```ts
 * const cipher = encryptWithPkcs1V15(publicKeyPem, "hello");
 * new TextDecoder().decode(decryptWithPkcs1V15(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function encryptWithPkcs1V15(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | ArrayBuffer | string,
): Uint8Array {
  return encryptWithRsa(publicKey, plaintext, pkcs1V15CryptoOptions());
}

/**
 * 使用 PKCS#1 v1.5 填充解密，返回字节序列。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 密文字节序列
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * const plain = decryptWithPkcs1V15(privateKeyPem, cipher);
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function decryptWithPkcs1V15(
  privateKey: RsaPrivateKey,
  ciphertext: Uint8Array | ArrayBuffer,
): Uint8Array {
  return decryptWithRsa(privateKey, ciphertext, pkcs1V15CryptoOptions());
}

/**
 * 使用 OAEP 填充加密，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。密文字节数等于密钥长度。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 密文字节序列
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 66
 *
 * @example
 * ```ts
 * const cipher = encryptWithOaep(publicKeyPem, "hello");
 * new TextDecoder().decode(decryptWithOaep(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function encryptWithOaep(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | ArrayBuffer | string,
): Uint8Array {
  return encryptWithRsa(
    publicKey,
    plaintext,
    oaepSha256Mgf1Sha1CryptoOptions(),
  );
}

/**
 * 使用 OAEP 填充解密，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 密文字节序列
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * const plain = decryptWithOaep(privateKeyPem, cipher);
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function decryptWithOaep(
  privateKey: RsaPrivateKey,
  ciphertext: Uint8Array | ArrayBuffer,
): Uint8Array {
  return decryptWithRsa(
    privateKey,
    ciphertext,
    oaepSha256Mgf1Sha1CryptoOptions(),
  );
}

/* -------------------- PBE -------------------- */

/** PBE 预设使用的密钥字节长度，AES-256 取 32。 */
const PBE_KEY_LENGTH = 32;

/** PBE 预设使用的 IV 字节长度，AES 分组长度固定为 16。 */
const PBE_IV_LENGTH = 16;

/** PBE 预设使用的 salt 默认字节长度。 */
const PBE_DEFAULT_SALT_LENGTH = 16;

/**
 * 默认 PBE 参数：PBKDF2-HMAC-SHA512 派生密钥，AES-256-CBC 加密，迭代 1000 次，
 * salt 16 字节。
 *
 * {@link encryptWithPbe} 与 {@link decryptWithPbe} 省略 `options` 时使用该配置。
 * 迭代 1000 次与迭代次数较低的历史数据对齐，新数据宜显式传入更高的次数。
 *
 * 对象已冻结，字段重赋值在编译期与运行期都被拒绝。`md` 是 forge 的摘要实例，
 * 冻结不覆盖其内部状态，调用方仍不得对其调用 `digest()`，否则后续派生结果受影响。
 */
export const DEFAULT_PBE_CRYPTO_OPTIONS: Readonly<PbeCryptoOptions> =
  Object.freeze(pbeSha512Aes256CryptoOptions({ iterations: 1000 }));

/**
 * PBE 预设的入参。
 */
export interface PbeOptions {
  /** PBKDF2 迭代次数，加解密两端须取值一致，默认 1000。 */
  iterations: number;
  /** salt 字节长度，默认 16，加解密两端须取值一致。 */
  saltLength?: number;
}

/**
 * 口令派生与对称加密的完整参数。
 *
 * 预设 {@link pbeSha512Aes256CryptoOptions} 给出 PBKDF2-HMAC-SHA512 与 AES-256-CBC
 * 的组合。换算法时逐项修改：`cipher` 取 forge 支持的其它模式，`keyLength` 随之取
 * 16、24 或 32，`md` 换成 `forge.md.sha256.create()` 等。认证模式（`"AES-GCM"`）
 * 另需给出 `tagLength`，并把 `ivLength` 取 12。
 */
export interface PbeCryptoOptions {
  /** forge 的加密算法名，如 `"AES-CBC"`、`"AES-GCM"`。 */
  cipher: forge.cipher.Algorithm;
  /** 派生密钥的字节长度：AES-128 取 16、AES-192 取 24、AES-256 取 32。 */
  keyLength: number;
  /** PBKDF2 使用的摘要。 */
  md: forge.md.MessageDigest;
  /** IV 字节长度，CBC 取 16，GCM 取 12。 */
  ivLength: number;
  /** 认证模式（如 `"AES-GCM"`）的认证标签字节数，CBC 等非认证模式省略。 */
  tagLength?: number;
  /** PBKDF2 迭代次数，加解密两端须取值一致。 */
  iterations: number;
  /** salt 字节长度，加解密两端须取值一致。 */
  saltLength: number;
}

/**
 * PBE 预设：PBKDF2-HMAC-SHA512 派生 AES-256-CBC 密钥。
 *
 * 密文布局为 `salt || iv || 密文`，Base64 编码后为常见的口令加密文本形态。
 *
 * @param options - 迭代次数与 salt 长度
 * @returns 完整的 PBE 参数，可直接传给 {@link encryptWithPbe}
 *
 * @example
 * ```ts
 * const options = pbeSha512Aes256CryptoOptions({ iterations: 10000 });
 * const cipher = encodeBase64(encryptWithPbe("abc123", "hello", options));
 * ```
 */
export function pbeSha512Aes256CryptoOptions(
  options: PbeOptions,
): PbeCryptoOptions {
  return {
    cipher: "AES-CBC",
    keyLength: PBE_KEY_LENGTH,
    md: forge.md.sha512.create(),
    ivLength: PBE_IV_LENGTH,
    iterations: options.iterations,
    saltLength: options.saltLength ?? PBE_DEFAULT_SALT_LENGTH,
  };
}

/**
 * 校验参数是正整数。
 */
function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name}必须是正整数，收到 ${value}`);
  }
}

/**
 * 校验派生与加密参数。
 */
function assertPbeCryptoOptions(options: PbeCryptoOptions): void {
  assertPositiveInteger(options.iterations, "迭代次数");
  assertPositiveInteger(options.saltLength, "salt 长度");
  assertPositiveInteger(options.keyLength, "密钥长度");
  assertPositiveInteger(options.ivLength, "IV 长度");
  if (options.tagLength !== undefined) {
    assertPositiveInteger(options.tagLength, "认证标签长度");
  }
}

/**
 * 生成指定长度的随机字节序列。
 */
function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * 用 PBKDF2 从口令派生对称密钥，返回 forge 需要的二进制字符串。
 *
 * forge 的口令与 salt 入参均为二进制字符串，口令须先按 UTF-8 编码。
 */
function derivePbeKey(
  password: string,
  salt: Uint8Array,
  options: PbeCryptoOptions,
): string {
  return forge.pkcs5.pbkdf2(
    bytesToBinaryString(utf8Encoder.encode(password)),
    bytesToBinaryString(salt),
    options.iterations,
    options.keyLength,
    options.md,
  );
}

/**
 * 初始化 forge 密码器。
 *
 * 算法与密钥长度不匹配时，forge 抛出的错误不带算法名，这里统一包装。
 */
function createPbeCipher(
  algorithm: forge.cipher.Algorithm,
  key: string,
  mode: "encrypt" | "decrypt",
): forge.cipher.BlockCipher {
  try {
    return mode === "encrypt"
      ? forge.cipher.createCipher(algorithm, key)
      : forge.cipher.createDecipher(algorithm, key);
  } catch (error) {
    throw new Error(`${algorithm} 无法用当前密钥初始化，请检查算法与密钥长度`, {
      cause: error,
    });
  }
}

/**
 * 读出认证标签。
 *
 * 标签与密文分处两个缓冲区，CBC 等非认证模式的 `mode` 上没有 `tag`。
 */
function readAuthTag(cipher: forge.cipher.BlockCipher): Uint8Array {
  const tag = cipher.mode.tag;
  if (!tag) {
    throw new Error("当前加密模式没有认证标签，请去掉 tagLength");
  }
  return binaryStringToBytes(tag.getBytes());
}

/**
 * 用 PBE 加密，返回字节序列。
 *
 * 输出为 `salt || iv || 密文[ || 认证标签]`，认证标签只在 `tagLength` 给出时追加。
 * 预设 {@link pbeSha512Aes256CryptoOptions} 的输出经 `encodeBase64` 编码后即为常见的
 * 口令加密文本形态。
 *
 * 派生为同步纯 JS 计算，耗时随迭代次数线性增长，10000 次约 150 ms，1000 次约 16 ms。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @param options - 派生与加密参数，省略时取默认参数（迭代 1000 次）
 * @returns 密文字节序列，长度为 salt、iv、密文与可选标签之和
 * @throws {RangeError} 迭代次数、salt、密钥、IV 或标签长度不是正整数
 * @throws {Error} 算法与密钥长度不匹配，或认证模式未给 `tagLength`
 *
 * @example
 * ```ts
 * const options = pbeSha512Aes256CryptoOptions({ iterations: 10000 });
 * const cipher = encryptWithPbe("abc123", "hello", options);
 * new TextDecoder().decode(decryptWithPbe("abc123", cipher, options));  // "hello"
 * ```
 */
export function encryptWithPbe(
  password: string,
  plaintext: Uint8Array | ArrayBuffer | string,
  options: PbeCryptoOptions = DEFAULT_PBE_CRYPTO_OPTIONS,
): Uint8Array {
  assertPbeCryptoOptions(options);
  const { cipher: algorithm, ivLength, saltLength, tagLength } = options;
  const salt = randomBytes(saltLength);
  const iv = randomBytes(ivLength);
  const cipher = createPbeCipher(
    algorithm,
    derivePbeKey(password, salt, options),
    "encrypt",
  );
  cipher.start({ iv: bytesToBinaryString(iv) });
  cipher.update(
    forge.util.createBuffer(bytesToBinaryString(toBytes(plaintext))),
  );
  if (!cipher.finish()) {
    throw new Error(`PBE 加密失败：${algorithm} 未能完成加密`);
  }
  const body = binaryStringToBytes(cipher.output.getBytes());
  const tag = tagLength === undefined ? new Uint8Array(0) : readAuthTag(cipher);
  const result = new Uint8Array(
    saltLength + ivLength + body.length + tag.length,
  );
  result.set(salt, 0);
  result.set(iv, saltLength);
  result.set(body, saltLength + ivLength);
  result.set(tag, saltLength + ivLength + body.length);
  return result;
}

/**
 * 用 PBE 解密，返回字节序列。
 *
 * 入参按 `salt || iv || 密文[ || 认证标签]` 拆解，各段长度取自 `options`。
 * 口令、迭代次数、salt 长度或算法参数任一项与加密端不一致，都表现为校验失败。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param ciphertext - 密文字节序列，布局与 {@link encryptWithPbe} 的输出相同
 * @param options - 派生与加密参数，须与加密端一致，省略时取默认参数
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {RangeError} 迭代次数、salt、密钥、IV 或标签长度不是正整数
 * @throws {RangeError} 密文长度不足以容纳 salt、iv 与至少一个字节的密文
 * @throws {Error} 口令、参数与加密端不一致，或密文被篡改
 *
 * @example
 * ```ts
 * const options = pbeSha512Aes256CryptoOptions({ iterations: 10000 });
 * const plain = decryptWithPbe("abc123", cipher, options);
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function decryptWithPbe(
  password: string,
  ciphertext: Uint8Array | ArrayBuffer,
  options: PbeCryptoOptions = DEFAULT_PBE_CRYPTO_OPTIONS,
): Uint8Array {
  assertPbeCryptoOptions(options);
  const data = toUint8Array(ciphertext);
  const { cipher: algorithm, ivLength, saltLength, tagLength = 0 } = options;
  const offset = saltLength + ivLength;
  const bodyLength = data.length - offset - tagLength;
  if (bodyLength <= 0) {
    throw new RangeError(
      `密文长度至少为 ${offset + tagLength + 1} 字节，收到 ${data.length}`,
    );
  }
  const salt = data.subarray(0, saltLength);
  const iv = data.subarray(saltLength, offset);
  const body = data.subarray(offset, offset + bodyLength);
  const decipher = createPbeCipher(
    algorithm,
    derivePbeKey(password, salt, options),
    "decrypt",
  );
  decipher.start({
    iv: bytesToBinaryString(iv),
    ...(tagLength > 0
      ? {
          tag: forge.util.createBuffer(
            bytesToBinaryString(data.subarray(offset + bodyLength)),
          ),
        }
      : {}),
  });
  decipher.update(forge.util.createBuffer(bytesToBinaryString(body)));
  if (!decipher.finish()) {
    throw new Error(
      "PBE 解密失败：口令、迭代次数、salt 长度或算法参数与加密端不一致",
    );
  }
  return binaryStringToBytes(decipher.output.getBytes());
}