import forge from "node-forge";

import {
  decodeBase64,
  decodeHex,
  encodeBase64,
  encodeHexString,
} from "./encoding";

/** 公钥，接受 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象。 */
export type RsaPublicKey = string | Uint8Array | forge.pki.rsa.PublicKey;

/** 私钥，接受 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象。 */
export type RsaPrivateKey = string | Uint8Array | forge.pki.rsa.PrivateKey;

/** 支持的密钥长度。 */
const RSA_KEY_BITS = [1024, 2048, 4096] as const;

/** 密钥长度取值。 */
export type RsaKeyBits = (typeof RSA_KEY_BITS)[number];

/** RSA 密钥对。 */
export interface RsaKeyPair {
  publicKey: forge.pki.rsa.PublicKey;
  privateKey: forge.pki.rsa.PrivateKey;
}

/** 字符串转 UTF-8 字节用的编码器。 */
const utf8Encoder = new TextEncoder();

/** OAEP 的填充参数。 */
interface OaepSchemeOptions {
  md: forge.md.MessageDigest;
  mgf1: { md: forge.md.MessageDigest };
  label: string;
}

/**
 * 把字节序列转成 forge 接受的二进制字符串，每个字节对应一个码元。
 */
function bytesToBinaryString(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return text;
}

/**
 * 把 forge 返回的二进制字符串还原成字节序列。
 */
function binaryStringToBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i);
  }
  return bytes;
}

/**
 * 把明文统一成字节序列，字符串按 UTF-8 编码。
 */
function toBytes(plaintext: Uint8Array | string): Uint8Array {
  return typeof plaintext === "string"
    ? utf8Encoder.encode(plaintext)
    : plaintext;
}

/**
 * 把密钥入参还原成 DER 二进制字符串。
 *
 * 字节序列直接使用，文本按 Base64 解码，带 PEM 头尾时先剥离。
 */
function toDerBinary(key: Uint8Array | string): string {
  if (typeof key !== "string") {
    return bytesToBinaryString(key);
  }
  const body = key.includes("-----BEGIN")
    ? key.replace(/-----[^-]+-----/g, "")
    : key;
  return bytesToBinaryString(decodeBase64(body));
}

/**
 * 组装 OAEP 填充参数。
 *
 * digest 实例带内部状态，每次调用新建一组，跨调用复用会算出错误的掩码。
 */
function oaepSchemeOptions(): OaepSchemeOptions {
  return {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha1.create() },
    label: "",
  };
}

/**
 * 把密钥入参统一成公钥对象。
 *
 * 文本与字节序列交给 `parseRsaPublicKey` 解析，密钥对象原样返回。
 */
function resolvePublicKey(key: RsaPublicKey): forge.pki.rsa.PublicKey {
  return typeof key === "string" || key instanceof Uint8Array
    ? parseRsaPublicKey(key)
    : key;
}

/**
 * 把密钥入参统一成私钥对象。
 *
 * 文本与字节序列交给 `parseRsaPrivateKey` 解析，密钥对象原样返回。
 */
function resolvePrivateKey(key: RsaPrivateKey): forge.pki.rsa.PrivateKey {
  return typeof key === "string" || key instanceof Uint8Array
    ? parseRsaPrivateKey(key)
    : key;
}

/* -------------------- 密钥生成 -------------------- */

/**
 * 生成 RSA 密钥对。
 *
 * 公开指数固定为 65537。2048 位耗时约 50 ms，4096 位在 150 至 1300 ms 之间波动，
 * 中位数约 600 ms，波动来自素数搜索的随机性。生成过程同步执行，会占用调用线程。
 *
 * @param bits - 密钥位数，取 1024、2048、4096，省略时取 2048
 * @returns 公钥与私钥对象
 * @throws {RangeError} 位数不是 1024、2048、4096
 *
 * @example
 * ```ts
 * const { publicKey, privateKey } = generateRsaKeyPair();
 * const cipher = rsaEncryptOaepBase64(publicKey, "hello");
 * new TextDecoder().decode(rsaDecryptOaepBase64(privateKey, cipher));  // "hello"
 * ```
 */
