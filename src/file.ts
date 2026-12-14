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

import {
  fileTypeFromBlob,
  fileTypeFromBuffer,
  type FileTypeOptions,
  type FileTypeResult,
} from "file-type";
import {
  isArrayBuffer,
  isBlob,
  isNil,
  isNull,
  isNumber,
  isString,
  isUndefined,
} from "es-toolkit/predicate";
import { isNotBlankString } from "./predicate";

/** 无法识别文件类型时使用的默认 MIME 类型。 */
export const OCTET_STREAM_MIME_TYPE = "application/octet-stream" as const;

/** 从 MIME 串中提取 `charset` 参数，允许值被双引号包裹。 */
const MIME_TYPE_CHARSET_REGEX = /charset\s*=\s*"?([^"\s;]+)"?/i;

/** 相邻字节单位之间的换算比值。 */
const BYTE_UNIT_RATIO = 1024 as const;

/** 字节单位表，下标即 1024 的幂次。 */
const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** 二进制载体检测函数接受的类型名，用于拼接入参错误提示。 */
const DEFAULT_EXPECTED_TYPES = ["Blob", "Uint8Array", "ArrayBuffer"];

/** {@link formatByteSize} 接受的类型名，在二进制载体之外额外包含 `number`。 */
const DEFAULT_FORMAT_EXPECTED_TYPES = [
  "number",
  ...DEFAULT_EXPECTED_TYPES,
];

/**
 * 构造入参类型不受支持时的 `TypeError`。
 *
 * `undefined` 与 `null` 单独描述：`typeof null` 为 `"object"`，直接拼接会误导调用方。
 *
 * @param received - 实际收到的值
 * @param expectedTypeNames - 期望的类型名列表
 * @returns 携带期望类型与实际类型描述的 `TypeError`
 */
function createUnsupportedValueError(
  received: unknown,
  expectedTypeNames = DEFAULT_EXPECTED_TYPES,
) {
  const receivedType = isUndefined(received)
    ? "undefined"
    : isNull(received)
      ? "null"
      : typeof received;

  return new TypeError(
    `expects ${expectedTypeNames.join(" or ")}, but received: ${receivedType}`,
  );
}

/**
 * 将字节数格式化为带单位的可读字符串，如 `"1.5 KB"`。
 *
 * 输出为「数值 + 空格 + 单位」：字节不带小数，KB 及以上保留两位小数并去掉末尾零。
 * 单位按 1024 进制换算，舍入后仍需进位时提升单位（`1023.5` → `"1 KB"`，`1048575` → `"1 MB"`）。
 * 单位表止于 `TB`，更大值以 TB 累计。
 *
 * @param value - 字节数，或 `Blob`、`Uint8Array`、`ArrayBuffer` 等可提供字节长度的载体
 * @returns 可读字符串；`null`、`undefined`、`NaN`、负数、`0` 及不足 1 字节时为 `"0 B"`
 * @throws {RangeError} `value` 为 `±Infinity`
 * @throws {TypeError} `value` 既不是数字也不是支持的载体
 *
 * @example
 * ```ts
 * formatByteSize(1024);                 // "1 KB"
 * formatByteSize(1536);                 // "1.5 KB"
 * formatByteSize(new ArrayBuffer(512)); // "512 B"
 * formatByteSize(new Blob([]));         // "0 B"
 * ```
 */
export function formatByteSize(
  value: number | Blob | Uint8Array | ArrayBuffer,
): string {
  if (isNil(value)) {
    return "0 B";
  }

  let byteSize: number;

  if (isNumber(value)) {
    byteSize = value;
  } else if (isBlob(value)) {
    byteSize = value.size;
  } else if (value instanceof Uint8Array || isArrayBuffer(value)) {
    byteSize = value.byteLength;
  } else {
    throw createUnsupportedValueError(value, DEFAULT_FORMAT_EXPECTED_TYPES);
  }

  if (Number.isNaN(byteSize)) {
    return "0 B";
  } else if (!Number.isFinite(byteSize)) {
    throw new RangeError("字节数必须是有限数值");
  } else if (byteSize < 1) {
    return "0 B";
  }

  const maxUnitIndex = BYTE_UNITS.length - 1;
  let unitIndex = Math.min(
    Math.floor(Math.log(byteSize) / Math.log(BYTE_UNIT_RATIO)),
    maxUnitIndex,
  );

  let displayValue =
    unitIndex === 0
      ? Math.round(byteSize)
      : Number((byteSize / BYTE_UNIT_RATIO ** unitIndex).toFixed(2));

  if (displayValue >= BYTE_UNIT_RATIO && unitIndex < maxUnitIndex) {
    unitIndex += 1;
    displayValue = Number((byteSize / BYTE_UNIT_RATIO ** unitIndex).toFixed(2));
  }

  return `${displayValue} ${BYTE_UNITS[unitIndex]}`;
}

