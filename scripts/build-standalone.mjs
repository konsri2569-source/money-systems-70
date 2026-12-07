import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { transform } from 'esbuild';

process.env.NODE_ENV = 'production';
const { build, parseAst } = await import('vite');

const root = process.cwd();
const outDir = path.join(root, 'dist-standalone');
const targetPath = path.join(root, 'public', 'standalone-app.html');

function escapeSpanRaw(span, allowNewlineTab) {
  let res = '';
  for (let i = 0; i < span.length; i++) {
    const ch = span[i];
    if (ch === '\\') {
      res += ch;
      if (i + 1 < span.length) {
        const next = span[i + 1];
        const nc = next.charCodeAt(0);
        if (nc < 0x20) {
          res += 'x' + nc.toString(16).padStart(2, '0');
        } else {
          res += next;
        }
        i++;
      }
      continue;
    }
    if (ch === '<') {
      res += '\\x3c';
      continue;
    }
    if (ch === '>') {
      res += '\\x3e';
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      if (allowNewlineTab && (code === 0x09 || code === 0x0a)) {
        res += ch;
      } else {
        res += '\\x' + code.toString(16).padStart(2, '0');
      }
      continue;
    }
    res += ch;
  }
  return res;
}

/**
 * Uses Vite's ESTree AST parser (`parseAst`) to sanitize every string literal,
 * template literal chunk, regex literal, `<` binary expression, and `-- >`
 * sequence so zero raw `<tag`, `</tag`, `<!`, `<?`, `-->`, or ASCII control
 * characters appear inside inline `<script>`.
 */
function sanitizeJsWithAst(code) {
  const ast = parseAst(code);
  const edits = [];
  const stack = [ast];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        if (node[i] && typeof node[i] === 'object') stack.push(node[i]);
      }
      continue;
    }

    if (node.type === 'Literal') {
      if (typeof node.value === 'string' || node.regex) {
        const rawSpan = code.slice(node.start, node.end);
        const safeSpan = escapeSpanRaw(rawSpan, false);
        if (safeSpan !== rawSpan) {
          edits.push({ start: node.start, end: node.end, text: safeSpan });
        }
      }
    } else if (node.type === 'TemplateElement') {
      const rawSpan = code.slice(node.start, node.end);
      const safeSpan = escapeSpanRaw(rawSpan, true);
      if (safeSpan !== rawSpan) {
        edits.push({ start: node.start, end: node.end, text: safeSpan });
      }
    } else if (node.type === 'BinaryExpression' && (node.operator === '<' || node.operator === '<<')) {
      const gapStart = node.left.end;
      const gapEnd = node.right.start;
      const gap = code.slice(gapStart, gapEnd);
      const op = node.operator;
      const patchedGap = gap.replace(op, op + ' ');
      if (patchedGap !== gap) {
        edits.push({ start: gapStart, end: gapEnd, text: patchedGap });
      } else {
        console.error('GAP MISMATCH:', op, gapStart, gapEnd, JSON.stringify(gap), JSON.stringify(code.slice(gapStart - 10, gapEnd + 10)));
      }
    } else if (
      node.type === 'BinaryExpression' &&
      node.operator === '>' &&
      node.left?.type === 'UpdateExpression' &&
      node.left.operator === '--' &&
      !node.left.prefix
    ) {
      const gapStart = node.left.end;
      const gapEnd = node.right.start;
      const gap = code.slice(gapStart, gapEnd);
      const patchedGap = gap.replace('>', ' >');
      if (patchedGap !== gap) {
        edits.push({ start: gapStart, end: gapEnd, text: patchedGap });
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'raw' || key === 'regex') {
        continue;
      }
      if (key === 'value' && node.type === 'Literal') continue;
      const child = node[key];
      if (child && typeof child === 'object') {
        stack.push(child);
      }
    }
  }

  edits.sort((a, b) => a.start - b.start);
  const chunks = [];
  let cursor = 0;
  for (const ed of edits) {
    if (ed.start < cursor) {
      throw new Error(`Overlapping AST edit at ${ed.start} < ${cursor}`);
    }
    chunks.push(code.slice(cursor, ed.start), ed.text);
    cursor = ed.end;
  }
  chunks.push(code.slice(cursor));
  return chunks.join('');
}

/**
 * Breaks overly long single-line minified JS cleanly at AST statement boundaries
 * inside Program.body / BlockStatement.body (strictly after ';' or '}') so GAS
 * HtmlService and its browser editor handle the script cleanly without ASI risk.
 */
