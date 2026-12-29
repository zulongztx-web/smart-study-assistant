/**
 * 零外部依赖纯前端 PDF 文本提取引擎（适用于严格 CSP / 无 Worker 环境）
 * 支持特性：
 * - FlateDecode 流解压（基于浏览器/Node 原生 DecompressionStream，支持 zlib 与 raw deflate）
 * - PDF 1.5+ 压缩对象流（/Type /ObjStm）解包
 * - 多层 /Pages 树顺序遍历与 /Contents 单引用/数组合并
 * - 中日韩 CJK 字体 /ToUnicode CMap 解析（beginbfchar / beginbfrange 范围与数组映射）
 * - UTF-16BE、PDFDocEncoding、八进制转义、TJ/Tj/'/" 操作符与 Td/Tm 换行还原
 */

function bytesToLatin1(bytes) {
  const CHUNK = 0x8000;
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return out;
}

function latin1ToBytes(str) {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    arr[i] = str.charCodeAt(i) & 0xff;
  }
  return arr;
}

async function inflateBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前环境不支持 DecompressionStream，无法解压 FlateDecode PDF 流');
  }

  const tryFormat = async (format, data) => {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    writer.write(data);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  };

  // 先尝试标准 zlib (deflate)，失败则剥离 2 字节 zlib 头尝试 deflate-raw
  try {
    return await tryFormat('deflate', bytes);
  } catch {
    if (bytes.length > 2) {
      try {
        return await tryFormat('deflate-raw', bytes.subarray(2));
      } catch {
        return await tryFormat('deflate-raw', bytes);
      }
    }
    throw new Error('FlateDecode 解压失败');
  }
}

