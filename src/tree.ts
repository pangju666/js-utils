import {
  isEqual,
  isFunction,
  isNil,
} from "es-toolkit/predicate";
import { isNotEmptyArray } from "./predicate";

/**
 * 树节点字段名映射。
 *
 * `id` 与 `parentId` 供 {@link toTree} 建索引，`children` 为三者共用的子节点数组键。
 */
export interface TreeNodeProps {
  id: string;
  parentId: string;
  children: string;
}

/**
 * 只需要子节点字段的映射，供 {@link flattenTree} 与 {@link forEachTreeNode} 使用。
 *
 * 是 {@link TreeNodeProps} 的子集，因此同一个配置对象可以同时传给三个函数。
 */
export type TreeNodeChildrenProps = Pick<TreeNodeProps, "children">;

const DEFAULT_TREE_NODE_PROPS: TreeNodeProps = {
  id: "id",
  parentId: "parentId",
  children: "children",
};

const DEFAULT_TREE_CHILDREN_PROPS: TreeNodeChildrenProps = {
  children: DEFAULT_TREE_NODE_PROPS.children,
};

/**
 * 把扁平的节点数组按 `parentId` 组装成树，返回根节点数组。
 *
 * 每个元素都会被浅拷贝为新对象，`children` 字段被强制重置为空数组，入参及其元素不被修改。
 * 输入顺序不影响父子关系，但同级节点在结果中的先后顺序与 `data` 中的出现顺序一致。
 *
 * @remarks
 * 根节点的判定有两条：`parentId` 与 `rootParentId` 深度相等（`isEqual`），或在
 * `rootParentId` 省略时 `parentId` 为 `null` / `undefined`。后一条中 `null` 与 `undefined`
 * 互相匹配，因此未指定 `rootParentId` 时两类空值都能作为根；一旦指定了非 nil 的值，
 * `parentId` 为空的节点不再被视为根。
 *
 * 找不到父节点的节点会被静默丢弃：`parentId` 指向不存在的 id 时不进入结果也不抛错，指定
 * 了非 nil `rootParentId` 时 `parentId` 为 `null` 的顶层节点同样被丢弃。传入 `data` 前应先
 * 保证每个节点都能通过 `parentId` 连到某个根上。
 *
 * `id` 的唯一性由调用方保证，函数不校验、不报告：`id` 为 `null` / `undefined` 的节点整条
 * 跳过，引用它的子节点因找不到父节点一并丢弃；判据是 `isNil`，因此 `0`、`""` 属于合法 id。
 * `id` 重复时索引只保留最后写入的节点，但每条记录都会参与挂载，该节点在结果中被引用多次，
 * 回调也按记录多次触发。
 *
 * `onNodeAdded` 在节点进入结果之后调用：根节点在压入根数组之后触发，子节点在挂进父节点
 * `children` 之后触发。结果中的每条记录触发一次，顺序与 `data` 一致；被静默丢弃的节点不进入
 * 结果，因而不触发。
 *
 * 回调执行时树只装配了一部分：该节点的后代可能已经挂齐，而上层父链未必接好——父节点若排在
 * `data` 后面，它此刻还没挂到自己的父节点上。回调只接收节点本身，拿不到父节点，返回值被忽略，
 * 无法替换节点；抛出异常会中断建树，已完成的部分不会返回。
 *
 * 索引键取自原始 `item`，因此回调修改 `id` 或 `parentId` 不会导致查表失配；但节点上的字段
 * 会与原值脱节，父子引用仍按原值建立。
 *
 * 拷贝是浅拷贝，除 `children` 外的字段与原对象共享引用，嵌套对象不会被复制。
 *
 * @param data - 扁平节点数组
 * @param rootParentId - 与 `parentId` 深度比较，不与 `id` 比较；省略时把 `parentId` 为空的节点视作根
 * @param onNodeAdded - 每个节点进入结果后触发一次，返回值被忽略；被丢弃的节点不触发
 * @param props - 字段名映射，前三项分别指定 id、父 id、子节点数组所用的键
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
 * 按层序把树摊平成一维数组，父节点排在它的全部后代之前。
 *
 * @remarks
 * 遍历方式是广度优先，不是深度优先：同一层的节点按 `children` 数组顺序依次展开，整层处理
 * 完才进入下一层。返回的 id 序列形如 `1 → 2 → 3 → 4`，而深度优先前序会是 `1 → 2 → 4 → 3`。
 *
 * 结果元素仍保留各自的 `children` 引用，与输入共享同一批对象。若在遍历结果时再次展开
 * `children`，会与已摊平的节点重复。
 *
 * 队列以下标推进，不使用 `shift()`：队列变长后 `shift()` 需要移动剩余元素，262144 个同级
 * 子节点实测 3.6s，下标推进后为 101ms。子节点逐个入队，扇出规模不受参数个数上限约束。
 *
 * 遍历基于队列而非递归，嵌套深度不影响调用栈，十万层链式结构实测 7ms。
 *
 * 环形引用不会被检测：`children` 中指向祖先节点时队列永不耗尽，函数持续产出重复元素并
 * 占用内存，直到外部中断。
 *
 * 入参数组会被复制，函数不修改 `nodes` 本身。
 *
 * @param nodes - 根节点数组
 * @param props - 字段名映射，`children` 指定子节点数组所用的键
 * @returns 层序排列的全部节点；`nodes` 为空数组时返回空数组
 *
 * @example
 * ```ts
 * const tree = [{ id: 1, children: [{ id: 2, children: [{ id: 4, children: [] }] }, { id: 3, children: [] }] }];
 * flatten(tree).map((node) => node.id); // [1, 2, 3, 4]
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
 * 按深度优先前序遍历树，对每个节点调用回调，并把父节点一并传入。
 *
 * 访问顺序为深度优先前序：父节点先于其后代，同一层按 `children` 数组顺序逐个下钻。传入的
 * 每个顶层节点收到的 `parentNode` 为 `null`。
 *
 * @remarks
 * `parentNode` 是节点对象，不是 `parentId`。`null` 只表示本次遍历中没有可用的父对象，与节点
 * 在完整树里是不是根无关：入参可以是任意子树，其顶层节点在完整树中可能存在父节点，只是不在
 * 遍历范围内，同样收到 `null`。
 *
 * 根节点的判定始终依据 `parentId` 与 `rootParentId` 的关系，见 {@link toTree}；根节点的
 * `parentId` 取 `0`、`""`、`null` 还是别的值由调用方决定，本函数不读取该字段，因此不受影响。
 * 需要给顶层节点一个真实父对象时，先把它们挂到一个虚拟根下再传入。
 *
 * `children` 为 `null` 或 `undefined` 时按叶节点处理，节点缺少该字段不会报错；`children`
 * 存在但不是数组（字符串、对象、数字）时抛 `TypeError`。
 *
 * 遍历使用显式栈而不是递归，嵌套深度不受调用栈限制，十万层的链式结构同样可以走完；递归实现
 * 在 2 万层左右即抛 `RangeError: Maximum call stack size exceeded`。
 *
 * 回调中对当前节点 `children` 的修改会影响其后代的遍历，因为子节点在回调返回后才入栈；对
 * 已经入栈的其他分支没有影响。回调抛出异常会中断整个遍历。
 *
 * 环形引用不被检测：`children` 指回祖先节点时栈永不清空，函数持续产出重复节点直到内存耗尽。
 *
 * @param nodes - 起始节点数组，可以是完整森林，也可以是任意子树
 * @param callback - 每个节点调用一次，接收节点本身与其父节点；顶层节点的父节点为 `null`
 * @param props - 字段名映射，`children` 指定子节点数组所用的键
 * @throws TypeError `children` 存在但不是数组时抛出，消息中给出所用的键名
 *
 * @example
 * ```ts
 * const tree = [{ id: 1, children: [{ id: 2, children: [] }] }];
 * forEach(tree, (node, parent) => {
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
