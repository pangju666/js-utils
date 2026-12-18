import {
  type Detector,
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
import { isNotBlankString, isNotEmptyArray } from "./predicate";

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

/** 内置可选检测器加载结果的缓存 `Promise`；并发调用共享同一次加载。 */
let customDetectorsPromise: Promise<Detector[]> | undefined;

/**
 * 动态加载可选的 `@file-type/*` 检测器。
 *
 * 每个包单独 `try/catch`：缺失或加载失败时跳过，不中断其余检测器。
 */
async function loadCustomDetectors(): Promise<Detector[]> {
  const detectors: Detector[] = [];

  try {
    detectors.push((await import("@file-type/av")).detectAv);
  } catch (error) {
    console.info("@file-type/av 模块加载失败", error);
  }

  try {
    detectors.push((await import("@file-type/cfbf")).detectCfbf);
  } catch (error) {
    console.info("@file-type/cfbf 模块加载失败", error);
  }

  try {
    detectors.push((await import("@file-type/pdf")).detectPdf);
  } catch (error) {
    console.info("@file-type/pdf 模块加载失败", error);
  }

  try {
    detectors.push((await import("@file-type/xml")).detectXml);
  } catch (error) {
    console.info("@file-type/xml 模块加载失败", error);
  }

  return detectors;
}

/**
 * 获取内置可选检测器列表（单例缓存）。
 *
 * 结果缓存复用；并发调用共享同一个进行中的 `Promise`，不会重复加载。
 * 加载失败的检测器在进程生命周期内不重试（可选依赖的安装状态运行期不变）。
 *
 * @returns 内置可选检测器数组；缺失或加载失败的包已被跳过
 */
export function getCustomDetectors(): Promise<Detector[]> {
  if (!customDetectorsPromise) {
    customDetectorsPromise = loadCustomDetectors();
  }
  return customDetectorsPromise;
}

/**
 * 构造入参类型不受支持时的 `TypeError`。
 *
 * `undefined` 与 `null` 单独描述：`typeof null` 为 `"object"`，直接拼接会误导调用方。
 *
 * @param received - 实际收到的值
 * @param expectedTypeNames - 期望的类型名列表
 * @returns 携带期望类型与实际类型描述的 `TypeError`
 */
function createUnsupportedSourceError(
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
 * 输出为 `数值 + 空格 + 单位`：字节不带小数，KB 及以上保留两位小数并去掉末尾零。
 * 单位按 1024 进制换算，舍入后仍需进位时提升单位（`1023.5` → `"1 KB"`，`1048575` → `"1 MB"`）。
 * 单位表止于 `TB`，更大值以 `TB` 累计。
 *
 * @param source - 字节数，或 `Blob`、`Uint8Array`、`ArrayBuffer` 等可提供字节长度的载体
 * @returns 可读字符串；`null`、`undefined`、`NaN`、负数、`0` 及不足 1 字节时为 `"0 B"`
 * @throws {RangeError} `source` 为 `±Infinity`
 * @throws {TypeError} `source` 既不是数字也不是支持的载体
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
  source: number | Blob | Uint8Array | ArrayBuffer,
): string {
  if (isNil(source)) {
    return "0 B";
  }

  let byteSize: number;

  if (isNumber(source)) {
    byteSize = source;
  } else if (isBlob(source)) {
    byteSize = source.size;
  } else if (source instanceof Uint8Array || isArrayBuffer(source)) {
    byteSize = source.byteLength;
  } else {
    throw createUnsupportedSourceError(source, DEFAULT_FORMAT_EXPECTED_TYPES);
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
 * 检测二进制载体的文件类型，返回 `file-type` 的原始结果。
 *
 * 只依据内容签名判定，与扩展名、`Blob.type` 无关；纯文本无签名，返回 `undefined`。
 * 与 {@link getMimeType}、{@link getExtension} 不同，该函数不做默认值兜底。
 *
 * `Blob` 走 `fileTypeFromBlob`，`Uint8Array` 与 `ArrayBuffer` 走 `fileTypeFromBuffer`，
 * 同一内容经两条路径结果一致。可选的 `@file-type/*` 检测器由 {@link getCustomDetectors}
 * 单例注入；调用方显式传入 `options.customDetectors` 时优先使用，未传入才回退内置检测器。
 *
 * @param source - 待检测的二进制载体
 * @param options - 透传给 `file-type` 的选项
 * @returns 形如 `{ ext: "png", mime: "image/png" }` 的结果；无法识别时为 `undefined`
 * @throws {TypeError} `source` 不是 `Blob`、`Uint8Array` 或 `ArrayBuffer`
 *
 * @example
 * ```ts
 * const result = await detectFileType(new Blob([pngBytes]));
 * result?.mime; // "image/png"
 * ```
 */
export async function detectFileType(
  source: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<FileTypeResult | undefined> {
  if (
    !isBlob(source) &&
    !(source instanceof Uint8Array) &&
    !isArrayBuffer(source)
  ) {
    throw createUnsupportedSourceError(source);
  }

  const mergedOptions: FileTypeOptions = {
    ...options,
    customDetectors: options?.customDetectors ?? (await getCustomDetectors()),
  };

  return await (isBlob(source)
    ? fileTypeFromBlob(source, mergedOptions)
    : fileTypeFromBuffer(source, mergedOptions));
}

/**
 * 检测二进制载体的 MIME 类型。
 *
 * 结果来自内容嗅探，与扩展名、`Blob.type` 无关。纯文本（`.txt`、`.csv`、`.json`）无签名，
 * 返回 `"application/octet-stream"`；需要区分文本类文件时应读 `File.type` 或自行嗅探。
 *
 * 返回值不含 `charset` 等参数。
 *
 * @param source - 待检测的二进制载体
 * @param options - 透传给 `file-type` 的选项，例如自定义检测器、`AbortSignal`
 * @returns MIME 类型；无法识别时为 `"application/octet-stream"`
 * @throws {TypeError} `source` 类型不受支持
 *
 * @example
 * ```ts
 * await getMimeType(new Blob([pngBytes])); // "image/png"
 * await getMimeType(new Blob(["hello"]));  // "application/octet-stream"
 * ```
 */
export async function getMimeType(
  source: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<string> {
  return (
    (await detectFileType(source, options))?.mime ?? OCTET_STREAM_MIME_TYPE
  );
}

/**
 * 检测二进制载体对应的扩展名（不带前导点，小写）。
 *
 * 依据文件魔数（`magic number`）识别类型；无签名特征（如纯文本）或类型无法
 * 识别时返回 `undefined`。文件名 / URL 后缀解析见 {@link getExtensionSync}。
 *
 * @param source - `Blob` / `Uint8Array` / `ArrayBuffer` 二进制载体
 * @param options - 透传给 `file-type` 的选项
 * @returns 小写扩展名（如 `"png"`）；无法识别时为 `undefined`
 * @throws {TypeError} `source` 类型不受支持
 *
 * @example
 * ```ts
 * await getExtension(new Blob([pngBytes])); // "png"
 * await getExtension(new Blob(["hello"]));  // undefined
 * ```
 */
export async function getExtension(
  source: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<string | undefined> {
  return (await detectFileType(source, options))?.ext ?? undefined;
}

/**
 * 读取二进制载体 MIME 类型中的 `charset` 参数。
 *
 * 先经 {@link getMimeType} 取得 MIME，再匹配 `charset=...`。返回的是 MIME 声明的
 * 字符集，不是编码探测结果，可能与实际字节不一致；`file-type` 输出的 MIME 通常不含
 * 参数，因此一般返回 `defaultCharset`。字符串 MIME 解析见 {@link getMimeTypeCharsetSync}。
 *
 * @param source - 用于检测的二进制载体
 * @param defaultCharset - 未匹配到 `charset` 时的返回值，默认 `"utf-8"`
 * @param options - 透传给 `file-type` 的选项
 * @returns 字符集名称，如 `"utf-8"`、`"gbk"`；未匹配时为 `defaultCharset`
 * @throws {TypeError} `source` 类型不受支持
 *
 * @example
 * ```ts
 * await getMimeTypeCharset(new Blob([pngBytes])); // "utf-8"（通常无 charset）
 * ```
 */
export async function getMimeTypeCharset(
  source: Blob | Uint8Array | ArrayBuffer,
  defaultCharset = "utf-8",
  options?: FileTypeOptions,
): Promise<string> {
  const mimeType = await getMimeType(source, options);
  const match = mimeType.match(MIME_TYPE_CHARSET_REGEX);
  return match ? match[1] : defaultCharset;
}

/**
 * 同步从文件名（或 URL）解析扩展名（不带前导点，小写）。
 *
 * 先去除 query 参数与 hash 片段，再取路径末段；无后缀、隐藏文件（如 `.gitignore`）、
 * 点在末尾或纯点文件名，以及纯空白入参均返回 `undefined`。
 *
 * @param source - 文件名或 URL 字符串
 * @returns 小写扩展名（如 `"png"`）；无法解析时为 `undefined`
 */
export function getExtensionSync(source: string): string | undefined {
  if (!isNotBlankString(source)) {
    return undefined;
  }

  const path = source.trim().split(/[?#]/, 1)[0];
  const name = path.split(/[/\\]/).pop() ?? "";

  const dotIndex = name.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === name.length - 1) {
    return undefined;
  }

  return name.slice(dotIndex + 1).toLowerCase();
}

/**
 * 同步读取 MIME 类型中的 `charset` 参数。
 *
 * 返回的是 MIME 声明的字符集，不是编码探测结果，可能与实际字节不一致；
 * `mimeType` 为空白或未匹配到 `charset` 时返回 `defaultCharset`。
 *
 * @param mimeType - 待解析的 MIME 串
 * @param defaultCharset - 未匹配到 `charset` 时的返回值，默认 `"utf-8"`
 * @returns 字符集名称，如 `"utf-8"`、`"gbk"`；未匹配时为 `defaultCharset`
 */
export function getMimeTypeCharsetSync(
  mimeType: string,
  defaultCharset = "utf-8",
): string {
  if (!isNotBlankString(mimeType)) {
    return defaultCharset;
  }

  const match = mimeType.match(MIME_TYPE_CHARSET_REGEX);
  return match ? match[1] : defaultCharset;
}

/**
 * 判断 MIME 类型是否与期望类型相符。
 *
 * 比较前双方都截断 `;` 之后的参数、去除首尾空白并转小写，因此 `"Text/HTML; charset=UTF-8"`
 * 与 `"text/html"` 相等。
 *
 * `expectedMimeType` 支持 `"image/*"` 形式的子类型通配，也支持主类型、子类型均通配的全类型通配。
 * `expectedMimeType` 为空白时直接返回 `false`，不读取 `source`。
 *
 * 载体无法识别时 `getMimeType` 返回 `"application/octet-stream"`，该值会参与比较。
 *
 * @param source - MIME 串，或用于检测的二进制载体
 * @param expectedMimeType - 期望类型，可含 `*` 通配
 * @param options - 透传给 `file-type` 的选项，仅在 `source` 为载体时生效
 * @returns 相符时为 `true`
 * @throws {TypeError} `expectedMimeType` 有效但 `source` 类型不受支持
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
  source: string | Blob | Uint8Array | ArrayBuffer,
  expectedMimeType: string,
  options?: FileTypeOptions,
): Promise<boolean> {
  if (isString(source)) {
    return isMimeTypeSync(source, expectedMimeType);
  }

  if (!isNotBlankString(expectedMimeType)) {
    return false;
  }

  const mimeType = await getMimeType(source, options);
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
 * 判断 MIME 类型是否与给定列表中的任一类型相符。
 *
 * 逐条复用 {@link isMimeType} 的匹配规则：比较前双方截断 `;` 之后的参数、去除首尾空白并转小写，
 * 支持 `"image/*"` 子类型通配，以及主类型、子类型均通配的全类型通配。列表为空、`source` 无法
 * 识别出有效类型时返回 `false`。
 *
 * @param source - MIME 串，或用于检测的二进制载体
 * @param expectedMimeTypes - 期望类型列表，可含 `*` 通配
 * @param options - 透传给 `file-type` 的选项，仅在 `source` 为载体时生效
 * @returns 命中列表中任一项时为 `true`
 * @throws {TypeError} `source` 类型不受支持
 *
 * @example
 * ```ts
 * await isAnyMimeType("image/png", ["image/*", "video/mp4"]); // true
 * await isAnyMimeType("text/plain", ["image/*", "audio/*"]);  // false
 * ```
 */
export async function isAnyMimeType(
  source: string | Blob | Uint8Array | ArrayBuffer,
  expectedMimeTypes: string[],
  options?: FileTypeOptions,
): Promise<boolean> {
  if (isString(source)) {
    return isAnyMimeTypeSync(source, expectedMimeTypes);
  }

  if (!isNotEmptyArray(expectedMimeTypes)) {
    return false;
  }

  const mimeType = await getMimeType(source, options);

  for (const expectedMimeType of expectedMimeTypes) {
    if (await isMimeType(mimeType, expectedMimeType)) {
      return true;
    }
  }
  return false;
}

/**
 * 同步判断 MIME 串是否与期望类型相符。
 *
 * 与 {@link isMimeType} 相同的归一化规则：比较前双方截断 `;` 之后的参数、去除首尾空白并转小写，
 * 支持 `"image/*"` 子类型通配与全类型通配。仅接受字符串 MIME，不做内容嗅探。
 *
 * @param mimeType - 待比较的 MIME 串
 * @param expectedMimeType - 期望类型，可含 `*` 通配
 * @returns 相符时为 `true`；空白 MIME 或空白期望值为 `false`
 */
export function isMimeTypeSync(
  mimeType: string,
  expectedMimeType: string,
): boolean {
  if (!isNotBlankString(expectedMimeType) || !isNotBlankString(mimeType)) {
    return false;
  }

  const baseMimeType = mimeType.split(";")[0].trim().toLowerCase();
  const baseExpectedMimeType = expectedMimeType.split(";")[0].trim().toLowerCase();

  if (baseMimeType === "" || baseExpectedMimeType === "") {
    return false;
  }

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
 * 同步判断 MIME 串是否与给定列表中的任一类型相符。
 *
 * 仅接受字符串 MIME，不做内容嗅探；匹配规则与 {@link isMimeTypeSync} 一致。
 *
 * @param mimeType - 待比较的 MIME 串
 * @param expectedMimeTypes - 期望类型列表，可含 `*` 通配
 * @returns 命中列表中任一项时为 `true`；列表为空或 `mimeType` 为空白时为 `false`
 */
export function isAnyMimeTypeSync(
  mimeType: string,
  expectedMimeTypes: string[],
): boolean {
  if (!isNotEmptyArray(expectedMimeTypes) || !isNotBlankString(mimeType)) {
    return false;
  }

  return expectedMimeTypes.some((expectedMimeType) =>
    isMimeTypeSync(mimeType, expectedMimeType),
  );
}

