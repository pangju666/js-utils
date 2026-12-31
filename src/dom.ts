import {
  isArrayBuffer,
  isBlob,
  isBrowser,
  isFile,
  isFunction,
  isNil,
  isNotNil,
  isString,
} from "es-toolkit/predicate";
import {
  isFiniteNumber,
  isNotBlankString,
  isNotEmptyString,
} from "./predicate";
import { delay } from "es-toolkit/promise";

/** UTF-8 字符集标识，文本读取函数的默认解码字符集。 */
export const UTF_8_CHARSET = "utf-8" as const;

/**
 * 触发浏览器下载。
 *
 * 构造带 `download` 属性的 `<a>` 元素并触发点击，传输过程由浏览器接管，不提供进度或完成回调。
 *
 * `download` 属性仅对同源、`blob:` 与 `data:` URL 生效；跨域 URL 下浏览器忽略该属性，
 * 链接按新标签页打开而非下载。`blob:` 与 `data:` URL 不含路径，未指定 `filename` 时
 * 浏览器会生成随机文件名，此类场景应显式传入。
 *
 * 下载 `Blob` 时建议使用 {@link downloadBlob}，其自动管理对象 URL 的创建与延时回收；
 * 自行构造对象 URL 时不可在点击后立即回收，否则下载可能失败。
 *
 * @param url - 下载地址；空白字符串直接返回，不构造元素
 * @param options - 下载选项，可选；省略时等同于空对象
 * @param options.filename - 建议的文件名，空白忽略；省略时由浏览器决定文件名，跨域时不生效
 * @param options.mimeType - 资源 MIME 类型提示，写入 `<a>` 的 `type` 属性，空白忽略；
 *   仅为类型提示，不强制浏览器按对应类型处理下载，跨域时同样不保证生效
 * @throws {Error} 非浏览器环境（SSR）调用
 *
 * @example
 * ```ts
 * downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" });
 * downloadFile(url, { filename: "导出.csv", mimeType: "text/csv" });
 * ```
 */