export function generateRsaKeyPair(bits: RsaKeyBits = 2048): RsaKeyPair {
  if (!RSA_KEY_BITS.includes(bits)) {
    throw new RangeError(`密钥位数只支持 1024、2048、4096，收到 ${bits}`);
  }
  const keyPair = forge.pki.rsa.generateKeyPair({ bits, e: 0x10001 });
  return { publicKey: keyPair.publicKey, privateKey: keyPair.privateKey };
}

/* -------------------- 密钥解析 -------------------- */

/**
 * 解析 RSA 公钥。
 *
 * 接受 X.509 SubjectPublicKeyInfo（Java `PublicKey.getEncoded()` 的输出）与 PKCS#1
 * RSAPublicKey 两种 DER 编码。
 *
 * @param key - DER 字节序列或 Base64 文本，文本带 PEM 头尾时先剥离
 * @returns 公钥对象，可重复传给加解密函数
 * @throws {Error} Base64 无法解码
 * @throws {Error} DER 结构不是 RSA 公钥，或模数位数小于 512
 *
 * @example
 * ```ts
 * const publicKey = parseRsaPublicKey(publicKeyDer);
 * rsaEncryptOaep(publicKey, "hello");
 * ```
 */
export function parseRsaPublicKey(
  key: Uint8Array | string,
): forge.pki.rsa.PublicKey {
  let publicKey: forge.pki.rsa.PublicKey;
  try {
    publicKey = forge.pki.publicKeyFromAsn1(
      forge.asn1.fromDer(toDerBinary(key)),
    );
  } catch (error) {
    throw new Error("DER 结构不是 RSA 公钥", { cause: error });
  }
  if (!publicKey.n || publicKey.n.bitLength() < 512) {
    throw new Error("DER 结构不是 RSA 公钥");
  }
  return publicKey;
}

/**
 * 解析 RSA 私钥。
 *
 * 接受 PKCS#8 PrivateKeyInfo（Java `PrivateKey.getEncoded()` 的输出）与 PKCS#1
 * RSAPrivateKey 两种 DER 编码。
 *
 * @param key - DER 字节序列或 Base64 文本，文本带 PEM 头尾时先剥离
 * @returns 私钥对象，可重复传给加解密函数
 * @throws {Error} Base64 无法解码
 * @throws {Error} DER 结构不是 RSA 私钥
 *
 * @example
 * ```ts
 * const privateKey = parseRsaPrivateKey(privateKeyDer);
 * rsaDecryptOaep(privateKey, cipher);
 * ```
 */
export function parseRsaPrivateKey(
  key: Uint8Array | string,
): forge.pki.rsa.PrivateKey {
  let privateKey: forge.pki.rsa.PrivateKey;
  try {
    privateKey = forge.pki.privateKeyFromAsn1(
      forge.asn1.fromDer(toDerBinary(key)),
    );
  } catch (error) {
    throw new Error("DER 结构不是 RSA 私钥", { cause: error });
  }
  if (!privateKey.n || privateKey.n.bitLength() < 512) {
    throw new Error("DER 结构不是 RSA 私钥");
  }
  return privateKey;
}

/* -------------------- 密钥导出 -------------------- */

/**
 * 导出 RSA 公钥。
 *
 * 输出 X.509 SubjectPublicKeyInfo 的 DER 经 Base64 包装后的 PEM 文本，每行 64 个
 * 字符，行尾为 LF。文本可以原样交给 `parseRsaPublicKey` 读回。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @returns PEM 文本，以 `-----BEGIN PUBLIC KEY-----` 开头
 * @throws {Error} 公钥无法解析
 *
 * @example
 * ```ts
 * const { publicKey } = generateRsaKeyPair();
 * const pem = exportRsaPublicKey(publicKey);
 * parseRsaPublicKey(pem).n.bitLength();  // 2048
 * ```
 */
