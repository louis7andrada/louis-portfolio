// The pile on Cairn's page, lit as you look at it. There is no picture of light: only the shape of the rock (relief.webp, from
// scripts/cairn-pile.py), a lamp that casts real shadows, a moon that follows the visitor's clock, and six sheets of fog, some behind
// the stones and some in front. Cairn, 2026-12-29.
function cairnPile(canvas, src, keeperSrc) {
  var gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }); if (!gl) return null;
  var fs = `precision highp float;
  uniform sampler2D R, F, K; uniform vec2 size; uniform vec3 lamp; uniform vec3 moon; uniform float t, on, there; uniform vec2 kp; varying vec2 p;
  const vec3 eye = vec3(0., .95, -6.4);
  float pan(float k, vec2 q) { q = clamp(q, vec2(.001, .002), vec2(.999, .998)); return texture2D(R, vec2((q.x + mod(k, 2.)) / 2., (q.y + floor(k / 2.)) / 3.)).r; }
  vec3 dir(vec2 q) { return vec3((q.x - .5) * 1.6 / 1.62, (.66 - q.y) / 1.62, 1.); }
  vec2 back(vec3 P) { vec3 v = P - eye; return vec2(v.x / v.z * 1.62 / 1.6 + .5, .66 - v.y / v.z * 1.62); }
  float deep(vec2 q) { return pan(4., q) < .5 ? 99. : 5.3 + 2.3 * pan(3., q); }
  float fog(vec2 q) { return texture2D(F, q).r * .55 + texture2D(F, q * 2.13 + .37).r * .3 + texture2D(F, q * 4.7 + .11).r * .15; }
  float grain(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
  float reach(vec3 P, vec3 to, float far, float j) { // is something between here and the light?
    float s = 1.; for (int i = 0; i < 22; i++) { float k = (float(i) + j) / 22.; k = k * k * far + .012; vec3 Q = P + to * k; vec2 q = back(Q);
      if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) break; float over = (Q.z - eye.z) - deep(q); if (over > .012 && over < .75) s = min(s, 1. - smoothstep(.012, .05, over)); } return s; }
  void main() {
    vec2 q = p; vec3 d = dir(q), V = -normalize(d); float j = grain(gl_FragCoord.xy + fract(t) * 7.), cover = smoothstep(.25, .75, pan(4., q));
    // two answers for each point, the rock and what is behind it, mixed at the rock's edge, so the edge is never a hard step
    float zr = 5.3 + 2.3 * pan(3., q), zg = d.y < -.002 ? min(-eye.y / d.y, 60.) : 60., cr = 0., cg = 0.;
    for (int k = 0; k < 2; k++) {
      bool rock = k == 0; float z = rock ? zr : zg; if (rock ? cover <= 0. : (cover >= 1. || z > 40.)) continue;
      vec3 P = eye + d * z, N = vec3(0., 1., 0.); if (rock) { N.xy = vec2(pan(0., q), pan(1., q)) * 2. - 1.; N.z = -sqrt(max(0., 1. - dot(N.xy, N.xy))); N = normalize(N); }
      vec3 L = lamp - P; float r = length(L), c = 0.; L /= r; float lam = max(0., dot(N, L)), a = on * 1.25 / (.22 + r * r * r * 2.1);
      float wet = pow(max(0., dot(N, normalize(L + V))), 26.) * .22;
      if (lam > 0.) c += (lam + wet) * a * reach(P + N * .012, L, min(r, 2.2), j);
      float m = max(0., dot(N, moon)); if (m > 0.) c += m * .20 * reach(P + N * .012, moon, 2.2, j);
      c += .008 * (.6 + .4 * N.y); float alb = pan(rock ? 2. : 5., q); c *= alb * alb * (rock ? 2.6 : exp(-abs(P.x) / 2.6 - max(P.z, 0.) / 3.));
      if (rock) cr = c; else cg = c;
    }
    // the fog is six sheets, some behind the stones, some between them and you; each one catches the lamp by itself
    for (int i = 0; i < 6; i++) {
      float n = float(i), sz = 2.6 - n * .78, Z = sz - eye.z; vec3 S = eye + d * Z;
      vec2 f = vec2(S.x * .115 + t * (.0035 + .0016 * n) * (mod(n, 2.) < .5 ? 1. : -1.) + n * .31, S.y * .19 + n * .23 - t * .0006);
      float w = fog(f + .05 * fog(f * 1.7 + t * .002)); w = smoothstep(.40, .74, w) * exp(-max(S.y - .05, 0.) * (sz > 0. ? .42 : 1.25)) * smoothstep(-.02, .5, S.y + .12) * (sz > 0. ? .62 : .34);
      vec3 L = lamp - S; float l2 = dot(L, L), g = on * .20 / (.16 + l2 * 1.7) + .022 + .045 * exp(-(S.x - 1.) * (S.x - 1.) * .5 - (S.y - 1.7) * (S.y - 1.7) * .5);
      if (i == 3) { vec2 kq = (q - kp) / vec2(.1075, .3687); if (kq.x > 0. && kq.x < 1. && kq.y > 0. && kq.y < 1.) cg *= 1. - there * texture2D(K, kq).a; }
      cr = mix(cr, g * 1.15, w * smoothstep(0., .55, zr - Z)); cg = mix(cg, g * 1.15, w * smoothstep(0., .55, zg - Z));
    }
    float c = mix(cg, cr, cover);
    c = 1. - exp(-c * 1.65); c = pow(c, 1. / 1.75); c *= smoothstep(0., .16, q.y) * smoothstep(1., .78, q.y); c += (grain(gl_FragCoord.xy * 1.7) - .5) * .014;
    gl_FragColor = vec4(vec3(c + .018), 1.);
  }`;
  function sh(k, s) { var o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; varying vec2 p; void main() { p = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "a"), 2, gl.FLOAT, false, 0, 0);
  var U = {}; ["R", "F", "K", "size", "lamp", "moon", "t", "on", "there", "kp"].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
  function tex(unit, wrap, up) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); up(); }
  // the fog's own cloud: a small tile that repeats, made here
  var n = 256, T = new Uint8Array(n * n), seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var acc = new Float32Array(n * n); for (var o = 0, amp = 1, cells = 4; o < 6; o++, amp *= .52, cells *= 2) { var g = []; for (var i = 0; i < cells * cells; i++) g.push(rnd()); for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var fx = x / n * cells, fy = y / n * cells, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var a = g[iy * cells + ix], b = g[iy * cells + (ix + 1) % cells], c = g[((iy + 1) % cells) * cells + ix], e = g[((iy + 1) % cells) * cells + (ix + 1) % cells]; acc[y * n + x] += amp * ((a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v); } }
  var lo = Infinity, hi = -Infinity; acc.forEach(function (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); }); acc.forEach(function (v, i) { T[i] = (v - lo) / (hi - lo) * 255; });
  tex(1, gl.REPEAT, function () { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, n, n, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, T); });
  function load(s) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = s; }); }
  var o = { lamp: [0, 1.6, -1.7], on: 1, there: 0, kp: [.15, .52], moon: [.62, .62, -.48], ready: null };
  o.draw = function (t) {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1i(U.R, 0); gl.uniform1i(U.F, 1); gl.uniform1i(U.K, 2); gl.uniform2f(U.size, canvas.width, canvas.height);
    gl.uniform3fv(U.lamp, o.lamp); var m = o.moon, l = Math.hypot(m[0], m[1], m[2]); gl.uniform3f(U.moon, m[0] / l, m[1] / l, m[2] / l); gl.uniform1f(U.t, t); gl.uniform1f(U.on, o.on); gl.uniform1f(U.there, o.there); gl.uniform2fv(U.kp, o.kp); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  canvas.addEventListener("webglcontextlost", function () { o.lost = true; canvas.remove(); }); // the still picture is under it
  o.at = function (x, y) { var z = 6.4 - 1.35; o.lamp = [(x - .5) * 1.6 / 1.62 * z, .95 + (.66 - y) / 1.62 * z, -1.35]; };
  o.ready = Promise.all([load(src), load(keeperSrc)]).then(function (im) { im.forEach(function (i, k) { tex(k ? 2 : 0, gl.CLAMP_TO_EDGE, function () { gl.texImage2D(gl.TEXTURE_2D, 0, k ? gl.RGBA : gl.LUMINANCE, k ? gl.RGBA : gl.LUMINANCE, gl.UNSIGNED_BYTE, i); }); }); return o; });
  // the moon goes round with the visitor's own clock: it rises on the right and sets on the left, twelve hours each
  o.hour = function (h) { var a = ((h + 6) % 12) / 12 * Math.PI; o.moon = [Math.cos(a), .38 + .45 * Math.sin(a), -.5]; };
  return o;
}

