# @pangju666/utils

> 胖橘 JS 工具库：汇集日期、金额、证件信息、地理坐标、加密摘要、编解码、文件处理、树结构与常用正则等通用工具函数。

![License](https://img.shields.io/badge/license-MIT-green.svg)
![Node](https://img.shields.io/badge/node-%3E%3D22.12.0-green.svg)
![TypeScript](https://img.shields.io/badge/typescript-%5E5.9.3-blue.svg)

## 特性

- **TypeScript 编写**：完整的类型声明与参数收窄，可直接在 TS 项目中使用。
- **安全降级**：以纯函数为主，不修改入参；非法或空入参通常返回 `null` / 空值，不抛业务异常。
- **多产物**：同时输出 ESM 与 CJS 两种格式，支持根路径全量导入与子路径按需导入。
- **场景覆盖**：基础类型判断与转换、日期、金额、身份证、树结构、摘要、编解码、文件识别、坐标换算、RSA 加解密 / 签名验签、DOM 操作与常用正则。

## 环境要求

- Node.js `>= 22.12.0`
- 浏览器端工具（`dom` 模块）仅可在浏览器环境调用；其余模块可在 Node 与浏览器通用。

## 安装

```bash
# npm
npm install @pangju666/utils

# pnpm
pnpm add @pangju666/utils

# yarn
yarn add @pangju666/utils
```

> 音视频、Office 文档、PDF、XML 等格式的识别需要按需安装可选依赖，详见下方[可选依赖](#可选依赖)一节。

## 可选依赖

以下四个检测器包在 `package.json` 中声明为**可选 peer 依赖**（`peerDependencies` + `peerDependenciesMeta.optional`），安装本库时不会自动引入，仅当需要识别对应格式时才需安装：

| 包                | 版本要求 | 识别范围                                 |
| ----------------- | -------- | ---------------------------------------- |
| `@file-type/av`   | `^0.3.1` | 音频 / 视频（AVI、M4A、MP4、WebM 等）    |
| `@file-type/cfbf` | `^0.2.2` | 复合二进制文档（DOC、XLS、PPT、MSCF 等） |
| `@file-type/pdf`  | `^0.3.0` | PDF                                      |
| `@file-type/xml`  | `^1.2.0` | XML / SVG 等基于 XML 的格式              |

```bash
# 按需安装，只装需要的包即可
pnpm add @file-type/pdf @file-type/xml
```

运行时行为：

- 检测器由 `getCustomDetectors()` 单例加载：首次调用动态 `import`，结果缓存复用，并发调用共享同一次加载。
- 每个包独立加载，未安装或加载失败的包自动跳过（打印 `console.info`），不影响其余检测器与 `file-type` 的基础识别能力；失败的包在进程生命周期内不重试。
- 调用 `detectFileType(data, { customDetectors })` 显式传入自定义检测器时，优先使用传入值，不再回退内置检测器；也可将 `getCustomDetectors()` 的结果与自定义检测器合并后传入。

## 快速上手

### 全量导入

```ts
import { formatMoney, parseDate } from "@pangju666/utils";

formatMoney(1234567.89); // "1,234,567.89"
parseDate("2024-01-05 10:30");
```

### 子路径按需导入

```ts
import { formatMoney, toChineseMoney } from "@pangju666/utils/money";
import { parseDate, formatAsDate } from "@pangju666/utils/date";
```

## 使用示例

### 日期处理

```ts
import {
  parseDate,
  calculateAge,
  formatAsDateTime,
} from "@pangju666/utils/date";

parseDate("2024-01-05"); // Date(2024-01-05 00:00:00)
parseDate("20240105", { formats: ["yyyyMMdd"] });
formatAsDateTime(new Date(2024, 0, 5, 10, 30, 45)); // "2024-01-05 10:30:45"
calculateAge(new Date(2000, 0, 1)); // 依调用日期而定，非法日期返回 null
```

### 金额格式化

```ts
import { formatMoney, toChineseMoney } from "@pangju666/utils/money";

formatMoney(1234567.89); // "1,234,567.89"
toChineseMoney(1234567.89); // "壹佰贰拾叁万肆仟伍佰陆拾柒元捌角玖分"
```

### 身份证解析

```ts
import {
  isValidIdCard,
  getSex,
  parseIdCardBirthDate,
} from "@pangju666/utils/id-card";

isValidIdCard("11010519491231002X"); // true
getSex("11010519491231002X"); // "女"
parseIdCardBirthDate("11010519491231002X"); // 1949-12-31 00:00（本地时区）
```

### 树结构组装与遍历

```ts
import { toTree, flattenTree, forEachTreeNode } from "@pangju666/utils/tree";

const rows = [
  { id: 1, parentId: null, name: "总公司" },
  { id: 2, parentId: 1, name: "研发部" },
];

const tree = toTree(rows);
flattenTree(tree).map((node) => node.id); // [1, 2]
forEachTreeNode(tree, (node, parent) => {
  console.log(node.name, parent === null ? "顶层" : parent.name);
});
```

### 摘要计算

```ts
import { sha256Hex, md5Hex } from "@pangju666/utils/digest";

md5Hex("abc"); // "900150983cd24fb0d6963f7d28e17f72"
sha256Hex("abc"); // 64 位小写十六进制摘要
```

### 文件类型识别

```ts
import {
  detectFileType,
  getMimeType,
  isMimeType,
  getCustomDetectors,
} from "@pangju666/utils/file";

const result = await detectFileType(new Blob([pngBytes]));
result?.mime; // "image/png"

await getMimeType(blob); // "image/png"
await isMimeType(blob, "image/*"); // true

// 内置可选检测器（av / cfbf / pdf / xml），单例缓存，重复调用共享同一次加载
const detectors = await getCustomDetectors();
// 也可与自定义检测器合并后通过 options.customDetectors 传入
```

### 正则校验与匹配

```ts
import {
  EMAIL,
  MOBILE_PHONE_STRONG,
  findAllMatches,
} from "@pangju666/utils/regexp";

EMAIL.test("user@example.com"); // true
MOBILE_PHONE_STRONG.test("13800138000"); // true
findAllMatches(/\d+/, "订单 A12，金额 345"); // ["12", "345"]
```

### 浏览器 DOM 操作

```ts
import {
  downloadFile,
  downloadBlob,
  readResponseBytes,
  readLinesFromResponse,
  readLinesFromBlob,
  readLinesFromStream,
  readBatchLinesFromResponse,
  readBatchLinesFromBlob,
  readBatchLinesFromStream,
  copyToClipboard,
} from "@pangju666/utils/dom";

downloadFile("/api/export/report.xlsx", { filename: "报表.xlsx" });

// Blob 下载：自动创建并在延时后回收对象 URL
await downloadBlob(new Blob([csv], { type: "text/csv" }), {
  filename: "导出.csv",
});

// 读取响应字节并报告进度（总大小已知时才触发回调）
const response = await fetch("/api/export/report.xlsx");
const bytes = await readResponseBytes(response, (received, total) => {
  console.log(`${received}/${total}`);
});

// 逐行读取响应体文本（总量优先 options.totalSize，其次 Content-Length）
const logResponse = await fetch("/api/logs/app.log");
await readLinesFromResponse(logResponse, (line) => console.log(line), {
  onProgress: (received, total) => console.log(`${received}/${total}`),
});

// 逐行读取 Blob / File 文本（进度总量固定为 blob.size）
await readLinesFromBlob(file, (line) => console.log(line), {
  onProgress: (received, total) => console.log(`${received}/${total}`),
});

// 逐行读取字节流（进度需同时提供 onProgress 与有限 totalSize）
await readLinesFromStream(file.stream(), (line) => console.log(line), {
  encoding: "utf-8",
  totalSize: file.size,
  onProgress: (received, total) => console.log(`${received}/${total}`),
});

// 按批回调减少调用次数：响应体（总量优先 options.totalSize，其次 Content-Length）
const batchLogResponse = await fetch("/api/logs/app.log");
await readBatchLinesFromResponse(
  batchLogResponse,
  (lines) => console.log(lines),
  {
    batchSize: 500,
    onProgress: (received, total) => console.log(`${received}/${total}`),
  },
);

// 按批读取 Blob / File 文本（进度总量固定为 blob.size）
await readBatchLinesFromBlob(file, (lines) => console.log(lines), {
  batchSize: 500,
  onProgress: (received, total) => console.log(`${received}/${total}`),
});

// 按批读取字节流（进度需同时提供 onProgress 与有限 totalSize）
await readBatchLinesFromStream(file.stream(), (lines) => console.log(lines), {
  batchSize: 500,
  totalSize: file.size,
  onProgress: (received, total) => console.log(`${received}/${total}`),
});

// 双引号内的换行默认不切分（respectQuotes 默认 true，适用于 CSV）；传 false 按纯 \n 切分
await readLinesFromBlob(logFile, (line) => console.log(line), {
  respectQuotes: false,
});

const ok = await copyToClipboard("待复制文本");
```

## API 目录

### `array` 数组

| 函数                                               | 说明                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `findAllIndexes(array, searchElement, fromIndex?)` | 查找数组中所有匹配元素的下标（SameValueZero 比较，`NaN` 可匹配），无匹配返回空数组 |

### `boolean` 布尔转换

| 函数                                               | 说明                                             |
| -------------------------------------------------- | ------------------------------------------------ |
| `booleanToInteger(value, trueValue?, falseValue?)` | 布尔值映射为整数，非法入参返回 `null`            |
| `booleanToString(value, trueValue?, falseValue?)`  | 布尔值映射为字符串，非法入参返回 `null`          |
| `parseBoolean(value, trueValue?, falseValue?)`     | 将数字 / 字符串解析为布尔值，无法判定返回 `null` |

### `predicate` 类型判断

| 函数                      | 说明                                                                          |
| ------------------------- | ----------------------------------------------------------------------------- |
| `isNotEmptyArray(array?)` | 判断是否为非空数组，并将类型收窄为 `[T, ...T[]]`，保留元素类型                |
| `isNotEmptyString(value)` | 判断是否为非空字符串（不做 `trim`）                                           |
| `isNotBlankString(value)` | 判断是否为非空白字符串（`trim` 后长度大于 0）                                 |
| `isFiniteNumber(value)`   | 判断是否为有限数字，排除 `NaN`、`±Infinity` 与非数字，并将类型收窄为 `number` |

### `string` 字符串

| 函数                               | 说明                                   |
| ---------------------------------- | -------------------------------------- |
| `getNotBlankStrings(values)`       | 过滤数组中的空白字符串，保持原顺序     |
| `getUniqueNotBlankStrings(values)` | 过滤空白字符串并去重，保留首次出现顺序 |

### `date` 日期

| 函数                                             | 说明                                                          |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `parseDate(dateStr, options?)`                   | 按多个候选格式解析日期字符串，ISO 8601 输入由 `parseISO` 兜底 |
| `calculateAge(birthDate)`                        | 计算周岁年龄，非法入参或晚于今日返回 `null`                   |
| `formatAsDateTime(date, defaultText?, options?)` | 格式化为 `yyyy-MM-dd HH:mm:ss`                                |
| `formatAsDate(date, defaultText?, options?)`     | 格式化为 `yyyy-MM-dd`                                         |

### `money` 金额

| 函数                     | 说明                                       |
| ------------------------ | ------------------------------------------ |
| `formatMoney(amount?)`   | 金额千分位格式化，保留两位小数（四舍五入） |
| `toChineseMoney(amount)` | 转换为人民币中文大写金额                   |

### `id-card` 身份证

| 函数                                 | 说明                                                      |
| ------------------------------------ | --------------------------------------------------------- |
| `isValidIdCard(idCardNumber)`        | 校验 18 位身份证号码（格式、加权模 11 校验码、出生日期）  |
| `getSex(idCardNumber)`               | 从 15 / 18 位号码解析性别，返回 `"男"` / `"女"` 或 `null` |
| `parseIdCardBirthDate(idCardNumber)` | 解析出生日期，日期不存在或格式非法返回 `null`             |

### `tree` 树结构

| 函数                                                | 说明                                       |
| --------------------------------------------------- | ------------------------------------------ |
| `toTree(data, rootParentId?, onNodeAdded?, props?)` | 将扁平节点数组按 `parentId` 组装为树       |
| `flattenTree(nodes, props?)`                        | 按层序（广度优先）摊平树为节点数组         |
| `forEachTreeNode(nodes, callback, props?)`          | 按深度优先前序遍历，回调接收节点与其父节点 |

### `digest` 摘要

提供 MD5、SHA-1、SHA-224、SHA-256、SHA-384、SHA-512、SHA-512/256 摘要计算。每种算法均提供两个版本：

- `xxx(input)`：返回 `Uint8Array` 字节序列；
- `xxxHex(input)`：返回小写十六进制字符串。

> 注意：MD5 / SHA-1 仅适用于校验和与兼容既有协议，不可用于口令哈希或数字签名。

### `encoding` 编解码

| 分类            | 函数                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Base64          | `encodeBase64`、`encodeBase64UrlSafe`、`decodeBase64`、`decodeBase64Standard`、`decodeBase64UrlSafe` |
| Base64 ↔ bigint | `encodeBase64BigInt`、`decodeBase64BigInt`                                                           |
| Base64 校验     | `isBase64`、`isBase64Standard`、`isBase64UrlSafe`                                                    |
| 十六进制        | `encodeHexString`、`decodeHex`                                                                       |

### `file` 文件处理

| 函数                                                | 说明                                                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `formatByteSize(value)`                             | 将字节数 / `Blob` / `Uint8Array` / `ArrayBuffer` 格式化为可读大小文本                                                  |
| `detectFileType(data, options?)`                    | 依据文件头（magic number）识别文件类型；`options.customDetectors` 显式传入时优先使用，未传才回退内置检测器             |
| `getCustomDetectors()`                              | 获取单例缓存的内置可选检测器（`@file-type/av` / `cfbf` / `pdf` / `xml`），缺失的包自动跳过，并发调用共享同一次加载结果 |
| `getMimeType(data, options?)`                       | 获取 MIME 类型                                                                                                         |
| `OCTET_STREAM_MIME_TYPE`                            | 无法识别文件类型时的默认 MIME 常量，即 `application/octet-stream`，`getMimeType` 兜底使用                              |
| `getExtension(data, options?)`                      | 嗅探二进制载体的文件扩展名；文件名 / URL 后缀解析见 `getExtensionSync`                                                 |
| `getExtensionSync(source)`                          | 同步从文件名 / URL 解析小写扩展名；无后缀、隐藏文件或纯空白返回 `undefined`                                            |
| `getMimeTypeCharset(data, options?)`                | 读取二进制载体 MIME 对应的字符集；字符串 MIME 解析见 `getMimeTypeCharsetSync`                                          |
| `getMimeTypeCharsetSync(mimeType, defaultCharset?)` | 同步读取 MIME 声明的字符集；未匹配返回 `defaultCharset`（默认 `"utf-8"`）                                              |
| `isMimeType(data, mime, options?)`                  | 判断是否为指定 MIME 类型，支持 `"image/*"` 子类型通配                                                                  |
| `isAnyMimeType(data, mimeTypes, options?)`          | 判断 MIME 类型是否与列表中任一类型相符                                                                                 |
| `isMimeTypeSync(mimeType, mime)`                    | 同步版本，仅接受字符串 MIME，不做内容嗅探                                                                              |
| `isAnyMimeTypeSync(mimeType, mimeTypes)`            | 同步版本，判断是否与列表中任一类型相符                                                                                 |

### `geo` 地理坐标

| 函数                                                  | 说明                                     |
| ----------------------------------------------------- | ---------------------------------------- |
| `toDMS(value, fractionDigits)`                        | 十进制度格式化为 `D°MM′SS″` 度分秒文本   |
| `isOutOfChina(longitude, latitude, toleranceDegree?)` | 判断坐标是否在中国境外                   |
| `wgs84ToGCJ02(longitude, latitude, outOfChina?)`      | WGS84 坐标转换为 GCJ02（火星坐标）       |
| `gcj02ToWGS84(longitude, latitude, outOfChina?)`      | GCJ02 坐标还原为 WGS84（不动点迭代逼近） |

### `crypto` 加解密

| 分类            | 函数                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 密钥管理        | `generateRsaKeyPair`、`parseRsaPublicKey`、`parseRsaPrivateKey`、`exportRsaPublicKey`、`exportRsaPrivateKey`           |
| 填充配置        | `pkcs1V15CryptoOptions`、`oaepSha256Mgf1Sha1CryptoOptions`、`oaepSha256CryptoOptions`                                  |
| RSA 加解密      | `encryptWithRsa`、`decryptWithRsa`、`encryptWithPkcs1V15`、`decryptWithPkcs1V15`、`encryptWithOaep`、`decryptWithOaep` |
| 口令加密（PBE） | `encryptWithPbe`、`decryptWithPbe`、`pbeSha512Aes256CryptoOptions`、`DEFAULT_PBE_CRYPTO_OPTIONS`                       |

### `signature` 签名验签

| 函数                                                    | 说明                                                       |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| `signWithRsa(privateKey, data, algorithm?)`             | 使用 RSA 私钥生成签名，返回签名字节序列                    |
| `verifyWithRsa(publicKey, data, signature, algorithm?)` | 使用 RSA 公钥验签，匹配返回 `true`（签名异常归为 `false`） |

### `regexp` 正则

内置一组常用正则常量，覆盖数字、浮点、MIME、标识符、MD5、银行卡号、文件名、UUID、十六进制、日期时间、金额、车牌号、车架号、统一社会信用代码、中文姓名、IMEI、Linux / Windows 路径、图片 / 视频 URL、护照、十六进制颜色、中英文与符号字符、IPv4 / IPv6、MAC、子网掩码、域名、邮箱、手机号、座机、身份证、邮编、URI / URL / HTTP / FTP / File URL 等。

| 函数                           | 说明                     |
| ------------------------------ | ------------------------ |
| `findAllMatches(pattern, str)` | 提取字符串中全部匹配结果 |

### `dom` 浏览器 DOM

| 函数                                                      | 说明                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `downloadFile(url, options?)`                             | 触发浏览器下载，`options` 支持 `filename` / `mimeType`，非浏览器环境调用抛错                                                                                                                                                                                                |
| `downloadBlob(blob, options?)`                            | 将 `Blob` 下载为本地文件；`options` 支持 `filename` / `mimeType` / `delayMs`，文件名回退 `File.name`，MIME 回退 `blob.type`，`delayMs` 默认 `1000` 毫秒后回收对象 URL，回收失败仅告警                                                                                       |
| `readResponseBytes(response, onProgress?, totalSize?)`    | 读取响应体为 `Uint8Array`；总大小优先取显式 `totalSize`，其次 `Content-Length`，均无效时不触发进度回调；`response` 或 body 为空返回 `null`                                                                                                                                  |
| `readLinesFromResponse(response, onLine, options?)`       | 逐行读取响应体文本；`options` 支持 `encoding` / `totalSize` / `onProgress` / `respectQuotes`，总量优先 `totalSize` 其次 `Content-Length`，均无效时不触发进度回调；`response` 或 body 为空直接返回                                                                           |
| `readLinesFromBlob(blob, onLine, options?)`               | 逐行读取 `Blob` / `File` 文本；`options` 支持 `encoding` / `onProgress` / `respectQuotes`，进度总量固定为 `blob.size`                                                                                                                                                       |
| `readLinesFromStream(stream, onLine, options?)`           | 逐行读取字节流，流式解码可正确拼接跨块多字节字符；`\r\n` 归一化（含跨块情形），空行与末行无换行符的残行均回调；`respectQuotes` 默认 `true`，双引号内的换行不切分（适用于 CSV，引号状态跨块延续），设 `false` 按纯 `\n` 切分；进度需同时提供 `onProgress` 与有限 `totalSize` |
| `readBatchLinesFromResponse(response, onLines, options?)` | 逐行读取响应体文本，按批回调；`options` 支持 `batchSize`（默认 `100`）/ `encoding` / `totalSize` / `onProgress` / `respectQuotes`，进度口径同 `readLinesFromResponse`                                                                                                       |
| `readBatchLinesFromBlob(blob, onLines, options?)`         | 逐行读取 `Blob` / `File` 文本，按批回调；`options` 支持 `batchSize`（默认 `100`）/ `encoding` / `onProgress` / `respectQuotes`，进度总量固定为 `blob.size`                                                                                                                  |
| `readBatchLinesFromStream(stream, onLines, options?)`     | 逐行读取字节流，按批回调；累计行数达到 `batchSize`（默认 `100`）回调一次，末尾不足一批再回调一次，无任何行不回调；`respectQuotes` 口径同 `readLinesFromStream`；进度需同时提供 `onProgress` 与有限 `totalSize`                                                              |
| `copyToClipboard(text)`                                   | 复制文本到剪贴板，优先 `navigator.clipboard`，旧环境降级 `execCommand`，返回是否成功                                                                                                                                                                                        |

## 工程脚本

```bash
pnpm install        # 安装依赖
pnpm build          # 构建 ESM / CJS 产物
pnpm test           # 运行 Vitest 单元测试
pnpm test:coverage  # 生成测试覆盖率报告
pnpm eslint         # ESLint 检查并自动修复
pnpm prettier       # Prettier 格式化
```

## 目录结构

```
├── src/                # 源码（按模块拆分，每个文件对应一个子路径入口）
├── test/               # Vitest 单元测试
├── vite.config.ts      # ESM / CJS 库构建配置
└── tsconfig.*.json     # 源码 / 构建 / 测试的 TypeScript 配置
```

## 许可证

基于 [MIT License](./LICENSE) 开源。

## 链接

- 仓库：[github.com/pangju666/js-utils](https://github.com/pangju666/js-utils)
- 问题反馈：[Issues](https://github.com/pangju666/js-utils/issues)
