/**
 * 十进制度转度分秒时，秒所允许的最大小数位数。
 */
export const MAX_SECONDS_FRACTION_DIGITS = 6;

const SIXTY = 60n;

/**
 * 把整数部分补足两位，小数部分原样保留。
 *
 * 传 `7` 得 `"07"`，传 `"5.50"` 得 `"05.50"`；已经两位及以上时原样返回。
 */
function padToTwoDigits(value: string): string {
  const pointIndex = value.indexOf(".");
  const integerPart = pointIndex === -1 ? value : value.slice(0, pointIndex);
  const fractionPart = pointIndex === -1 ? "" : value.slice(pointIndex);

  return integerPart.padStart(2, "0") + fractionPart;
}

/**
 * 把数值的最短十进制表示展开成不带指数的普通小数文本。
 *
 * `1e-7` 得 `"0.0000001"`，`1e21` 得 `"1000000000000000000000"`；本来就是普通小数时原样返回。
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
 * 把十进制度格式化成 `D°MM′SS″` 文本，秒按 `fractionDigits` 位小数四舍五入。
 *
 * 度、分逐级向下取整，每级取整后的余数乘以 60 得到下一级；秒舍入后满 60 进分、分满 60 进度，
 * 因此输出不会出现 60 分或 60 秒。入参取绝对值，输出不含方向字符；分与秒的整数部分补足两位，
 * 度不补。
 *
 * @remarks
 * 舍入发生在进位判断之前：秒的原始值为 `59.996` 时，保留两位先得到 `"60.00"`，随后被折算成
 * `0.00` 并给分加 1。这个顺序决定了临界值附近的结果，与"先判进位、再舍入"的写法不同。
 *
 * 换算全程走十进制定点运算（`BigInt`），不经浮点乘法，因此不会出现浮点尾差带来的舍入偏移：
 * `0.00375` 度换算得 13.5 秒，保留 0 位按 HALF_UP 得到 `14″`，浮点实现会得到 13.499999999999998
 * 并舍成 `13″`。
 *
 * 精度取自数值的最短十进制表示（`String(value)`），也就是能把该双精度数还原回来的那个十进制
 * 字符串：`0.1 + 0.2` 传入后按 `0.30000000000000004` 计算，运算误差不会被抹平；需要固定精度
 * 时应在调用前自行舍入。
 *
 * 秒的小数位数固定为 `fractionDigits`，不足补零（`5` → `"05.00"`），因此同一个 `fractionDigits`
 * 下所有输出的列宽一致，可以直接对齐排版。
 *
 * 尾部的 `″` 之后没有任何字符，不带方向、不带空格：需要 `116°24′00.00″E` 时由调用方自行拼接，
 * 南北东西要按原始正负决定，函数不持有这个信息。
 *
 * @param value - 十进制度，负数按绝对值处理
 * @param fractionDigits - 秒的小数位数，取值 0 到 `MAX_SECONDS_FRACTION_DIGITS`
 * @returns 形如 `116°24′00.00″` 的文本
 * @throws TypeError `value` 或 `fractionDigits` 不是数值时抛出
 * @throws RangeError `fractionDigits` 不是整数或超出范围、`value` 为 `NaN` 或 `±Infinity` 时抛出
 *
 * @example
 * ```ts
 * toDMS(116.4, 2); // "116°24′00.00″"
 * toDMS(-23.5, 0); // "23°30′00″"
 * toDMS(116.4, 2) + "E"; // 方向由调用方拼："116°24′00.00″E"
 * toDMS(0.00375, 0); // "0°00′14″"，13.5 秒按 HALF_UP 进位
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

/**
 * 经纬度点，十进制度。
 */
export interface Coordinate {
  longitude: number;
  latitude: number;
}

/**
 * 克拉索夫斯基椭球长半轴，单位：米。
 */
export const KRASOVSKY_A = 6378245;

/**
 * 克拉索夫斯基椭球的扁率，1 / 298.3。
 */
const KRASOVSKY_FLATTENING = 1 / 298.3;

/**
 * 克拉索夫斯基椭球第一偏心率平方，按 `e² = 2f - f²` 由扁率推出。
 *
 * 不直接写字面量：`0.00669342162296594323` 的有效位数超出双精度可表示范围，运行时会静默舍入，
 * `no-loss-of-precision` 会拦下。这里推出来的值与那个字面量舍入后的双精度数完全相同。
 */
export const KRASOVSKY_EE =
  2 * KRASOVSKY_FLATTENING - KRASOVSKY_FLATTENING ** 2;

/**
 * GCJ02 反算的最大迭代次数。
 */
const MAX_INVERSE_ITERATIONS = 5;

/**
 * GCJ02 反算的收敛阈值，单位：度。1E-10 度约合 1.1 厘米。
 */
const INVERSE_CONVERGENCE_TOLERANCE = 1e-10;

/**
 * 中国边界判定使用的默认容差，单位：度。1e-5 度约合 1.1 米。
 */
const DEFAULT_CHINA_BOUNDARY_TOLERANCE_DEG = 1e-5;

/**
 * 境外判定使用的中国矩形包围盒边界，单位为十进制度。
 */
const CHINA_MIN_LONGITUDE = 72.004;
const CHINA_MAX_LONGITUDE = 137.8347;
const CHINA_MIN_LATITUDE = 0.8293;
const CHINA_MAX_LATITUDE = 55.8271;

/**
 * 校验经纬度的类型与取值范围。
 *
 * 非数值（字符串、`null`、对象、`BigInt`）抛 `TypeError`，`NaN` / `±Infinity` 与超出
 * `[-180, 180]` / `[-90, 90]` 的值抛 `RangeError`。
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
 * 校验境内外判定参数可调用。
 *
 * 传入 `null`、对象或省略成一个非函数值时，原生报错只是一句 `outOfChina is not a function`，
 * 这里换成带参数名的 `TypeError`。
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

/**
 * GCJ02 纬度扰动函数，输入为相对北京参考点的偏移量。
 */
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

