/*
 * Copyright (c) 2026. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

import { describe, expect, it } from "vitest";

import {
  BANK_CARD,
  CHINESE_NAME,
  CREDIT_CODE,
  DATE,
  DOMAIN,
  EMAIL,
  FILE_URL,
  FLOAT_NUMBER,
  FTP_URL,
  HEX,
  HEX_COLOR,
  HTTP_URL,
  ID_CARD,
  IPV4,
  MAC,
  MD5,
  MIME_TYPE,
  MOBILE_PHONE_STRONG,
  MOBILE_PHONE_WEAK,
  MONEY,
  NUMBER,
  PASSPORT,
  POSITIVE_FLOAT_NUMBER,
  POSITIVE_NUMBER,
  TIME_12,
  TIME_24,
  URI,
  URL,
  UUID,
  VEHICLE_PLATE_NUMBER,
  ZIP_CODE,
  findAllMatches,
} from "@/regexp";

type Case = [name: string, pattern: RegExp, valid: string[], invalid: string[]];

const cases: Case[] = [
  ["NUMBER", NUMBER, ["0", "123", "-123"], ["1.5", "", " 1", "1 "]],
  ["POSITIVE_NUMBER", POSITIVE_NUMBER, ["0", "123"], ["-1", "1.5"]],
  [
    "FLOAT_NUMBER",
    FLOAT_NUMBER,
    ["0.5", "1.5", "-0.5"],
    ["1", "01.5", ".5", "1."],
  ],
  [
    "POSITIVE_FLOAT_NUMBER",
    POSITIVE_FLOAT_NUMBER,
    ["0.5", "1.5"],
    ["-0.5", "1"],
  ],
  [
    "MD5",
    MD5,
    ["900150983cd24fb0d6963f7d28e17f72"],
    ["abc", "900150983cd24fb0d6963f7d28e17f7"],
  ],
  ["HEX", HEX, ["deadBEEF", "0a"], ["xyz", "0x0a", ""]],
  [
    "DATE",
    DATE,
    ["2024-02-29", "2023-01-31"],
    ["2023-02-29", "2024-13-01", "2024-1-1"],
  ],
  ["TIME_12", TIME_12, ["12:00:00", "01:59:59"], ["13:00:00", "00:00:00"]],
  ["TIME_24", TIME_24, ["23:59:59", "00:00:00"], ["24:00:00", "23:60:00"]],
  [
    "MONEY",
    MONEY,
    ["1234.56", "1,234.56", "-1234"],
    ["1234.567", "1,23.45", "1,2345.6"],
  ],
  [
    "MIME_TYPE",
    MIME_TYPE,
    ["text/html", "text/html; charset=utf-8", 'text/plain; a="b"'],
    ["text", "text/", "/html"],
  ],
  [
    "UUID",
    UUID,
    ["550e8400-e29b-41d4-a716-446655440000"],
    ["550e8400e29b41d4a716446655440000"],
  ],
  [
    "EMAIL",
    EMAIL,
    ["a@b.com", "first.last@sub.example.cn"],
    ["a@b", "@b.com", "a b@c.com"],
  ],
  [
    "MOBILE_PHONE_STRONG",
    MOBILE_PHONE_STRONG,
    ["13800138000", "19912345678"],
    ["12345678901", "1380013800"],
  ],
  [
    "MOBILE_PHONE_WEAK",
    MOBILE_PHONE_WEAK,
    ["13800138000", "12345678901"],
    ["23800138000"],
  ],
  [
    "IPV4",
    IPV4,
    ["192.168.0.1", "0.0.0.0", "255.255.255.255"],
    ["256.1.1.1", "1.2.3", "1.2.3.4.5"],
  ],
  [
    "MAC",
    MAC,
    ["00:1A:2B:3C:4D:5E", "00-1a-2b-3c-4d-5e"],
    ["00:1A:2B:3C:4D", "00:1G:2B:3C:4D:5E"],
  ],
  [
    "DOMAIN",
    DOMAIN,
    ["example.com", "a.b.co"],
    ["-example.com", "example", "example.c"],
  ],
  [
    "ID_CARD",
    ID_CARD,
    ["11010519491231002X", "130503670401001"],
    ["11010519491231002", "123"],
  ],
  ["ZIP_CODE", ZIP_CODE, ["710000", "100000"], ["000000", "999999"]],
  ["CHINESE_NAME", CHINESE_NAME, ["张三", "欧阳·娜娜"], ["A张", "张"]],
  ["PASSPORT", PASSPORT, ["E12345678", "G12345678"], ["A12345678", "E1234567"]],
  [
    "HEX_COLOR",
    HEX_COLOR,
    ["#fff", "fff", "#ffffff", "#ffffffff"],
    ["#ggg", "#fffff"],
  ],
  [
    "BANK_CARD",
    BANK_CARD,
    ["6222020000000000000", "1234567890"],
    ["0222020000000000000", "123456789"],
  ],
  [
    "VEHICLE_PLATE_NUMBER",
    VEHICLE_PLATE_NUMBER,
    ["京A12345", "粤B12345"],
    ["京I12345", "京A123"],
  ],
  ["CREDIT_CODE", CREDIT_CODE, ["91350100M000100Y43"], ["91350100M000100Y4I"]],
  [
    "HTTP_URL",
    HTTP_URL,
    ["https://example.com/path?q=1", "http://a.b"],
    ["ftp://example.com", "example.com"],
  ],
  [
    "FTP_URL",
    FTP_URL,
    ["ftp://example.com/file", "ftps://a.b"],
    ["http://example.com"],
  ],
  ["URL", URL, ["https://example.com/a", "ftp://a.b/c"], ["example.com"]],
  [
    "FILE_URL",
    FILE_URL,
    ["file:///tmp/a.txt", "file://localhost/tmp/a.txt"],
    ["http://a.txt"],
  ],
];

describe("URI", () => {
  it("接受常见 URI 与前缀相对路径", () => {
    expect(URI.test("https://example.com/a?b=1#c")).toBe(true);
    expect(URI.test("/path?q=1")).toBe(true);
    expect(URI.test("mailto:a@b.com")).toBe(true);
  });
});

describe.each(cases)("%s", (_name, pattern, valid, invalid) => {
  it.each(valid)("接受 %s", (value) => {
    expect(pattern.test(value)).toBe(true);
  });

  it.each(invalid)("拒绝 %s", (value) => {
    expect(pattern.test(value)).toBe(false);
  });
});

describe("findAllMatches", () => {
  it("返回全部匹配的完整文本", () => {
    expect(findAllMatches(/\d+/g, "a1b22c333")).toEqual(["1", "22", "333"]);
  });

  it("接受字符串模式", () => {
    expect(findAllMatches("\\d+", "a1b22")).toEqual(["1", "22"]);
  });

  it("无 g 标志的正则也会匹配全部，且不改变原正则状态", () => {
    const pattern = /\d+/;
    pattern.lastIndex = 5;
    expect(findAllMatches(pattern, "a1b22")).toEqual(["1", "22"]);
    expect(pattern.lastIndex).toBe(5);
  });

  it("保留正则的其它标志", () => {
    expect(findAllMatches(/[a-z]+/gi, "Ab Cd")).toEqual(["Ab", "Cd"]);
  });

  it("无匹配时返回空数组", () => {
    expect(findAllMatches(/\d+/, "abc")).toEqual([]);
  });

  it("空白字符串返回空数组", () => {
    expect(findAllMatches(/\d+/, "")).toEqual([]);
    expect(findAllMatches(/\d+/, "   ")).toEqual([]);
  });

  it("模式非法时抛 TypeError", () => {
    expect(() => findAllMatches("", "abc")).toThrow(TypeError);
    expect(() => findAllMatches("   ", "abc")).toThrow(TypeError);
    expect(() => findAllMatches(123 as unknown as RegExp, "abc")).toThrow(
      TypeError,
    );
    expect(() => findAllMatches(null as unknown as RegExp, "abc")).toThrow(
      TypeError,
    );
  });
});
