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

/** 十进制度转度分秒时，秒所允许的最大小数位数。 */
export const MAX_SECONDS_FRACTION_DIGITS = 6 as const;

const SIXTY = 60n as const;

/**
 * 将整数部分补足两位，小数部分原样保留。
 *
 * `7` → `"07"`，`"5.50"` → `"05.50"`；已有两位及以上时原样返回。
 */
function padToTwoDigits(value: string): string {
  const pointIndex = value.indexOf(".");
  const integerPart = pointIndex === -1 ? value : value.slice(0, pointIndex);
  const fractionPart = pointIndex === -1 ? "" : value.slice(pointIndex);

  return integerPart.padStart(2, "0") + fractionPart;
}

/**
 * 将数值的十进制表示展开为不带指数的普通小数文本。
 *
 * `1e-7` → `"0.0000001"`，`1e21` → `"1000000000000000000000"`；本身是普通小数时原样返回。
 */
function toPlainDecimal(value: number): string {
  const text = String(value);
  const exponentIndex = text.search(/[eE]/);
  if (exponentIndex === -1) {
    return text;
  }

  const mantissa = text.slice(0, exponentIndex);
  const exponent = Number(text.slice(exponentIndex + 1));
  const [integerPart, fractionPart = ""] = mantissa.split(".");
  const digits = integerPart + fractionPart;
  const pointPosition = integerPart.length + exponent;

  if (pointPosition <= 0) {
    return `0.${"0".repeat(-pointPosition)}${digits}`;
  }
  if (pointPosition >= digits.length) {
    return digits + "0".repeat(pointPosition - digits.length);
  }

  return `${digits.slice(0, pointPosition)}.${digits.slice(pointPosition)}`;
}

/**
 * 将十进制度格式化为 `D°MM′SS″` 文本，秒按 `fractionDigits` 位小数四舍五入。
 *
 * 度、分逐级向下取整，余数乘以 60 进入下一级；秒舍入满 60 进分、分满 60 进度，输出不会出现
 * 60 分或 60 秒。入参取绝对值，不含方向字符；分与秒的整数部分补足两位，度不补。
 *
 * 换算全程使用 `BigInt` 定点运算，避免浮点累积误差；精度取自 `String(value)` 的最短十进制表示，
 * 需要固定精度时应在调用前自行舍入。舍入先于进位判断。
 *
 * @param value - 十进制度，负数按绝对值处理
 * @param fractionDigits - 秒的小数位数，取值 0 到 {@link MAX_SECONDS_FRACTION_DIGITS}
 * @returns 形如 `116°24′00.00″` 的文本，方向字符由调用方拼接
 * @throws {TypeError} `value` 或 `fractionDigits` 不是数值
 * @throws {RangeError} `fractionDigits` 非整数或超出范围，`value` 为 `NaN` 或 `±Infinity`
 *
 * @example
 * ```ts
 * toDMS(116.4, 2);       // "116°24′00.00″"
 * toDMS(-23.5, 0);       // "23°30′00″"
 * toDMS(116.4, 2) + "E"; // "116°24′00.00″E"
 * toDMS(0.00375, 0);     // "0°00′14″"，13.5 秒按 HALF_UP 进位
 * ```
 */
export function toDMS(value: number, fractionDigits: number): string {
  if (typeof fractionDigits !== "number" || !Number.isInteger(fractionDigits)) {
    throw new TypeError(
      `秒的小数位数必须是整数，当前值：${String(fractionDigits)}（类型：${typeof fractionDigits}）`,
    );
  }
  if (fractionDigits < 0 || fractionDigits > MAX_SECONDS_FRACTION_DIGITS) {
    throw new RangeError(
      `秒的小数位数必须在 0 到 ${MAX_SECONDS_FRACTION_DIGITS} 之间，当前值：${fractionDigits}`,
    );
  }

  if (typeof value !== "number") {
    throw new TypeError(`十进制度必须是数值，当前值类型：${typeof value}`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`十进制度必须是有限数，当前值：${String(value)}`);
  }

  const [integerText, fractionText = ""] = toPlainDecimal(
    Math.abs(value),
  ).split(".");
  const scale = 10n ** BigInt(fractionText.length);
  const total = BigInt(integerText + fractionText);

  let degrees = total / scale;

  const minutesTotal = (total % scale) * SIXTY;
  let minutes = minutesTotal / scale;

  const precision = 10n ** BigInt(fractionDigits);
  let seconds =
    ((minutesTotal % scale) * SIXTY * precision * 2n + scale) / (scale * 2n);

  if (seconds >= SIXTY * precision) {
    seconds = 0n;
    minutes += 1n;
  }

  if (minutes >= SIXTY) {
    minutes -= SIXTY;
    degrees += 1n;
  }

  const secondsText =
    fractionDigits === 0
      ? String(seconds)
      : `${seconds / precision}.${String(seconds % precision).padStart(
          fractionDigits,
          "0",
        )}`;

  return `${degrees}°${padToTwoDigits(String(minutes))}′${padToTwoDigits(
    secondsText,
  )}″`;
}

