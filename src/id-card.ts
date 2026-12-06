/**
 * 身份证号码工具。
 *
 * 可从主入口 `@pangju666/utils` 直接导入，也可按子路径 `@pangju666/utils/id-card` 导入。
 *
 * @packageDocumentation
 */

import { isNotBlankString } from "./predicate";
import { ID_CARD } from "./regexp";

/** 18 位身份证的校验码表，下标为加权和对 11 取模的结果。 */
const VERIFY_CODE = "10X98765432";

/** 前 17 位的加权因子，与 {@link VERIFY_CODE} 配合做模 11 校验。 */
const VERIFY_CODE_WEIGHT = [
  7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2,
] as const;

/** 认可的出生年份下限，早于该年份一律视为非法。 */
const MIN_YEAR = 1920;

/** 15 位身份证：全数字。 */
const ID_CARD_15 = /^\d{15}$/;

/** 18 位身份证：前 17 位数字，末位数字或 `X`。 */
const ID_CARD_18 = /^\d{17}[\dXx]$/;

/**
 * 校验 18 位身份证号码是否有效。
 *
 * 依次检查非空、长度、格式、加权模 11 校验码、出生日期，五项全过才返回 `true`。
 * 15 位号码在这里一律返回 `false`——老号码没有校验码，无法做完整校验。
 *
 * @remarks
 * 出生日期要求不早于 1920 年、不晚于今天；未来日期（例如写错的年份）会被判为无效。
 *
 * 校验码比对时末位的 `x` 与 `X` 等价。
 *
 * @param idCardNumber - 待校验的身份证号码
 * @returns 通过全部检查时为 `true`，否则为 `false`（不抛异常）
 *
 * @example
 * ```ts
 * isValidIdCard("11010519491231002X"); // true
 * isValidIdCard("110105194912310021"); // false（校验码不符）
 * isValidIdCard("130503670401001");    // false（15 位不支持）
 * ```
 */
export function isValidIdCard(idCardNumber: string): boolean {
  if (!isNotBlankString(idCardNumber) || idCardNumber.length !== 18) {
    return false;
  }
  if (!ID_CARD.test(idCardNumber)) {
    return false;
  }

  let sum = 0;
  for (const [index, weight] of VERIFY_CODE_WEIGHT.entries()) {
    // 不直接 Number(charAt)：非数字会得到 NaN，让 sum 落入 charAt(NaN) 的静默取值
    const digit = idCardNumber.charCodeAt(index) - 48;
    if (digit < 0 || digit > 9) {
      return false;
    }
    sum += digit * weight;
  }
  if (idCardNumber.charAt(17).toUpperCase() !== VERIFY_CODE.charAt(sum % 11)) {
    return false;
  }

  // ID_CARD 已含日期合法性判断，此处取不到 null，保留作为防御
  const birthDate = parseIdCardBirthDate(idCardNumber);
  if (birthDate === null || birthDate.getFullYear() < MIN_YEAR) {
    return false;
  }
  return birthDate.getTime() <= Date.now();
}

/**
 * 从身份证号码中解析性别。
 *
 * 18 位取第 17 位、15 位取第 15 位的奇偶：奇数为男，偶数为女。
 *
 * @remarks
 * 与 {@link isValidIdCard} 不同，这里**不做**校验码与日期校验，只判断位数与字符形状，
 * 因此一个校验码错误的号码仍可能返回性别。需要严格判定时先调 {@link isValidIdCard}。
 *
 * @param idCardNumber - 15 位或 18 位身份证号码
 * @returns `"男"` 或 `"女"`；位数不对、或含非数字字符（18 位末位允许 `X`/`x`）时返回 `null`
 *
 * @example
 * ```ts
 * getSex("11010519491231002X"); // "女"
 * getSex("130503670401001");    // "男"
 * getSex("123");                // null
 * ```
 */
export function getSex(idCardNumber: string): "男" | "女" | null {
  if (!isNotBlankString(idCardNumber)) {
    return null;
  }

  if (ID_CARD_15.test(idCardNumber)) {
    return Number(idCardNumber.charAt(14)) % 2 === 0 ? "女" : "男";
  }
  if (ID_CARD_18.test(idCardNumber)) {
    return Number(idCardNumber.charAt(16)) % 2 === 0 ? "女" : "男";
  }
  return null;
}

/**
 * 从身份证号码中解析出生日期。
 *
 * 15 位取第 7–12 位并把年份补成 19xx，18 位取第 7–14 位；返回值为**本地时区的零点**。
 *
 * @remarks
 * 日期不存在时（`2024-02-30`、`2024-13-01`）返回 `null`，而不是像 Java 的
 * `LocalDate.of` 那样抛 `DateTimeException`；调用方不必包 try/catch。
 *
 * 只校验日期本身是否成立，不判断是否早于 1920 年或晚于今天——那是 {@link isValidIdCard}
 * 的职责。
 *
 * @param idCardNumber - 15 位或 18 位身份证号码
 * @returns 出生日期；位数不对、含非数字字符或日期不存在时返回 `null`
 *
 * @example
 * ```ts
 * parseIdCardBirthDate("11010519491231002X"); // 1949-12-31 00:00（本地时区）
 * parseIdCardBirthDate("130503670401001");    // 1967-04-01 00:00（15 位按 19xx 补年）
 * parseIdCardBirthDate("11010520240230002X"); // null（2 月 30 日不存在）
 * ```
 */
export function parseIdCardBirthDate(idCardNumber: string): Date | null {
  if (!isNotBlankString(idCardNumber)) {
    return null;
  }

  let yearText: string;
  let monthStart: number;
  if (ID_CARD_15.test(idCardNumber)) {
    yearText = `19${idCardNumber.substring(6, 8)}`;
    monthStart = 8;
  } else if (ID_CARD_18.test(idCardNumber)) {
    yearText = idCardNumber.substring(6, 10);
    monthStart = 10;
  } else {
    return null;
  }

  const year = Number(yearText);
  const month = Number(idCardNumber.substring(monthStart, monthStart + 2));
  const day = Number(idCardNumber.substring(monthStart + 2, monthStart + 4));
  const date = new Date(year, month - 1, day);
  date.setFullYear(year);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}
