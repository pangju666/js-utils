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

import {
  parse,
  parseISO,
  isValid,
  format,
  startOfDay,
  differenceInYears,
  toDate,
  type FormatOptions,
  type DateArg,
} from "date-fns";
import { isNil } from "es-toolkit/predicate";
import { isNotBlankString, isNotEmptyArray } from "./predicate";

/**
 * 内置解析格式表，按从最具体到最宽松的顺序排列。
 *
 * `parse()` 要求整串被完全消费，带时分秒的输入须由更长的格式先行匹配。
 */
const DATE_FORMATS = [
  "yyyy-MM-dd HH:mm:ss",
  "yyyy-MM-dd HH:mm",
  "yyyy-MM-dd",
] as const;

/** {@link parseDate} 的配置项。 */
export interface ParseDateOptions {
  /**
   * 自定义解析格式表，替换内置格式表而非合并。空数组视为未传。
   *
   * ISO 8601 输入始终由 `parseISO()` 兜底。
   */
  formats?: string[];
  /** 解析失败或输入为空白时的返回值，省略时返回 `null`。 */
  defaultDate?: Date;
}

/**
 * 按多个候选格式将日期字符串解析为 `Date`。
 *
 * 处理顺序：`trim()` 去除首尾空白 → 依次尝试 `formats` 或内置格式表 → 以 `parseISO()` 降级，
 * 因此 ISO 8601 输入即使不在格式表中也能解析。
 *
 * 成功判定基于 `isValid()`，不依赖异常捕获：格式不匹配时 `parse()` 返回 `Invalid Date` 而不抛出。
 *
 * @param dateStr - 待解析的日期字符串
 * @param options - 解析配置，见 {@link ParseDateOptions}
 * @returns 解析结果；无法解析时返回 `defaultDate`，未提供则为 `null`
 * @throws {RangeError} 自定义格式串非法时由 date-fns 抛出
 *
 * @example
 * ```ts
 * parseDate("2024-01-05");                          // 2024-01-05 00:00:00
 * parseDate("2024-01-05 10:30");                    // 2024-01-05 10:30:00
 * parseDate("2024-01-05T10:30:45Z");                // ISO 降级命中
 * parseDate("  ");                                  // null
 * parseDate("  ", { defaultDate: new Date() });     // 传入的默认值
 * parseDate("20240105", { formats: ["yyyyMMdd"] }); // 仅使用自定义格式
 * ```
 */
export function parseDate(
  dateStr: string,
  options: ParseDateOptions = {},
): Date | null {
  const { formats, defaultDate } = options;

  if (!isNotBlankString(dateStr)) {
    return defaultDate ?? null;
  }

  const input = dateStr.trim();
  const referenceDate = new Date();
  const candidates = isNotEmptyArray(formats) ? formats : DATE_FORMATS;

  for (const formatStr of candidates) {
    const date = parse(input, formatStr, referenceDate);
    if (isValid(date)) {
      return date;
    }
  }

  const isoDate = parseISO(input);
  if (isValid(isoDate)) {
    return isoDate;
  }

  return defaultDate ?? null;
}

/**
 * 计算周岁年龄。
 *
 * 按本地时区的自然日比较：两端先经 `startOfDay()` 归一化至当日零点再取完整年数，
 * 因此忽略时分秒，闰日口径与 `differenceInYears()` 一致。
 *
 * @param birthDate - 出生日期，可为 `Date`、时间戳或日期字符串
 * @returns 周岁；入参为空、非法，或出生日期晚于今日时返回 `null`
 *
 * @example
 * ```ts
 * calculateAge(new Date(2000, 0, 1)); // 依调用日期而定
 * calculateAge(new Date(2999, 0, 1)); // null
 * ```
 */
export function calculateAge(birthDate: DateArg<Date>): number | null {
  if (isNil(birthDate) || !isValid(birthDate)) {
    return null;
  }

  const today = startOfDay(Date.now());
  const birth = startOfDay(birthDate);

  if (birth.getTime() > today.getTime()) {
    return null;
  }

  return differenceInYears(today, birth);
}

/**
 * 以 `yyyy-MM-dd HH:mm:ss` 格式化日期时间。
 *
 * 无法格式化的输入（`null`、`undefined`、空串、`NaN`、`Invalid Date`）统一返回 `defaultText`，不抛异常。
 * `null` 与 `undefined` 需单独拦截：`toDate(null)` 会返回 epoch 且被 `isValid()` 判为合法。
 *
 * 字符串入参由 `new Date()` 解析，结果取决于宿主引擎；需要确定性解析时先经 {@link parseDate} 转换。
 *
 * @param date - 待格式化的日期、时间戳或日期字符串
 * @param defaultText - 无法格式化时返回的占位文案，默认空字符串
 * @param options - date-fns 格式化选项，例如 `locale`
 * @returns 格式化结果；无法格式化时返回 `defaultText`
 *
 * @example
 * ```ts
 * formatAsDateTime(new Date(2024, 0, 5, 10, 30, 45)); // "2024-01-05 10:30:45"
 * formatAsDateTime(null as any);                      // ""
 * formatAsDateTime("abc", "-");                       // "-"
 * ```
 */
export function formatAsDateTime(
  date: DateArg<Date>,
  defaultText: string = "",
  options?: FormatOptions,
): string {
  if (isNil(date) || !isValid(toDate(date))) {
    return defaultText;
  }

  return format(date, "yyyy-MM-dd HH:mm:ss", options);
}

/**
 * 以 `yyyy-MM-dd` 格式化日期。
 *
 * 输入校验与降级策略同 {@link formatAsDateTime}，仅输出精度不同，不抛异常。
 *
 * @param date - 待格式化的日期、时间戳或日期字符串
 * @param defaultText - 无法格式化时返回的占位文案，默认空字符串
 * @param options - date-fns 格式化选项，例如 `locale`
 * @returns 格式化结果；无法格式化时返回 `defaultText`
 *
 * @example
 * ```ts
 * formatAsDate(new Date(2024, 0, 5, 10, 30, 45)); // "2024-01-05"
 * formatAsDate(undefined as any);                 // ""
 * formatAsDate(new Date(NaN), "-");               // "-"
 * ```
 */
export function formatAsDate(
  date: DateArg<Date>,
  defaultText: string = "",
  options?: FormatOptions,
): string {
  if (isNil(date) || !isValid(toDate(date))) {
    return defaultText;
  }
  return format(date, "yyyy-MM-dd", options);
}