/** 经纬度点，十进制度。 */
export interface Coordinate {
  longitude: number;
  latitude: number;
}

/** 克拉索夫斯基椭球长半轴，单位：米。 */
export const KRASOVSKY_A = 6378245 as const;

/** 克拉索夫斯基椭球的扁率，1 / 298.3。 */
const KRASOVSKY_FLATTENING = 1 / 298.3;

/**
 * 克拉索夫斯基椭球第一偏心率平方，按 `e² = 2f - f²` 由扁率推出。
 *
 * 直接书写字面量会使有效位数超出双精度可表示范围并被静默舍入，因此由扁率计算。
 */
export const KRASOVSKY_EE =
  2 * KRASOVSKY_FLATTENING - KRASOVSKY_FLATTENING ** 2;

/** GCJ02 反算的最大迭代次数。 */
const MAX_INVERSE_ITERATIONS = 5 as const;

/** GCJ02 反算的收敛阈值，单位：度。1e-10 度约合 1.1 厘米。 */
const INVERSE_CONVERGENCE_TOLERANCE = 1e-10 as const;

/** 中国边界判定使用的默认容差，单位：度。1e-5 度约合 1.1 米。 */
const DEFAULT_CHINA_BOUNDARY_TOLERANCE_DEG = 1e-5 as const;

/** 中国边界判定使用的默认容差，单位：度。1e-5 度约合 1.1 米。 */
const CHINA_MIN_LONGITUDE = 72.004 as const;
const CHINA_MAX_LONGITUDE = 137.8347 as const;
const CHINA_MIN_LATITUDE = 0.8293 as const;
const CHINA_MAX_LATITUDE = 55.8271 as const;

/**
 * 校验经纬度的类型与取值范围。
 *
 * 非数值抛 `TypeError`；`NaN`、`±Infinity` 或超出 `[-180, 180]` / `[-90, 90]` 抛 `RangeError`。
 */
function assertCoordinate(longitude: number, latitude: number): void {
  if (typeof longitude !== "number" || typeof latitude !== "number") {
    throw new TypeError(
      `经纬度必须是数值，当前值类型：${typeof longitude}, ${typeof latitude}`,
    );
  }
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
    throw new RangeError(
      `经纬度必须是有限数，当前值：${String(longitude)}, ${String(latitude)}`,
    );
  }
  if (longitude < -180 || longitude > 180) {
    throw new RangeError(`经度取值范围：[-180, 180]，当前值：${longitude}`);
  }
  if (latitude < -90 || latitude > 90) {
    throw new RangeError(`纬度取值范围：[-90, 90]，当前值：${latitude}`);
  }
}

/**
 * 校验境内外判定参数为函数。
 *
 * 参数非法时抛出带参数名的 `TypeError`，替代调用时的原生 `TypeError`。
 */
function assertOutOfChinaPredicate(
  outOfChina: (longitude: number, latitude: number) => boolean,
): void {
  if (typeof outOfChina !== "function") {
    throw new TypeError(
      `境内外判定必须是函数，当前值类型：${typeof outOfChina}`,
    );
  }
}

/** GCJ02 纬度扰动函数，输入为相对北京参考点的偏移量。 */
function transformLatitude(
  offsetLongitude: number,
  offsetLatitude: number,
): number {
  let result =
    -100 +
    2 * offsetLongitude +
    3 * offsetLatitude +
    0.2 * offsetLatitude * offsetLatitude +
    0.1 * offsetLongitude * offsetLatitude +
    0.2 * Math.sqrt(Math.abs(offsetLongitude));

  result +=
    ((20 * Math.sin(6 * offsetLongitude * Math.PI) +
      20 * Math.sin(2 * offsetLongitude * Math.PI)) *
      2) /
    3;
  result +=
    ((20 * Math.sin(offsetLongitude * Math.PI) +
      40 * Math.sin((offsetLongitude / 3) * Math.PI)) *
      2) /
    3;
  result +=
    ((160 * Math.sin((offsetLongitude / 12) * Math.PI) +
      320 * Math.sin((offsetLongitude / 30) * Math.PI)) *
      2) /
    3;

  return result;
}

