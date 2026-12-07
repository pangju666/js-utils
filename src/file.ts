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

/**
 * 无法识别文件类型时 {@link getMimeType} 的返回值。
 */
const DEFAULT_MIME_TYPE = "application/octet-stream";

/**
 * 从 MIME 串中提取 `charset` 参数，允许值被双引号包裹。
 */
const MIME_TYPE_CHARSET_REGEX = /charset\s*=\s*"?([^"\s;]+)"?/i;

/**
 * 相邻字节单位之间的换算比值。
 */
const BYTE_UNIT_RATIO = 1024;
/**
 * 字节单位表，下标即 1024 的幂次。
 */
const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

/**
 * 只接受二进制载体的函数所期望的类型名，用于拼接入参错误的提示信息。
 */
const DEFAULT_EXPECTED_TYPES = ["Blob", "Uint8Array", "ArrayBuffer"];

/**
 * {@link formatByteSize} 所期望的类型名：在二进制载体之外额外接受 `number`。
 */
const DEFAULT_FORMAT_EXPECTED_TYPES = ["number", ...DEFAULT_EXPECTED_TYPES];

/**
 * 构造入参类型不受支持时抛出的 `TypeError`。
 *
 * `undefined` 与 `null` 单独描述：`typeof null` 的结果是 `"object"`，直接拼接会让调用方
 * 误以为传入了某个对象。
 *
 * @param received - 实际收到的值
 * @param expectedTypeNames - 期望的类型名列表，用于拼接提示信息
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
 * 把字节数格式化为带单位的可读字符串。
 *
 * 输出形如 `"1 B"`、`"1.5 KB"`、`"512 KB"`：数值与单位之间保留一个空格，字节不带小数，
 * KB 以及更大的单位保留两位小数并去掉末尾多余的零。
 *
 * @remarks
 * `value` 可以是字节数本身，也可以是自带长度信息的载体（`Blob.size`、`byteLength`），
 * 由函数内部按类型分派取值。
 *
 * 值域上有三条互斥的出口：
 *
 * - `null`、`undefined`、`NaN`、负数、`0` 以及不足 1 字节的值返回 `"0 B"`；
 * - `±Infinity` 抛 `RangeError`，无穷大只可能来自上游计算错误；
 * - 其它类型（字符串、普通对象、数组）抛 `TypeError`。
 *
 * 单位按 1024 进制换算，并在舍入之后判断是否需要提升单位：`1023.5` 输出 `"1 KB"` 而不是
 * `"1024 B"`，`1048575` 输出 `"1 MB"` 而不是 `"1024 KB"`。
 *
 * 单位表止于 `TB`，`PB` 级输入以 TB 累计，例如 5 PB 输出 `"5120 TB"`。
 *
 * @param value - 字节数，或 `Blob`、`Uint8Array`、`ArrayBuffer` 等可提供字节长度的载体
 * @returns 形如 `"1.5 KB"` 的字符串；值缺失或无意义时为 `"0 B"`
 * @throws RangeError `value` 为 `±Infinity` 时抛出
 * @throws TypeError `value` 既不是数字也不是支持的载体时抛出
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
 * `Blob` 走 `fileTypeFromBlob`，由 strtok3 包成流式 tokenizer 按需读取；`Uint8Array` 与
 * `ArrayBuffer` 走 `fileTypeFromBuffer`，整块交给 file-type 处理。同一份内容经两条路径
 * 得到相同结果。
 *
 * @remarks
 * 与 {@link getMimeType}、{@link getExtension} 不同，本函数不做默认值兜底：无法识别时直接
 * 返回 `undefined`，如何降级由调用方决定。只需要 `"application/octet-stream"` 或空扩展名
 * 这类现成结果时，改用那两个封装函数。
 *
 * 判定只依赖文件内容签名，与扩展名、`Blob.type` 等声明信息无关。纯文本没有签名，`.txt`、
 * `.csv`、`.json` 同样返回 `undefined`。
 *
 * `options` 原样透传给 file-type，可用项包括 `customDetectors`、`maxBufferSize`、
 * `signal` 等；每次调用新建一个解析器，不跨调用缓存。
 *
 * @param value - 待检测的二进制载体
 * @param options - 传给 file-type 的选项
 * @returns 形如 `{ ext: "png", mime: "image/png" }` 的结果；无法识别时为 `undefined`
 * @throws TypeError `value` 不是 `Blob`、`Uint8Array` 或 `ArrayBuffer` 时抛出，消息中给出
 * 期望类型与实际类型
 *
 * @example
 * ```ts
 * const result = await parseFileType(new Blob([pngBytes]));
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
 * @remarks
 * 结果完全来自对文件内容的嗅探，与扩展名、`Blob.type` 等声明信息无关。
 *
 * `file-type` 只识别带固定签名的格式，纯文本没有签名：`.txt`、`.csv`、`.json` 等内容均
 * 无法识别，此时返回 `"application/octet-stream"`。需要区分文本类文件时，应优先读取
 * `File.type`，或在调用方自行嗅探内容。
 *
 * 返回的 MIME 不含 `charset` 等参数。需要字符集请用 {@link getMimeTypeCharset}，但要注意
 * 该函数对这一返回值同样取不到 `charset`。
 *
 * @param value - 待检测的二进制载体
 * @param options - 传给 file-type 的选项，例如自定义检测器、`AbortSignal`
 * @returns 形如 `"image/png"` 的 MIME 类型；无法识别时为 `"application/octet-stream"`
 * @throws TypeError `value` 不是支持的载体时抛出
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
  return (await detectFileType(value, options))?.mime ?? DEFAULT_MIME_TYPE;
}

/**
 * 检测二进制载体对应的文件扩展名。
 *
 * @remarks
 * 返回值不带前导点，例如 `"png"`、`"mp4"`。
 *
 * 识别失败时返回空字符串，而非像 {@link getMimeType} 那样回退到 `"application/octet-stream"`
 * —— 扩展名没有等价的“未知”占位值，因此空串同时表示“无扩展名”与“无法识别”。
 *
 * 同样受内容嗅探的限制：纯文本类文件无法识别，返回 `""`。
 *
 * @param value - 待检测的二进制载体
 * @param options - 传给 file-type 的选项
 * @returns 不带点的扩展名；无法识别时为 `""`
 * @throws TypeError `value` 不是支持的载体时抛出
 *
 * @example
 * ```ts
 * await getExtension(new Blob([pngBytes])); // "png"
 * await getExtension(new Blob(["hello"]));  // ""
 * ```
 */
