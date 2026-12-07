import {
  sha256 as sha256Digest,
  sha512 as sha512Digest,
} from "@noble/hashes/sha2.js";
import { encodeHexString } from "./encoding";

/** 字符串转 UTF-8 字节用的编码器。 */
const utf8Encoder = new TextEncoder();

/**
 * 把入参统一成字节序列，字符串按 UTF-8 编码。
 */
function toBytes(input: Uint8Array | string): Uint8Array {
  return typeof input === "string" ? utf8Encoder.encode(input) : input;
}

/**
 * 计算 SHA-256 摘要。
 *
 * 输出 32 字节。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 32 字节摘要
 *
 * @example
 * ```ts
 * sha256("abc").length;  // 32
 * sha256Hex("abc");      // "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
 * ```
 */
export function sha256(input: Uint8Array | string): Uint8Array {
  return sha256Digest(toBytes(input));
}

/**
 * 计算 SHA-256 摘要，返回十六进制字符串。
 *
 * 输出 64 个字符，小写、无前缀。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 个字符的十六进制摘要
 *
 * @example
 * ```ts
 * sha256Hex("abc");   // "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
 * sha256Hex("");      // "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * ```
 */
export function sha256Hex(input: Uint8Array | string): string {
  return encodeHexString(sha256(input));
}

/**
 * 计算 SHA-512 摘要。
 *
 * 输出 64 字节。
 *
 * @param input - 待计算的数据，字符串按 UTF-8 编码
 * @returns 64 字节摘要
 *
 * @example
 * ```ts
 * sha512("abc").length;  // 64
 * sha512Hex("abc");      // 128 个字符
 * ```
 */
export function sha512(input: Uint8Array | string): Uint8Array {
  return sha512Digest(toBytes(input));
}

/**
 * 计算 SHA-512 摘要，返回十六进制字符串。
 *
 * 输出 128 个字符，小写、无前缀。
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
