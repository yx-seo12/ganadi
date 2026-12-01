// 사용법: node build.js  →  src/ 의 파일들을 합쳐 붙여넣기용 Code.gs 하나로 만듭니다.
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');

function inline(htmlFile) {
  return src(htmlFile)
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => '<style>\n' + src(f) + '</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => {
      const js = src(f);
      if (/<\/script/i.test(js)) throw new Error(f + ' contains </script');
      return '<script>\n' + js + '</script>';
    });
}

const pages = { index: inline('index.html'), admin: inline('admin.html') };
let out = src('server.gs');
out += '\n\n/* ======================================================================\n' +
       ' * 아래는 웹페이지(화면) 코드입니다. 수정하지 마세요.\n' +
       ' * (원본: src 폴더 — node build.js 로 자동 생성됨)\n' +
       ' * ==================================================================== */\n';
out += 'var PAGES = {\n' + Object.entries(pages).map(([k, html]) =>
  '  ' + k + ': [\n' + html.split('\n').map(l => '    ' + JSON.stringify(l)).join(',\n') + '\n  ]'
).join(',\n') + '\n};\n';
fs.writeFileSync(path.join(__dirname, 'Code.gs'), out);
console.log('Code.gs 생성 완료 (' + Math.round(out.length / 1024) + ' KB)');
