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
 * 内置解析格式表，按“从最具体到最宽松”排列。
 *
 * date-fns v4 的 `parse()` 要求整串被完全消费，带时分秒的输入必须由更长的格式先行
 * 匹配，否则会被 `yyyy-MM-dd` 判为不匹配。
 */
const DATE_FORMATS = ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd"];

/**
 * {@link parseDate} 的配置项。
 */
export interface ParseDateOptions {
  /**
   * 自定义解析格式表。该项**替换**内置的 {@link DATE_FORMATS}，不与其合并。
   *
   * 传入空数组等同于未传，仍使用内置格式表。无论是否自定义，ISO 8601 输入（由
   * `parseISO()` 处理）始终作为最后的降级路径。
   */
  formats?: string[];
  /**
   * 解析失败或输入为空白时的返回值。
   *
   * 省略时 {@link parseDate} 返回 `null`。
   */
  defaultDate?: Date;
}

/**
 * 将日期字符串按多个候选格式解析为 `Date`。
 *
 * @remarks
 * 执行顺序：
 *
 * 1. 对输入执行 `trim()`，去除首尾空白。date-fns 不容忍前导空格；
 * 2. 依次以 {@link ParseDateOptions.formats} 或内置 {@link DATE_FORMATS} 尝试解析，
 *    命中即返回；
 * 3. 全部未命中时以 `parseISO()` 降级，因此 `2024-01-05T10:30:45Z` 一类输入即使不在
 *    格式表中也能解析。
 *
 * 成功判定使用 `isValid()`，不依赖异常捕获：date-fns v4 的 `parse()` 在格式不匹配时
 * 返回 `Invalid Date` 而不抛出异常，以 `try/catch` 判定将全部漏判。
 *
 * `parse()` 的 `referenceDate` 取调用时刻。内置格式均包含完整的年、月、日，该项不参与
 * 结果计算；仅当自定义格式缺少“年”时才会生效，缺月按 1 月、缺日按 1 日补全。
 *
 * @param dateStr - 待解析的日期字符串
 * @param options - 解析配置，见 {@link ParseDateOptions}
 * @returns 解析得到的 `Date`；无法解析时返回 `defaultDate`，未提供则返回 `null`
 * @throws RangeError 自定义格式串本身非法时由 date-fns 抛出，例如含未转义的字母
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
 * @remarks
 * 按本地时区的自然日比较，忽略时分秒：两端均先经 `startOfDay()` 归一化至当日零点，
 * 再取完整年数。归一化不可省略——`differenceInYears()` 对时刻敏感，出生时间为
 * `2000-01-01 23:00`、调用时刻为 `2026-01-01 01:00` 时直接相减得到 25，归一化后
 * 才是 26。
 *
 * 闰日口径与 `differenceInYears()` 一致，也与 Java 的 `Period.between(...).getYears()`
 * 等价：`2000-02-29` 出生，在 `2026-02-28` 返回 25，在 `2026-03-01` 返回 26。
 *
 * @param birthDate - 出生日期，可为 `Date`、时间戳或日期字符串
 * @returns 周岁；入参为空、非法，或出生日期晚于今日时返回 `null`
 *
 * @example
 * ```ts
 * calculateAge(new Date(2000, 0, 1)); // 依调用日期而定
 * calculateAge(new Date(2999, 0, 1)); // null，未来日期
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
 * 以固定格式 `yyyy-MM-dd HH:mm:ss` 格式化日期时间。
 *
 * @remarks
 * 与直接调用 date-fns 的 `format()` 的区别是不抛出异常：`null`、`undefined`、空串、
 * `NaN` 与 `Invalid Date` 等无法格式化的输入统一返回 `defaultText`。
 *
 * `null` 与 `undefined` 需由 `isNil()` 单独拦截：`toDate(null)` 返回 epoch 且被
 * `isValid()` 判为合法，仅校验 `isValid()` 会把 `null` 格式化为 1970 年 1 月 1 日。
 *
 * 字符串入参由 `new Date()` 解析，可接受范围取决于宿主引擎。需要确定性解析时，应先经
 * {@link parseDate} 转为 `Date` 再传入。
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
 * 以固定格式 `yyyy-MM-dd` 格式化日期。
 *
 * 输入校验与降级策略与 {@link formatAsDateTime} 相同，仅输出精度不同，同样不抛出异常。
 * 需要自定义格式串时直接使用 date-fns 的 `format()`。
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