/**
 * GCJ02 经度扰动函数，输入为相对北京参考点的偏移量。
 */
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

/**
 * 计算某点处的 GCJ02 偏移量，单位为度。
 */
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
 * 判断坐标是否落在中国境外，基于矩形包围盒而非国界多边形。
 *
 * 判定用 `[72.004, 137.8347] × [0.8293, 55.8271]` 的矩形，再把四条边各向外扩 `toleranceDegree`，
 * 落在扩后矩形内即视为境内。返回 `true` 表示境外，`false` 表示境内或恰好压在边界容差范围内。
 *
 * @remarks
 * 矩形会把蒙古、越南、朝鲜等境外区域一并算作境内，边境线两侧数十公里内的判断偏宽松：乌兰巴托
 * （106.9057, 47.8864）落在矩形内，会被当作境内。只在“点在不在中国大区域”这类粗判断下可用；
 * 需要贴合国界时，用 `china.geojson` 之类的多边形自行判定，再把结果作为 `outOfChina` 传给
 * {@link wgs84ToGCJ02} / {@link gcj02ToWGS84}。
 *
 * @param longitude - 经度，十进制度
 * @param latitude - 纬度，十进制度
 * @param toleranceDegree - 边界容差，单位：度，非负数，默认 1e-5（约 1.1 米）
 * @throws TypeError 经纬度或 `toleranceDegree` 不是数值时抛出
 * @throws RangeError 经纬度为 `NaN` / `±Infinity` 或超出范围、`toleranceDegree` 为负时抛出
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
 * 把 WGS84 坐标偏移成 GCJ02，即互联网地图使用的火星坐标。
 *
 * 偏移量按公开的 GCJ02 扰动公式逐点计算：先由克拉索夫斯基椭球参数求出该点的经纬度偏移，再叠加到
 * 原坐标上。境外坐标不做偏移，原样返回。同一输入的结果固定，可安全用于持久化与比对。
 *
 * @remarks
 * 变换不可逆：反向没有解析解，{@link gcj02ToWGS84} 用不动点迭代逼近，往返一次会残留厘米级误差，
 * 不能当作无损变换反复套用。
 *
 * 全部算术使用双精度浮点，偏移量的相对误差在 1e-16 量级（约 1e-14 度，纳米级）；继续参与高精度
 * 测绘计算前应自行评估。
 *
 * CGCS2000 在本实现中与 WGS84 视为同一基准，仅类型标记不同，可直接传入本函数。
 *
 * 默认的境内外判定基于矩形包围盒，见 {@link isOutOfChina}；需要贴合国界时，传入自己的多边形判定
 * 函数作为 `outOfChina`。
 *
 * 偏移量按 `1 / cos(纬度)` 放大，纬度接近 ±90 时该因子发散：`(0, 90)` 处实测经度偏移约 1.4e14 度，
 * 输出已经无意义。极区坐标不要使用本函数，函数也不会为此抛错。
 *
 * @param longitude - 经度，十进制度，范围 `[-180, 180]`
 * @param latitude - 纬度，十进制度，范围 `[-90, 90]`
 * @param outOfChina - 境内外判定，返回 `true` 时原样返回坐标
 * @returns 偏移后的 GCJ02 坐标
 * @throws TypeError 经纬度或 `outOfChina` 不是预期类型时抛出
 * @throws RangeError 经纬度为 `NaN` / `±Infinity` 或超出合法范围时抛出
 *
 * @example
 * ```ts
 * wgs84ToGcj02(116.404, 39.915);
 * // { longitude: 116.41024449916938, latitude: 39.91640428150164 }
 * wgs84ToGcj02(139.6917, 35.6895); // 东京，境外，原样返回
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
 * 把 GCJ02 坐标还原成 WGS84。
 *
 * GCJ02 加偏是非线性函数，没有解析逆公式，这里用不动点迭代逼近：以 GCJ02 自身为初值反复计算
 * `wgs = gcj - delta(wgs)`，最多 5 轮，相邻两轮经纬度变化都小于 1e-10 度（约 1.1 厘米）时提前
 * 退出。境外坐标不做还原，原样返回。
 *
 * @remarks
 * 迭代只保证数值稳定，不保证收敛到真值：偏移量随位置变化，越接近收敛点每轮修正越小。实测北京、
 * 喀什等点在第 4 轮越过 1e-10 度阈值，5 轮上限留有 1 轮余量；往返一次（先正变换再反变换）的残差
 * 在 1e-13 度量级，卫星定位级别可忽略，但仍无法逐位还原原始 WGS84 坐标。
 *
 * 5 轮上限是硬截断，接近极点时 `computeDelta` 变化剧烈，可能 5 轮内不收敛，此时返回值只是最后一轮
 * 迭代结果，不再满足容差。
 *
 * CGCS2000 与 WGS84 在本实现中不做基准转换，需要时把结果直接当作 CGCS2000 使用。
 *
 * @param longitude - GCJ02 经度，十进制度，范围 `[-180, 180]`
 * @param latitude - GCJ02 纬度，十进制度，范围 `[-90, 90]`
 * @param outOfChina - 境内外判定，返回 `true` 时原样返回坐标
 * @returns 还原后的 WGS84 坐标
 * @throws TypeError 经纬度或 `outOfChina` 不是预期类型时抛出
 * @throws RangeError 经纬度为 `NaN` / `±Infinity` 或超出合法范围时抛出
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
