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

import {
  sha256 as sha256Digest,
  sha512 as sha512Digest,
} from "@noble/hashes/sha2.js";
import { encodeHexString } from "./encoding";

const utf8Encoder = new TextEncoder();

/** 字符串按 UTF-8 编码，字节序列原样返回。 */
function toBytes(input: Uint8Array | string): Uint8Array {
  return typeof input === "string" ? utf8Encoder.encode(input) : input;
}

/**
 * 计算 SHA-256 摘要，输出 32 字节。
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
 * 计算 SHA-256 摘要，返回小写十六进制字符串，无前缀，共 64 个字符。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha256Hex("abc");
 * // "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
 * ```
 */
export function sha256Hex(input: Uint8Array | string): string {
  return encodeHexString(sha256(input));
}

/**
 * 计算 SHA-512 摘要，输出 64 字节。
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
 * 计算 SHA-512 摘要，返回小写十六进制字符串，无前缀，共 128 个字符。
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