export function exportRsaPublicKey(publicKey: RsaPublicKey): string {
  const der = forge.asn1
    .toDer(forge.pki.publicKeyToAsn1(resolvePublicKey(publicKey)))
    .getBytes();
  return forge.pem
    .encode({ type: "PUBLIC KEY", body: der })
    .replace(/\r\n/g, "\n");
}

/**
 * 导出 RSA 私钥。
 *
 * 输出 PKCS#8 PrivateKeyInfo 的 DER 经 Base64 包装后的 PEM 文本，每行 64 个字符，
 * 行尾为 LF。编码与 Java `PrivateKey.getEncoded()` 相同，文本可以原样交给
 * `parseRsaPrivateKey` 读回。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @returns PEM 文本，以 `-----BEGIN PRIVATE KEY-----` 开头
 * @throws {Error} 私钥无法解析
 *
 * @example
 * ```ts
 * const { privateKey } = generateRsaKeyPair();
 * const pem = exportRsaPrivateKey(privateKey);
 * parseRsaPrivateKey(pem).n.bitLength();  // 2048
 * ```
 */
export function exportRsaPrivateKey(privateKey: RsaPrivateKey): string {
  const pkcs8 = forge.pki.wrapRsaPrivateKey(
    forge.pki.privateKeyToAsn1(resolvePrivateKey(privateKey)),
  );
  const der = forge.asn1.toDer(pkcs8).getBytes();
  return forge.pem
    .encode({ type: "PRIVATE KEY", body: der })
    .replace(/\r\n/g, "\n");
}

/* -------------------- PKCS#1 v1.5 -------------------- */

/**
 * 使用 PKCS#1 v1.5 填充加密，返回字节序列。
 *
 * 密文字节数等于密钥长度。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 密文字节序列
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 11
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptPkcs1(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptPkcs1(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptPkcs1(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): Uint8Array {
  const cipher = resolvePublicKey(publicKey).encrypt(
    bytesToBinaryString(toBytes(plaintext)),
    "RSAES-PKCS1-V1_5",
  );
  return binaryStringToBytes(cipher);
}

/**
 * 使用 PKCS#1 v1.5 填充解密，返回字节序列。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 密文字节序列
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * const plain = rsaDecryptPkcs1(privateKeyPem, cipher);
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function rsaDecryptPkcs1(
  privateKey: RsaPrivateKey,
  ciphertext: Uint8Array,
): Uint8Array {
  const plain = resolvePrivateKey(privateKey).decrypt(
    bytesToBinaryString(ciphertext),
    "RSAES-PKCS1-V1_5",
  );
  return binaryStringToBytes(plain);
}

/**
 * 使用 PKCS#1 v1.5 填充加密，密文以 Base64 文本返回。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns Base64 编码的密文
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 11
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptPkcs1Base64(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptPkcs1Base64(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptPkcs1Base64(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): string {
  return encodeBase64(rsaEncryptPkcs1(publicKey, plaintext));
}

/**
 * 使用 PKCS#1 v1.5 填充解密 Base64 文本密文，返回字节序列。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - Base64 编码的密文
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(rsaDecryptPkcs1Base64(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaDecryptPkcs1Base64(
  privateKey: RsaPrivateKey,
  ciphertext: string,
): Uint8Array {
  return rsaDecryptPkcs1(privateKey, decodeBase64(ciphertext));
}

/**
 * 使用 PKCS#1 v1.5 填充加密，密文以十六进制文本返回。
 *
 * 输出小写、无前缀，长度为密钥字节数的两倍。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 十六进制编码的密文
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 11
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptPkcs1Hex(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptPkcs1Hex(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptPkcs1Hex(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): string {
  return encodeHexString(rsaEncryptPkcs1(publicKey, plaintext));
}

/**
 * 使用 PKCS#1 v1.5 填充解密十六进制文本密文，返回字节序列。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 十六进制编码的密文
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 密文含非十六进制字符或长度为奇数
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(rsaDecryptPkcs1Hex(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaDecryptPkcs1Hex(
  privateKey: RsaPrivateKey,
  ciphertext: string,
): Uint8Array {
  return rsaDecryptPkcs1(privateKey, decodeHex(ciphertext));
}

/* -------------------- OAEP -------------------- */