export function downloadFile(
  url: string,
  options?: {
    filename?: string;
    mimeType?: string;
  },
): void {
  if (!isBrowser()) {
    throw new Error("downloadFile 只能在浏览器环境调用");
  }

  if (!isNotBlankString(url)) {
    return;
  }

  const a = document.createElement("a");
  a.href = url;
  if (isNotBlankString(options?.filename)) {
    a.download = options.filename.trim();
  }
  if (isNotBlankString(options?.mimeType)) {
    a.type = options.mimeType.trim();
  }
  a.target = "_blank";
  a.style.display = "none";

  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * 将 `Blob` 下载为本地文件。
 *
 * 通过 `URL.createObjectURL` 生成对象 URL 后交给 {@link downloadFile} 触发下载。
 * 下载由浏览器接管、无完成回调，对象 URL 不能立即回收：本函数在触发点击后
 * 等待 `delayMs` 毫秒再 `URL.revokeObjectURL`，即使中途抛出异常也会执行回收；
 * 回收失败仅打印警告，不抛出。因此 Promise 至少经过 `delayMs` 毫秒才落定。
 *
 * 延时只是估算：大文件下载耗时可能超过延时，过早回收会导致下载失败或文件损坏，
 * 此类场景应调大 `delayMs`。
 *
 * @param blob - 待下载的 `Blob`，`File` 同样适用；非 `Blob` 值直接返回，不触发下载
 * @param options - 下载选项，可选；省略时等同于空对象
 * @param options.filename - 建议的文件名，省略或空白时回退 `File.name`（仅入参为 `File` 时），
 *   否则由浏览器生成随机文件名
 * @param options.mimeType - 资源 MIME 类型提示，省略或空白时回退 `blob.type`；
 *   `blob.type` 为空串时由 {@link downloadFile} 忽略
 * @param options.delayMs - 回收对象 URL 前的等待毫秒数，省略或非有限数字时按 `1000` 处理
 * @throws {Error} 非浏览器环境（SSR）调用
 *
 * @example
 * ```ts
 * await downloadBlob(new Blob([csv], { type: "text/csv" }), { filename: "导出.csv" });
 * await downloadBlob(file); // File 入参，自动使用 file.name
 * await downloadBlob(largeBlob, { filename: "备份.zip", delayMs: 10_000 });
 * ```
 */
export async function downloadBlob(
  blob: Blob,
  options?: {
    filename?: string;
    mimeType?: string;
    delayMs?: number;
  },
): Promise<void> {
  if (!isBrowser()) {
    throw new Error("downloadBlob 只能在浏览器环境调用");
  }

  if (!isBlob(blob)) {
    return;
  }

  let url;
  try {
    url = URL.createObjectURL(blob);
    downloadFile(url, {
      filename: isNotBlankString(options?.filename)
        ? options.filename
        : isFile(blob)
          ? (blob as File).name
          : undefined,
      mimeType: isNotBlankString(options?.mimeType)
        ? options.mimeType
        : blob.type,
    });
  } finally {
    if (isNotNil(url)) {
      await delay(isFiniteNumber(options?.delayMs) ? options.delayMs : 1000);
      try {
        URL.revokeObjectURL(url);
      } catch (e) {
        console.warn("释放 Object URL 失败:", e);
      }
    }
  }
}

/**
 * 复制文本到剪贴板。
 *
 * 优先调用 `navigator.clipboard.writeText()`，该 API 仅在安全上下文（HTTPS、localhost）可用。
 * 遇到 `NotAllowedError`（用户拒绝、非用户手势、iframe 未授予 `clipboard-write`）返回 `false`；
 * 其他错误或 API 不可用时降级为隐藏 `<textarea>` 配合 `document.execCommand("copy")`
 * （已废弃的 API，仅作兼容性兜底）。
 *
 * @param text - 要复制的文本
 * @returns 复制是否成功；`text` 非字符串或遇到 `NotAllowedError` 时为 `false`
 * @throws {Error} 非浏览器环境（SSR）调用
 *
 * @example
 * ```ts
 * if (await copyToClipboard(text)) {
 *   toast("已复制");
 * } else {
 *   toast("复制失败，请手动选择文本");
 * }
 * ```
 */
export async function copyToClipboard(text: string) {
  if (!isBrowser()) {
    throw new Error("copyToClipboard 只能在浏览器环境调用");
  }

  if (!isString(text)) {
    return false;
  }

  if (isFunction(navigator.clipboard?.writeText)) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        return false;
      }
    }
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  // readonly 防止 iOS 弹出软键盘
  textArea.setAttribute("readonly", "");
  // 离屏且透明，避免页面滚动跳动
  textArea.style.position = "fixed";
  textArea.style.top = "0";
  textArea.style.left = "0";
  textArea.style.opacity = "0";
  textArea.style.pointerEvents = "none";

  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  // iOS Safari 上 select() 不可靠，需要显式设置选区
  textArea.setSelectionRange(0, textArea.value.length);

  const copied = document.execCommand("copy");
  textArea.remove();

  return copied;
}

/**
 * 读取响应体为完整字节序列，总大小已知时逐块报告进度。
 *
 * 通过 `response.body.getReader()` 逐块读取后拼接为 `Uint8Array`，
 * 总大小有效时每块触发一次 `onProgress`。`response` 为 `null`/`undefined`，或 `response.body`
 * 为空（如 204、HEAD 响应，或 body 已被消费）时返回 `null`。
 *
 * 总大小优先使用显式传入的 `totalSize`（有限数字时生效），否则取 `Content-Length`
 * 响应头；两者均缺失或无效时不触发进度回调。压缩传输（如 gzip）下该头是压缩后大小，
 * 与解压后接收字节数不一致，进度比值可能超过 1。不校验状态码，错误响应的 body 同样会被读取。
 *
 * @param response - 待读取的响应，body 须未被消费；`null`/`undefined` 直接返回 `null`
 * @param onProgress - 进度回调，可选，仅在总大小有效时每读到一块数据触发一次；
 *   入参依次为已累计接收的字节数（解压后）与总字节数
 * @param totalSize - 总字节数，可选；传入有限数字时优先于 `Content-Length`，
 *   适合响应头缺失或压缩传输导致进度失真的场景
 * @returns 完整字节序列；`response` 或 `response.body` 为空时为 `null`
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断（网络断开等）时由 `reader.read()` 原样抛出
 *
 * @example
 * ```ts
 * const response = await fetch(url);
 * const bytes = await readResponseBytes(response, (received, total) => {
 *   console.log(`${received}/${total}`);
 * });
 * ```
 */