// The cliff under the pile, by the lamp you carry down (its shape: cliff.webp, from scripts/cairn-cliff.py). The canvas is as big as the
// window and stays in it; `box` is where the cliff lies in it now, in parts of the window: left, top, width, height.
// `long` is how many times longer than wide the wall is, `cols` how many of its five panels lie side by side, `part` how much of its
// width the shape holds (narrow windows never see the rest).
function cairnFell(canvas) {
  var gl = canvas.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" }); if (!gl) return null;
  var fs = `precision highp float; uniform sampler2D R; uniform vec4 box; uniform vec3 lamp, moon; uniform float t, tall, cols, rows, part; uniform vec2 dots; varying vec2 p;
  float pan(float k, vec2 q) { q.x = (q.x - .5) / part + .5; q = clamp(q, vec2(.002), vec2(.998, .9995)); return texture2D(R, vec2((q.x + mod(k, cols)) / cols, (q.y + floor(k / cols)) / rows)).r; }
  // on a wide window one point of the shape covers two or three of the screen's: read it through a soft curve, or every edge has little stairs
  float soft(float k, vec2 q) { vec2 g = vec2(part, 1.), o = vec2(.5 - part * .5, 0.), u = (q - o) / g * dots - .5, i = floor(u), f = u - i, a = (1. - f) * (1. - f) * (1. - f) / 6., d = f * f * f / 6., b = 2. / 3. - f * f * (2. - f) * .5, c = 1. - a - b - d, m = a + b, n = c + d;
    vec2 x = (i - .5 + b / m) / dots * g + o, y = (i + 1.5 + d / n) / dots * g + o; return m.y * (m.x * pan(k, x) + n.x * pan(k, vec2(y.x, x.y))) + n.y * (m.x * pan(k, vec2(x.x, y.y)) + n.x * pan(k, y)); }
  float high(vec2 q) { return -(pan(3., q) * 2.8 - 1.2) / 8.; }   // the wall is eight units wide; toward you is up
  float grain(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
  float reach(vec3 P, vec3 to, float far, float j) { float s = 1.; for (int i = 0; i < 26; i++) { float k = (float(i) + j) / 26.; k = k * k * far + .003; vec3 Q = P + to * k; if (Q.z > .16) break; s = min(s, 1. - smoothstep(.002, .018, high(vec2(Q.x, Q.y / tall)) - Q.z)); } return s; }
  void main() {
    vec2 q = (p - box.xy) / box.zw; if (abs(q.x - .5) > part * .5 || q.y < 0. || q.y > 1.) { gl_FragColor = vec4(0.); return; }
    float cover = smoothstep(.3, .7, soft(4., q)); if (cover < .01) { gl_FragColor = vec4(0.); return; }
    vec3 N = vec3(soft(0., q) * 2. - 1., 1. - soft(1., q) * 2., 0.); N.z = sqrt(max(.02, 1. - dot(N.xy, N.xy))); N = normalize(N); // y goes down, as on the page
    vec3 P = vec3(q.x, q.y * tall, -(soft(3., q) * 2.8 - 1.2) / 8.), L = lamp - P; float r = length(L), j = grain(gl_FragCoord.xy + fract(t) * 7.); L /= r;
    float lam = max(0., dot(N, L)), wet = pow(max(0., dot(N, normalize(L + vec3(0., 0., 1.)))), 24.) * .20, c = 0.; if (lam > 0.) c += (lam + wet) * .034 / (.016 + r * r * 1.5 + r * r * r * 5.) * reach(P + N * .003, L, min(r, .5), j);
    float m = max(0., dot(N, moon)); if (m > 0.) c += m * .13 * reach(P + N * .003, moon, .30, j);
    float a = soft(2., q), air = smoothstep(-.02, .19, -P.z); c = (c + .006) * a * a * 2.3; c = pow(1. - exp(-c * 1.65), 1. / 1.75); c = mix(c, .04, air * .40);  // what lies deeper has more air before it
    c += (grain(gl_FragCoord.xy * 1.7) - .5) * .012 + .014; gl_FragColor = vec4(vec3(c) * cover, cover);
  }`;
  function sh(k, s) { var o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; varying vec2 p; void main() { p = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  function at(n) { return gl.getUniformLocation(pr, n); }
  var o = { box: [0, 0, 1, 1], lamp: [.5, .5], moon: [.6, .6, -.5] }; canvas.addEventListener("webglcontextlost", function () { o.lost = true; canvas.remove(); });
  o.draw = function (t) { // the lamp comes in window parts too, and hangs a little in front of the rock
    gl.viewport(0, 0, canvas.width, canvas.height); var b = o.box, m = o.moon, l = Math.hypot(m[0], m[1], .55); gl.uniform4fv(at("box"), b); gl.uniform3f(at("lamp"), (o.lamp[0] - b[0]) / b[2], (o.lamp[1] - b[1]) / b[3] * long, .17); gl.uniform3f(at("moon"), m[0] / l, -m[1] / l, .55 / l); gl.uniform1f(at("t"), t); gl.uniform1f(at("tall"), long); gl.uniform1f(at("cols"), cols); gl.uniform1f(at("part"), part); gl.uniform2f(at("dots"), dots[0], dots[1]); gl.uniform1f(at("rows"), Math.ceil(5 / cols)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  // a phone turned on its side needs the other shape: use() takes one, and can be asked again. The old one stays until
  // the new one is here; only the last one asked for counts, whichever arrives first. It answers true if it is the one now shown.
  var long = 1, cols = 1, part = 1, dots = [1, 1], tex = null, turn = 0;
  o.use = function (src, l, c, w) { var mine = ++turn; return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { if (mine !== turn) return ok(false); if (tex) gl.deleteTexture(tex); gl.bindTexture(gl.TEXTURE_2D, tex = gl.createTexture()); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k[0], k[1]); }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, i); o.long = long = l; cols = c; part = w; dots = [i.width / c, i.height / Math.ceil(5 / c)]; ok(true); }; i.onerror = function () { mine === turn ? no() : ok(false); }; i.src = src; }); };
  return o;
}
