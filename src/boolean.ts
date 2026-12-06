import { isBoolean, isNil, isNumber, isString } from "es-toolkit/predicate";

/**
 * 按自定义规则将布尔值映射为整数。
 *
 * `value` 非布尔值，或映射值非整数时返回 `null`。判定使用 `Number.isInteger()`，因此
 * `NaN`、`Infinity`、`1.5` 与数字字符串 `"1"` 均被拒绝；负数与 `0` 是合法映射值。
 *
 * `trueValue` 与 `falseValue` 的默认值分别为 `1` 与 `0`，省略单个参数时取默认值，
 * 不视为参数非法。
 *
 * @param value - 待转换的布尔值
 * @param trueValue - `true` 对应的整数，默认 `1`
 * @param falseValue - `false` 对应的整数，默认 `0`
 * @returns `value` 对应的整数；参数非法时返回 `null`
 *
 * @example
 * ```ts
 * booleanToInteger(true);          // 1
 * booleanToInteger(false, 10, 20); // 20
 * booleanToInteger(true, 1.5);     // null，非整数
 * booleanToInteger(1 as any);      // null，不是布尔值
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
 * 按自定义规则将布尔值映射为字符串。
 *
 * `value` 非布尔值，或映射值非字符串时返回 `null`。映射值原样输出，不执行 `trim()`，
 * 不改变大小写；空字符串是合法字符串，会被正常返回。
 *
 * `trueValue` 与 `falseValue` 的默认值分别为 `"true"` 与 `"false"`，省略单个参数时
 * 取默认值，不视为参数非法。
 *
 * @param value - 待转换的布尔值
 * @param trueValue - `true` 对应的字符串，默认 `"true"`
 * @param falseValue - `false` 对应的字符串，默认 `"false"`
 * @returns `value` 对应的字符串；参数非法时返回 `null`
 *
 * @example
 * ```ts
 * booleanToString(true);             // "true"
 * booleanToString(false, "是", "否"); // "否"
 * booleanToString(true, "Y");        // "Y"，falseValue 取默认值 "false"
 * booleanToString("true" as any);    // null，不是布尔值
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
 * 将数字或字符串解析为布尔值，无法判定时返回 `null`。
 *
 * @remarks
 * 解析规则取决于 `trueValue` 与 `falseValue` 是否**成对**提供。
 *
 * 未提供映射（两者均为 `null` 或 `undefined`）时采用内置词表：
 *
 * - 数字：整数且 `>= 1` 为 `true`；整数且 `< 1`（含 `0` 与负数）为 `false`；非整数
 *   返回 `null`
 * - 字符串：忽略大小写完全匹配 `yes` / `y` / `on` / `true` / `t` / `1` 为 `true`；
 *   匹配 `no` / `n` / `off` / `false` / `f` / `0` 为 `false`；其余返回 `null`
 *
 * 提供映射时采用等值比较：
 *
 * - 数字：与 `trueValue` 或 `falseValue` 严格相等时返回对应结果，其余返回 `null`
 * - 字符串：与映射值忽略大小写比较，其余返回 `null`
 *
 * 边界行为：
 *
 * - 仅提供 `trueValue` 或仅提供 `falseValue` 时两套规则均不成立，返回 `null`；
 * - 字符串不执行 `trim()`，`" true "` 返回 `null`，调用方需自行 `trim()`；
 * - 空字符串 `""` 不在内置词表中，返回 `null`；
 * - 传入布尔值时原样返回，此时忽略 `trueValue` 与 `falseValue`。该路径不在对外签名
 *   声明范围内，仅供 JavaScript 调用方使用。
 *
 * @param value - 待解析的值
 * @param trueValue - 自定义的“真”取值，需与 `falseValue` 成对提供
 * @param falseValue - 自定义的“假”取值，需与 `trueValue` 成对提供
 * @returns 解析结果；无法判定时返回 `null`
 *
 * @example
 * ```ts
 * parseBoolean("TRUE");   // true
 * parseBoolean("0");      // false
 * parseBoolean(5);        // true
 * parseBoolean(0);        // false
 * parseBoolean(1.5);      // null，非整数
 * parseBoolean(" true "); // null，不做 trim
 * parseBoolean(1, 1, 0);  // true
 * parseBoolean(2, 1, 0);  // null，不在映射表中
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
