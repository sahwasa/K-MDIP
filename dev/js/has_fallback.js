/* css :has() 미지원 브라우저 대체 (2026-12-22)
   대상: Firefox 120 이하(CentOS 7의 102.15 등). :has()를 지원하는 브라우저에서는 아무것도 하지 않는다.
   - css 파일에서 'A:has(B)'를 'A[data-has~="번호"]' 꼴로 바꿔 다시 넣는다(규칙 순서·우선순위 유지).
   - B를 품은 요소에 data-has="번호 ..."를 붙이고, 클릭·입력·마우스오버·DOM 변경 때 다시 계산한다.
   - 스크립트가 체크 상태만 바꾸고(.prop('checked')) 화면은 안 바꾸는 경우엔 hasFallback.update()를 부른다.
   - 확인용: 주소에 ?nohas 를 붙이면 최신 브라우저에서도 대체 방식으로 동작한다. */
(function () {
  var force = /[?&]nohas\b/.test(location.search);
  if (!force && window.CSS && CSS.supports && CSS.supports('selector(:has(a))')) return;

  var args = [], done = [], timer = 0, prev = new Map();

  // :has(인자)와 우선순위가 같은 더미. 태그만 있으면 태그, 클래스·속성·상태가 있으면 그 개수만큼 클래스
  function dummy(arg) {
    var cls = (arg.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) || []).length;
    var tag = (arg.replace(/\[[^\]]*\]|[.:#][\w-]+/g, ' ').match(/[a-z][\w-]*/gi) || []).length;
    var s = []; for (var i = 1; i < tag; i++) s.push('x-has');
    s.push((tag ? 'x-has' : '') + new Array(cls + 1).join('._has'));
    return ':not(' + s.join(' ') + ')';
  }
  function convert(css) {
    var out = '', pos = 0, i;
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    while ((i = css.indexOf(':has(', pos)) > -1) {
      var j = i + 5, depth = 1;
      while (depth && j < css.length) { if (css[j] === '(') depth++; if (css[j] === ')') depth--; j++; }
      var arg = css.slice(i + 5, j - 1).trim(), n = args.indexOf(arg);
      if (n < 0) n = args.push(arg) - 1;
      out += css.slice(pos, i) + ':where([data-has~="' + n + '"])' + dummy(arg);
      pos = j;
    }
    return out + css.slice(pos);
  }
  function load() {
    [].forEach.call(document.querySelectorAll('link[rel~="stylesheet"]'), function (link) {
      if (done.indexOf(link) > -1 || link.href.indexOf(location.origin + '/') !== 0) return;
      done.push(link);
      fetch(link.href).then(function (r) { return r.ok ? r.text() : ''; }).then(function (css) {
        if (css.indexOf(':has(') < 0) return;
        var style = document.createElement('style');
        style.textContent = convert(css).replace(/url\(\s*(["']?)(?!["']?(?:data:|https?:|\/|#))/g, function (m, q) {
          return 'url(' + q + link.href.replace(/[^\/]*$/, '');  // 상대 경로는 원래 css 위치 기준으로
        });
        link.parentNode.insertBefore(style, link.nextSibling);
        link.media = 'not all';
        update();
      }).catch(function () {});
    });
  }
  function update() {
    timer = 0;
    var next = new Map();
    args.forEach(function (arg, n) {
      var child = arg[0] === '>', sel = child ? arg.slice(1).trim() : arg, combined = /[\s>+~]/.test(sel);
      [].forEach.call(document.querySelectorAll(sel), function (el) {
        for (var p = el.parentElement; p; p = child ? null : p.parentElement) {
          if (combined && !p.querySelector(':scope ' + (child ? '> ' : '') + sel)) continue;
          var set = next.get(p) || [];
          if (set.indexOf(n) > -1) break;  // 위쪽은 이미 표시됨
          set.push(n); next.set(p, set);
        }
      });
    });
    prev.forEach(function (v, el) { if (!next.has(el)) el.removeAttribute('data-has'); });
    next.forEach(function (set, el) {
      var v = set.join(' ');
      if (el.getAttribute('data-has') !== v) el.setAttribute('data-has', v);
    });
    prev = next;
  }
  function later() { if (!timer) timer = setTimeout(update, 0); }

  function start() {
    load();
    ['click', 'change', 'input', 'reset', 'mouseover'].forEach(function (e) {
      // 마우스오버는 :has(... :hover)를 쓰는 css가 있을 때만
      document.addEventListener(e, function () { if (e !== 'mouseover' || /:hover/.test(args.join())) later(); }, true);
    });
    new MutationObserver(function (list) {
      if (list.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.nodeName === 'LINK'; }); })) load();
      later();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  window.hasFallback = { update: update };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