export async function readResponseBytes(
  response: Response,
  onProgress?: (processedSize: number, totalSize: number) => void,
  totalSize?: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!isBrowser()) {
    throw new Error("readResponseBytes 只能在浏览器环境调用");
  }

  if (isNil(response)) {
    return null;
  }

  const body = response.body;
  if (isNil(body)) {
    return null;
  }

  const reader = body.getReader();
  const contentLengthHeader = response.headers.get("Content-Length");
  const actualTotalSize = isFiniteNumber(totalSize)
    ? totalSize
    : isNotBlankString(contentLengthHeader)
      ? parseInt(contentLengthHeader, 10)
      : NaN;
  const hasTotalSize = !Number.isNaN(actualTotalSize);

  const chunks: Uint8Array[] = [];
  let receivedSize = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (isNil(value)) {
      continue;
    }
    chunks.push(value);
    receivedSize += value.length;
    if (hasTotalSize) {
      onProgress?.(receivedSize, actualTotalSize);
    }
  }

  const all = new Uint8Array(receivedSize);
  let position = 0;
  for (const chunk of chunks) {
    all.set(chunk, position);
    position += chunk.length;
  }
  return all;
}

/**
 * 逐行读取响应体文本，每行回调一次。
 *
 * 内部交给 {@link readLinesFromStream} 处理：按 `\n` 切分（`\r\n` 归一化，含跨块情形；
 * 默认双引号内的换行不切分，见 `respectQuotes`），回调收到不含分隔换行符的行内容，
 * 空行同样回调；末行无换行符时也会回调。
 * `response` 为 `null`/`undefined`，或 `response.body` 为空（如 204、HEAD 响应，
 * 或 body 已被消费）时直接返回。
 *
 * 进度总量优先取 `options.totalSize`（有限数字时生效），否则取 `Content-Length`
 * 响应头；两者均缺失或无效时不触发进度回调。
 *
 * @param response - 待读取的响应，body 须未被消费；`null`/`undefined` 直接返回
 * @param onLine - 行回调，每行触发一次，入参为不含分隔换行符的行内容（双引号内的换行符保留）
 * @param options - 可选项
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.totalSize - 总字节数，有限数字时优先于 `Content-Length`
 * @param options.onProgress - 进度回调，入参为已累计读取字节数与总字节数；总量无效时不触发
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLine` 抛出异常时原样传播
 *
 * @example
 * ```ts
 * const response = await fetch("/api/logs/app.log");
 * await readLinesFromResponse(response, (line) => console.log(line), {
 *   onProgress: (received, total) => console.log(`${received}/${total}`),
 * });
 * ```
 */
export async function readLinesFromResponse(
  response: Response,
  onLine: (line: string) => void,
  options?: {
    encoding?: string;
    totalSize?: number;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readLinesFromResponse 只能在浏览器环境调用");
  }

  if (isNil(response)) {
    return;
  }

  const body = response.body;
  if (isNil(body)) {
    return;
  }

  const contentLengthHeader = response.headers.get("Content-Length");
  const actualTotalSize = isFiniteNumber(options?.totalSize)
    ? options?.totalSize
    : isNotBlankString(contentLengthHeader)
      ? parseInt(contentLengthHeader, 10)
      : NaN;

  await readLinesFromStream(body, onLine, {
    ...(options ?? {}),
    totalSize: actualTotalSize,
  });
}