function breakLongLinesWithAst(code, maxLineChars = 3500) {
  const ast = parseAst(code);
  const breakOffsets = [];
  const stack = [ast];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        if (node[i] && typeof node[i] === 'object') stack.push(node[i]);
      }
      continue;
    }
    if ((node.type === 'Program' || node.type === 'BlockStatement') && Array.isArray(node.body)) {
      for (const stmt of node.body) {
        if (stmt && typeof stmt.start === 'number' && stmt.start > 0) {
          const prev = code[stmt.start - 1];
          if (prev === ';' || prev === '}') {
            breakOffsets.push(stmt.start);
          }
        }
      }
    }
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'raw' || key === 'regex') continue;
      if (key === 'value' && node.type === 'Literal') continue;
      const child = node[key];
      if (child && typeof child === 'object') stack.push(child);
    }
  }

  breakOffsets.sort((a, b) => a - b);
  const out = [];
  let cursor = 0;
  let lastNewlinePos = 0;

  for (const offset of breakOffsets) {
    if (offset <= cursor) continue;
    const prevNl = code.lastIndexOf('\n', offset - 1);
    if (prevNl >= lastNewlinePos) {
      lastNewlinePos = prevNl + 1;
    }
    if (offset - lastNewlinePos >= maxLineChars) {
      out.push(code.slice(cursor, offset), '\n');
      cursor = offset;
      lastNewlinePos = offset;
    }
  }
  out.push(code.slice(cursor));
  return out.join('');
}

await build({
  configFile: path.join(root, 'vite.standalone.config.ts'),
  mode: 'production',
});

const builtFile = path.join(outDir, 'index.html');
if (!fs.existsSync(builtFile)) {
  throw new Error('Standalone build failed: dist-standalone/index.html not found');
}

const rawHtml = fs.readFileSync(builtFile, 'utf8');