function decodeAsciiHex(str) {
  const hex = str.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(hex.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function decodeAscii85(str) {
  const cleaned = str.replace(/\s+/g, '').replace(/^<~/, '').replace(/~>.*$/, '');
  const out = [];
  let i = 0;
  while (i < cleaned.length) {
    if (cleaned[i] === 'z') {
      out.push(0, 0, 0, 0);
      i += 1;
      continue;
    }
    const group = cleaned.slice(i, i + 5);
    const pad = 5 - group.length;
    const padded = group + 'u'.repeat(pad);
    let val = 0;
    for (let j = 0; j < 5; j++) {
      val = val * 85 + (padded.charCodeAt(j) - 33);
    }
    const bytes = [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
    for (let j = 0; j < 4 - pad; j++) out.push(bytes[j]);
    i += group.length;
  }
  return new Uint8Array(out);
}

/**
 * 解析 PDF 中所有间接对象（含压缩对象流 /ObjStm）
 */
async function parsePdfObjects(rawBytes) {
  const rawStr = bytesToLatin1(rawBytes);
  const objects = new Map(); // objNum -> { dict: string, streamBytes: Uint8Array | null, body: string }

  const objRe = /(?:^|[\r\n\s])(\d+)\s+(\d+)\s+obj\b/g;
  let match;
  while ((match = objRe.exec(rawStr)) !== null) {
    const objNum = Number(match[1]);
    const bodyStart = match.index + match[0].length;
    const endIdx = rawStr.indexOf('endobj', bodyStart);
    if (endIdx === -1) continue;

    const body = rawStr.slice(bodyStart, endIdx);
    const streamKwIdx = findStreamKeyword(body);
    let dict = body;
    let streamBytes = null;

    if (streamKwIdx !== -1) {
      dict = body.slice(0, streamKwIdx);
      let dataStart = streamKwIdx + 6; // 'stream'.length
      if (body[dataStart] === '\r' && body[dataStart + 1] === '\n') dataStart += 2;
      else if (body[dataStart] === '\n' || body[dataStart] === '\r') dataStart += 1;

      const endStreamIdx = body.lastIndexOf('endstream');
      if (endStreamIdx > dataStart) {
        let dataEnd = endStreamIdx;
        if (body[dataEnd - 1] === '\n') dataEnd -= 1;
        if (body[dataEnd - 1] === '\r') dataEnd -= 1;
        const absStart = bodyStart + dataStart;
        const absEnd = bodyStart + dataEnd;
        streamBytes = rawBytes.subarray(absStart, absEnd);
      }
    }

    objects.set(objNum, { objNum, dict: dict.trim(), body: body.trim(), streamBytes });
  }

  // 解包 PDF 1.5+ /Type /ObjStm 压缩对象流
  const objStms = [];
  for (const obj of objects.values()) {
    if (/\/Type\s*\/ObjStm\b/.test(obj.dict) && obj.streamBytes) {
      objStms.push(obj);
    }
  }

  for (const stm of objStms) {
    try {
      const decoded = await decodeStream(stm);
      const text = bytesToLatin1(decoded);
      const nMatch = stm.dict.match(/\/N\s+(\d+)/);
      const firstMatch = stm.dict.match(/\/First\s+(\d+)/);
      if (!nMatch || !firstMatch) continue;

      const n = Number(nMatch[1]);
      const first = Number(firstMatch[1]);
      const headerTokens = text.slice(0, first).trim().split(/\s+/).map(Number);

      for (let i = 0; i < n; i++) {
        const innerNum = headerTokens[i * 2];
        const relOff = headerTokens[i * 2 + 1];
        const nextRelOff = i + 1 < n ? headerTokens[(i + 1) * 2 + 1] : text.length - first;
        if (Number.isNaN(innerNum) || Number.isNaN(relOff)) continue;
        const innerBody = text.slice(first + relOff, first + nextRelOff).trim();
        if (!objects.has(innerNum)) {
          objects.set(innerNum, { objNum: innerNum, dict: innerBody, body: innerBody, streamBytes: null });
        }
      }
    } catch {
      // 单个对象流解压失败不影响其他对象
    }
  }

  return objects;
}

function findStreamKeyword(body) {
  // 找到字典闭合 >> 之后的 stream 关键字，防止正文字典字符串误匹配
  const dictEnd = body.indexOf('>>');
  const searchFrom = dictEnd !== -1 ? dictEnd + 2 : 0;
  const sub = body.slice(searchFrom);
  const m = sub.match(/(?:^|[\s\r\n])stream(?=\r\n|\n|\r)/);
  if (!m) return -1;
  return searchFrom + m.index + (m[0].length - 6);
}

async function decodeStream(obj) {
  if (!obj?.streamBytes) return new Uint8Array(0);
  let data = obj.streamBytes;
  const filters = [];
  const filterArr = obj.dict.match(/\/Filter\s*\[([^\]]+)\]/);
  if (filterArr) {
    const names = filterArr[1].match(/\/[A-Za-z0-9]+/g) || [];
    filters.push(...names);
  } else {
    const single = obj.dict.match(/\/Filter\s*(\/[A-Za-z0-9]+)/);
    if (single) filters.push(single[1]);
  }

  for (const f of filters) {
    if (f === '/FlateDecode' || f === '/Fl') {
      data = await inflateBytes(data);
    } else if (f === '/ASCIIHexDecode' || f === '/AHx') {
      data = decodeAsciiHex(bytesToLatin1(data));
    } else if (f === '/ASCII85Decode' || f === '/A85') {
      data = decodeAscii85(bytesToLatin1(data));
    }
  }
  return data;
}

/**
 * 解析 PDF 字体 ToUnicode CMap（支撑中文/UTF-16BE 字符精准还原）
 */
function parseToUnicodeCMap(cmapText) {
  const map = new Map();
  let codeLen = 2;

  const hexToUnicode = (hexStr) => {
    const clean = hexStr.replace(/\s+/g, '');
    if (clean.length === 0) return '';
    // UTF-16BE 按每 4 位 hex 解码
    if (clean.length >= 4 && clean.length % 4 === 0) {
      let out = '';
      for (let i = 0; i < clean.length; i += 4) {
        out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
      }
      return out;
    }
    return String.fromCodePoint(parseInt(clean, 16));
  };

  // 检测 codespacerange 字节宽度（1 字节或 2 字节）
  const csMatch = cmapText.match(/begincodespacerange([\s\S]*?)endcodespacerange/);
  if (csMatch) {
    const firstHex = csMatch[1].match(/<([0-9a-fA-F]+)>/);
    if (firstHex) codeLen = Math.max(1, Math.ceil(firstHex[1].length / 2));
  }

  // 解析 beginbfchar ... endbfchar
  const bfCharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bfCharRe.exec(cmapText)) !== null) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let pm;
    while ((pm = pairRe.exec(m[1])) !== null) {
      const src = pm[1].toUpperCase();
      codeLen = Math.max(codeLen, Math.ceil(src.length / 2));
      map.set(src, hexToUnicode(pm[2]));
    }
  }

  // 解析 beginbfrange ... endbfrange
  const bfRangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfRangeRe.exec(cmapText)) !== null) {
    const block = m[1];
    // 形式 1: <start> <end> [<u1> <u2> ...]
    const arrRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]/g;
    let am;
    while ((am = arrRe.exec(block)) !== null) {
      const start = parseInt(am[1], 16);
      const end = parseInt(am[2], 16);
      const hexWidth = am[1].length;
      const targets = Array.from(am[3].matchAll(/<([0-9a-fA-F]+)>/g)).map((x) => x[1]);
      for (let code = start, idx = 0; code <= end && idx < targets.length; code++, idx++) {
        const key = code.toString(16).toUpperCase().padStart(hexWidth, '0');
        map.set(key, hexToUnicode(targets[idx]));
      }
    }

    // 形式 2: <start> <end> <destStart>
    const simpleBlock = block.replace(arrRe, '');
    const rngRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let rm;
    while ((rm = rngRe.exec(simpleBlock)) !== null) {
      const start = parseInt(rm[1], 16);
      const end = parseInt(rm[2], 16);
      const hexWidth = rm[1].length;
      const destStart = parseInt(rm[3], 16);
      const destWidth = rm[3].length;
      const limit = Math.min(end, start + 4096);
      for (let code = start; code <= limit; code++) {
        const key = code.toString(16).toUpperCase().padStart(hexWidth, '0');
        const destHex = (destStart + (code - start)).toString(16).padStart(destWidth, '0');
        map.set(key, hexToUnicode(destHex));
      }
    }
  }

  return { map, codeLen };
}