/**
 * 使用 OAEP 填充加密，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1，对应 Java 的
 * `RSA/ECB/OAEPWithSHA-256AndMGF1Padding`。密文字节数等于密钥长度。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 密文字节序列
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 66
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptOaep(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptOaep(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptOaep(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): Uint8Array {
  const cipher = resolvePublicKey(publicKey).encrypt(
    bytesToBinaryString(toBytes(plaintext)),
    "RSA-OAEP",
    oaepSchemeOptions(),
  );
  return binaryStringToBytes(cipher);
}

/**
 * 使用 OAEP 填充解密，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1，对应 Java 的
 * `RSA/ECB/OAEPWithSHA-256AndMGF1Padding`。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 密文字节序列
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * const plain = rsaDecryptOaep(privateKeyPem, cipher);
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function rsaDecryptOaep(
  privateKey: RsaPrivateKey,
  ciphertext: Uint8Array,
): Uint8Array {
  const plain = resolvePrivateKey(privateKey).decrypt(
    bytesToBinaryString(ciphertext),
    "RSA-OAEP",
    oaepSchemeOptions(),
  );
  return binaryStringToBytes(plain);
}

/**
 * 使用 OAEP 填充加密，密文以 Base64 文本返回。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns Base64 编码的密文
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 66
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptOaepBase64(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptOaepBase64(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptOaepBase64(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): string {
  return encodeBase64(rsaEncryptOaep(publicKey, plaintext));
}

/**
 * 使用 OAEP 填充解密 Base64 文本密文，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - Base64 编码的密文
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(rsaDecryptOaepBase64(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaDecryptOaepBase64(
  privateKey: RsaPrivateKey,
  ciphertext: string,
): Uint8Array {
  return rsaDecryptOaep(privateKey, decodeBase64(ciphertext));
}

/**
 * 使用 OAEP 填充加密，密文以十六进制文本返回。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。输出小写、无前缀，长度为密钥字节数的两倍。
 *
 * @param publicKey - 公钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @returns 十六进制编码的密文
 * @throws {Error} 公钥无法解析
 * @throws {Error} 明文超过密钥字节数减 66
 *
 * @example
 * ```ts
 * const cipher = rsaEncryptOaepHex(publicKeyPem, "hello");
 * new TextDecoder().decode(rsaDecryptOaepHex(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaEncryptOaepHex(
  publicKey: RsaPublicKey,
  plaintext: Uint8Array | string,
): string {
  return encodeHexString(rsaEncryptOaep(publicKey, plaintext));
}

/**
 * 使用 OAEP 填充解密十六进制文本密文，返回字节序列。
 *
 * 主摘要为 SHA-256，MGF1 摘要为 SHA-1。
 *
 * @param privateKey - 私钥 PEM 文本、Base64 文本、DER 字节序列或已解析的密钥对象
 * @param ciphertext - 十六进制编码的密文
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {Error} 私钥无法解析
 * @throws {Error} 密文含非十六进制字符或长度为奇数
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(rsaDecryptOaepHex(privateKeyPem, cipher));  // "hello"
 * ```
 */
export function rsaDecryptOaepHex(
  privateKey: RsaPrivateKey,
  ciphertext: string,
): Uint8Array {
  return rsaDecryptOaep(privateKey, decodeHex(ciphertext));
}

/** PBKDF2 派生的密钥字节长度，AES-256 取 32。 */
const PBE_KEY_LENGTH = 32;

/** IV 字节长度，AES 分组长度固定为 16。 */
const PBE_IV_LENGTH = 16;

/** salt 的默认字节长度，与 jasypt `RandomSaltGenerator` 的默认值一致。 */
const PBE_DEFAULT_SALT_LENGTH = 16;

/**
 * PBE 的口令派生参数。
 */
