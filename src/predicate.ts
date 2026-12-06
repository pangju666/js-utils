import { isString } from "es-toolkit/predicate";

/**
 * 判断值是否为非空数组，并将类型收窄为非空元组。
 *
 * 判定条件为 `Array.isArray()` 返回 `true` 且 `length > 0`，不检查元素内容；`null`、
 * `undefined`、空数组以及非数组值（类数组对象、`arguments`、字符串）均返回 `false`。
 *
 * 收窄后的类型为 `[T, ...T[]]`，`for...of` 遍历、取首元素以及在
 * `noUncheckedIndexedAccess` 下访问元素均无需类型断言或 `undefined` 判断。
 *
 * @param array - 待判断的值，`null` 与 `undefined` 同样接受
 * @returns 非空数组时为 `true`，同时将类型收窄为 `[T, ...T[]]`；其余情况为 `false`
 *
 * @example
 * ```ts
 * const formats: string[] | undefined = options.formats;
 * if (isNotEmptyArray(formats)) {
 *   formats.length; // number，取值 >= 1
 * }
 * ```
 */
export function isNotEmptyArray<T>(array?: T[]): array is [T, ...T[]] {
  return Array.isArray(array) && array.length > 0;
}

/**
 * 判断值是否为非空字符串，不执行 `trim()`。
 *
 * 仅校验 `length > 0`，因此仅由空白字符组成的字符串（`"   "`、`"\t"`）返回 `true`；
 * 需要排除纯空白内容时使用 {@link isNotBlankString}。
 *
 * 返回类型为 `str is string`，收窄效果仅为从入参类型中移除 `undefined`——TypeScript
 * 无法表达“非空字符串”这一类型。
 *
 * @param str - 待判断的值，`null` 与 `undefined` 同样接受
 * @returns 非空字符串时为 `true`，同时将类型收窄为 `string`；其余情况为 `false`
 *
 * @example
 * ```ts
 * isNotEmptyString("a");   // true
 * isNotEmptyString("   "); // true，不做 trim
 * isNotEmptyString("");    // false
 * ```
 */
export function isNotEmptyString(str?: string): str is string {
  return isString(str) && str.length > 0;
}

/**
 * 判断值是否为非空白字符串。
 *
 * 先 `trim()` 再判断长度，仅由空白字符（空格、制表符、换行）组成的字符串返回 `false`；
 * 判断过程不修改原字符串。与 {@link isNotEmptyString} 的唯一差异是是否忽略首尾空白。
 *
 * 返回类型为 `str is string`，收窄效果仅为从入参类型中移除 `undefined`——TypeScript
 * 无法表达“非空白字符串”这一类型。
 *
 * @param str - 待判断的值，`null` 与 `undefined` 同样接受
 * @returns 去除首尾空白后仍有内容时为 `true`，同时将类型收窄为 `string`；其余情况为 `false`
 *
 * @example
 * ```ts
 * isNotBlankString(" a ");  // true
 * isNotBlankString("   ");  // false
 * ```
 */
export function isNotBlankString(str?: string): str is string {
  return isString(str) && str.trim().length > 0;
}