/**
 * 逐行读取 `Blob` 文本，每行回调一次。
 *
 * 通过 `blob.stream()` 交给 {@link readLinesFromStream} 处理，切分与回调规则一致。
 * 进度总量固定为 `blob.size`，传入 `onProgress` 即可获得进度。
 * `blob` 为 `null`/`undefined` 或非 `Blob` 时直接返回。
 *
 * @param blob - 待读取的 `Blob`，`File` 同样适用；`null`/`undefined` 或非 `Blob` 值直接返回
 * @param onLine - 行回调，每行触发一次，入参为不含分隔换行符的行内容（双引号内的换行符保留）
 * @param options - 可选项
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.onProgress - 进度回调，入参为已累计读取字节数与 `blob.size`
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLine` 抛出异常时原样传播
 *
 * @example
 * ```ts
 * const lines: string[] = [];
 * await readLinesFromBlob(file, (line) => lines.push(line));
 * ```
 */
export async function readLinesFromBlob(
  blob: Blob,
  onLine: (line: string) => void,
  options?: {
    encoding?: string;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readLinesFromBlob 只能在浏览器环境调用");
  }

  if (isNil(blob) || !isBlob(blob)) {
    return;
  }

  await readLinesFromStream(blob.stream(), onLine, {
    ...(options ?? {}),
    totalSize: blob.size,
  });
}

/**
 * 逐行读取字节流文本，每行回调一次。
 *
 * 逐块读取并经 `TextDecoder` 流式解码，跨块的多字节字符可正确拼接；
 * `\r\n` 归一化为 `\n`（含跨块情形）后按 `\n` 切分，回调收到不含分隔换行符的行内容，空行同样回调。
 * 流结束后冲刷解码器，末尾无换行符的残行也会回调；以换行符结尾时不产生多余空行。
 * `ArrayBuffer` 块先包装为 `Uint8Array` 再解码；结束后释放 reader 锁。
 * 需要按批回调以减少调用次数时，使用 {@link readBatchLinesFromStream}。
 *
 * 默认开启 `respectQuotes`：遇 `"` 切换引号状态，引号内的 `\n` 不作为行分隔，
 * 引号字符与其中换行保留在行内容中，引号状态跨块延续；引号未闭合时后续换行均不切分，
 * 剩余内容在流结束时作为一行回调。设为 `false` 恢复按纯 `\n` 切分。
 *
 * 进度回调仅在同时提供 `onProgress` 与有限数字 `totalSize` 时触发，每块一次，
 * 入参为已累计读取的原始字节数（解码前）与 `totalSize`。
 *
 * @param stream - 待读取的字节流；`null`/`undefined` 直接返回
 * @param onLine - 行回调，每行触发一次，入参为不含分隔换行符的行内容（双引号内的换行符保留）
 * @param options - 可选项
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.totalSize - 总字节数，须为有限数字才会触发进度回调
 * @param options.onProgress - 进度回调，入参为已累计读取的原始字节数（解码前）与 `totalSize`
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLine` 抛出异常时原样传播，reader 锁仍会释放
 *
 * @example
 * ```ts
 * await readLinesFromStream(blob.stream(), (line) => console.log(line), {
 *   totalSize: blob.size,
 *   onProgress: (received, total) => console.log(`${received}/${total}`),
 * });
 * ```
 */
export async function readLinesFromStream(
  stream: ReadableStream<ArrayBuffer | Uint8Array>,
  onLine: (line: string) => void,
  options?: {
    encoding?: string;
    totalSize?: number;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readLinesFromStream 只能在浏览器环境调用");
  }

  if (isNil(stream)) {
    return;
  }

  await forEachLineInStream(stream, onLine, options);
}