/**
 * 为所有带 /ToUnicode 的字体构建 CMap 索引，并支持按页 /Resources /Font 映射字体名（如 /F1 -> CMap）
 */
async function buildFontCMaps(objects) {
  const fontObjToCMap = new Map(); // fontObjNum -> { map, codeLen }

  for (const [objNum, obj] of objects.entries()) {
    const tuMatch = obj.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (tuMatch) {
      const cmapObj = objects.get(Number(tuMatch[1]));
      if (cmapObj) {
        try {
          const bytes = cmapObj.streamBytes ? await decodeStream(cmapObj) : latin1ToBytes(cmapObj.body);
          const cmap = parseToUnicodeCMap(bytesToLatin1(bytes));
          if (cmap.map.size > 0) {
            fontObjToCMap.set(objNum, cmap);
          }
        } catch {
          // ignore malformed cmap
        }
      }
    }
  }
  return fontObjToCMap;
}

function extractBalancedDict(str, startIdx) {
  let depth = 0;
  let i = startIdx;
  while (i < str.length - 1) {
    if (str[i] === '<' && str[i + 1] === '<') {
      depth += 1;
      i += 2;
      continue;
    }
    if (str[i] === '>' && str[i + 1] === '>') {
      depth -= 1;
      i += 2;
      if (depth === 0) return str.slice(startIdx + 2, i - 2);
      continue;
    }
    i += 1;
  }
  return '';
}

function getDictEntryBody(dictStr, keyName, objects) {
  const refRe = new RegExp(`/${keyName}\\s+(\\d+)\\s+\\d+\\s+R`);
  const refM = dictStr.match(refRe);
  if (refM) {
    const target = objects.get(Number(refM[1]));
    return target ? target.dict : '';
  }
  const inlineRe = new RegExp(`/${keyName}\\s*<<`);
  const inM = dictStr.match(inlineRe);
  if (inM) {
    const openPos = inM.index + inM[0].length - 2;
    return extractBalancedDict(dictStr, openPos);
  }
  return '';
}

