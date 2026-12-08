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

import { md5 as md5Digest, sha1 as sha1Digest } from "@noble/hashes/legacy.js";
import {
  sha224 as sha224Digest,
  sha256 as sha256Digest,
  sha384 as sha384Digest,
  sha512 as sha512Digest,
  sha512_256 as sha512_256Digest,
} from "@noble/hashes/sha2.js";

import { encodeHexString } from "./encoding";

/** 把字符串按 UTF-8 编码的编码器。 */
const utf8Encoder = new TextEncoder();

/**
 * 把入参统一成字节序列，字符串按 UTF-8 编码。
 */
function toBytes(input: Uint8Array | string): Uint8Array {
  return typeof input === "string" ? utf8Encoder.encode(input) : input;
}

/**
 * 计算 MD5 摘要，返回 16 字节。
 *
 * 仅用于校验和与兼容既有协议，不可用于口令哈希与数字签名。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 16 字节摘要
 *
 * @example
 * ```ts
 * md5("abc").length; // 16
 * ```
 */
export function md5(input: Uint8Array | string): Uint8Array {
  return md5Digest(toBytes(input));
}

/**
 * 计算 MD5 摘要，返回小写十六进制字符串。
 *
 * 输出 32 个字符，无前缀。
 *
 * 仅用于校验和与兼容既有协议，不可用于口令哈希与数字签名。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 32 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * md5Hex("abc"); // "900150983cd24fb0d6963f7d28e17f72"
 * ```
 */
export function md5Hex(input: Uint8Array | string): string {
  return encodeHexString(md5(input));
}

/**
 * 计算 SHA-1 摘要，返回 20 字节。
 *
 * 仅用于校验和与兼容既有协议，不可用于口令哈希与数字签名。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 20 字节摘要
 *
 * @example
 * ```ts
 * sha1("abc").length; // 20
 * ```
 */
export function sha1(input: Uint8Array | string): Uint8Array {
  return sha1Digest(toBytes(input));
}

/**
 * 计算 SHA-1 摘要，返回小写十六进制字符串。
 *
 * 输出 40 个字符，无前缀。
 *
 * 仅用于校验和与兼容既有协议，不可用于口令哈希与数字签名。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 40 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha1Hex("abc"); // "a9993e364706816aba3e25717850c26c9cd0d89d"
 * ```
 */
export function sha1Hex(input: Uint8Array | string): string {
  return encodeHexString(sha1(input));
}

/**
 * 计算 SHA-224 摘要，返回 28 字节。
 *
 * 与 SHA-256 结构相同、初始向量不同，输出为截断的 28 字节，不是 SHA-256 结果的前缀。
 * 2048 位密钥搭配 PKCS#1 v1.5 的签名方案常用该算法。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 28 字节摘要
 *
 * @example
 * ```ts
 * sha224("abc").length; // 28
 * ```
 */
export function sha224(input: Uint8Array | string): Uint8Array {
  return sha224Digest(toBytes(input));
}

/**
 * 计算 SHA-224 摘要，返回小写十六进制字符串。
 *
 * 输出 56 个字符，无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 56 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha224Hex("abc"); // "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7"
 * ```
 */
export function sha224Hex(input: Uint8Array | string): string {
  return encodeHexString(sha224(input));
}

/**
 * 计算 SHA-256 摘要，返回 32 字节。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 32 字节摘要
 *
 * @example
 * ```ts
 * sha256("abc").length; // 32
 * ```
 */
export function sha256(input: Uint8Array | string): Uint8Array {
  return sha256Digest(toBytes(input));
}

/**
 * 计算 SHA-256 摘要，返回小写十六进制字符串。
 *
 * 输出 64 个字符，无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha256Hex("abc"); // "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
 * ```
 */
export function sha256Hex(input: Uint8Array | string): string {
  return encodeHexString(sha256(input));
}

/**
 * 计算 SHA-384 摘要，返回 48 字节。
 *
 * 与 SHA-512 结构相同、初始向量不同，输出为截断的 48 字节，不是 SHA-512 结果的前缀。
 * TLS 的 AES-256-GCM 套件用它做握手消息的 HMAC（1.2）与 HKDF 派生（1.3），JWT 的
 * RS384、HS384 同样指向该算法。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 48 字节摘要
 *
 * @example
 * ```ts
 * sha384("abc").length; // 48
 * ```
 */
export function sha384(input: Uint8Array | string): Uint8Array {
  return sha384Digest(toBytes(input));
}

/**
 * 计算 SHA-384 摘要，返回小写十六进制字符串。
 *
 * 输出 96 个字符，无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 96 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha384Hex("abc");
 * // "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7"
 * ```
 */
export function sha384Hex(input: Uint8Array | string): string {
  return encodeHexString(sha384(input));
}

/**
 * 计算 SHA-512 摘要，返回 64 字节。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 字节摘要
 *
 * @example
 * ```ts
 * sha512("abc").length; // 64
 * ```
 */
export function sha512(input: Uint8Array | string): Uint8Array {
  return sha512Digest(toBytes(input));
}

/**
 * 计算 SHA-512 摘要，返回小写十六进制字符串。
 *
 * 输出 128 个字符，无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 128 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha512Hex("");
 * // "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e"
 * ```
 */
export function sha512Hex(input: Uint8Array | string): string {
  return encodeHexString(sha512(input));
}

/**
 * 计算 SHA-512/256 摘要，返回 32 字节。
 *
 * 与 SHA-512 结构相同，初始向量按 SHA-512/t 规则派生，输出为截断的 32 字节，不是
 * SHA-512 结果的前缀。输出长度与 SHA-256 相同但结果不同，两者不可互换，通信双方须
 * 约定同一算法名。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 32 字节摘要
 *
 * @example
 * ```ts
 * sha512_256("abc").length; // 32
 * ```
 */
export function sha512_256(input: Uint8Array | string): Uint8Array {
  return sha512_256Digest(toBytes(input));
}

/**
 * 计算 SHA-512/256 摘要，返回小写十六进制字符串。
 *
 * 输出 64 个字符，无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha512_256Hex("abc"); // "53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23"
 * ```
 */
export function sha512_256Hex(input: Uint8Array | string): string {
  return encodeHexString(sha512_256(input));
}
