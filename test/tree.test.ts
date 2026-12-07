/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it, vi } from "vitest";

import { flattenTree, forEachTreeNode, toTree } from "@/tree";

interface Node {
  id: number | string | null;
  parentId?: number | string | null;
  name?: string;
  children?: Node[];
}

const rows: Node[] = [
  { id: 1, parentId: null, name: "总公司" },
  { id: 2, parentId: 1, name: "研发部" },
  { id: 3, parentId: 1, name: "市场部" },
  { id: 4, parentId: 2, name: "前端组" },
];

describe("toTree", () => {
  it("按 parentId 组装出根节点数组", () => {
    const tree = toTree(rows);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.id).toBe(1);
    expect(tree[0]?.children?.map((node) => node.id)).toEqual([2, 3]);
    expect(tree[0]?.children?.[0]?.children?.map((node) => node.id)).toEqual([
      4,
    ]);
  });

  it("未指定 rootParentId 时 parentId 为 null 与 undefined 都视为根", () => {
    const tree: Node[] = toTree([
      { id: 1, parentId: null },
      { id: 2, parentId: undefined },
      { id: 3, parentId: 1 },
    ]);
    expect(tree.map((node) => node.id)).toEqual([1, 2]);
    expect(tree[1]?.children).toEqual([]);
  });

  it("指定 rootParentId 后按深度相等判定根，nil 父级不再算根", () => {
    const tree: Node[] = toTree(
      [
        { id: 1, parentId: 0 },
        { id: 2, parentId: 1 },
        { id: 3, parentId: null },
      ],
      0,
    );
    expect(tree.map((node) => node.id)).toEqual([1]);
    expect(tree[0]?.children?.map((node) => node.id)).toEqual([2]);
  });

  it("找不到父节点的节点被静默丢弃", () => {
    const tree: Node[] = toTree([
      { id: 1, parentId: null },
      { id: 2, parentId: 99 },
    ]);
    expect(tree.map((node) => node.id)).toEqual([1]);
    expect(tree[0]?.children).toEqual([]);
  });

  it("id 为 null 或 undefined 的节点被跳过", () => {
    const tree = toTree([
      { id: null, parentId: null },
      { id: undefined, parentId: null },
      { id: 1, parentId: null },
    ]);
    expect(tree.map((node) => node.id)).toEqual([1]);
  });

  it("id 为 0 或空串属于合法值", () => {
    const tree: Node[] = toTree([
      { id: 0, parentId: null },
      { id: 1, parentId: 0 },
    ]);
    expect(tree.map((node) => node.id)).toEqual([0]);
    expect(tree[0]?.children?.map((node) => node.id)).toEqual([1]);
  });

  it("返回浅拷贝：children 被重置，原始对象不被修改", () => {
    const source = {
      id: 1,
      parentId: null,
      children: [{ id: 9, parentId: 1 }],
    };
    const tree = toTree([source]);
    expect(source.children).toEqual([{ id: 9, parentId: 1 }]);
    expect(tree[0]).not.toBe(source);
    expect(tree[0]?.children).toEqual([]);
  });

  it("除 children 外的字段与原对象共享引用", () => {
    const nested = { deep: true };
    const source = { id: 1, parentId: null, nested };
    const tree = toTree([source as unknown as Node]);
    expect((tree[0] as unknown as { nested: object }).nested).toBe(nested);
  });

  it("onNodeAdded 对每条进入结果的记录触发一次，顺序与 data 一致", () => {
    const visited: Array<number | string | null> = [];
    toTree(rows, undefined, (node) => {
      visited.push(node.id);
    });
    expect(visited).toEqual([1, 2, 3, 4]);
  });

  it("被丢弃的节点不触发 onNodeAdded", () => {
    const visited: Array<number | string | null> = [];
    toTree([{ id: 2, parentId: 99 }], undefined, (node) => {
      visited.push(node.id);
    });
    expect(visited).toEqual([]);
  });

  it("支持自定义字段名映射", () => {
    const data = [
      { key: "a", pid: null, label: "根" },
      { key: "b", pid: "a", label: "子" },
    ];
    const tree = toTree(data, undefined, undefined, {
      id: "key",
      parentId: "pid",
      children: "nodes",
    } as never);
    expect(tree).toHaveLength(1);
    expect((tree[0] as unknown as { nodes: unknown[] }).nodes).toHaveLength(1);
  });

  it("空数组返回空数组", () => {
    expect(toTree([])).toEqual([]);
  });
});