export async function getExtension(
  value: Blob | Uint8Array | ArrayBuffer,
  options?: FileTypeOptions,
): Promise<string> {
  return (await detectFileType(value, options))?.ext ?? "";
}

/**
 * 读取 MIME 类型中的 `charset` 参数。
 *
 * @remarks
 * `value` 为字符串时直接在字符串上匹配 `charset=...`；为二进制载体时先经
 * {@link getMimeType} 得到 MIME 再匹配。
 *
 * 返回值是 MIME 声明的字符集，不是对内容编码的检测结果。声明与实际字节可以不一致：
 * `"text/html; charset=gbk"` 描述的内容完全可能是 UTF-8 编码的，直接用于解码会得到乱码。
 * 需要可靠编码时，应对内容本身做编码探测，或取服务端 `Content-Type` 头作为依据。
 *
 * 载体分支的实际效果需要留意：`file-type` 输出的 MIME 不含任何参数（形如 `"text/html"`、
 * `"image/png"`），因此传入 `Blob`、`Uint8Array`、`ArrayBuffer` 时几乎总是匹配不到，
 * 返回 `defaultCharset`。这条路径只在字符串输入下才有意义。
 *
 * 函数不判断类型是否适合携带字符集：对 `"image/png"` 同样返回 `defaultCharset`，调用方
 * 需自行根据主类型决定该值是否可用。
 *
 * `value` 为字符串时，`options` 不生效。
 *
 * @param value - 待解析的 MIME 串，或用于检测的二进制载体
 * @param defaultCharset - 未匹配到 `charset` 时的返回值，默认 `"utf-8"`
 * @param options - 传给 file-type 的选项；仅在 `value` 为二进制载体时生效
 * @returns 字符集名称，例如 `"utf-8"`、`"gbk"`；未匹配时为 `defaultCharset`
 * @throws TypeError `value` 既不是字符串也不是支持的载体时抛出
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
 * 判断值的 MIME 类型是否与期望类型相符。
 *
 * @remarks
 * 期望值不是字符串（含 `null`、`undefined`）或为空白字符串时直接返回 `false`。这条判断出现
 * 在读取 `value` 之前，因此期望值无效时既不触发 {@link getMimeType} 的嗅探，也不会因
 * `value` 类型不符而抛错。
 *
 * 比较前双方都做归一化：截断 `;` 之后的参数、去除首尾空白、统一转小写。因此
 * `"Text/HTML; charset=UTF-8"` 与 `"text/html"` 判定相等——type 与 subtype 按 RFC 2045
 * 大小写不敏感，参数值虽然大小写敏感，但已在归一化时被截掉，不参与比较。
 *
 * `expectedMimeType` 支持两种通配：`"image/*"` 匹配同一主类型的任意子类型；`type` 与
 * `subtype` 两段均为 `*` 时匹配任意类型。
 *
 * 空白字符串一律判为不相符，全通配也不例外——“没有类型”不属于“任意类型”。
 *
 * 载体无法识别时 {@link getMimeType} 会给出 `"application/octet-stream"`，它不是空值，
 * 因此仍会参与比较。
 *
 * `value` 为字符串时，`options` 不生效。
 *
 * @param value - MIME 字符串，或用于检测的二进制载体
 * @param expectedMimeType - 期望的 MIME 类型，可含 `*` 通配；非字符串与空白字符串按不相符处理
 * @param options - 传给 file-type 的选项；仅在 `value` 为二进制载体时生效
 * @returns 相符时为 `true`；`value` 或 `expectedMimeType` 为空白字符串、或类型不符时为 `false`
 * @throws TypeError `expectedMimeType` 为字符串且非空白，但 `value` 既不是字符串也不是支持的载体时抛出
 *
 * @example
 * ```ts
 * await isMimeType("text/html; charset=utf-8", "text/html"); // true
 * await isMimeType("Text/HTML", "text/html");                // true
 * await isMimeType("image/png", "image/*");                  // true
 * await isMimeType("text/plain", "image/*");                 // false
 * await isMimeType("text/html", "  ");                       // false，不读取 value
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
 * 判断值是否为图片。
 *
 * 等价于 `isMimeType(value, "image/*")`，命中 `image/` 下任意子类型，包括
 * `image/svg+xml` 这类带加号的子类型。
 *
 * @param value - MIME 字符串，或用于检测的二进制载体
 * @returns 主类型为 `image` 时为 `true`
 * @throws TypeError `value` 既不是字符串也不是支持的载体时抛出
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
 * 判断值是否为视频。
 *
 * 等价于 `isMimeType(value, "video/*")`。
 *
 * @param value - MIME 字符串，或用于检测的二进制载体
 * @returns 主类型为 `video` 时为 `true`
 * @throws TypeError `value` 既不是字符串也不是支持的载体时抛出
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
 * 判断值是否为音频。
 *
 * 等价于 `isMimeType(value, "audio/*")`。
 *
 * @param value - MIME 字符串，或用于检测的二进制载体
 * @returns 主类型为 `audio` 时为 `true`
 * @throws TypeError `value` 既不是字符串也不是支持的载体时抛出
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

//todo 增加计算摘要方法

