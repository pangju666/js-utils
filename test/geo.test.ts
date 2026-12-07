/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import {
  KRASOVSKY_A,
  KRASOVSKY_EE,
  MAX_SECONDS_FRACTION_DIGITS,
  gcj02ToWGS84,
  isOutOfChina,
  toDMS,
  wgs84ToGCJ02,
} from "@/geo";

describe("toDMS", () => {
  it("按度分秒格式化，分与秒补足两位", () => {
    expect(toDMS(116.4, 2)).toBe("116°24′00.00″");
    expect(toDMS(-23.5, 0)).toBe("23°30′00″");
    expect(toDMS(0, 2)).toBe("0°00′00.00″");
  });

  it("负数按绝对值处理，不带方向字符", () => {
    expect(toDMS(-116.4, 2)).toBe(toDMS(116.4, 2));
    expect(toDMS(-23.5, 0).endsWith("″")).toBe(true);
  });

  it("秒按 HALF_UP 舍入：0.00375 度得 14 秒", () => {
    expect(toDMS(0.00375, 0)).toBe("0°00′14″");
  });

  it("秒的小数位数决定输出列宽", () => {
    expect(toDMS(116.4, 0)).toBe("116°24′00″");
    expect(toDMS(116.4, 4)).toBe("116°24′00.0000″");
    expect(toDMS(116.4, MAX_SECONDS_FRACTION_DIGITS)).toBe("116°24′00.000000″");
  });

  it("极小值按指数展开成普通小数后换算", () => {
    expect(toDMS(1e-7, 6)).toBe("0°00′00.000360″");
    expect(toDMS(1e-7, 0)).toBe("0°00′00″");
  });

  it("输出不会出现 60 分或 60 秒", () => {
    for (const value of [
      0.9999999, 59.999999, 119.999999, 1.9999999, 2.9999999,
    ]) {
      const text = toDMS(value, 2);
      const [, , minutes, seconds] = /(\d+)°(\d+)′([\d.]+)″/.exec(text) ?? [];
      expect(Number(minutes)).toBeLessThan(60);
      expect(Number(seconds)).toBeLessThan(60);
    }
  });

  it("fractionDigits 非整数抛 TypeError", () => {
    expect(() => toDMS(1, 1.5)).toThrow(TypeError);
    expect(() => toDMS(1, Number.NaN)).toThrow(TypeError);
    expect(() => toDMS(1, "2" as unknown as number)).toThrow(TypeError);
  });

  it("fractionDigits 越界抛 RangeError", () => {
    expect(() => toDMS(1, -1)).toThrow(RangeError);
    expect(() => toDMS(1, MAX_SECONDS_FRACTION_DIGITS + 1)).toThrow(RangeError);
  });

  it("value 非数值抛 TypeError，非有限数抛 RangeError", () => {
    expect(() => toDMS("1" as unknown as number, 0)).toThrow(TypeError);
    expect(() => toDMS(Number.NaN, 0)).toThrow(RangeError);
    expect(() => toDMS(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
  });
});

describe("常量", () => {
  it("克拉索夫斯基椭球参数", () => {
    expect(KRASOVSKY_A).toBe(6378245);
    expect(KRASOVSKY_EE).toBeCloseTo(0.006693421622965943, 15);
    expect(MAX_SECONDS_FRACTION_DIGITS).toBe(6);
  });
});

describe("isOutOfChina", () => {
  it("境内坐标返回 false", () => {
    expect(isOutOfChina(116.404, 39.915)).toBe(false);
    expect(isOutOfChina(72.004, 0.8293)).toBe(false);
    expect(isOutOfChina(137.8347, 55.8271)).toBe(false);
  });

  it("境外坐标返回 true", () => {
    expect(isOutOfChina(139.6917, 35.6895)).toBe(true);
    expect(isOutOfChina(0, 0)).toBe(true);
    expect(isOutOfChina(-74.006, 40.7128)).toBe(true);
  });

  it("边界容差向外扩展判定范围", () => {
    expect(isOutOfChina(72.00399, 30)).toBe(false);
    expect(isOutOfChina(72.00399, 30, 0)).toBe(true);
  });

  it("入参非法时抛错", () => {
    expect(() => isOutOfChina("1" as unknown as number, 30)).toThrow(TypeError);
    expect(() => isOutOfChina(Number.NaN, 30)).toThrow(RangeError);
    expect(() => isOutOfChina(181, 30)).toThrow(RangeError);
    expect(() => isOutOfChina(116, 91)).toThrow(RangeError);
    expect(() => isOutOfChina(116, 39, -1)).toThrow(RangeError);
    expect(() => isOutOfChina(116, 39, Number.NaN)).toThrow(TypeError);
  });
});

describe("wgs84ToGCJ02", () => {
  it("境内坐标产生固定偏移", () => {
    const gcj = wgs84ToGCJ02(116.404, 39.915);
    expect(gcj.longitude).toBeCloseTo(116.41024449916938, 9);
    expect(gcj.latitude).toBeCloseTo(39.91640342776683, 9);
  });

  it("境外坐标原样返回", () => {
    expect(wgs84ToGCJ02(139.6917, 35.6895)).toEqual({
      longitude: 139.6917,
      latitude: 35.6895,
    });
  });

  it("可注入自定义境内外判定", () => {
    const alwaysOutside = () => true;
    expect(wgs84ToGCJ02(116.404, 39.915, alwaysOutside)).toEqual({
      longitude: 116.404,
      latitude: 39.915,
    });
  });

  it("同一输入结果固定", () => {
    expect(wgs84ToGCJ02(121.4737, 31.2304)).toEqual(
      wgs84ToGCJ02(121.4737, 31.2304),
    );
  });

  it("入参非法时抛错", () => {
    expect(() => wgs84ToGCJ02(Number.NaN, 30)).toThrow(RangeError);
    expect(() => wgs84ToGCJ02(200, 30)).toThrow(RangeError);
    expect(() =>
      wgs84ToGCJ02(116, 39, null as unknown as () => boolean),
    ).toThrow(TypeError);
  });
});

describe("gcj02ToWGS84", () => {
  it("正反变换往返残差在 1e-9 度以内", () => {
    for (const [longitude, latitude] of [
      [116.404, 39.915],
      [121.4737, 31.2304],
      [113.2644, 23.1291],
      [87.6168, 43.8256],
    ] as const) {
      const gcj = wgs84ToGCJ02(longitude, latitude);
      const wgs = gcj02ToWGS84(gcj.longitude, gcj.latitude);
      expect(Math.abs(wgs.longitude - longitude)).toBeLessThan(1e-9);
      expect(Math.abs(wgs.latitude - latitude)).toBeLessThan(1e-9);
    }
  });

  it("境外坐标原样返回", () => {
    expect(gcj02ToWGS84(139.6917, 35.6895)).toEqual({
      longitude: 139.6917,
      latitude: 35.6895,
    });
  });

  it("入参非法时抛错", () => {
    expect(() => gcj02ToWGS84(Number.POSITIVE_INFINITY, 30)).toThrow(
      RangeError,
    );
    expect(() => gcj02ToWGS84(116, -91)).toThrow(RangeError);
  });
});
