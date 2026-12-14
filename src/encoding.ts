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

import { fromByteArray, toByteArray } from "base64-js";

/** Base64 字母表选择，`both` 为前两者的并集。 */
type Base64Table = "both" | "standard" | "url";

/** 剔除不属于指定字母表的字符，解码前统一过滤。 */
const STRIP: Readonly<Record<Base64Table, RegExp>> = {
  both: /[^A-Za-z0-9+/_-]/g,
  standard: /[^A-Za-z0-9+/]/g,
  url: /[^A-Za-z0-9_-]/g,
};

/** 整串字符集校验；空格、制表符、换行、回车视为合法。 */
const ALPHABET: Readonly<Record<Base64Table, RegExp>> = {
  both: /^[A-Za-z0-9+/_= \t\n\r-]*$/,
  standard: /^[A-Za-z0-9+/= \t\n\r]*$/,
  url: /^[A-Za-z0-9_= \t\n\r-]*$/,
};

/** 整串字符集校验；空格、制表符、换行、回车视为合法。 */
export interface Base64UrlOptions {
  /**
   * 是否保留末尾的 `=` 补齐，默认 `false`。
   *
   * URL、文件名、JWT 等场景不使用 `=`，默认省略。
   */
  padding?: boolean;
}

/**
 * 将字节序列编码为标准 Base64 字符串。
 *
 * 使用标准字母表（`+` / `/`）并带 `=` 补齐，符合 RFC 4648。
 *
 * @param bytes - 待编码的字节序列
 * @returns Base64 字符串；空输入返回空字符串
 *
 * @example
 * ```ts
 * encodeBase64(new Uint8Array([104, 101, 108, 108, 111])); // "aGVsbG8="
 * encodeBase64(new Uint8Array([104, 105]));                // "aGk="
 * encodeBase64(new Uint8Array());                          // ""
 * ```
 */
export function encodeBase64(bytes: Uint8Array): string {
  return fromByteArray(bytes);
}

/**
 * 将字节序列编码为 URL-safe Base64 字符串。
 *
 * `+` / `/` 分别替换为 `-` / `_`，默认省略 `=` 补齐，结果可直接用于 URL、文件名或 JWT。
 *
 * @param bytes - 待编码的字节序列
 * @param options - 是否保留 `=` 补齐，默认省略
 * @returns Base64URL 字符串；空输入返回空字符串
 *
 * @example
 * ```ts
 * encodeBase64UrlSafe(new Uint8Array([104, 105]));                    // "aGk"
 * encodeBase64UrlSafe(new Uint8Array([104, 105]), { padding: true }); // "aGk="
 * encodeBase64UrlSafe(new TextEncoder().encode('{"alg":"HS256"}'));   // "eyJhbGciOiJIUzI1NiJ9"
 * ```
 */
