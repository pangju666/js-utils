/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  calculateAge,
  formatAsDate,
  formatAsDateTime,
  parseDate,
} from "@/date";

afterEach(() => {
  vi.useRealTimers();
});

describe("parseDate", () => {
  it("解析内置格式 yyyy-MM-dd", () => {
    expect(parseDate("2024-01-05")?.getTime()).toBe(
      new Date(2024, 0, 5).getTime(),
    );
  });

  it("解析内置格式 yyyy-MM-dd HH:mm 与 HH:mm:ss", () => {
    expect(parseDate("2024-01-05 10:30")?.getTime()).toBe(
      new Date(2024, 0, 5, 10, 30).getTime(),
    );
    expect(parseDate("2024-01-05 10:30:45")?.getTime()).toBe(
      new Date(2024, 0, 5, 10, 30, 45).getTime(),
    );
  });

  it("去除首尾空白后再解析", () => {
    expect(parseDate("  2024-01-05  ")?.getTime()).toBe(
      new Date(2024, 0, 5).getTime(),
    );
  });

  it("格式表未命中时降级到 ISO 8601", () => {
    const date = parseDate("2024-01-05T10:30:45Z");
    expect(date?.getTime()).toBe(new Date("2024-01-05T10:30:45Z").getTime());
  });

  it("空白输入返回 null，或返回传入的 defaultDate", () => {
    expect(parseDate("   ")).toBeNull();
    expect(parseDate("")).toBeNull();

    const fallback = new Date(2020, 5, 1);
    expect(parseDate("  ", { defaultDate: fallback })).toBe(fallback);
  });

  it("无法解析的输入返回 defaultDate，未提供时返回 null", () => {
    const fallback = new Date(2020, 5, 1);
    expect(parseDate("not-a-date")).toBeNull();
    expect(parseDate("not-a-date", { defaultDate: fallback })).toBe(fallback);
  });

  it("formats 替换内置格式表，不与内置合并", () => {
    expect(
      parseDate("05/01/2024", { formats: ["dd/MM/yyyy"] })?.getTime(),
    ).toBe(new Date(2024, 0, 5).getTime());
    // 内置的 yyyy-MM-dd HH:mm 已被替换，且非 ISO 8601，无法解析
    expect(
      parseDate("2024/01/05 10:30", { formats: ["dd/MM/yyyy"] }),
    ).toBeNull();
  });

  it("formats 为空数组等同于未传，走内置格式表", () => {
    expect(parseDate("2024-01-05 10:30", { formats: [] })?.getTime()).toBe(
      new Date(2024, 0, 5, 10, 30).getTime(),
    );
  });
});

describe("calculateAge", () => {
  it("未来日期返回 null", () => {
    expect(calculateAge(new Date(2999, 0, 1))).toBeNull();
  });

  it("空值与非法日期返回 null", () => {
    expect(calculateAge(null as unknown as Date)).toBeNull();
    expect(calculateAge(undefined as unknown as Date)).toBeNull();
    expect(calculateAge(new Date(Number.NaN))).toBeNull();
  });

  it("出生当天为 0 岁", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 8, 0, 0));
    expect(calculateAge(new Date(2026, 5, 15))).toBe(0);
  });

  it("按自然日归一化：出生时刻晚于当前时刻不影响整年数", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 1, 0, 0));
    // 未归一化时 23:00 出生会被算成 25 岁
    expect(calculateAge(new Date(2000, 0, 1, 23, 0, 0))).toBe(26);
  });

  it("生日未到时不进位", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 12, 0, 0));
    expect(calculateAge(new Date(2000, 5, 1))).toBe(25);
  });

  it("闰日出生在 2 月 28 日为 25 岁，3 月 1 日为 26 岁", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 1, 28, 12, 0, 0));
    expect(calculateAge(new Date(2000, 1, 29))).toBe(25);

    vi.setSystemTime(new Date(2026, 2, 1, 12, 0, 0));
    expect(calculateAge(new Date(2000, 1, 29))).toBe(26);
  });

  it("接受时间戳", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    expect(calculateAge(new Date(2000, 5, 15).getTime())).toBe(26);
  });

  // 现状：isValid() 只接受 Date | number，字符串入参会返回 null。
  // JSDoc 声明支持日期字符串，与实现不一致，此断言锁定当前行为。
  it("字符串入参当前返回 null", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    expect(calculateAge("2000-06-15")).toBeNull();
  });
});

describe("formatAsDateTime", () => {
  it("输出 yyyy-MM-dd HH:mm:ss", () => {
    expect(formatAsDateTime(new Date(2024, 0, 5, 10, 30, 45))).toBe(
      "2024-01-05 10:30:45",
    );
  });

  it("无法格式化时返回 defaultText，默认空串", () => {
    expect(formatAsDateTime(null as unknown as Date)).toBe("");
    expect(formatAsDateTime(undefined as unknown as Date)).toBe("");
    expect(formatAsDateTime(new Date(Number.NaN))).toBe("");
    expect(formatAsDateTime("abc", "-")).toBe("-");
    expect(formatAsDateTime(new Date(Number.NaN), "-")).toBe("-");
  });

  it("接受时间戳与日期字符串", () => {
    const timestamp = new Date(2024, 0, 5, 10, 30, 45).getTime();
    expect(formatAsDateTime(timestamp)).toBe("2024-01-05 10:30:45");
    expect(formatAsDateTime("2024-01-05T10:30:45")).toBe("2024-01-05 10:30:45");
  });

  it("不抛异常", () => {
    expect(() => formatAsDateTime(new Date(Number.NaN))).not.toThrow();
    expect(() => formatAsDateTime("abc")).not.toThrow();
  });
});

describe("formatAsDate", () => {
  it("输出 yyyy-MM-dd", () => {
    expect(formatAsDate(new Date(2024, 0, 5, 23, 59, 59))).toBe("2024-01-05");
  });

  it("无法格式化时返回 defaultText", () => {
    expect(formatAsDate(undefined as unknown as Date)).toBe("");
    expect(formatAsDate(new Date(Number.NaN), "无")).toBe("无");
    expect(formatAsDate(null as unknown as Date, "无")).toBe("无");
  });
});
