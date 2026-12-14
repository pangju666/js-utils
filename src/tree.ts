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
  isEqual,
  isFunction,
  isNil,
} from "es-toolkit/predicate";
import { isNotEmptyArray } from "./predicate";

/**
 * 树节点字段名映射。
 *
 * `id` 与 `parentId` 供 {@link toTree} 使用，`children` 为三个函数共用。
 */
export interface TreeNodeProps {
  id: string;
  parentId: string;
  children: string;
}

/** 仅含 `children` 的字段映射，为 {@link TreeNodeProps} 的子集。 */
export type TreeNodeChildrenProps = Pick<TreeNodeProps, "children">;

const DEFAULT_TREE_NODE_PROPS: TreeNodeProps = {
  id: "id",
  parentId: "parentId",
  children: "children",
} as const;

const DEFAULT_TREE_CHILDREN_PROPS: TreeNodeChildrenProps = {
  children: DEFAULT_TREE_NODE_PROPS.children,
} as const;

/**
 * 将扁平节点数组按 `parentId` 组装成树，返回根节点数组。
 *
 * 每个节点被浅拷贝，`children` 重置为空数组，入参不被修改；除 `children` 外的字段与原对象共享引用。
 * 同级节点的先后顺序与 `data` 中的出现顺序一致。
 *
 * 根节点判定：`rootParentId` 省略时取 `parentId` 为 `null` / `undefined` 的节点；指定时与
 * `parentId` 深度比较（`isEqual`）。
 *
 * 找不到父节点的节点静默丢弃，不抛错。`id` 为 `null` / `undefined` 的节点整条跳过。
 * `id` 的唯一性由调用方保证：重复时索引保留最后写入的节点，但每条记录都会参与挂载。
 *
 * `onNodeAdded` 在节点进入结果后触发，被丢弃的节点不触发；返回值被忽略，抛出异常会中断建树。
 *
 * @param data - 扁平节点数组
 * @param rootParentId - 根节点的 `parentId` 取值；省略时按空值判定
 * @param onNodeAdded - 节点进入结果后触发一次
 * @param props - 字段名映射，分别指定 id、父 id 与子节点数组所用的键
 * @returns 根节点数组；`data` 为空数组时返回空数组
 *
 * @example
 * ```ts
 * const rows = [
 *   { id: 1, parentId: null, name: "总公司" },
 *   { id: 2, parentId: 1, name: "研发部" },
 * ];
 * toTree(rows); // [{ id: 1, parentId: null, name: "总公司", children: [{ id: 2, ... }] }]
 * ```
 */
export function toTree<T>(
  data: T[],
  rootParentId?: unknown,
  onNodeAdded?: (node: T) => void,
  props: TreeNodeProps = DEFAULT_TREE_NODE_PROPS,
): T[] {
  if (!isNotEmptyArray(data)) {
    return [];
  }

  const treeNodeMap = new Map<unknown, T>();
  const treeNodes: T[] = [];

  for (const item of data) {
    const id = item[props.id as keyof typeof item];
    if (isNil(id)) {
      continue;
    }

    const node: T = {
      ...item,
      [props.children]: [],
    };

    treeNodeMap.set(id, node);
  }

  for (const item of data) {
    const node = treeNodeMap.get(item[props.id as keyof typeof item]);
    if (isNil(node)) {
      continue;
    }

    const parentId = item[props.parentId as keyof typeof item];
    if (
      isNil(rootParentId) ? isNil(parentId) : isEqual(parentId, rootParentId)
    ) {
      treeNodes.push(node);
    } else {
      const parentNode = treeNodeMap.get(parentId);
      if (isNil(parentNode)) {
        continue;
      }

      const children = parentNode[
        props.children as keyof typeof parentNode
        ] as T[];
      children.push(node);
    }

    if (isFunction(onNodeAdded)) {
      onNodeAdded(node);
    }
  }

  return treeNodes;
}

/**
 * 按层序（广度优先）摊平树，父节点排在其全部后代之前。
 *
 * 同层节点按 `children` 数组顺序展开，整层处理完才进入下一层。结果元素与输入共享对象引用，
 * 并保留各自的 `children`，再次展开会与已摊平的节点重复。
 *
 * 使用队列下标推进而非 `shift()`，且不依赖递归，扇出规模与嵌套深度均不影响性能或调用栈。
 * 环形引用不会被检测，`children` 指回祖先时队列不会耗尽。
 *
 * @param nodes - 根节点数组
 * @param props - 字段名映射，`children` 指定子节点数组所用的键
 * @returns 层序排列的全部节点；`nodes` 为空数组时返回空数组
 *
 * @example
 * ```ts
 * const tree = [{ id: 1, children: [{ id: 2, children: [{ id: 4, children: [] }] }, { id: 3, children: [] }] }];
 * flattenTree(tree).map((node) => node.id); // [1, 2, 3, 4]
 * ```
 */
export function flattenTree<T>(
  nodes: T[],
  props: TreeNodeChildrenProps = DEFAULT_TREE_CHILDREN_PROPS,
): T[] {
  if (!isNotEmptyArray(nodes)) {
    return [];
  }

  const flattenNodes: T[] = [];

  const queue: T[] = [...nodes];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head];
    flattenNodes.push(node);

    const childNodes = node[props.children as keyof typeof node];
    if (Array.isArray(childNodes)) {
      for (const childNode of childNodes) {
        queue.push(childNode as T);
      }
    }
  }

  return flattenNodes;
}

/**
 * 按深度优先前序遍历树，对每个节点调用回调并传入其父节点。
 *
 * 父节点先于后代，同层按 `children` 数组顺序下钻。顶层节点收到的 `parentNode` 为 `null`，
 * 与节点在完整树中是否为根无关。
 *
 * `children` 为 `null` 或 `undefined` 时按叶节点处理；存在但不是数组时抛 `TypeError`。
 * 遍历使用显式栈，嵌套深度不受调用栈限制。环形引用不会被检测。
 * 回调抛出异常会中断整个遍历。
 *
 * @param nodes - 起始节点数组，可以是完整森林或任意子树
 * @param callback - 每个节点调用一次，接收节点本身与其父节点
 * @param props - 字段名映射，`children` 指定子节点数组所用的键
 * @throws {TypeError} `children` 存在但不是数组时抛出，消息中给出所用的键名
 *
 * @example
 * ```ts
 * const tree = [{ id: 1, children: [{ id: 2, children: [] }] }];
 * forEachTreeNode(tree, (node, parent) => {
 *   console.log(node.id, parent === null ? "顶层" : parent.id); // 1 顶层 / 2 1
 * });
 * ```
 */
export function forEachTreeNode<T>(
  nodes: T[],
  callback: (node: T, parentNode: T | null) => void,
  props: TreeNodeChildrenProps = DEFAULT_TREE_CHILDREN_PROPS,
): void {
  const stack: Array<{ node: T; parentNode: T | null }> = [];

  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    stack.push({ node: nodes[index], parentNode: null });
  }

  while (stack.length !== 0) {
    const { node, parentNode } = stack.pop() as {
      node: T;
      parentNode: T | null;
    };

    callback(node, parentNode);

    const childNodes = node[props.children as keyof typeof node];
    if (isNil(childNodes)) {
      continue;
    }
    if (!Array.isArray(childNodes)) {
      throw new TypeError(`子节点必须为数组：${String(props.children)}`);
    }

    for (let index = childNodes.length - 1; index >= 0; index -= 1) {
      stack.push({ node: childNodes[index] as T, parentNode: node });
    }
  }
}
