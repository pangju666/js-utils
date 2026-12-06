/**
 * 金额处理：千位分隔格式化与人民币中文大写转换。
 *
 * 输入既可以是 `number`，也可以是十进制字符串。金额一旦具有结算或法律含义就该传
 * 字符串——`number` 走的是二进制浮点，`0.1 + 0.2` 这类误差会一路带到结果里。
 *
 * 两个函数共用同一套口径：HALF_UP 舍入到分；`null`、`undefined`、空串返回空串；
 * `NaN`、`±Infinity` 与超出节单位范围的金额抛 `RangeError`。无法解析的字符串
 * （`"12a"`、`"1.2.3"`）仍返回空串，按「没有金额」处理。
 */

import { isNil } from "es-toolkit/predicate";

/** 中文数字，下标即面值。 */
const CN_DIGITS = [
  "零",
  "壹",
  "贰",
  "叁",
  "肆",
  "伍",
  "陆",
  "柒",
  "捌",
  "玖",
] as const;

/** 节内单位，从个位起：个、拾、佰、仟。 */
const CN_UNITS = ["", "拾", "佰", "仟"] as const;

/** 节单位，从低到高每四位一节。 */
const CN_SECTION_UNITS = ["", "万", "亿", "万亿", "亿亿"] as const;

/** 小数单位，分别为角、分。 */
const CN_DECIMAL_UNITS = ["角", "分"] as const;

/** 十进制金额字面量：可选符号、整数部分、可选小数部分。 */
const AMOUNT_PATTERN = /^([+-])?(\d+)(?:\.(\d+))?$/;

/**
 * 解析后的金额。
 *
 * `cents` 只保留两位小数，`thirdDigit` 是第三位小数，供 {@link roundHalfUp} 舍入到分。
 */
interface ParsedAmount {
  readonly negative: boolean;
  readonly yuan: bigint;
  readonly cents: number;
  readonly thirdDigit: number;
}

/**
 * 把 `number` 转成十进制字面量。
 *
 * `String(value)` 给出的是最短可逆十进制表示，与 Java `BigDecimal.valueOf(double)` 同源，
 * 因此两侧在同一份输入上会得到相同的数字序列。指数形式需要展开后再交给正则：
 * 小于 `1e-6` 的走 `toFixed`，`1e21` 及以上此时全是整数，直接由 `BigInt` 展开。
 *
 * @param value - 待转换的数值
 * @returns 十进制字面量
 * @throws RangeError `value` 为 `NaN` 或 `±Infinity`
 */
function numberToDecimalText(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`金额必须是有限数值，收到 ${value}`);
  }

  const text = String(value);
  if (!/[eE]/.test(text)) {
    return text;
  }
  if (Math.abs(value) >= 1e21) {
    return BigInt(value).toString();
  }
  return value.toFixed(20).replace(/0+$/, "").replace(/\.$/, "");
}

/**
 * 解析金额输入。
 *
 * @param amount - 金额，`number` 或十进制字符串
 * @returns 解析结果；字符串格式不合法时返回 `null`
 * @throws RangeError `amount` 为 `number` 且不是有限数值
 */
function parseAmount(amount: number | string): ParsedAmount | null {
  const text =
    typeof amount === "number" ? numberToDecimalText(amount) : amount.trim();

  const match = AMOUNT_PATTERN.exec(text);
  if (match === null) {
    return null;
  }
  const integerText = match[2];
  if (integerText === undefined) {
    return null;
  }

  const fractionText = match[3] ?? "";
  const fraction = fractionText.padEnd(3, "0");
  return {
    negative: match[1] === "-",
    yuan: BigInt(integerText),
    cents: Number(fraction.slice(0, 2)),
    thirdDigit: Number(fraction.charAt(2)),
  };
}

/**
 * 按 HALF_UP 把第三位小数舍入到分。
 *
 * 只看第三位：`5` 及以上进位，`4` 及以下舍去，与 Java `RoundingMode.HALF_UP` 一致。
 *
 * @param cents - 前两位小数，取值 0–99
 * @param thirdDigit - 第三位小数，取值 0–9
 * @returns 舍入后的分值，可能为 `100`（进一位到元）
 */
function roundHalfUp(cents: number, thirdDigit: number): number {
  return thirdDigit >= 5 ? cents + 1 : cents;
}