function resolvePageResources(pageObj, objects) {
  const resDicts = [];
  let cur = pageObj;
  const seen = new Set();
  while (cur && !seen.has(cur.objNum)) {
    seen.add(cur.objNum);
    const r = getDictEntryBody(cur.dict, 'Resources', objects);
    if (r) resDicts.push(r);
    const pRef = cur.dict.match(/\/Parent\s+(\d+)\s+\d+\s+R/);
    cur = pRef ? objects.get(Number(pRef[1])) : null;
  }
  return resDicts;
}

function resolvePageFontMap(pageObj, objects, fontObjToCMap) {
  const map = new Map(); // '/F1' -> cmap
  const resDicts = resolvePageResources(pageObj, objects);

  for (const resDict of resDicts) {
    const fontSection = getDictEntryBody(resDict, 'Font', objects);
    if (!fontSection) continue;
    const entryRe = /(\/[A-Za-z0-9_.-]+)\s+(\d+)\s+\d+\s+R/g;
    let m;
    while ((m = entryRe.exec(fontSection)) !== null) {
      if (!map.has(m[1])) {
        const cmap = fontObjToCMap.get(Number(m[2]));
        if (cmap) map.set(m[1], cmap);
      }
    }
  }
  return map;
}

function resolvePageFormXObjects(pageObj, objects) {
  const formRefs = [];
  const resDicts = resolvePageResources(pageObj, objects);
  const seen = new Set();
  for (const resDict of resDicts) {
    const xobjSection = getDictEntryBody(resDict, 'XObject', objects);
    if (!xobjSection) continue;
    const entryRe = /\/[A-Za-z0-9_.-]+\s+(\d+)\s+\d+\s+R/g;
    let m;
    while ((m = entryRe.exec(xobjSection)) !== null) {
      const refNum = Number(m[1]);
      if (seen.has(refNum)) continue;
      seen.add(refNum);
      const target = objects.get(refNum);
      if (target?.streamBytes && /\/Subtype\s*\/Form\b/.test(target.dict)) {
        formRefs.push(target);
      }
    }
  }
  return formRefs;
}

/**
 * 将 PDF 文本字节序列按当前字体 CMap 或 UTF-16BE / Latin1 解码为可读字符串
 */
function decodePdfBytes(bytes, cmap) {
  if (!bytes || bytes.length === 0) return '';

  // 1. 优先使用 ToUnicode CMap
  if (cmap && cmap.map.size > 0) {
    let out = '';
    let i = 0;
    while (i < bytes.length) {
      let matched = false;
      // 优先尝试 2 字节（CJK CID），再尝试 1 字节
      for (const len of cmap.codeLen === 1 ? [1, 2] : [2, 1]) {
        if (i + len <= bytes.length) {
          let hex = '';
          for (let k = 0; k < len; k++) {
            hex += bytes[i + k].toString(16).toUpperCase().padStart(2, '0');
          }
          if (cmap.map.has(hex)) {
            out += cmap.map.get(hex);
            i += len;
            matched = true;
            break;
          }
        }
      }
      if (!matched) {
        const b = bytes[i];
        if (b >= 32 && b < 127) out += String.fromCharCode(b);
        i += 1;
      }
    }
    return out;
  }

  // 2. 检测 UTF-16BE BOM (FE FF)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }

  // 3. 检测 UTF-8 合法文本或 ASCII
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return utf8;
  } catch {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 160) {
        out += String.fromCharCode(b);
      }
    }
    return out;
  }
}

/**
 * 解析 PDF 内容流中的文本操作符（BT/ET、Tf、Td/TD/T*、Tm、Tj、TJ、'、"）
 */
