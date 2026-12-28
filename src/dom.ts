import {
  isBlob,
  isBrowser,
  isFile,
  isFunction,
  isNil,
  isNotNil,
  isString,
} from "es-toolkit/predicate";
import { isFiniteNumber, isNotBlankString } from "./predicate";
import { delay } from "es-toolkit/promise";

/**
 * 触发浏览器下载。
 *
 * 构造带 `download` 属性的 `<a>` 元素并触发点击，传输过程由浏览器接管，不提供进度或完成回调。
 *
 * `download` 属性仅对同源、`blob:` 与 `data:` URL 生效。跨域 URL 下浏览器忽略该属性，
 * 链接按新标签页打开而非下载。
 *
 * `blob:` 与 `data:` URL 不含路径，`filename` 为空时浏览器会生成随机文件名，此类场景应显式传入。
 *
 * @param url - 下载地址；空白字符串直接返回，不构造元素
 * @param filename - 建议的文件名，默认空字符串；跨域时该值不生效
 * @param mimeType - 链接资源的 MIME 类型提示，写入 `<a>` 的 `type` 属性；默认省略，空白字符串忽略。
 *   该属性仅为类型提示，不强制浏览器按对应类型处理下载，跨域时同样不保证生效
 * @throws {Error} 非浏览器环境（SSR）调用
 *
 * @example
 * ```ts
 * downloadFile("/api/export/report.xlsx", "报表.xlsx");
 *
 * const objectUrl = URL.createObjectURL(blob);
 * downloadFile(objectUrl, "导出.csv", "text/csv");
 * URL.revokeObjectURL(objectUrl);
 * ```
 */
export function downloadFile(url: string, filename?: string, mimeType?: string): void {
  if (!isBrowser()) {
    throw new Error("downloadFile 只能在浏览器环境调用");
  }

  if (!isNotBlankString(url)) {
    return;
  }

  const a = document.createElement("a");
  a.href = url;
  if (isNotBlankString(filename)) {
    a.download = filename.trim();
  }
  if (isNotBlankString(mimeType)) {
    a.type = mimeType.trim();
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
 * @param blob - 待下载的 `Blob`；非 `Blob` 值直接返回，不触发下载
 * @param filename - 建议的文件名；省略或空白时回退 `File.name`（仅入参为 `File` 时），
 *   否则由浏览器生成随机文件名
 * @param mimeType - 资源 MIME 类型提示；省略或空白时回退 `blob.type`，
 *   `blob.type` 为空串时由 {@link downloadFile} 忽略
 * @param delayMs - 回收对象 URL 前的等待毫秒数，默认 `1000`
 * @throws {Error} 非浏览器环境（SSR）调用
 *
 * @example
 * ```ts
 * await downloadBlob(new Blob([csv], { type: "text/csv" }), "导出.csv");
 * await downloadBlob(file); // File 入参，自动使用 file.name
 * ```
 */
export async function downloadBlob(
  blob: Blob,
  filename?: string,
  mimeType?: string,
  delayMs = 1000,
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
    downloadFile(
      url,
      isNotBlankString(filename)
        ? filename
        : isFile(blob)
          ? (blob as File).name
          : undefined,
      isNotBlankString(mimeType) ? mimeType : blob.type,
    );
  } finally {
    if (isNotNil(url)) {
      await delay(delayMs);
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
 * 其他错误或 API 不可用时降级为隐藏 `<textarea>` 配合 `document.execCommand("copy")`。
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
 * 读取响应体为完整字节序列，并逐块报告进度。
 *
 * 通过 `response.body.getReader()` 逐块读取后拼接为 `Uint8Array`，
 * 每块触发一次 `onProgress`。`response` 为 `null`/`undefined`，或 `response.body`
 * 为空（如 204、HEAD 响应，或 body 已被消费）时返回 `null`。
 *
 * 总大小优先使用显式传入的 `totalSize`（有限数字时生效），否则取 `Content-Length`
 * 响应头，缺失或非数字时为 `NaN`；压缩传输（如 gzip）下该头是压缩后大小，
 * 与解压后接收字节数不一致，进度比值可能超过 1。不校验状态码，错误响应的 body 同样会被读取。
 *
 * @param response - 待读取的响应，body 须未被消费；`null`/`undefined` 直接返回 `null`
 * @param onProgress - 进度回调，可选，每读到一块数据触发一次；入参依次为
 *   已累计接收的字节数（解压后）与总字节数，总字节数缺失或无法解析时为 `NaN`，
 *   使用前应先判 `Number.isNaN`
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
 *   console.log(Number.isNaN(total) ? `${received} B` : `${received}/${total}`);
 * });
 * ```
 */
export async function readResponseBytes(
  response: Response,
  onProgress?: (
    processedSize: number,
    totalSize: number,
  ) => void,
  totalSize?: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!isBrowser()) {
    throw new Error("readResponseBytes 只能在浏览器环境调用");
  }

  if (isNil(response)) {
    return null;
  }

  const reader = response.body?.getReader();
  if (isNil(reader)) {
    return null;
  }

  const contentLengthHeader = response.headers.get("Content-Length");
  const actualTotalSize = isFiniteNumber(totalSize) ? totalSize : isNotBlankString(contentLengthHeader)
    ? parseInt(contentLengthHeader, 10)
    : NaN;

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
    onProgress?.(receivedSize, actualTotalSize);
  }

  const all = new Uint8Array(receivedSize);
  let position = 0;
  for (const chunk of chunks) {
    all.set(chunk, position);
    position += chunk.length;
  }
  return all;
}