export function encodeBase64UrlSafe(
  bytes: Uint8Array,
  options?: Base64UrlOptions,
): string {
  const urlSafe = fromByteArray(bytes).replace(/\+/g, "-").replace(/\//g, "_");
  return options?.padding === true ? urlSafe : urlSafe.replace(/=+$/, "");
}

/**
 * 解码 Base64，同时接受标准与 URL-safe 两套字母表。
 *
 * 跳过空白及字母表外的字符，遇 `=` 视为输入结束，其后内容丢弃。正文长度不合 4 的倍数时
 * 按余数补出 1 或 2 字节，余 1 个字符无法构成字节，直接丢弃。
 *
 * @param input - Base64 字符串，可含空白与其它无关字符
 * @returns 解码后的字节序列；无有效字符时返回空字节序列
 *
 * @example
 * ```ts
 * decodeBase64("aGVsbG8=");      // Uint8Array [104, 101, 108, 108, 111]
 * decodeBase64("aGVs!bG8=");     // 同上，`!` 被跳过
 * decodeBase64("aGVsbG8");       // 同上，缺少 `=` 也能解
 * decodeBase64("aGk");           // Uint8Array [104, 105]
 * decodeBase64("aGVsbG8=extra"); // 同上，`=` 之后丢弃
 * decodeBase64("!!!!");          // Uint8Array []
 * ```
 */
export function decodeBase64(input: string): Uint8Array {
  return decodeBase64Lenient(input, "both");
}

/**
 * 解码标准字母表的 Base64。
 *
 * `-` 与 `_` 不属于标准字母表，按无关字符跳过；含这类字符的输入仍会解出剩余部分。
 *
 * @param input - Base64 字符串，可含空白与其它无关字符
 * @returns 解码后的字节序列；无有效字符时返回空字节序列
 *
 * @example
 * ```ts
 * decodeBase64Standard("a+b/"); // Uint8Array [107, 230, 255]
 * decodeBase64Standard("a-b_"); // Uint8Array [105]，只剩 "ab"
 * ```
 */
export function decodeBase64Standard(input: string): Uint8Array {
  return decodeBase64Lenient(input, "standard");
}

/**
 * 解码 URL-safe 字母表的 Base64。
 *
 * `+` 与 `/` 不属于 URL-safe 字母表，按无关字符跳过。
 *
 * @param input - Base64 字符串，可含空白与其它无关字符
 * @returns 解码后的字节序列；无有效字符时返回空字节序列
 *
 * @example
 * ```ts
 * decodeBase64UrlSafe("_-8");  // Uint8Array [255, 239]
 * decodeBase64UrlSafe("a+b/"); // Uint8Array [105]，只剩 "ab"
 * decodeBase64UrlSafe("aGk");  // Uint8Array [104, 105]
 * ```
 */
export function decodeBase64UrlSafe(input: string): Uint8Array {
  return decodeBase64Lenient(input, "url");
}

/**
 * 将大整数编码为 Base64 字符串。
 *
 * 按无符号大端写入字节后编码：`1n` 占一个字节得 `"AQ=="`，`256n` 占两个字节得 `"AQA="`。
 *
 * 负数不做符号检查，按补码位长度截取：`-1` 得空字符串，`-255` 得 `"AQ=="`。
 *
 * @param value - 待编码的大整数
 * @returns Base64 字符串；`0` 与 `-1` 返回空字符串
 *
 * @example
 * ```ts
 * encodeBase64BigInt(255n); // "/w=="
 * encodeBase64BigInt(256n); // "AQA="
 * encodeBase64BigInt(1n);   // "AQ=="
 * encodeBase64BigInt(0n);   // ""
 * ```
 */
export function encodeBase64BigInt(value: bigint): string {
  return encodeBase64(toIntegerBytes(value));
}

/**
 * 将 Base64 编码的大整数还原为大整数。
 *
 * 先按 {@link decodeBase64} 的规则解出字节，再按无符号大端解析；最高位为 1 不表示负数，
 * `"/w=="` 解出 `255n`。
 *
 * @param input - Base64 字符串
 * @returns 解码结果；无有效字节时为 `0n`，不抛异常
 *
 * @example
 * ```ts
 * decodeBase64BigInt("/w==");                   // 255n
 * decodeBase64BigInt("AQA=");                   // 256n
 * decodeBase64BigInt("");                       // 0n
 * decodeBase64BigInt("!!!!");                   // 0n
 * decodeBase64BigInt(encodeBase64BigInt(255n)); // 255n
 * ```
 */
export function decodeBase64BigInt(input: string): bigint {
  return fromUnsignedBytes(decodeBase64(input));
}

/**
 * 判断输入是否只由 Base64 允许的字符组成，两套字母表的并集。
 *
 * 只做字符集检查，不校验长度与补齐位置：`"a"` 与 `"===="` 均返回 `true`，
 * 但解码结果为空数组。空白视为合法字符。
 *
 * @param input - 待判定的字符串
 * @returns 全部字符合法时为 `true`，空输入为 `true`
 *
 * @example
 * ```ts
 * isBase64("aGVsbG8=");  // true
 * isBase64("a+b-");      // true
 * isBase64("aGVs bG8="); // true
 * isBase64("!!!!");      // false
 * ```
 */
export function isBase64(input: string): boolean {
  return ALPHABET.both.test(input);
}

/**
 * 判断输入是否只由标准 Base64 字母表的字符组成。
 *
 * `-` 与 `_` 视为非法。
 *
 * @param input - 待判定的字符串
 * @returns 全部字符合法时为 `true`，空输入为 `true`
 *
 * @example
 * ```ts
 * isBase64Standard("a+b/"); // true
 * isBase64Standard("a+b-"); // false
 * ```
 */
export function isBase64Standard(input: string): boolean {
  return ALPHABET.standard.test(input);
}

/**
 * 判断输入是否只由 URL-safe Base64 字母表的字符组成。
 *
 * `+` 与 `/` 视为非法。
 *
 * @param input - 待判定的字符串
 * @returns 全部字符合法时为 `true`，空输入为 `true`
 *
 * @example
 * ```ts
 * isBase64UrlSafe("_-8");  // true
 * isBase64UrlSafe("a+b/"); // false
 * ```
 */
export function isBase64UrlSafe(input: string): boolean {
  return ALPHABET.url.test(input);
}

/** 小写十六进制字符表，下标即数值。 */
const HEX_DIGITS_LOWER = "0123456789abcdef" as const;

/** 大写十六进制字符表，下标即数值。 */
const HEX_DIGITS_UPPER = "0123456789ABCDEF" as const;

/** 字节码到十六进制数值的映射，`-1` 表示非十六进制字符。 */
const HEX_VALUE = Int8Array.from({ length: 256 }, (_, code) => {
  if (code >= 0x30 && code <= 0x39) {
    return code - 0x30;
  }
  if (code >= 0x41 && code <= 0x46) {
    return code - 0x37;
  }
  if (code >= 0x61 && code <= 0x66) {
    return code - 0x57;
  }
  return -1;
});

/** 将 ASCII 字节转为字符串的解码器，惰性创建。 */
let asciiDecoder: TextDecoder | null = null;

/** {@link encodeHexString} 的选项。 */
export interface HexOptions {
  /** 是否输出小写字母，默认 `true`。置为 `false` 输出大写。 */
  lowerCase?: boolean;
}

/**
 * 将字节序列编码为十六进制字符串。
 *
 * 默认小写、无前缀，每字节固定两位，前导零不省略（`0x0a` → `"0a"`）。
 *
 * @param bytes - 待编码的字节序列
 * @param options - 是否输出小写字母，默认 `true`
 * @returns 十六进制字符串；空输入返回空字符串
 *
 * @example
 * ```ts
 * encodeHexString(new Uint8Array([222, 173, 190, 239]));                      // "deadbeef"
 * encodeHexString(new Uint8Array([222, 173, 190, 239]), { lowerCase: false }); // "DEADBEEF"
 * encodeHexString(new Uint8Array([10]));                                      // "0a"
 * encodeHexString(new Uint8Array());                                          // ""
 * ```
 */
export function encodeHexString(
  bytes: Uint8Array,
  options?: HexOptions,
): string {
  const digits =
    options?.lowerCase === false ? HEX_DIGITS_UPPER : HEX_DIGITS_LOWER;
  const output = new Uint8Array(bytes.length * 2);
  let offset = 0;
  for (const byte of bytes) {
    output[offset++] = digits.charCodeAt(byte >> 4);
    output[offset++] = digits.charCodeAt(byte & 0x0f);
  }
  asciiDecoder ??= new TextDecoder();
  return asciiDecoder.decode(output);
}

/**
 * 将十六进制文本解码为字节序列。
 *
 * 大小写均可，字符必须成对出现且仅含 `0-9` / `a-f` / `A-F`。
 * 不做宽容处理：空白、`0x` 前缀、连字符与奇数长度均抛 `SyntaxError`。
 *
 * @param input - 十六进制字符串
 * @returns 解码后的字节序列；空输入返回空字节序列
 * @throws {SyntaxError} 长度为奇数，或含非十六进制字符
 *
 * @example
 * ```ts
 * decodeHex("deadbeef"); // Uint8Array [222, 173, 190, 239]
 * decodeHex("DEADBEEF"); // 同上
 * decodeHex("");         // Uint8Array []
 * decodeHex("de ad");    // 抛 SyntaxError
 * decodeHex("abc");      // 抛 SyntaxError
 * ```
 */
export function decodeHex(input: string): Uint8Array {
  if (input.length % 2 !== 0) {
    throw new SyntaxError(`十六进制字符串长度为奇数：${input.length}`);
  }

  const output = new Uint8Array(input.length / 2);
  for (let index = 0; index < output.length; index += 1) {
    const high = HEX_VALUE[input.charCodeAt(index * 2)] ?? -1;
    const low = HEX_VALUE[input.charCodeAt(index * 2 + 1)] ?? -1;
    if (high < 0) {
      throw new SyntaxError(
        `非十六进制字符：${JSON.stringify(input.charAt(index * 2))}`,
      );
    }
    if (low < 0) {
      throw new SyntaxError(
        `非十六进制字符：${JSON.stringify(input.charAt(index * 2 + 1))}`,
      );
    }
    output[index] = (high << 4) | low;
  }
  return output;
}

/**
 * 三个宽容解码函数的公共流程：截断补齐段 → 剔除无关字符 → 补足 `=` → 交给 `base64-js`。
 *
 * 余 1 个字符时无法构成完整字节，直接丢弃。
 */
function decodeBase64Lenient(text: string, table: Base64Table): Uint8Array {
  const paddingIndex = text.indexOf("=");
  const head = paddingIndex === -1 ? text : text.slice(0, paddingIndex);
  const body = head.replace(STRIP[table], "");
  const usable = body.length % 4 === 1 ? body.slice(0, -1) : body;
  const required = (4 - (usable.length % 4)) % 4;
  const normalized =
    table === "standard"
      ? usable
      : usable.replace(/-/g, "+").replace(/_/g, "/");
  return toByteArray(normalized + "=".repeat(required));
}

/** 十六进制数位对应的二进制位数，用于由最高位数字推进位长度。 */
const NIBBLE_BITS = [0, 1, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4];

/**
 * 求大整数补码表示中除去符号位后的位数。
 *
 * `0` 与 `-1` 均为 0；正数取自身位数，负数取 `-value - 1` 的位数。
 */
function bitLength(value: bigint): number {
  if (value === 0n) {
    return 0;
  }
  const magnitude = value > 0n ? value : -value - 1n;
  const hex = magnitude.toString(16);
  const leading = NIBBLE_BITS[Number.parseInt(hex[0] ?? "0", 16)] ?? 0;
  return (hex.length - 1) * 4 + leading;
}

/** 将非负大整数写为大端字节，`minLength` 用于补齐前导零。 */
function unsignedBytes(value: bigint, minLength = 0): Uint8Array {
  if (value === 0n) {
    return new Uint8Array(minLength);
  }

  let hex = value.toString(16);
  if (hex.length % 2 !== 0) {
    hex = `0${hex}`;
  }

  const hexLength = hex.length / 2;
  const length = Math.max(hexLength, minLength);
  const bytes = new Uint8Array(length);
  const offset = length - hexLength;
  for (let i = 0; i < hexLength; i += 1) {
    bytes[offset + i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * 将大整数写为补码大端字节。
 *
 * 正数最高位为 1 时前置一个 `0x00`，避免被读成负数；`0` 写作单字节 `0x00`；负数取补码。
 */
function toTwosComplementBytes(value: bigint): Uint8Array {
  if (value >= 0n) {
    const bytes = unsignedBytes(value);
    if (bytes.length === 0) {
      return new Uint8Array([0]);
    }
    if (((bytes[0] ?? 0) & 0x80) === 0) {
      return bytes;
    }
    const padded = new Uint8Array(bytes.length + 1);
    padded.set(bytes, 1);
    return padded;
  }

  const length = Math.ceil((bitLength(value) + 1) / 8);
  return unsignedBytes((1n << BigInt(length * 8)) + value, length);
}

/**
 * 求大整数编码前的字节序列：去掉符号位后按 8 位向上取整。
 *
 * `0` 与 `-1` 得到空序列；`-255` 的位长度与 `255` 相同，截取补码低位得到 `0x01`。
 */
function toIntegerBytes(value: bigint): Uint8Array {
  const bits = bitLength(value);
  const roundedBytes = Math.ceil(bits / 8);
  const complement = toTwosComplementBytes(value);

  if (bits % 8 !== 0 && Math.floor(bits / 8) + 1 === roundedBytes) {
    return complement;
  }

  const startSrc = 1;
  const copyLength = complement.length - startSrc;
  const bytes = new Uint8Array(roundedBytes);
  bytes.set(
    complement.subarray(startSrc, startSrc + copyLength),
    roundedBytes - copyLength,
  );
  return bytes;
}

/** 将字节序列按无符号大端读为大整数。 */
function fromUnsignedBytes(bytes: Uint8Array): bigint {
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return hex.length === 0 ? 0n : BigInt(`0x${hex}`);
}