/**
 * 给整数部分加千位分隔符。
 *
 * @param value - 非负整数
 * @returns 形如 `1,234,567` 的字符串
 */
function groupThousands(value: bigint): string {
  const digits = value.toString();
  let grouped = "";
  for (let index = 0; index < digits.length; index++) {
    if (index > 0 && (digits.length - index) % 3 === 0) {
      grouped += ",";
    }
    grouped += digits.charAt(index);
  }
  return grouped;
}

/**
 * 把四位以内的节转成中文。
 *
 * 节内零只补一次，末尾零不补，因此 `3050` 得到 `叁仟零伍拾`、`20` 得到 `贰拾`。
 *
 * @param section - 0–9999 的节值
 * @returns 中文字符串，`0` 返回空串
 */
function sectionToChinese(section: number): string {
  let text = "";
  let pendingZero = false;
  for (let position = 3; position >= 0; position--) {
    const digit = Math.floor(section / 10 ** position) % 10;
    if (digit === 0) {
      if (text.length > 0) {
        pendingZero = true;
      }
      continue;
    }
    if (pendingZero) {
      text += CN_DIGITS[0];
      pendingZero = false;
    }
    text += CN_DIGITS[digit] ?? "";
    text += CN_UNITS[position] ?? "";
  }
  return text;
}

/**
 * 把整数部分转成中文大写。
 *
 * 从高位到低位逐节拼接：本节小于 `1000`（自身高位为零），或本节之前存在被跳过的全零节时，
 * 在本节前面补一个「零」。这两条缺一不可——前者管 `壹亿零贰拾万`，后者管 `壹亿零壹仟`。
 *
 * @param yuan - 非负整数部分
 * @returns 中文大写整数，`0` 返回 `零`
 * @throws RangeError 节数超过 {@link CN_SECTION_UNITS} 覆盖范围（即 10^20 及以上）
 */
function integerToChinese(yuan: bigint): string {
  if (yuan === 0n) {
    return CN_DIGITS[0] ?? "";
  }

  const sections: number[] = [];
  let rest = yuan;
  while (rest > 0n) {
    sections.unshift(Number(rest % 10000n));
    rest /= 10000n;
  }
  if (sections.length > CN_SECTION_UNITS.length) {
    throw new RangeError(
      `金额整数部分超出可表示范围：最多 ${CN_SECTION_UNITS.length} 节（10^20 以下）`,
    );
  }

  let text = "";
  let pendingZero = false;
  for (let index = 0; index < sections.length; index++) {
    const section = sections[index] ?? 0;
    if (section === 0) {
      if (text.length > 0) {
        pendingZero = true;
      }
      continue;
    }
    if (text.length > 0 && (pendingZero || section < 1000)) {
      text += CN_DIGITS[0];
    }
    text += sectionToChinese(section);
    text += CN_SECTION_UNITS[sections.length - 1 - index] ?? "";
    pendingZero = false;
  }
  return text;
}

/**
 * 把分值转成中文大写。
 *
 * 角为零而分不为零时补「零」，因此 `5` 得到 `零伍分`、`50` 得到 `伍角`。
 *
 * @param cents - 0–99 的分值
 * @returns 中文字符串，`0` 返回空串
 */
function centsToChinese(cents: number): string {
  if (cents === 0) {
    return "";
  }
  const jiao = Math.floor(cents / 10);
  const fen = cents % 10;
  let text = "";
  if (jiao === 0 && fen > 0) {
    text += CN_DIGITS[0];
  }
  if (jiao > 0) {
    text += `${CN_DIGITS[jiao] ?? ""}${CN_DECIMAL_UNITS[0]}`;
  }
  if (fen > 0) {
    text += `${CN_DIGITS[fen] ?? ""}${CN_DECIMAL_UNITS[1]}`;
  }
  return text;
}

