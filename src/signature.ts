/*
 * Copyright 2002-2024 the original author or authors.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { sha224, sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import forge from "node-forge";

import type { RsaPrivateKey, RsaPublicKey } from "./crypto";
import { parseRsaPrivateKey, parseRsaPublicKey } from "./crypto";
import {
  decodeBase64,
  decodeHex,
  encodeBase64,
  encodeHexString,
} from "./encoding";

/** 签名算法名 */
export type RsaSignatureAlgorithm =
  "SHA224withRSA" | "SHA256withRSA" | "SHA384withRSA" | "SHA512withRSA";

/** 签名算法名 */
export const RSA_SIGNATURE_ALGORITHMS = [
  "SHA224withRSA",
  "SHA256withRSA",
  "SHA384withRSA",
  "SHA512withRSA",
] as const satisfies readonly RsaSignatureAlgorithm[];

/** 算法名到摘要实现与 forge 算法标识的映射。 */
const DIGEST_ALGORITHMS: Record<
  RsaSignatureAlgorithm,
  { name: string; digest: (data: Uint8Array) => Uint8Array }
> = {
  SHA224withRSA: { name: "sha224", digest: sha224 },
  SHA256withRSA: { name: "sha256", digest: sha256 },
  SHA384withRSA: { name: "sha384", digest: sha384 },
  SHA512withRSA: { name: "sha512", digest: sha512 },
};

const utf8Encoder = new TextEncoder();

/** 字符串按 UTF-8 编码，字节序列原样返回。 */
function toBytes(data: Uint8Array | string): Uint8Array {
  return typeof data === "string" ? utf8Encoder.encode(data) : data;
}

