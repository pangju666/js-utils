import { isBrowser, isString } from "es-toolkit/predicate";
import { isNotBlankString } from "./predicate";

/**
 * 触发浏览器下载。
 *
 * @remarks
 * 该函数不执行实际的文件传输，仅构造带有 `download` 属性的 `<a>` 元素并触发其
 * `click()`，传输过程由浏览器接管。因此不提供进度、完成回调或失败通知。
 *
 * `download` 属性仅对同源 URL、`blob:` URL 与 `data:` URL 生效。跨域 URL 下浏览器
 * 忽略该属性，链接按 `target="_blank"` 在新标签页打开，不产生下载；该降级行为用于
 * 避免当前页面被导航。
 *
 * `download` 属性始终会被赋值，`filename` 为空时赋值为空字符串而非省略。属性只要
 * 存在即生效，值为空时浏览器从 URL 路径末段推导文件名；`blob:` 与 `data:` URL 不含
 * 路径，将得到随机文件名，此类场景应显式传入 `filename`。属性缺失时元素退化为普通
 * 链接，点击行为等同于页面跳转。
 *
 * @param url - 下载地址。空白字符串时直接返回，不构造元素，也不触发点击
 * @param filename - 建议的文件名。为空时由浏览器从 URL 推导；跨域时该值不生效
 * @throws Error 非浏览器环境（SSR）调用时抛出
 *
 * @example
 * ```ts
 * downloadFile("/api/export/report.xlsx", "报表.xlsx");
 *
 * // Blob URL 不含路径，必须显式指定文件名，用完后释放
 * const objectUrl = URL.createObjectURL(blob);
 * downloadFile(objectUrl, "导出.csv");
 * URL.revokeObjectURL(objectUrl);
 * ```
 */
export function downloadFile(url: string, filename: string = ""): void {
  if (!isBrowser()) {
    throw new Error("downloadFile 只能在浏览器环境调用");
  }

  if (!isNotBlankString(url)) {
    return;
  }

  const a = document.createElement("a");
  a.href = url;
  a.download = isNotBlankString(filename) ? filename.trim() : "";
  // 跨域时 download 失效，用新标签兜底，避免整个页面被导航走
  a.target = "_blank";
  a.style.display = "none";

  // Safari / iOS 要求元素在文档中，脱离文档的 click() 不会触发下载
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * 复制文本到剪贴板。
 *
 * @remarks
 * 优先调用异步剪贴板 API `navigator.clipboard.writeText()`。该 API 仅在安全上下文
 * （HTTPS 与 localhost）中可用。调用失败时按错误类型分别处理：
 *
 * - `NotAllowedError`：由用户拒绝授权、调用未处于用户手势的调用栈内，或所在 iframe
 *   未授予 `clipboard-write` 权限策略导致。此时返回 `false`，不执行降级方案。
 * - 其它错误：降级为隐藏 `<textarea>` 配合 `document.execCommand("copy")` 的同步
 *   复制方案。
 *
 * 异步 API 不可用时（非安全上下文、浏览器内核不支持）同样执行降级方案。降级方案亦
 * 可能失败，此时返回值为 `document.execCommand("copy")` 的结果。
 *
 * 降级方案创建一个不可见且只读的 `<textarea>`，写入文本、选中后执行复制，随后移除该
 * 元素。`readonly` 用于抑制 iOS 软键盘弹出；离屏定位与 `opacity: 0` 用于避免页面滚动
 * 跳动；`setSelectionRange()` 用于弥补 `select()` 在 iOS Safari 上不可靠的行为。
 *
 * @param text - 要复制的文本
 * @returns 复制是否成功。`text` 非字符串或遇到 `NotAllowedError` 时为 `false`
 * @throws Error 非浏览器环境（SSR）调用时抛出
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

  // navigator.clipboard 只在安全上下文（https / localhost）可用
  if (navigator.clipboard?.writeText) {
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

  // execCommand 已被标记废弃，但仍是旧环境唯一的同步复制手段
  const copied = document.execCommand("copy");
  textArea.remove();

  return copied;
}