/** GCJ02 经度扰动函数，输入为相对北京参考点的偏移量。 */
function transformLongitude(
  offsetLongitude: number,
  offsetLatitude: number,
): number {
  let result =
    300 +
    offsetLongitude +
    2 * offsetLatitude +
    0.1 * offsetLongitude * offsetLongitude +
    0.1 * offsetLongitude * offsetLatitude +
    0.1 * Math.sqrt(Math.abs(offsetLongitude));

  result +=
    ((20 * Math.sin(6 * offsetLongitude * Math.PI) +
      20 * Math.sin(2 * offsetLongitude * Math.PI)) *
      2) /
    3;
  result +=
    ((20 * Math.sin(offsetLongitude * Math.PI) +
      40 * Math.sin((offsetLongitude / 3) * Math.PI)) *
      2) /
    3;
  result +=
    ((150 * Math.sin((offsetLongitude / 12) * Math.PI) +
      300 * Math.sin((offsetLongitude / 30) * Math.PI)) *
      2) /
    3;

  return result;
}

/** 计算某点处的 GCJ02 偏移量，单位为度。 */
function computeDelta(
  longitude: number,
  latitude: number,
): { dLongitude: number; dLatitude: number } {
  const radLat = (latitude / 180) * Math.PI;
  const sinLat = Math.sin(radLat);
  const magic = 1 - KRASOVSKY_EE * sinLat * sinLat;
  const sqrtMagic = Math.sqrt(magic);

  const offsetLongitude = longitude - 105;
  const offsetLatitude = latitude - 35;

  const dLatitude =
    (transformLatitude(offsetLongitude, offsetLatitude) * 180) /
    (((KRASOVSKY_A * (1 - KRASOVSKY_EE)) / (magic * sqrtMagic)) * Math.PI);
  const dLongitude =
    (transformLongitude(offsetLongitude, offsetLatitude) * 180) /
    ((KRASOVSKY_A / sqrtMagic) * Math.cos(radLat) * Math.PI);

  return { dLongitude, dLatitude };
}

/**
 * 判断坐标是否落在中国境外。
 *
 * 以 `[72.004, 137.8347] × [0.8293, 55.8271]` 的矩形包围盒判定，四条边各向外扩 `toleranceDegree`，
 * 落在扩后矩形内即视为境内。返回 `true` 表示境外。
 *
 * 矩形会把蒙古、越南、朝鲜等区域一并算作境内，边境线两侧数十公里内的判断偏宽松，仅适用于
 * 区域级粗判断。需要贴合国界时，应传入自定义多边形判定作为 `outOfChina` 参数。
 *
 * @param longitude - 经度，十进制度
 * @param latitude - 纬度，十进制度
 * @param toleranceDegree - 边界容差，单位：度，非负数，默认 1e-5（约 1.1 米）
 * @returns 位于矩形外时为 `true`
 * @throws {TypeError} 经纬度或 `toleranceDegree` 不是数值
 * @throws {RangeError} 经纬度为 `NaN` / `±Infinity` 或超出范围，`toleranceDegree` 为负
 */
export function isOutOfChina(
  longitude: number,
  latitude: number,
  toleranceDegree: number = DEFAULT_CHINA_BOUNDARY_TOLERANCE_DEG,
): boolean {
  assertCoordinate(longitude, latitude);

  if (
    typeof toleranceDegree !== "number" ||
    !Number.isFinite(toleranceDegree)
  ) {
    throw new TypeError(
      `边界容差必须是有限数，当前值：${String(toleranceDegree)}（类型：${typeof toleranceDegree}）`,
    );
  }
  if (toleranceDegree < 0) {
    throw new RangeError(`边界容差不能为负数，当前值：${toleranceDegree}`);
  }

  return (
    longitude < CHINA_MIN_LONGITUDE - toleranceDegree ||
    longitude > CHINA_MAX_LONGITUDE + toleranceDegree ||
    latitude < CHINA_MIN_LATITUDE - toleranceDegree ||
    latitude > CHINA_MAX_LATITUDE + toleranceDegree
  );
}

