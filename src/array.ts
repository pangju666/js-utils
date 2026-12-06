/**
 * 查找数组中所有等于目标值的元素下标。
 *
 * @remarks
 * 比较语义为 SameValueZero，即 `===` 与 `Object.is()` 的并集：
 *
 * - `NaN` 与 `NaN` 判定相等，`Array.prototype.indexOf()` 不具备该行为；
 * - `+0` 与 `-0` 判定相等；
 * - 对象按引用比较，不进行深度比较。
 *
 * 与 `indexOf()` 的另一差异是不在首个匹配处终止，而是扫描至数组末尾，因此返回全部
 * 匹配位置。下标按升序排列；元素重复出现时，每个位置各计入一次。
 *
 * @param array - 待搜索的数组。传入非数组（`null`、`undefined`、类数组对象）时返回空数组，不抛出异常
 * @param searchElement - 要查找的元素，支持 `NaN`
 * @param fromIndex - 起始下标，默认 `0`。负数按 `0` 处理，小数向下取整，非数字按 `0` 处理
 * @returns 全部匹配下标组成的数组；无匹配或入参非法时返回空数组
 *
 * @example
 * ```ts
 * findAllIndexes(["a", "b", "a"], "a");    // [0, 2]
 * findAllIndexes(["a", "b", "a"], "a", 1); // [2]
 * findAllIndexes([NaN, 1, NaN], NaN);      // [0, 2]
 * findAllIndexes([{ id: 1 }], { id: 1 });  // []，对象按引用比较
 * ```
 */
export function findAllIndexes<T>(
  array: T[],
  searchElement: T,
  fromIndex?: number,
): number[];
/**
 * 实现签名。入参放宽为 `unknown`，以容纳 JavaScript 调用方传入的非数组值。
 *
 * @internal
 */
export function findAllIndexes<T>(
  array: unknown,
  searchElement: T,
  fromIndex = 0,
): number[] {
  if (!Array.isArray(array)) {
    return [];
  }

  const indexes: number[] = [];
  const from = Math.max(0, Math.trunc(fromIndex) || 0);

  for (let i = from; i < array.length; i++) {
    if (array[i] === searchElement || Object.is(array[i], searchElement)) {
      indexes.push(i);
    }
  }

  return indexes;
}
