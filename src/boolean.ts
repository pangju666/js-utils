/*
 * Copyright 2002-2024 the original author or authors.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { isBoolean, isNil, isNumber, isString } from "es-toolkit/predicate";

/**
 * 将布尔值映射为整数。
 *
 * 映射值须为整数，`NaN`、`Infinity`、小数与数字字符串均视为非法，负数与 `0` 合法。
 * 省略单个映射参数时取默认值，不视为参数非法。
 *
 * @param value - 待转换的布尔值
 * @param trueValue - `true` 对应的整数，默认 `1`
 * @param falseValue - `false` 对应的整数，默认 `0`
 * @returns 映射结果；`value` 非布尔值或映射值非整数时为 `null`
 *
 * @example
 * ```ts
 * booleanToInteger(true);          // 1
 * booleanToInteger(false, 10, 20); // 20
 * booleanToInteger(true, 1.5);     // null
 * booleanToInteger(1 as any);      // null
 * ```
 */
export function booleanToInteger(
  value: boolean,
  trueValue?: number,
  falseValue?: number,
): number | null;
/**
 * 实现签名。入参放宽为 `unknown`，以便在运行时校验类型。
 *
 * @internal
 */
export function booleanToInteger(
  value: unknown,
  trueValue: unknown = 1,
  falseValue: unknown = 0,
): number | null {
  if (
    !isBoolean(value) ||
    !isNumber(trueValue) ||
    !isNumber(falseValue) ||
    !Number.isInteger(trueValue) ||
    !Number.isInteger(falseValue)
  ) {
    return null;
  }
  return value ? trueValue : falseValue;
}

/**
 * 将布尔值映射为字符串。
 *
 * 映射值原样输出，不执行 `trim()`，不改变大小写；空字符串属于合法值。
 * 省略单个映射参数时取默认值，不视为参数非法。
 *
 * @param value - 待转换的布尔值
 * @param trueValue - `true` 对应的字符串，默认 `"true"`
 * @param falseValue - `false` 对应的字符串，默认 `"false"`
 * @returns 映射结果；`value` 非布尔值或映射值非字符串时为 `null`
 *
 * @example
 * ```ts
 * booleanToString(true);              // "true"
 * booleanToString(false, "是", "否");  // "否"
 * booleanToString(true, "Y");         // "Y"
 * booleanToString("true" as any);     // null
 * ```
 */
export function booleanToString(
  value: boolean,
  trueValue?: string,
  falseValue?: string,
): string | null;
/**
 * 实现签名。入参放宽为 `unknown`，以便在运行时校验类型。
 *
 * @internal
 */
export function booleanToString(
  value: unknown,
  trueValue: string = "true",
  falseValue: string = "false",
): string | null {
  if (!isBoolean(value) || !isString(trueValue) || !isString(falseValue)) {
    return null;
  }
  return value ? trueValue : falseValue;
}

/**
 * 将数字或字符串解析为布尔值。
 *
 * 解析规则取决于 `trueValue` 与 `falseValue` 是否成对提供。
 *
 * 未提供映射时使用内置词表：
 *
 * - 数字：整数且 `>= 1` 为 `true`，整数且 `< 1` 为 `false`，非整数返回 `null`
 * - 字符串：忽略大小写匹配 `yes` / `y` / `on` / `true` / `t` / `1` 为 `true`，
 *   匹配 `no` / `n` / `off` / `false` / `f` / `0` 为 `false`，其余返回 `null`
 *
 * 提供映射时按等值比较：数字严格相等，字符串忽略大小写；只提供其中一个映射参数时返回 `null`。
 *
 * 字符串不执行 `trim()`，空字符串不在词表中。传入布尔值时原样返回并忽略映射参数。
 *
 * @param value - 待解析的值
 * @param trueValue - 自定义“真”取值，需与 `falseValue` 成对提供
 * @param falseValue - 自定义“假”取值，需与 `trueValue` 成对提供
 * @returns 解析结果；无法判定时为 `null`
 *
 * @example
 * ```ts
 * parseBoolean("TRUE");   // true
 * parseBoolean("0");      // false
 * parseBoolean(5);        // true
 * parseBoolean(0);        // false
 * parseBoolean(1.5);      // null
 * parseBoolean(" true "); // null，不做 trim
 * parseBoolean(1, 1, 0);  // true
 * parseBoolean(2, 1, 0);  // null
 * ```
 */
export function parseBoolean(
  value: number | string,
  trueValue?: number | string,
  falseValue?: number | string,
): boolean | null;
/**
 * 实现签名。入参放宽为 `unknown`，以便在运行时校验类型。
 *
 * @internal
 */
export function parseBoolean(
  value: unknown,
  trueValue?: unknown,
  falseValue?: unknown,
): boolean | null {
  if (isBoolean(value)) {
    return value;
  } else if (isNumber(value)) {
    if (isNil(trueValue) && isNil(falseValue)) {
      if (Number.isInteger(value)) {
        return value >= 1;
      }
    } else if (isNumber(trueValue) && isNumber(falseValue)) {
      if (value === trueValue) {
        return true;
      } else if (value === falseValue) {
        return false;
      }
    }
  } else if (isString(value)) {
    const lowerCaseValue = value.toLowerCase();
    if (isNil(trueValue) && isNil(falseValue)) {
      if (
        lowerCaseValue === "yes" ||
        lowerCaseValue === "y" ||
        lowerCaseValue === "on" ||
        lowerCaseValue === "true" ||
        lowerCaseValue === "t" ||
        lowerCaseValue === "1"
      ) {
        return true;
      } else if (
        lowerCaseValue === "no" ||
        lowerCaseValue === "n" ||
        lowerCaseValue === "off" ||
        lowerCaseValue === "false" ||
        lowerCaseValue === "f" ||
        lowerCaseValue === "0"
      ) {
        return false;
      }
    } else if (isString(trueValue) && isString(falseValue)) {
      if (lowerCaseValue === trueValue.toLowerCase()) {
        return true;
      } else if (lowerCaseValue === falseValue.toLowerCase()) {
        return false;
      }
    }
  }
  return null;
}