export interface PbeOptions {
  /** PBKDF2 迭代次数，须与 Java 端 `setKeyObtentionIterations` 的取值一致，jasypt 默认 1000。 */
  iterations: number;
  /** salt 字节长度，默认 16，须与 Java 端 `setSaltSizeBytes` 的取值一致。 */
  saltLength?: number;
}

/**
 * 解析并校验口令派生参数。
 */
function resolvePbeOptions(options: PbeOptions): { iterations: number; saltLength: number } {
  const { iterations } = options;
  if (!Number.isInteger(iterations) || iterations <= 0) {
    throw new RangeError(`迭代次数必须是正整数，收到 ${iterations}`);
  }
  const saltLength = options.saltLength ?? PBE_DEFAULT_SALT_LENGTH;
  if (!Number.isInteger(saltLength) || saltLength <= 0) {
    throw new RangeError(`salt 长度必须是正整数，收到 ${saltLength}`);
  }
  return { iterations, saltLength };
}

/**
 * 生成指定长度的随机字节序列。
 */
function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * 用 PBKDF2-HMAC-SHA512 从口令派生 AES 密钥，返回二进制字符串。
 *
 * forge 的口令与 salt 入参都是二进制字符串，口令须先按 UTF-8 编码再逐字节转换。
 */
function derivePbeKey(password: string, salt: Uint8Array, iterations: number): string {
  return forge.pkcs5.pbkdf2(
    bytesToBinaryString(utf8Encoder.encode(password)),
    bytesToBinaryString(salt),
    iterations,
    PBE_KEY_LENGTH,
    forge.md.sha512.create(),
  );
}

/**
 * 用 PBE 加密，返回字节序列。
 *
 * 输出为 `salt || iv || ciphertext`，salt 与 iv 各 16 字节，密文按 PKCS#7 填充到
 * 16 字节的整数倍。整体结构对应 jasypt 的 `StandardPBEStringEncryptor`，Base64
 * 编码后可交给 Java 端 `decrypt` 直接读取。
 *
 * 派生为同步纯 JS 计算，耗时随迭代次数线性增长，10000 次约 150 ms，1000 次约 16 ms。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @param options - 迭代次数与 salt 长度
 * @returns 密文字节序列，长度等于 salt 长度加 16 加填充后的密文长度
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 *
 * @example
 * ```ts
 * const cipher = pbeEncrypt("abc123", "hello", { iterations: 10000 });
 * new TextDecoder().decode(pbeDecrypt("abc123", cipher, { iterations: 10000 }));  // "hello"
 * ```
 */
export function pbeEncrypt(
  password: string,
  plaintext: Uint8Array | string,
  options: PbeOptions,
): Uint8Array {
  const { iterations, saltLength } = resolvePbeOptions(options);
  const salt = randomBytes(saltLength);
  const iv = randomBytes(PBE_IV_LENGTH);
  const cipher = forge.cipher.createCipher("AES-CBC", derivePbeKey(password, salt, iterations));
  cipher.start({ iv: bytesToBinaryString(iv) });
  cipher.update(forge.util.createBuffer(bytesToBinaryString(toBytes(plaintext))));
  cipher.finish();
  const body = binaryStringToBytes(cipher.output.getBytes());
  const result = new Uint8Array(saltLength + PBE_IV_LENGTH + body.length);
  result.set(salt, 0);
  result.set(iv, saltLength);
  result.set(body, saltLength + PBE_IV_LENGTH);
  return result;
}

/**
 * 用 PBE 解密，返回字节序列。
 *
 * 入参按 `salt || iv || ciphertext` 拆解，salt 长度取自 `options.saltLength`，
 * iv 固定 16 字节。口令、迭代次数、salt 长度任一项与加密端不一致都表现为填充
 * 校验失败。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param ciphertext - 密文字节序列，布局与 `pbeEncrypt` 的输出相同
 * @param options - 迭代次数与 salt 长度，取值须与加密端一致
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 * @throws {RangeError} 密文长度不足以容纳 salt、iv 与至少一个分组
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * const plain = pbeDecrypt("abc123", cipher, { iterations: 10000 });
 * new TextDecoder().decode(plain);  // "hello"
 * ```
 */