/**
 * 逐行读取响应体文本，按批回调，每批一组行。
 *
 * 切分与解码规则同 {@link readLinesFromResponse}，区别在于回调按批接收行：
 * 累计行数达到 `batchSize` 时回调一次，流结束后不足一批的剩余行再回调一次，
 * 无任何行时不回调。`response` 为 `null`/`undefined`，或 `response.body` 为空
 * （如 204、HEAD 响应，或 body 已被消费）时直接返回。
 *
 * 进度总量优先取 `options.totalSize`（有限数字时生效），否则取 `Content-Length`
 * 响应头；两者均缺失或无效时不触发进度回调。
 *
 * @param response - 待读取的响应，body 须未被消费；`null`/`undefined` 直接返回
 * @param onLines - 批回调，入参为一组不含分隔换行符的行（双引号内的换行符保留），每批最多 `batchSize` 行
 * @param options - 可选项
 * @param options.batchSize - 每批行数阈值，默认 `100`，应为正整数
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.totalSize - 总字节数，有限数字时优先于 `Content-Length`
 * @param options.onProgress - 进度回调，入参为已累计读取字节数与总字节数；总量无效时不触发
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLines` 抛出异常时原样传播
 *
 * @example
 * ```ts
 * const response = await fetch("/api/logs/app.log");
 * await readBatchLinesFromResponse(response, (lines) => appendRows(lines), {
 *   batchSize: 500,
 * });
 * ```
 */
export async function readBatchLinesFromResponse(
  response: Response,
  onLines: (lines: string[]) => void,
  options?: {
    batchSize?: number;
    encoding?: string;
    totalSize?: number;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readBatchLinesFromResponse 只能在浏览器环境调用");
  }

  if (isNil(response)) {
    return;
  }

  const body = response.body;
  if (isNil(body)) {
    return;
  }

  const contentLengthHeader = response.headers.get("Content-Length");
  const actualTotalSize = isFiniteNumber(options?.totalSize)
    ? options?.totalSize
    : isNotBlankString(contentLengthHeader)
      ? parseInt(contentLengthHeader, 10)
      : NaN;

  await readBatchLinesFromStream(body, onLines, {
    ...(options ?? {}),
    totalSize: actualTotalSize,
  });
}

/**
 * 逐行读取 `Blob` 文本，按批回调，每批一组行。
 *
 * 通过 `blob.stream()` 交给 {@link readBatchLinesFromStream} 处理，切分与回调规则一致。
 * 进度总量固定为 `blob.size`，传入 `onProgress` 即可获得进度。
 * `blob` 为 `null`/`undefined` 或非 `Blob` 时直接返回。
 *
 * @param blob - 待读取的 `Blob`，`File` 同样适用；`null`/`undefined` 或非 `Blob` 值直接返回
 * @param onLines - 批回调，入参为一组不含分隔换行符的行（双引号内的换行符保留），每批最多 `batchSize` 行
 * @param options - 可选项
 * @param options.batchSize - 每批行数阈值，默认 `100`，应为正整数
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.onProgress - 进度回调，入参为已累计读取字节数与 `blob.size`
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLines` 抛出异常时原样传播
 *
 * @example
 * ```ts
 * await readBatchLinesFromBlob(file, (lines) => appendRows(lines), {
 *   batchSize: 500,
 * });
 * ```
 */
export async function readBatchLinesFromBlob(
  blob: Blob,
  onLines: (lines: string[]) => void,
  options?: {
    batchSize?: number;
    encoding?: string;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readBatchLinesFromBlob 只能在浏览器环境调用");
  }

  if (isNil(blob) || !isBlob(blob)) {
    return;
  }

  await readBatchLinesFromStream(blob.stream(), onLines, {
    ...(options ?? {}),
    totalSize: blob.size,
  });
}

/**
 * 逐行读取字节流文本，按批回调，每批一组行。
 *
 * 切分与解码规则同 {@link readLinesFromStream}：流式解码、`\r\n` 归一化（含跨块情形）、
 * 空行与末行无换行符的残行同样计入批次。累计行数达到 `batchSize` 时回调一次，
 * 流结束后不足一批的剩余行再回调一次；无任何行时不回调。结束后释放 reader 锁。
 *
 * 进度回调仅在同时提供 `onProgress` 与有限数字 `totalSize` 时触发，每块一次，
 * 入参为已累计读取的原始字节数（解码前）与 `totalSize`。
 *
 * @param stream - 待读取的字节流；`null`/`undefined` 直接返回
 * @param onLines - 批回调，入参为一组不含分隔换行符的行（双引号内的换行符保留），每批最多 `batchSize` 行
 * @param options - 可选项
 * @param options.batchSize - 每批行数阈值，默认 `100`，应为正整数
 * @param options.encoding - 解码字符集，默认 {@link UTF_8_CHARSET}（`"utf-8"`）
 * @param options.totalSize - 总字节数，须为有限数字才会触发进度回调
 * @param options.onProgress - 进度回调，入参为已累计读取的原始字节数（解码前）与 `totalSize`
 * @param options.respectQuotes - 是否识别双引号包裹，默认 `true`：双引号内的 `\n` 不作为行分隔（适用于 CSV 等场景），引号状态跨块延续；`false` 时按纯 `\n` 切分
 * @throws {Error} 非浏览器环境（SSR）调用
 * @throws {Error} 读取中断或 `onLines` 抛出异常时原样传播，reader 锁仍会释放
 *
 * @example
 * ```ts
 * await readBatchLinesFromStream(file.stream(), (lines) => appendRows(lines), {
 *   batchSize: 500,
 *   totalSize: file.size,
 *   onProgress: (received, total) => console.log(`${received}/${total}`),
 * });
 * ```
 */