function extractTextFromContentStream(streamStr, pageFontMap, fallbackCMap) {
  const out = [];
  let currentFont = null;
  let lastY = null;

  // 词法扫描器：切分字符串 (...)、十六进制串 <...>、数组 [...]、名称 /...、数字与操作符
  let i = 0;
  const n = streamStr.length;
  const operandStack = [];

  const readLiteralString = () => {
    i += 1; // skip '('
    let depth = 1;
    const bytes = [];
    while (i < n && depth > 0) {
      const ch = streamStr[i];
      if (ch === '\\') {
        i += 1;
        if (i >= n) break;
        const esc = streamStr[i];
        if (esc === 'n') { bytes.push(10); i += 1; }
        else if (esc === 'r') { bytes.push(13); i += 1; }
        else if (esc === 't') { bytes.push(9); i += 1; }
        else if (esc === 'b') { bytes.push(8); i += 1; }
        else if (esc === 'f') { bytes.push(12); i += 1; }
        else if (esc === '\r') { i += streamStr[i + 1] === '\n' ? 2 : 1; }
        else if (esc === '\n') { i += 1; }
        else if (esc >= '0' && esc <= '7') {
          let oct = esc;
          i += 1;
          for (let k = 0; k < 2 && i < n && streamStr[i] >= '0' && streamStr[i] <= '7'; k++) {
            oct += streamStr[i++];
          }
          bytes.push(parseInt(oct, 8) & 0xff);
        } else {
          bytes.push(esc.charCodeAt(0) & 0xff);
          i += 1;
        }
      } else if (ch === '(') {
        depth += 1;
        bytes.push(40);
        i += 1;
      } else if (ch === ')') {
        depth -= 1;
        if (depth > 0) bytes.push(41);
        i += 1;
      } else {
        bytes.push(ch.charCodeAt(0) & 0xff);
        i += 1;
      }
    }
    return { kind: 'str', bytes: new Uint8Array(bytes) };
  };

  const readHexString = () => {
    i += 1; // skip '<'
    let hex = '';
    while (i < n && streamStr[i] !== '>') {
      if (/[0-9a-fA-F]/.test(streamStr[i])) hex += streamStr[i];
      i += 1;
    }
    if (i < n && streamStr[i] === '>') i += 1;
    if (hex.length % 2 === 1) hex += '0';
    const bytes = new Uint8Array(hex.length / 2);
    for (let k = 0; k < bytes.length; k++) {
      bytes[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16);
    }
    return { kind: 'hex', bytes };
  };

  const readArray = () => {
    i += 1; // skip '['
    const items = [];
    while (i < n) {
      while (i < n && /\s/.test(streamStr[i])) i += 1;
      if (i >= n || streamStr[i] === ']') { i += 1; break; }
      if (streamStr[i] === '(') items.push(readLiteralString());
      else if (streamStr[i] === '<' && streamStr[i + 1] !== '<') items.push(readHexString());
      else {
        let tok = '';
        while (i < n && !/[\s[\]()<>]/.test(streamStr[i])) tok += streamStr[i++];
        const num = Number(tok);
        if (!Number.isNaN(num)) items.push({ kind: 'num', value: num });
      }
    }
    return { kind: 'arr', items };
  };

  const getActiveCMap = () => {
    if (currentFont && pageFontMap.has(currentFont)) return pageFontMap.get(currentFont);
    if (pageFontMap.size === 1) return Array.from(pageFontMap.values())[0];
    return fallbackCMap || null;
  };

  while (i < n) {
    const ch = streamStr[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (ch === '%') {
      while (i < n && streamStr[i] !== '\n' && streamStr[i] !== '\r') i += 1;
      continue;
    }
    if (ch === '(') { operandStack.push(readLiteralString()); continue; }
    if (ch === '<') {
      if (streamStr[i + 1] === '<') { i += 2; continue; }
      operandStack.push(readHexString());
      continue;
    }
    if (ch === '>' && streamStr[i + 1] === '>') { i += 2; continue; }
    if (ch === '[') { operandStack.push(readArray()); continue; }

    let tok = '';
    while (i < n && !/[\s[\]()<>%]/.test(streamStr[i])) tok += streamStr[i++];
    if (!tok) { i += 1; continue; }

    if (tok.startsWith('/')) {
      operandStack.push({ kind: 'name', value: tok });
    } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(tok)) {
      operandStack.push({ kind: 'num', value: Number(tok) });
    } else {
      // 操作符执行
      if (tok === 'Tf') {
        const fontName = operandStack.findLast?.((x) => x.kind === 'name') ||
          [...operandStack].reverse().find((x) => x.kind === 'name');
        if (fontName) currentFont = fontName.value;
      } else if (tok === 'T*') {
        out.push('\n');
      } else if (tok === 'Td' || tok === 'TD') {
        const nums = operandStack.filter((x) => x.kind === 'num');
        const ty = nums.length >= 2 ? nums[nums.length - 1].value : 0;
        if (Math.abs(ty) > 2) out.push('\n');
        else if (out.length > 0 && !out[out.length - 1].endsWith('\n') && !out[out.length - 1].endsWith(' ')) {
          out.push(' ');
        }
      } else if (tok === 'Tm') {
        const nums = operandStack.filter((x) => x.kind === 'num');
        if (nums.length >= 6) {
          const y = nums[nums.length - 1].value;
          if (lastY !== null && Math.abs(y - lastY) > 4) out.push('\n');
          lastY = y;
        }
      } else if (tok === 'Tj' || tok === "'" || tok === '"') {
        if (tok === "'" || tok === '"') out.push('\n');
        const strOp = [...operandStack].reverse().find((x) => x.kind === 'str' || x.kind === 'hex');
        if (strOp) {
          const decoded = decodePdfBytes(strOp.bytes, getActiveCMap());
          if (decoded) out.push(decoded);
        }
      } else if (tok === 'TJ') {
        const arrOp = [...operandStack].reverse().find((x) => x.kind === 'arr');
        if (arrOp) {
          const cmap = getActiveCMap();
          for (const item of arrOp.items) {
            if (item.kind === 'str' || item.kind === 'hex') {
              const decoded = decodePdfBytes(item.bytes, cmap);
              if (decoded) out.push(decoded);
            } else if (item.kind === 'num' && item.value < -180) {
              out.push(' ');
            }
          }
        }
      } else if (tok === 'ET') {
        if (out.length > 0 && !out[out.length - 1].endsWith('\n')) out.push('\n');
        lastY = null;
      }
      operandStack.length = 0;
    }
  }

  return out
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * 按文档 /Pages 树递归获取有序的 Page 对象列表
 */
function collectOrderedPages(objects) {
  const ordered = [];
  const visited = new Set();

  const walk = (objNum) => {
    if (visited.has(objNum)) return;
    visited.add(objNum);
    const obj = objects.get(objNum);
    if (!obj) return;

    if (/\/Type\s*\/Pages\b/.test(obj.dict)) {
      const kidsMatch = obj.dict.match(/\/Kids\s*\[([\s\S]*?)\]/);
      if (kidsMatch) {
        const refs = Array.from(kidsMatch[1].matchAll(/(\d+)\s+\d+\s+R/g)).map((m) => Number(m[1]));
        for (const r of refs) walk(r);
      }
    } else if (/\/Type\s*\/Page\b/.test(obj.dict)) {
      ordered.push(obj);
    }
  };

  // 先找到根 Catalog 的 /Pages
  for (const obj of objects.values()) {
    if (/\/Type\s*\/Catalog\b/.test(obj.dict)) {
      const pRef = obj.dict.match(/\/Pages\s+(\d+)\s+\d+\s+R/);
      if (pRef) walk(Number(pRef[1]));
    }
  }

  // 兜底：若未通过 Catalog 找到，按对象号收集全部 /Type /Page
  if (ordered.length === 0) {
    for (const obj of objects.values()) {
      if (/\/Type\s*\/Page\b(?!s)/.test(obj.dict)) {
        ordered.push(obj);
      }
    }
  }

  return ordered;
}

/**
 * 提取 PDF 二进制数组中的全部文本（按页标记）
 * @param {ArrayBuffer | Uint8Array} inputBuffer
 * @param {(info: { page: number, totalPages: number }) => void} [onProgress]
 */
export async function extractPdfTextInline(inputBuffer, onProgress) {
  const rawBytes = inputBuffer instanceof Uint8Array ? inputBuffer : new Uint8Array(inputBuffer);
  const header = bytesToLatin1(rawBytes.subarray(0, 16));
  if (!header.includes('%PDF-')) {
    throw new Error('文件头不是有效的 PDF 格式');
  }

  const objects = await parsePdfObjects(rawBytes);
  const fontObjToCMap = await buildFontCMaps(objects);
  const globalFallbackCMap = fontObjToCMap.size === 1 ? Array.from(fontObjToCMap.values())[0] : null;
  const pages = collectOrderedPages(objects);

  const pageTexts = [];
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    onProgress?.({ page: pIdx + 1, totalPages: pages.length });
    const pageObj = pages[pIdx];
    const pageFontMap = resolvePageFontMap(pageObj, objects, fontObjToCMap);

    const contentRefs = [];
    const arrMatch = pageObj.dict.match(/\/Contents\s*\[([\s\S]*?)\]/);
    if (arrMatch) {
      for (const m of arrMatch[1].matchAll(/(\d+)\s+\d+\s+R/g)) {
        contentRefs.push(Number(m[1]));
      }
    } else {
      const singleMatch = pageObj.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
      if (singleMatch) contentRefs.push(Number(singleMatch[1]));
    }

    const parts = [];
    for (const ref of contentRefs) {
      const cObj = objects.get(ref);
      if (!cObj?.streamBytes) continue;
      try {
        const decodedBytes = await decodeStream(cObj);
        const text = extractTextFromContentStream(
          bytesToLatin1(decodedBytes),
          pageFontMap,
          globalFallbackCMap
        );
        if (text) parts.push(text);
      } catch {
        // 跳过损坏内容流
      }
    }

    // 额外提取页面引用的 Form XObject（常见于 PPT / Word / LaTeX 导出 PDF）
    const formXObjects = resolvePageFormXObjects(pageObj, objects);
    for (const formObj of formXObjects) {
      try {
        const formFontMap = resolvePageFontMap(formObj, objects, fontObjToCMap);
        const mergedFonts = new Map([...pageFontMap, ...formFontMap]);
        const decodedBytes = await decodeStream(formObj);
        const text = extractTextFromContentStream(
          bytesToLatin1(decodedBytes),
          mergedFonts,
          globalFallbackCMap
        );
        if (text) parts.push(text);
      } catch {
        // ignore broken xobject
      }
    }

    const joined = parts.join('\n').trim();
    if (joined) {
      pageTexts.push(`--- 第 ${pIdx + 1} 页 ---\n${joined}`);
    }
  }

  // 若页对象未提取到任何文本，尝试兜底扫描所有内容流
  if (pageTexts.length === 0) {
    const fallbackParts = [];
    for (const obj of objects.values()) {
      if (!obj.streamBytes) continue;
      if (/\/Subtype\s*\/Image|\/Type\s*\/XRef|\/Type\s*\/ObjStm/.test(obj.dict)) continue;
      try {
        const decodedBytes = await decodeStream(obj);
        const str = bytesToLatin1(decodedBytes);
        if (str.includes('BT') && (str.includes('Tj') || str.includes('TJ'))) {
          const text = extractTextFromContentStream(str, new Map(), globalFallbackCMap);
          if (text) fallbackParts.push(text);
        }
      } catch {
        // ignore
      }
    }
    if (fallbackParts.length > 0) {
      pageTexts.push(`--- 第 1 页 ---\n${fallbackParts.join('\n\n')}`);
    }
  }

  const fullText = pageTexts.join('\n\n').trim();
  return {
    text: fullText,
    pageCount: Math.max(pages.length, pageTexts.length),
    isLikelyScanned: fullText.length < 15 && pages.length > 0
  };
}