export function pbeDecrypt(
  password: string,
  ciphertext: Uint8Array,
  options: PbeOptions,
): Uint8Array {
  const { iterations, saltLength } = resolvePbeOptions(options);
  const offset = saltLength + PBE_IV_LENGTH;
  if (ciphertext.length <= offset) {
    throw new RangeError(`密文长度至少为 ${offset + 1} 字节，收到 ${ciphertext.length}`);
  }
  const decipher = forge.cipher.createDecipher(
    "AES-CBC",
    derivePbeKey(password, ciphertext.subarray(0, saltLength), iterations),
  );
  decipher.start({ iv: bytesToBinaryString(ciphertext.subarray(saltLength, offset)) });
  decipher.update(forge.util.createBuffer(bytesToBinaryString(ciphertext.subarray(offset))));
  if (!decipher.finish()) {
    throw new Error("PBE 解密失败：口令、迭代次数或 salt 长度与加密端不一致");
  }
  return binaryStringToBytes(decipher.output.getBytes());
}

/**
 * 用 PBE 加密，密文以 Base64 文本返回。
 *
 * 输出与 jasypt `StandardPBEStringEncryptor` 的默认输出格式相同，可以原样交给
 * Java 端 `decrypt`。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @param options - 迭代次数与 salt 长度
 * @returns Base64 编码的密文
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 *
 * @example
 * ```ts
 * const cipher = pbeEncryptBase64("abc123", "hello", { iterations: 10000 });
 * new TextDecoder().decode(pbeDecryptBase64("abc123", cipher, { iterations: 10000 }));  // "hello"
 * ```
 */
export function pbeEncryptBase64(
  password: string,
  plaintext: Uint8Array | string,
  options: PbeOptions,
): string {
  return encodeBase64(pbeEncrypt(password, plaintext, options));
}

/**
 * 用 PBE 解密 Base64 文本密文，返回字节序列。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param ciphertext - Base64 编码的密文
 * @param options - 迭代次数与 salt 长度，取值须与加密端一致
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 * @throws {Error} Base64 无法解码
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(pbeDecryptBase64("abc123", cipher, { iterations: 10000 }));  // "hello"
 * ```
 */
export function pbeDecryptBase64(
  password: string,
  ciphertext: string,
  options: PbeOptions,
): Uint8Array {
  return pbeDecrypt(password, decodeBase64(ciphertext), options);
}

/**
 * 用 PBE 加密，密文以十六进制文本返回。
 *
 * 输出小写、无前缀。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param plaintext - 待加密的数据，字符串按 UTF-8 编码
 * @param options - 迭代次数与 salt 长度
 * @returns 十六进制编码的密文
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 *
 * @example
 * ```ts
 * const cipher = pbeEncryptHex("abc123", "hello", { iterations: 10000 });
 * new TextDecoder().decode(pbeDecryptHex("abc123", cipher, { iterations: 10000 }));  // "hello"
 * ```
 */
export function pbeEncryptHex(
  password: string,
  plaintext: Uint8Array | string,
  options: PbeOptions,
): string {
  return encodeHexString(pbeEncrypt(password, plaintext, options));
}

/**
 * 用 PBE 解密十六进制文本密文，返回字节序列。
 *
 * @param password - 口令，按 UTF-8 编码后参与派生
 * @param ciphertext - 十六进制编码的密文
 * @param options - 迭代次数与 salt 长度，取值须与加密端一致
 * @returns 明文字节序列，文本需要调用方解码
 * @throws {RangeError} 迭代次数或 salt 长度不是正整数
 * @throws {Error} 密文含非十六进制字符或长度为奇数
 * @throws {Error} 填充校验失败
 *
 * @example
 * ```ts
 * new TextDecoder().decode(pbeDecryptHex("abc123", cipher, { iterations: 10000 }));  // "hello"
 * ```
 */
export function pbeDecryptHex(
  password: string,
  ciphertext: string,
  options: PbeOptions,
): Uint8Array {
  return pbeDecrypt(password, decodeHex(ciphertext), options);
}