// Extract bundled module JS cleanly using first <script type="module"> and last </script>
const modStartMatch = rawHtml.match(/<script\b[^>]*type=["']module["'][^>]*>/i);
const lastScriptEndIdx = rawHtml.toLowerCase().lastIndexOf('</script>');
if (!modStartMatch || modStartMatch.index === undefined || lastScriptEndIdx <= modStartMatch.index) {
  throw new Error('Standalone build failed: could not locate module script in dist-standalone/index.html');
}
const modStartIdx = modStartMatch.index;
const modContentStart = modStartIdx + modStartMatch[0].length;
const rawJs = rawHtml.slice(modContentStart, lastScriptEndIdx);

// Strip the entire module script BEFORE extracting <style> blocks so JS template strings never leak into <style>
const htmlWithoutModule = rawHtml.slice(0, modStartIdx) + rawHtml.slice(lastScriptEndIdx + '</script>'.length);

const styleBlocks = [];
for (const m of htmlWithoutModule.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
  styleBlocks.push(m[1]);
}
let combinedCss = styleBlocks
  .join('\n')
  .replace(/\/\*\$vite\$:\d+\*\//g, '')
  .trim();

if (combinedCss.includes('${')) {
  const idx = combinedCss.indexOf('${');
  throw new Error(`CSS extraction leaked JS template literal at ${idx}: ${JSON.stringify(combinedCss.slice(Math.max(0, idx - 30), idx + 50))}`);
}
if (combinedCss.length < 5000) {
  throw new Error(`CSS extraction unexpectedly small (${combinedCss.length} bytes)`);
}

// Move @property rules containing `<...>` (e.g. `<percentage>`, `<length>`) into JS injection
// so <style> in <head> contains zero `<` characters that could trip strict HTML/XML parsers.
const extractedPropertyRules = [];
combinedCss = combinedCss.replace(/@property\s+--[^{]+\{[^}]*\}/g, (rule) => {
  if (rule.includes('<')) {
    extractedPropertyRules.push(rule);
    return '';
  }
  return rule;
});

// Convert ES module output into compact IIFE with no comments
const iifeResult = await transform(rawJs, {
  loader: 'js',
  format: 'iife',
  minify: true,
  legalComments: 'none',
  target: ['es2020'],
});

let finalJs = iifeResult.code;
if (extractedPropertyRules.length > 0) {
  const propCssLiteral = JSON.stringify(extractedPropertyRules.join(''));
  finalJs = `(function(){try{var s=document.createElement("style");s.textContent=${propCssLiteral};document.head.appendChild(s)}catch(e){}})();${finalJs}`;
}

const sanitizedJs = sanitizeJsWithAst(finalJs);
const safeJs = breakLongLinesWithAst(sanitizedJs, 3500);

// Verify valid JavaScript syntax
new vm.Script(safeJs);

// Early diagnostic trap (strictly sanitized, zero HTML tags in string literals)
const earlyTrapJs = sanitizeJsWithAst(`(function(){
  if(window.__GAS_BOOT_TRAP__)return;
  window.__GAS_BOOT_TRAP__=true;
  function showBootError(msg){
    try{
      var r=document.getElementById("root")||document.body;
      if(!r||r.getAttribute("data-react-mounted")==="1")return;
      var box=document.createElement("div");
      box.style.cssText="max-width:640px;margin:32px auto;padding:20px;background:#fff;border:1px solid #fecaca;border-radius:12px;font-family:sans-serif;color:#0f172a";
      var h=document.createElement("h3");
      h.style.cssText="margin:0 0 8px;color:#b91c1c;font-size:16px";
      h.textContent="เกิดข้อผิดพลาดระหว่างเริ่มต้นระบบ";
      var p=document.createElement("pre");
      p.style.cssText="margin:0;white-space:pre-wrap;word-break:break-word;background:#fef2f2;padding:12px;border-radius:8px;font-size:12px;color:#7f1d1d";
      p.textContent=String(msg||"Unknown error");
      box.appendChild(h);
      box.appendChild(p);
      r.innerHTML="";
      r.appendChild(box);
    }catch(_){}
  }
  window.addEventListener("error",function(ev){
    var m=(ev&&ev.error&&ev.error.message)?ev.error.message:(ev&&ev.message?ev.message:"Script error");
    showBootError(m);
  });
  window.addEventListener("unhandledrejection",function(ev){
    var reason=ev&&ev.reason;
    var m=(reason&&reason.message)?reason.message:String(reason||"Promise rejected");
    showBootError(m);
  });
})();`);
new vm.Script(earlyTrapJs);

const allForbidden = [...(safeJs + '\n' + earlyTrapJs).matchAll(/<\/?[a-zA-Z!?]|<!--|-->|<\?|\?>|[\x00-\x08\x0b\x0c\x0e-\x1f]/g)];
if (allForbidden.length > 0) {
  const firstIdx = allForbidden[0].index || 0;
  const combinedCheck = safeJs + '\n' + earlyTrapJs;
  const ctx = combinedCheck.slice(Math.max(0, firstIdx - 30), firstIdx + 35);
  throw new Error(`Unsafe HTML-like sequences remained in sanitized JS (${allForbidden.length}): ${JSON.stringify(ctx)}`);
}
const forbiddenCssMatch = combinedCss.match(/<\/?[a-zA-Z!?]|<!--|-->|<\?|\?>|[\x00-\x08\x0b\x0c\x0e-\x1f]/);
if (forbiddenCssMatch) {
  const idx = forbiddenCssMatch.index || 0;
  throw new Error(
    `Unsafe HTML-like sequence remained in CSS at ${idx}: ${JSON.stringify(
      combinedCss.slice(Math.max(0, idx - 25), idx + 35)
    )}`
  );
}
if (safeJs.includes('jsxDEV')) {
  throw new Error('Standalone build still contains jsxDEV! Production JSX transform was not applied.');
}

// Assemble clean, GAS-strict HTML
const sourceIndexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let headContent = sourceIndexHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
headContent = headContent
  .replace(/<script\b[\s\S]*?<\/script>/gi, '')
  .trim();

const html = [
  '<!doctype html>',
  '<html lang="th">',
  '<head>',
  headContent,
  '<script id="gas-runtime-config">window.__GAS_NETLIFY_RUNTIME__ = null;</script>',
  `<script>${earlyTrapJs}</script>`,
  `<style>${combinedCss}</style>`,
  '</head>',
  '<body class="bg-slate-50 text-slate-900 antialiased">',
  '<div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;color:#1e293b;font-size:14px">กำลังโหลดระบบบริหารการเงินสถานศึกษา...</div></div>',
  `<script>${safeJs}</script>`,
  '</body>',
  '</html>',
].join('\n');

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.writeFileSync(targetPath, html, 'utf8');

const templateTsPath = path.join(root, 'src', 'services', 'standaloneHtmlTemplate.ts');
const templateTsContent = `/**
 * Auto-generated by scripts/build-standalone.mjs. Do not edit manually.
 */
export const STANDALONE_HTML_TEMPLATE = ${JSON.stringify(html)};
`;
fs.writeFileSync(templateTsPath, templateTsContent, 'utf8');

fs.rmSync(outDir, { recursive: true, force: true });

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
const maxLineLen = safeJs.split('\n').reduce((m, l) => Math.max(m, l.length), 0);
console.log(`Generated clean GAS/Netlify standalone HTML and template at ${targetPath} (${kb} KB, max JS line ${maxLineLen} chars)`);