describe("flatten", () => {
  const tree: Node[] = [
    {
      id: 1,
      children: [
        { id: 2, children: [{ id: 4, children: [] }] },
        { id: 3, children: [] },
      ],
    },
  ];

  it("按层序摊平，父节点先于全部后代", () => {
    expect(flattenTree(tree).map((node) => node.id)).toEqual([1, 2, 3, 4]);
  });

  it("保留原始节点引用，与输入共享对象", () => {
    expect(flattenTree(tree)[1]).toBe(tree[0]?.children?.[0]);
  });

  it("空数组与缺失 children 的节点均可处理", () => {
    expect(flattenTree([])).toEqual([]);
    expect(flattenTree([{ id: 1 }]).map((node) => node.id)).toEqual([1]);
  });

  it("支持自定义 children 键", () => {
    const data = [{ id: 1, nodes: [{ id: 2, nodes: [] }] }];
    expect(
      flattenTree(data, { children: "nodes" } as never).map((node) => node.id),
    ).toEqual([1, 2]);
  });

  it("上万层链式结构不会爆栈", () => {
    const root: Node = { id: 0, children: [] };
    let current = root;
    for (let index = 1; index < 20_000; index += 1) {
      const child: Node = { id: index, children: [] };
      current.children = [child];
      current = child;
    }
    expect(flattenTree([root])).toHaveLength(20_000);
  });
});

describe("forEach", () => {
  const tree: Node[] = [
    {
      id: 1,
      children: [
        { id: 2, children: [{ id: 4, children: [] }] },
        { id: 3, children: [] },
      ],
    },
  ];

  it("按深度优先前序遍历", () => {
    const visited: Array<number | string | null> = [];
    forEachTreeNode(tree, (node) => {
      visited.push(node.id);
    });
    expect(visited).toEqual([1, 2, 4, 3]);
  });

  it("顶层节点的父节点为 null，子节点收到真实父对象", () => {
    const pairs: Array<[unknown, unknown]> = [];
    forEachTreeNode(tree, (node, parent) => {
      pairs.push([node.id, parent?.id ?? null]);
    });
    expect(pairs).toEqual([
      [1, null],
      [2, 1],
      [4, 2],
      [3, 1],
    ]);
  });

  it("children 为 null 或 undefined 时按叶节点处理", () => {
    const visited: unknown[] = [];
    forEachTreeNode(
      [{ id: 1, children: null }, { id: 2 }] as Node[],
      (node) => {
        visited.push(node.id);
      },
    );
    expect(visited).toEqual([1, 2]);
  });

  it("children 存在但不是数组时抛 TypeError", () => {
    expect(() =>
      forEachTreeNode(
        [{ id: 1, children: "oops" }] as unknown as Node[],
        () => {},
      ),
    ).toThrow(TypeError);
  });

  it("回调抛出的异常会中断遍历", () => {
    const visited: unknown[] = [];
    expect(() =>
      forEachTreeNode(tree, (node) => {
        visited.push(node.id);
        if (node.id === 2) {
          throw new Error("stop");
        }
      }),
    ).toThrow("stop");
    expect(visited).toEqual([1, 2]);
  });

  it("上万层链式结构不会爆栈", () => {
    const root: Node = { id: 0, children: [] };
    let current = root;
    for (let index = 1; index < 20_000; index += 1) {
      const child: Node = { id: index, children: [] };
      current.children = [child];
      current = child;
    }
    const visit = vi.fn();
    forEachTreeNode([root], visit);
    expect(visit).toHaveBeenCalledTimes(20_000);
  });
});
