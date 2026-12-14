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

import type { RsaPrivateKey, RsaPublicKey } from "./crypto";
import { parseRsaPrivateKey, parseRsaPublicKey } from "./crypto";
import { sha224, sha256, sha384, sha512 } from "./digest";

/**
 * 签名算法名。
 *
 * 写成「摘要 + withRSA」：`"SHA256withRSA"` 表示 SHA-256 摘要配 PKCS#1 v1.5 填充，
 * 与 RSA 加密的填充方案无关。
 */
export type RsaSignatureAlgorithm =
  "SHA224withRSA" | "SHA256withRSA" | "SHA384withRSA" | "SHA512withRSA";

/**
 * 默认签名算法。
 *
 * {@link signWithRsa} 与 {@link verifyWithRsa} 省略 `algorithm` 时取该值。默认值同时
 * 作用于签名与验签，改动后省略参数的既有签名将验签失败。
 */
export const DEFAULT_RSA_SIGNATURE_ALGORITHM: RsaSignatureAlgorithm =
  "SHA256withRSA" as const;

/**
 * 算法名到摘要函数与 `pki.oids` 键名的映射。
 *
 * `name` 必须是 `node-forge` 的 `pki.oids` 键名：forge 用它查 OID 拼 DigestInfo，
 * 名字不在表内会抛 `Unknown message digest algorithm`。这份映射同时是算法名的运行时
 * 校验依据。
 */
const DIGEST_ALGORITHMS: Record<
  RsaSignatureAlgorithm,
  {
    readonly name: string;
    readonly digest: (data: Uint8Array | string) => Uint8Array;
  }
> = {
  SHA224withRSA: { name: "sha224", digest: sha224 },
  SHA256withRSA: { name: "sha256", digest: sha256 },
  SHA384withRSA: { name: "sha384", digest: sha384 },
  SHA512withRSA: { name: "sha512", digest: sha512 },
} as const;

/**
 * 判断入参是二进制数据而不是已解析的密钥对象。
 *
 * 其它 realm 的 `Uint8Array` 与 `DataView` 构造器不同源，`instanceof` 会失配，故按
 * 视图判断。
 */
function isBytes(value: object): value is Uint8Array | ArrayBuffer {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

/**
 * 把字节序列转成 forge 接受的二进制字符串，每字节对应一个码元。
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
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

/**
 * 按算法名计算摘要，返回字节序列。字符串入参由 `./digest` 按 UTF-8 编码。
 *
 * 参数类型已收窄到四种算法，此判断只在运行时生效，用于拦截 JS 调用方传入的越界值。
 */
function digestOf(
  algorithm: RsaSignatureAlgorithm,
  data: Uint8Array | string,
): Uint8Array {
  const entry = DIGEST_ALGORITHMS[algorithm];
  if (!entry) {
    throw new RangeError(`不支持的签名算法：${algorithm}`);
  }
  return entry.digest(data);
}

/**
 * 构造 forge 签名接口需要的摘要对象。
 *
 * 摘要已提前算完，对象只实现 forge 用到的两个成员：`algorithm` 供它查 OID，
 * `digest()` 返回摘要字节。该对象不具备 `MessageDigest` 的完整接口，类型断言仅用于
 * 满足 forge 的形参声明，不改变运行时行为。
 */
function toMessageDigest(
  algorithm: RsaSignatureAlgorithm,
  data: Uint8Array | string,
): forge.md.MessageDigest {
  const hash = digestOf(algorithm, data);
  return {
    algorithm: DIGEST_ALGORITHMS[algorithm].name,
    digest: () => forge.util.createBuffer(bytesToBinaryString(hash)),
  } as unknown as forge.md.MessageDigest;
}

/**
 * 把密钥入参统一成公钥对象，文本与字节序列交给 `parseRsaPublicKey` 解析。
 */
function resolvePublicKey(key: RsaPublicKey): forge.pki.rsa.PublicKey {
  return typeof key === "string" || isBytes(key) ? parseRsaPublicKey(key) : key;
}

/**
 * 把密钥入参统一成私钥对象，文本与字节序列交给 `parseRsaPrivateKey` 解析。
 */
function resolvePrivateKey(key: RsaPrivateKey): forge.pki.rsa.PrivateKey {
  return typeof key === "string" || isBytes(key)
    ? parseRsaPrivateKey(key)
    : key;
}

/**
 * 用指定算法签名，返回字节序列。
 *
 * 填充为 PKCS#1 v1.5，DigestInfo 的 OID 取自算法名对应的摘要。签名不使用随机数，同
 * 一密钥、同一数据、同一算法产出的签名逐字节相同。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待签数据，字符串按 UTF-8 编码
 * @param algorithm - 签名算法名，省略时取 {@link DEFAULT_RSA_SIGNATURE_ALGORITHM}
 * @returns 签名字节序列，长度等于密钥字节数
 * @throws {Error} 私钥无法解析
 * @throws {Error} 密钥过短，DigestInfo 放不进 PKCS#1 v1.5 的编码块
 * @throws {RangeError} 算法名不在 `DIGEST_ALGORITHMS` 覆盖范围
 *
 * @example
 * ```ts
 * const privateKey = parseRsaPrivateKey(privateKeyPem);
 * const signature = signWithRsa(privateKey, "hello");
 * verifyWithRsa(parseRsaPublicKey(publicKeyPem), "hello", signature); // true
 * ```
 */
export function signWithRsa(
  privateKey: RsaPrivateKey,
  data: Uint8Array | string,
  algorithm: RsaSignatureAlgorithm = DEFAULT_RSA_SIGNATURE_ALGORITHM,
): Uint8Array {
  return binaryStringToBytes(
    resolvePrivateKey(privateKey).sign(toMessageDigest(algorithm, data)),
  );
}

/**
 * 用指定算法验签，返回结果而不抛签名相关的异常。
 *
 * 除公钥解析失败与算法名越界外，模幂与 DigestInfo 校验过程中的任何异常都归为
 * `false`，调用方无须再包一层 try。
 *
 * `algorithm` 只决定摘要，签名端与验签端须取同一算法名；省略时两侧都落到
 * {@link DEFAULT_RSA_SIGNATURE_ALGORITHM}。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待验数据，字符串按 UTF-8 编码
 * @param signature - 签名字节序列
 * @param algorithm - 签名算法名，省略时取 {@link DEFAULT_RSA_SIGNATURE_ALGORITHM}
 * @returns 签名与数据匹配时为 `true`
 * @throws {Error} 公钥无法解析
 * @throws {RangeError} 算法名不在 `DIGEST_ALGORITHMS` 覆盖范围
 *
 * @example
 * ```ts
 * const signature = signWithRsa(privateKey, "hello");
 * verifyWithRsa(publicKey, "hello", signature); // true
 * verifyWithRsa(publicKey, "hello", signature, "SHA512withRSA"); // false
 * ```
 */
export function verifyWithRsa(
  publicKey: RsaPublicKey,
  data: Uint8Array | string,
  signature: Uint8Array,
  algorithm: RsaSignatureAlgorithm = DEFAULT_RSA_SIGNATURE_ALGORITHM,
): boolean {
  const digest = bytesToBinaryString(digestOf(algorithm, data));
  const key = resolvePublicKey(publicKey);
  try {
    return key.verify(digest, bytesToBinaryString(signature));
  } catch {
    return false;
  }
}