export async function readBatchLinesFromStream(
  stream: ReadableStream<ArrayBuffer | Uint8Array>,
  onLines: (lines: string[]) => void,
  options?: {
    batchSize?: number;
    encoding?: string;
    totalSize?: number;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
) {
  if (!isBrowser()) {
    throw new Error("readBatchLinesFromStream 只能在浏览器环境调用");
  }
  if (isNil(stream)) {
    return;
  }

  const batchSize = options?.batchSize ?? 100;
  let batch: string[] = [];

  const flushBatch = () => {
    if (batch.length > 0) {
      onLines(batch);
      batch = [];
    }
  };

  await forEachLineInStream(
    stream,
    (line) => {
      batch.push(line);
      if (batch.length >= batchSize) {
        flushBatch();
      }
    },
    options,
  );

  flushBatch();
}

async function forEachLineInStream(
  stream: ReadableStream<ArrayBuffer | Uint8Array>,
  onLine: (line: string) => void,
  options?: {
    encoding?: string;
    totalSize?: number;
    onProgress?: (processedSize: number, totalSize: number) => void;
    respectQuotes?: boolean;
  },
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder(options?.encoding ?? UTF_8_CHARSET);
  const respectQuotes = options?.respectQuotes ?? true;

  let buffer = "";
  let totalProcessedSize = 0;
  const hasTotalSize = isFiniteNumber(options?.totalSize);

  let inQuotes = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      const bytes = isArrayBuffer(value) ? new Uint8Array(value) : value;
      buffer += decoder.decode(bytes, { stream: true });

      buffer = buffer.replace(/\r\n/g, "\n");
      totalProcessedSize += bytes.byteLength;

      const lines = splitBuffer(buffer, inQuotes, respectQuotes);

      buffer = lines.remaining;
      inQuotes = lines.inQuotes;

      for (const line of lines.completed) {
        onLine(line);
      }

      if (hasTotalSize) {
        options?.onProgress?.(totalProcessedSize, options.totalSize as number);
      }
    }

    const tail = decoder.decode();
    if (tail) {
      buffer += tail;
      buffer = buffer.replace(/\r\n/g, "\n");
    }

    if (isNotEmptyString(buffer)) {
      onLine(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}

function splitBuffer(
  buffer: string,
  inQuotes: boolean,
  respectQuotes: boolean,
): { completed: string[]; remaining: string; inQuotes: boolean } {
  if (!respectQuotes) {
    const parts = buffer.split("\n");
    return {
      completed: parts.slice(0, -1),
      remaining: parts[parts.length - 1],
      inQuotes: false,
    };
  }

  const completed: string[] = [];
  let currentLine = "";
  const initialInQuotes = inQuotes;

  for (let i = 0; i < buffer.length; i++) {
    const char = buffer[i];

    if (char === '"') {
      inQuotes = !inQuotes;
      currentLine += char;
    } else if (char === "\n" && !inQuotes) {
      completed.push(currentLine);
      currentLine = "";
    } else {
      currentLine += char;
    }
  }

  return {
    completed,
    remaining: currentLine,
    inQuotes: completed.length > 0 ? false : initialInQuotes,
  };
}