/**
 * 检测二进制载体的文件类型，返回 file-type 的原始结果。
 *
 * 只依据内容签名判定，与扩展名、`Blob.type` 无关；纯文本无签名，返回 `undefined`。
 * 与 {@link getMimeType}、{@link getExtension} 不同，该函数不做默认值兜底。
 *
 * `Blob` 走 `fileTypeFromBlob`，`Uint8Array` 与 `ArrayBuffer` 走 `fileTypeFromBuffer`，
 * 同一内容经两条路径结果一致。
 *
 * @param value - 待检测的二进制载体
 * @param options - 透传给 file-type 的选项
 * @returns 形如 `{ ext: "png", mime: "image/png" }` 的结果；无法识别时为 `undefined`
 * @throws {TypeError} `value` 不是 `Blob`、`Uint8Array` 或 `ArrayBuffer`
 *
 * @example
 * ```ts
 * const result = await detectFileType(new Blob([pngBytes]));
 * result?.mime; // "image/png"
 * ```
 */
export function detectFileType(
  value: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<FileTypeResult | undefined> {
  if (isBlob(value)) {
    return fileTypeFromBlob(value, options);
  } else if (value instanceof Uint8Array || isArrayBuffer(value)) {
    return fileTypeFromBuffer(value, options);
  } else {
    throw createUnsupportedValueError(value);
  }
}

/**
 * 检测二进制载体的 MIME 类型。
 *
 * 结果来自内容嗅探，与扩展名、`Blob.type` 无关。纯文本（`.txt`、`.csv`、`.json`）无签名，
 * 返回 `"application/octet-stream"`；需要区分文本类文件时应读 `File.type` 或自行嗅探。
 *
 * 返回值不含 `charset` 等参数。
 *
 * @param value - 待检测的二进制载体
 * @param options - 透传给 file-type 的选项，例如自定义检测器、`AbortSignal`
 * @returns MIME 类型；无法识别时为 `"application/octet-stream"`
 * @throws {TypeError} `value` 类型不受支持
 *
 * @example
 * ```ts
 * await getMimeType(new Blob([pngBytes])); // "image/png"
 * await getMimeType(new Blob(["hello"]));  // "application/octet-stream"
 * ```
 */
export async function getMimeType(
  value: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<string> {
  return (await detectFileType(value, options))?.mime ?? OCTET_STREAM_MIME_TYPE;
}

/**
 * 检测文件对应的扩展名（不带前导点，小写）。
 *
 * 入参为字符串时，按文件名（或 URL）解析后缀；入参为二进制载体时，
 * 依据文件魔数（magic number）识别类型。
 *
 * 字符串无后缀、隐藏文件（如 `.gitignore`），或二进制载体无魔数签名特征
 * （如纯文本）、类型无法识别时，返回 `undefined`。
 *
 * @param value - 文件名/URL，或 Blob / Uint8Array / ArrayBuffer 二进制载体
 * @param options - 透传给 file-type 的选项
 * @returns 扩展名（如 `"png"`）；无法识别时为 `undefined`
 * @throws {TypeError} 二进制载体类型不受支持
 *
 * @example
 * ```ts
 * await getExtension(new Blob([pngBytes])); // "png"
 * await getExtension(new Blob(["hello"]));  // undefined
 * await getExtension("report.pdf");         // "pdf"
 * ```
 */
export async function getExtension(
  value: Blob | Uint8Array | ArrayBuffer | string,
  options?: FileTypeOptions,
): Promise<string | undefined> {
  if (isString(value)) {
    const trimValue = value.trim();
    if (trimValue.length === 0) {
      return undefined;
    }

    const path = trimValue.split(/[?#]/, 1)[0];
    const name = path.split(/[/\\]/).pop() ?? "";

    const dotIndex = name.lastIndexOf(".");
    if (dotIndex <= 0 || dotIndex === name.length - 1) {
      return undefined;
    }

    return name.slice(dotIndex + 1).toLowerCase();
  }

  return (await detectFileType(value, options))?.ext ?? undefined;
}

/**
 * 读取 MIME 类型中的 `charset` 参数。
 *
 * `value` 为字符串时直接匹配 `charset=...`；为二进制载体时先经 {@link getMimeType} 取得 MIME。
 *
 * 返回的是 MIME 声明的字符集，不是编码探测结果，可能与实际字节不一致。
 *
 * file-type 输出的 MIME 不含任何参数，因此载体分支通常匹配不到而返回 `defaultCharset`，
 * 该路径只在字符串输入下有意义。`value` 为字符串时 `options` 不生效。
 *
 * @param value - MIME 串，或用于检测的二进制载体
 * @param defaultCharset - 未匹配到 `charset` 时的返回值，默认 `"utf-8"`
 * @param options - 透传给 file-type 的选项，仅在 `value` 为载体时生效
 * @returns 字符集名称，如 `"utf-8"`、`"gbk"`；未匹配时为 `defaultCharset`
 * @throws {TypeError} `value` 既不是字符串也不是支持的载体
 *
 * @example
 * ```ts
 * await getMimeTypeCharset("text/html; charset=gbk"); // "gbk"
 * await getMimeTypeCharset("text/html");              // "utf-8"
 * ```
 */
export async function getMimeTypeCharset(
  value: string | Blob | Uint8Array | ArrayBuffer,
  defaultCharset = "utf-8",
  options?: FileTypeOptions,
): Promise<string> {
  const mimeType = isString(value) ? value : await getMimeType(value, options);
  const match = mimeType.match(MIME_TYPE_CHARSET_REGEX);
  return match ? match[1] : defaultCharset;
}

/**
 * 判断 MIME 类型是否与期望类型相符。@
 *
 * 比较前双方都截断 `;` 之后的参数、去除首尾空白并转小写，因此 `"Text/HTML; charset=UTF-8"`
 * 与 `"text/html"` 相等。
 *
 * `expectedMimeType` 支持 `"image/*"` 形式的子类型通配与 `"* /*"`。
 * 空白字符串一律判为不相符；`expectedMimeType` 非字符串或空白时直接返回 `false`，不读取 `value`。
 *
 * 载体无法识别时 `getMimeType` 返回 `"application/octet-stream"`，该值会参与比较。
 *
 * @param value - MIME 串，或用于检测的二进制载体
 * @param expectedMimeType - 期望类型，可含 `*` 通配
 * @param options - 透传给 file-type 的选项，仅在 `value` 为载体时生效
 * @returns 相符时为 `true`
 * @throws {TypeError} `expectedMimeType` 有效但 `value` 类型不受支持
 *
 * @example
 * ```ts
 * await isMimeType("text/html; charset=utf-8", "text/html"); // true
 * await isMimeType("Text/HTML", "text/html");                // true
 * await isMimeType("image/png", "image/*");                  // true
 * await isMimeType("text/plain", "image/*");                 // false
 * await isMimeType("text/html", "  ");                       // false
 * ```
*/
export async function isMimeType(
  value: string | Blob | Uint8Array | ArrayBuffer,
  expectedMimeType: string,
  options?: FileTypeOptions,
): Promise<boolean> {
  if (!isNotBlankString(expectedMimeType)) {
    return false;
  }

  const mimeType = isString(value) ? value : await getMimeType(value, options);

  const baseMimeType = mimeType.split(";")[0].trim().toLowerCase();
  if (baseMimeType === "") {
    return false;
  }

  const baseExpectedMimeType = expectedMimeType
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (baseExpectedMimeType === "*/*") {
    return true;
  }

  const [mediaType, subtype] = baseExpectedMimeType.split("/");
  if (subtype === "*") {
    return baseMimeType.startsWith(`${mediaType}/`);
  }

  return baseMimeType === baseExpectedMimeType;
}

/**
 * 判断值是否为图片，等价于 `isMimeType(value, "image/*")`。
 *
 * 命中 `image/` 下任意子类型，包括 `image/svg+xml`。
 *
 * @param value - MIME 串，或用于检测的二进制载体
 * @returns 主类型为 `image` 时为 `true`
 * @throws {TypeError} `value` 类型不受支持
 *
 * @example
 * ```ts
 * await isImage("image/webp"); // true
 * await isImage("video/mp4");  // false
 * ```
 */
export function isImage(
  value: string | Blob | Uint8Array | ArrayBuffer,
): Promise<boolean> {
  return isMimeType(value, "image/*");
}

/**
 * 判断值是否为视频，等价于 `isMimeType(value, "video/*")`。
 *
 * @param value - MIME 串，或用于检测的二进制载体
 * @returns 主类型为 `video` 时为 `true`
 * @throws {TypeError} `value` 类型不受支持
 *
 * @example
 * ```ts
 * await isVideo("video/mp4");  // true
 * await isVideo("audio/mp3");  // false
 * ```
 */
export function isVideo(
  value: string | Blob | Uint8Array | ArrayBuffer,
): Promise<boolean> {
  return isMimeType(value, "video/*");
}

/**
 * 判断值是否为音频，等价于 `isMimeType(value, "audio/*")`。
 *
 * @param value - MIME 串，或用于检测的二进制载体
 * @returns 主类型为 `audio` 时为 `true`
 * @throws {TypeError} `value` 类型不受支持
 *
 * @example
 * ```ts
 * await isAudio("audio/mpeg"); // true
 * await isAudio("video/mp4");  // false
 * ```
 */
export function isAudio(
  value: string | Blob | Uint8Array | ArrayBuffer,
): Promise<boolean> {
  return isMimeType(value, "audio/*");
}