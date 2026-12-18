import { isString } from "es-toolkit/predicate";

/**
 * 判断值是否为非空数组，并将类型收窄为 `[T, ...T[]]`。
 *
 * 只检查 `Array.isArray()` 与 `length > 0`，不检查元素内容。
 *
 * @param array - 待判断的值，接受 `null` 与 `undefined`
 * @returns 非空数组时为 `true`
 *
 * @example
 * ```ts
 * const formats: string[] | undefined = options.formats;
 * if (isNotEmptyArray(formats)) {
 *   formats.length; // number，>= 1
 * }
 * ```
 */
export function isNotEmptyArray<T>(array?: T[]): array is [T, ...T[]] {
  return Array.isArray(array) && array.length > 0;
}

/**
 * 判断值是否为非空字符串，不执行 `trim()`。
 *
 * 仅由空白字符组成的字符串返回 `true`，需排除纯空白内容时用 {@link isNotBlankString}。
 *
 * @param value - 待判断的值，接受 `null` 与 `undefined`
 * @returns 长度大于 0 时为 `true`，类型收窄为 `string`
 *
 * @example
 * ```ts
 * isNotEmptyString("a");   // true
 * isNotEmptyString("   "); // true
 * isNotEmptyString("");    // false
 * ```
 */
export function isNotEmptyString(value?: unknown): value is string {
  return isString(value) && value.length > 0;
}

/**
 * 判断值是否为非空白字符串。
 *
 * 执行 `trim()` 后判断长度，仅由空白字符组成的字符串返回 `false`。
 *
 * @param value - 待判断的值，接受 `null` 与 `undefined`
 * @returns 去除首尾空白后长度大于 0 时为 `true`，类型收窄为 `string`
 *
 * @example
 * ```ts
 * isNotBlankString(" a "); // true
 * isNotBlankString("   "); // false
 * ```
 */
export function isNotBlankString(value?: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}
