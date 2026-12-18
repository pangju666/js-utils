/**
 * 查找数组中所有匹配元素的下标。
 *
 * 比较语义为 SameValueZero：`NaN` 与 `NaN` 相等，`+0` 与 `-0` 相等，对象按引用比较。
 * 扫描整个数组，不在首个匹配处终止。
 *
 * @param array - 待搜索的数组；非数组返回空数组
 * @param searchElement - 目标元素
 * @param fromIndex - 起始下标，默认 `0`；负数按 `0` 处理，小数截断
 * @returns 匹配下标组成的升序数组；无匹配时返回空数组
 *
 * @example
 * ```ts
 * findAllIndexes(["a", "b", "a"], "a");    // [0, 2]
 * findAllIndexes(["a", "b", "a"], "a", 1); // [2]
 * findAllIndexes([NaN, 1, NaN], NaN);      // [0, 2]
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
