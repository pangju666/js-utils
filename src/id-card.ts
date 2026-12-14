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

import { isNotBlankString } from "./predicate";
import { ID_CARD } from "./regexp";

/** 18 位身份证校验码表，下标为加权和对 11 取模的结果。 */
const VERIFY_CODE = "10X98765432" as const;

/** 前 17 位加权因子。 */
const VERIFY_CODE_WEIGHT = [
  7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2,
] as const;

/** 出生年份下限。 */
const MIN_YEAR = 1920 as const

/** 15 位身份证格式：全数字。 */
const ID_CARD_15 = /^\d{15}$/;

/** 18 位身份证格式：前 17 位数字，末位为数字或 `X`。 */
const ID_CARD_18 = /^\d{17}[\dXx]$/;

/**
 * 校验 18 位身份证号码。
 *
 * 依次检查非空、长度、格式、加权模 11 校验码与出生日期，全部通过才返回 `true`。
 * 15 位号码一律返回 `false`。
 *
 * 出生日期需不早于 1920 年且不晚于当前日期；末位 `x` 与 `X` 等价。
 *
 * @param idCardNumber - 待校验的身份证号码
 * @returns 通过全部检查时为 `true`，否则为 `false`，不抛异常
 *
 * @example
 * ```ts
 * isValidIdCard("11010519491231002X"); // true
 * isValidIdCard("110105194912310021"); // false，校验码不符
 * isValidIdCard("130503670401001");    // false，15 位不支持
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
    const digit = idCardNumber.charCodeAt(index) - 48;
    if (digit < 0 || digit > 9) {
      return false;
    }
    sum += digit * weight;
  }
  if (idCardNumber.charAt(17).toUpperCase() !== VERIFY_CODE.charAt(sum % 11)) {
    return false;
  }

  const birthDate = parseIdCardBirthDate(idCardNumber);
  if (birthDate === null || birthDate.getFullYear() < MIN_YEAR) {
    return false;
  }
  return birthDate.getTime() <= Date.now();
}

/**
 * 从身份证号码解析性别。
 *
 * 18 位取第 17 位、15 位取第 15 位的奇偶，奇数为男、偶数为女。
 * 只判断位数与字符形状，不做校验码和日期校验。
 *
 * @param idCardNumber - 15 位或 18 位身份证号码
 * @returns `"男"` 或 `"女"`；位数不符或含非法字符时为 `null`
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
 * 从身份证号码解析出生日期，返回本地时区零点。
 *
 * 15 位取第 7–12 位并将年份补为 19xx，18 位取第 7–14 位。
 *
 * 只校验日期是否成立，不判断年份上下限；该约束由 {@link isValidIdCard} 负责。
 *
 * @param idCardNumber - 15 位或 18 位身份证号码
 * @returns 出生日期；位数不符、含非法字符或日期不存在（如 `2024-02-30`）时为 `null`，不抛异常
 *
 * @example
 * ```ts
 * parseIdCardBirthDate("11010519491231002X"); // 1949-12-31 00:00（本地时区）
 * parseIdCardBirthDate("130503670401001");    // 1967-04-01 00:00
 * parseIdCardBirthDate("11010520240230002X"); // null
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