/** 转换为 forge 接受的二进制字符串，每字节对应一个码元。 */
function bytesToBinaryString(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

/** 将 forge 返回的二进制字符串还原为字节序列。 */
function binaryStringToBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

/** 按算法名计算摘要。 */
function digestOf(
  algorithm: RsaSignatureAlgorithm,
  data: Uint8Array,
): Uint8Array {
  const entry = DIGEST_ALGORITHMS[algorithm];
  if (!entry) {
    throw new RangeError(`不支持的签名算法：${algorithm}`);
  }
  return entry.digest(data);
}

/** 构造 forge 签名接口所需的摘要对象，摘要由 `@noble/hashes` 计算后交给它填充 DigestInfo。 */
function toMessageDigest(
  algorithm: RsaSignatureAlgorithm,
  data: Uint8Array,
): forge.md.MessageDigest {
  const hash = digestOf(algorithm, data);
  return {
    algorithm: DIGEST_ALGORITHMS[algorithm].name,
    digest: () => forge.util.createBuffer(bytesToBinaryString(hash)),
  } as unknown as forge.md.MessageDigest;
}

/** 将密钥入参统一为公钥对象。 */
function resolvePublicKey(key: RsaPublicKey): forge.pki.rsa.PublicKey {
  return typeof key === "string" || key instanceof Uint8Array
    ? parseRsaPublicKey(key)
    : key;
}

/** 将密钥入参统一为私钥对象。 */
function resolvePrivateKey(key: RsaPrivateKey): forge.pki.rsa.PrivateKey {
  return typeof key === "string" || key instanceof Uint8Array
    ? parseRsaPrivateKey(key)
    : key;
}

/**
 * 用指定算法签名，返回字节序列。
 *
 * 填充为 PKCS#1 v1.5，摘要按算法名选取。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待签数据，字符串按 UTF-8 编码
 * @param algorithm - 签名算法名
 * @returns 签名字节序列，长度等于密钥字节数
 * @throws {Error} 私钥无法解析
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * const { privateKey, publicKey } = generateRsaKeyPair();
 * const signature = rsaSign(privateKey, "hello", "SHA256withRSA");
 * rsaVerify(publicKey, "hello", signature, "SHA256withRSA"); // true
 * ```
 */
export function rsaSign(
  privateKey: RsaPrivateKey,
  data: Uint8Array | string,
  algorithm: RsaSignatureAlgorithm,
): Uint8Array {
  const key = resolvePrivateKey(privateKey);
  return binaryStringToBytes(
    key.sign(toMessageDigest(algorithm, toBytes(data))),
  );
}

/**
 * 用指定算法签名，签名以 Base64 文本返回。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待签数据，字符串按 UTF-8 编码
 * @param algorithm - 签名算法名
 * @returns Base64 编码的签名
 * @throws {Error} 私钥无法解析
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * const signature = rsaSignBase64(privateKey, "hello", "SHA256withRSA");
 * rsaVerifyBase64(publicKey, "hello", signature, "SHA256withRSA"); // true
 * ```
 */
export function rsaSignBase64(
  privateKey: RsaPrivateKey,
  data: Uint8Array | string,
  algorithm: RsaSignatureAlgorithm,
): string {
  return encodeBase64(rsaSign(privateKey, data, algorithm));
}

/**
 * 用指定算法签名，签名以小写十六进制文本返回，无前缀，长度为密钥字节数的两倍。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待签数据，字符串按 UTF-8 编码
 * @param algorithm - 签名算法名
 * @returns 十六进制编码的签名
 * @throws {Error} 私钥无法解析
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * const signature = rsaSignHex(privateKey, "hello", "SHA256withRSA");
 * rsaVerifyHex(publicKey, "hello", signature, "SHA256withRSA"); // true
 * ```
 */
export function rsaSignHex(
  privateKey: RsaPrivateKey,
  data: Uint8Array | string,
  algorithm: RsaSignatureAlgorithm,
): string {
  return encodeHexString(rsaSign(privateKey, data, algorithm));
}

/**
 * 用指定算法验签。
 *
 * 签名不匹配、长度不符或填充结构损坏一律返回 `false`，不抛异常。
 * 密钥无法解析时抛出，与签名内容无关的错误不会被吞掉。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待验数据，字符串按 UTF-8 编码
 * @param signature - 签名字节序列
 * @param algorithm - 签名算法名
 * @returns 签名与数据匹配时为 `true`
 * @throws {Error} 公钥无法解析
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * const signature = rsaSign(privateKey, "hello", "SHA256withRSA");
 * rsaVerify(publicKey, "hello", signature, "SHA256withRSA");  // true
 * rsaVerify(publicKey, "hello!", signature, "SHA256withRSA"); // false
 * ```
 */
export function rsaVerify(
  publicKey: RsaPublicKey,
  data: Uint8Array | string,
  signature: Uint8Array,
  algorithm: RsaSignatureAlgorithm,
): boolean {
  const key = resolvePublicKey(publicKey);
  const digest = bytesToBinaryString(digestOf(algorithm, toBytes(data)));
  const verify = key.verify as unknown as (
    digest: string,
    signature: string,
  ) => boolean;
  try {
    return verify(digest, bytesToBinaryString(signature));
  } catch {
    return false;
  }
}

/**
 * 用指定算法验证 Base64 文本签名。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待验数据，字符串按 UTF-8 编码
 * @param signature - Base64 编码的签名
 * @param algorithm - 签名算法名
 * @returns 签名与数据匹配时为 `true`
 * @throws {Error} 公钥无法解析
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * rsaVerifyBase64(publicKey, "hello", signature, "SHA256withRSA");
 * ```
 */
export function rsaVerifyBase64(
  publicKey: RsaPublicKey,
  data: Uint8Array | string,
  signature: string,
  algorithm: RsaSignatureAlgorithm,
): boolean {
  return rsaVerify(publicKey, data, decodeBase64(signature), algorithm);
}

/**
 * 用指定算法验证十六进制文本签名。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param data - 待验数据，字符串按 UTF-8 编码
 * @param signature - 十六进制编码的签名
 * @param algorithm - 签名算法名
 * @returns 签名与数据匹配时为 `true`
 * @throws {Error} 公钥无法解析
 * @throws {Error} 签名含非十六进制字符或长度为奇数
 * @throws {RangeError} 算法名不在支持列表
 *
 * @example
 * ```ts
 * rsaVerifyHex(publicKey, "hello", signature, "SHA256withRSA");
 * ```
 */
export function rsaVerifyHex(
  publicKey: RsaPublicKey,
  data: Uint8Array | string,
  signature: string,
  algorithm: RsaSignatureAlgorithm,
): boolean {
  return rsaVerify(publicKey, data, decodeHex(signature), algorithm);
}
