import { isNotBlankString } from "./predicate";
import { uniq } from "es-toolkit/array";

/**
 * 过滤空白字符串，返回仅含有效内容的新数组。
 *
 * 空白判定委托给 {@link isNotBlankString}：先 `trim()` 再判断长度，因此 `""`、
 * `"   "`、`"\t\n"` 均被剔除。原数组不被修改。
 *
 * @param values - 待过滤的字符串数组。传入非数组（`null`、`undefined`）时返回空数组，不抛出异常
 * @returns 非空白字符串组成的新数组，保持原有相对顺序
 *
 * @example
 * ```ts
 * getNotBlankStrings(["a", "", "  ", "b"]); // ["a", "b"]
 * ```
 */
export function getNotBlankStrings(values: string[]): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return values.filter((str) => isNotBlankString(str));
}

/**
 * 过滤空白字符串并去重，返回新数组。
 *
 * 执行顺序为先过滤、后去重。`uniq` 保留每个值首次出现的位置，因此结果顺序为各非空白
 * 字符串首次出现所形成的序列。原数组不被修改。
 *
 * @param values - 待处理的字符串数组。传入非数组（`null`、`undefined`）时返回空数组，不抛出异常
 * @returns 去重后的非空白字符串数组，保持首次出现的顺序
 *
 * @example
 * ```ts
 * getUniqueNotBlankStrings(["a", "", "b", "a"]); // ["a", "b"]
 * ```
 */
export function getUniqueNotBlankStrings(values: string[]): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return uniq(getNotBlankStrings(values));
}