/**
 * 将 WGS84 坐标偏移为 GCJ02（互联网地图使用的火星坐标）。
 *
 * 按公开的 GCJ02 扰动公式逐点计算偏移量并叠加到原坐标；境外坐标原样返回。同一输入结果固定，
 * 可用于持久化与比对。
 *
 * 变换不可逆，反向由 {@link gcj02ToWGS84} 用不动点迭代逼近，往返一次残留厘米级误差。
 * CGCS2000 与 WGS84 在实现中视为同一基准。
 *
 * 偏移量按 `1 / cos(纬度)` 放大，纬度接近 ±90 时因子发散、输出无意义，极区坐标不应使用该函数。
 *
 * @param longitude - 经度，十进制度，范围 `[-180, 180]`
 * @param latitude - 纬度，十进制度，范围 `[-90, 90]`
 * @param outOfChina - 境内外判定，返回 `true` 时原样返回坐标
 * @returns 偏移后的 GCJ02 坐标
 * @throws {TypeError} 经纬度或 `outOfChina` 类型不符
 * @throws {RangeError} 经纬度为 `NaN` / `±Infinity` 或超出范围
 *
 * @example
 * ```ts
 * wgs84ToGCJ02(116.404, 39.915);
 * // { longitude: 116.41024449916938, latitude: 39.91640428150164 }
 * wgs84ToGCJ02(139.6917, 35.6895); // 境外，原样返回
 * ```
 */
export function wgs84ToGCJ02(
  longitude: number,
  latitude: number,
  outOfChina: (longitude: number, latitude: number) => boolean = isOutOfChina,
): Coordinate {
  assertCoordinate(longitude, latitude);
  assertOutOfChinaPredicate(outOfChina);

  if (outOfChina(longitude, latitude)) {
    return { longitude, latitude };
  }

  const { dLongitude, dLatitude } = computeDelta(longitude, latitude);

  return {
    longitude: longitude + dLongitude,
    latitude: latitude + dLatitude,
  };
}

/**
 * 将 GCJ02 坐标还原为 WGS84。
 *
 * GCJ02 加偏没有解析逆公式，采用不动点迭代：以 GCJ02 为初值反复计算 `wgs = gcj - delta(wgs)`，
 * 最多 5 轮，相邻两轮经纬度变化均小于 1e-10 度（约 1.1 厘米）时提前退出。境外坐标原样返回。
 *
 * 迭代保证数值稳定，但不保证收敛到真值；接近极点时偏移量变化剧烈，可能在 5 轮内未收敛，
 * 此时返回值为最后一轮结果。往返一次残差在 1e-13 度量级，无法逐位还原原始坐标。
 *
 * @param longitude - GCJ02 经度，十进制度，范围 `[-180, 180]`
 * @param latitude - GCJ02 纬度，十进制度，范围 `[-90, 90]`
 * @param outOfChina - 境内外判定，返回 `true` 时原样返回坐标
 * @returns 还原后的 WGS84 坐标
 * @throws {TypeError} 经纬度或 `outOfChina` 类型不符
 * @throws {RangeError} 经纬度为 `NaN` / `±Infinity` 或超出范围
 *
 * @example
 * ```ts
 * gcj02ToWGS84(116.41024449916938, 39.91640428150164);
 * // { longitude: 116.4039999999…, latitude: 39.9149999999… }
 * ```
 */
export function gcj02ToWGS84(
  longitude: number,
  latitude: number,
  outOfChina: (longitude: number, latitude: number) => boolean = isOutOfChina,
): Coordinate {
  assertCoordinate(longitude, latitude);
  assertOutOfChinaPredicate(outOfChina);

  if (outOfChina(longitude, latitude)) {
    return { longitude, latitude };
  }

  let wgsLongitude = longitude;
  let wgsLatitude = latitude;

  for (let index = 0; index < MAX_INVERSE_ITERATIONS; index += 1) {
    const { dLongitude, dLatitude } = computeDelta(wgsLongitude, wgsLatitude);
    const nextLongitude = longitude - dLongitude;
    const nextLatitude = latitude - dLatitude;

    const converged =
      Math.abs(nextLongitude - wgsLongitude) <= INVERSE_CONVERGENCE_TOLERANCE &&
      Math.abs(nextLatitude - wgsLatitude) <= INVERSE_CONVERGENCE_TOLERANCE;

    wgsLongitude = nextLongitude;
    wgsLatitude = nextLatitude;

    if (converged) {
      break;
    }
  }

  return { longitude: wgsLongitude, latitude: wgsLatitude };
}