/**
 * 把金额格式化为带千位分隔符、保留两位小数的字符串。
 *
 * 舍入规则为 HALF_UP（四舍五入到分），与 {@link toChineseMoney} 一致：`0.005` 得 `0.01`，
 * `2.675` 得 `2.68`，`1.999` 得 `2.00`。
 *
 * @remarks
 * `number` 输入按 `String(value)` 的最短十进制表示解析，与 Java 的 `BigDecimal.valueOf`
 * 同源，因此在 `x.xx5` 边界上与「先乘 100 再 `Math.round`」的写法结论可能不同——后者受
 * 二进制表示的干扰，例如 `1.005 * 100` 实为 `100.49999999999999`。
 *
 * 负零保留符号：`-0.001` 得 `-0.00`。只有 `null`、`undefined`、空串与无法解析的字符串
 * 返回空串。
 *
 * @param amount - 金额，`number` 或十进制字符串
 * @returns 形如 `1,234,567.89` 的字符串；`null`、`undefined`、空串及无法解析的字符串返回空串
 * @throws RangeError `amount` 为 `number` 且不是有限数值
 *
 * @example
 * ```ts
 * formatMoney(1234567.89);       // "1,234,567.89"
 * formatMoney("100200300.05");   // "100,200,300.05"
 * formatMoney(0.005);            // "0.01"，HALF_UP
 * formatMoney(2.675);            // "2.68"
 * formatMoney(null);             // ""
 * formatMoney(NaN);              // 抛 RangeError
 * ```
 */
export function formatMoney(amount?: number | string): string {
  if (isNil(amount)) {
    return "";
  }

  const parsed = parseAmount(amount);
  if (parsed === null) {
    return "";
  }

  const totalCents =
    parsed.yuan * 100n + BigInt(roundHalfUp(parsed.cents, parsed.thirdDigit));
  const integerPart = groupThousands(totalCents / 100n);
  const fractionPart = String(totalCents % 100n).padStart(2, "0");
  return `${parsed.negative ? "-" : ""}${integerPart}.${fractionPart}`;
}

/**
 * 把金额转换为人民币中文大写。
 *
 * 整数部分按四位一节、节间以「万」「亿」「万亿」「亿亿」递进；小数部分按 HALF_UP 舍入到分，
 * 角为零而分不为零时补「零」，得 `零伍分` 这样的读法。进位可以穿透到整数：`1.999` 得
 * `贰元整`，`99999999.999` 得 `壹亿元整`。
 *
 * @remarks
 * 舍入后整段为零（`0`、`0.00`、`-0.004`）统一输出 `零元整`，不带「负」；`-0.005` 舍入后
 * 是一分，得 `负零元零壹分`。
 *
 * 整数部分用 `bigint` 承载，最多五节，达到 10^20 抛 `RangeError`；`number` 与字符串两条
 * 路径走同一道范围检查，不会出现「一个返回空串、一个抛异常」的分歧。
 *
 * 数值结果与 Java `MoneyUtils` 逐条一致：跨节补零、零值统一、HALF_UP 到分、超范围抛异常。
 *
 * @param amount - 金额，`number` 或十进制字符串
 * @returns 中文大写金额；`null`、`undefined`、空串及无法解析的字符串返回空串
 * @throws RangeError `amount` 为 `number` 且不是有限数值，或整数部分达到 10^20 及以上
 *
 * @example
 * ```ts
 * toChineseMoney(1234567.89);      // "壹佰贰拾叁万肆仟伍佰陆拾柒元捌角玖分"
 * toChineseMoney("100200300.05");  // "壹亿零贰拾万零叁佰元零伍分"
 * toChineseMoney(10001);           // "壹万零壹元整"
 * toChineseMoney(-1234.5);         // "负壹仟贰佰叁拾肆元伍角"
 * toChineseMoney(0.05);            // "零元零伍分"
 * toChineseMoney("1.999");         // "贰元整"
 * toChineseMoney(0);               // "零元整"
 * ```
 */
export function toChineseMoney(amount: number | string): string {
  if (isNil(amount)) {
    return "";
  }

  const parsed = parseAmount(amount);
  if (parsed === null) {
    return "";
  }

  const totalCents =
    parsed.yuan * 100n + BigInt(roundHalfUp(parsed.cents, parsed.thirdDigit));
  const yuan = totalCents / 100n;
  const cents = Number(totalCents % 100n);

  if (yuan === 0n && cents === 0) {
    return "零元整";
  }

  const text = `${integerToChinese(yuan)}元${
    cents === 0 ? "整" : centsToChinese(cents)
  }`;
  return parsed.negative ? `负${text}` : text;
}
