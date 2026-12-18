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

import { isBrowser, isFunction, isString } from "es-toolkit/predicate";
import { isNotBlankString } from "./predicate";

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