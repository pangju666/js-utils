/*
 * Copyright 2002-2024 the original author or authors.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { isNotBlankString } from "./predicate";
import { uniq } from "es-toolkit/array";

/**
 * 过滤数组中的空白字符串，不修改入参。
 *
 * 空白判定见 {@link isNotBlankString}。
 *
 * @param values - 待过滤的字符串数组；非数组返回空数组
 * @returns 非空白字符串组成的新数组，保持原相对顺序
 *
 * @example
 * ```ts
 * getNotBlankStrings(["a", "", "  ", "b"]); // ["a", "b"]
 * ```
 */
export function getNotBlankStrings(values: string[]): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return values.filter((str) => isNotBlankString(str));
}

/**
 * 过滤空白字符串并去重，先过滤后去重，不修改入参。
 *
 * 重复值保留首次出现的下标。
 *
 * @param values - 待处理的字符串数组；非数组返回空数组
 * @returns 去重后的非空白字符串数组，按首次出现顺序排列
 *
 * @example
 * ```ts
 * getUniqueNotBlankStrings(["a", "", "b", "a"]); // ["a", "b"]
 * ```
 */
export function getUniqueNotBlankStrings(values: string[]): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return uniq(getNotBlankStrings(values));
}
