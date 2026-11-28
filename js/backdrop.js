// Gun Frenzy landing: animated hero backdrop, a WebGL2 port of the game's main menu material
// (M_MenuBackdropFX, Tools/setup_menu_backdrop_fx.py): heat haze, glow pulse, smoke, fire light, rising embers,
// glitch bursts (slices + RGB split), vignette and grain over the key art. Same layer values as MI_MenuBackdropFX.
// Falls back to the static <picture> when WebGL2 is missing or the user prefers reduced motion.
(function () {
  'use strict';

  var host = document.querySelector('.hero-art');
  if (!host) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'hero-fx';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  // In-game layer values (MI_MenuBackdropFX).
  var LAYERS = { uHaze: 2.0, uGrain: 1.35, uGlow: 1.1, uSmoke: 0.6, uGlitch: 0.6, uVignette: 0.5, uFire: 0.15, uEmbers: 0.05 };

  var VS = '#version 300 es\nin vec2 aPos; out vec2 vUv;\nvoid main(){ vUv = aPos*0.5+0.5; vUv.y = 1.0-vUv.y; gl_Position = vec4(aPos,0.,1.); }';
  var FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 o;',
    'uniform sampler2D uTex;',
    'uniform vec2 uRes, uTexRes, uMouse, uFocus;',
    'uniform float uTime, uHaze, uEmbers, uSmoke, uFire, uGlow, uGlitch, uGlitchBurst, uGlitchSeed, uVignette, uGrain;',
    'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
    'float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
    '  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }',
    'float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*n2(p); p=p*2.03+17.1; a*=.5; } return s; }',
    // cover-fit like object-fit: cover, with object-position = uFocus
    'vec2 coverUv(vec2 uv){',
    '  float sa = uRes.x/uRes.y, ta = uTexRes.x/uTexRes.y;',
    '  vec2 s = sa > ta ? vec2(1., ta/sa) : vec2(sa/ta, 1.);',
    '  return uv*s + (1.-s)*uFocus;',
    '}',
    'vec3 samp(vec2 uv){ return texture(uTex, clamp(uv, .001, .999)).rgb; }',
    'void main(){',
    '  vec2 uv = vUv; float t = uTime; float aspect = uRes.x/uRes.y;',
    '  vec2 tuv = coverUv(uv);',
    '  tuv = (tuv-.5)*0.97 + .5 + uMouse*0.012;',
    '  if(uHaze > 0.){ float m = smoothstep(.35, 1., tuv.y); vec2 q = vec2(tuv.x*7.*aspect, tuv.y*11. + t*1.6);',
    '    tuv += (vec2(n2(q), n2(q+9.3)) - .5) * .009 * uHaze * m; }',
    '  float g = uGlitch * uGlitchBurst; vec2 ca = vec2(0.);',
    '  if(g > 0.){ float rows = 18. + floor(h21(vec2(uGlitchSeed,1.))*30.); float r = floor(tuv.y*rows); float hr = h21(vec2(r, uGlitchSeed));',
    '    if(hr > .72) tuv.x += (h21(vec2(r*1.7, uGlitchSeed+3.)) - .5) * .09 * g; ca = vec2(.006*g*(.5+hr), 0.); }',
    '  vec3 c = vec3(samp(tuv+ca).r, samp(tuv).g, samp(tuv-ca).b);',
    '  if(uGlow > 0.){ vec3 blur = textureLod(uTex, clamp(tuv,.001,.999), 5.).rgb;',
    '    float emis = smoothstep(.55,.95,c.r) * smoothstep(.25,.6,c.g) * (1.-smoothstep(.25,.5,c.b));',
    '    float pulse = .55 + .45*sin(t*2.1 + n2(tuv*6.)*4.);',
    '    c += c * emis * pulse * .55 * uGlow;',
    '    float bloomMask = smoothstep(.6,1.,blur.r) * (1.-smoothstep(.35,.6,blur.b));',
    '    c += vec3(1.,.68,.24) * bloomMask * .35 * pulse * uGlow; }',
    '  if(uSmoke > 0.){ vec2 sp = vec2(uv.x*aspect, uv.y);',
    '    float s1 = fbm(sp*2.2 + vec2(t*.05, t*.09)); float s2 = fbm(sp*4.0 + vec2(-t*.08, t*.14) + s1);',
    '    float dens = smoothstep(.45, .85, s1*.6 + s2*.55);',
    '    float area = mix(.35, 1., smoothstep(.3,1.,uv.y)) * mix(1., .55, smoothstep(.0,.25,uv.x)*smoothstep(1.,.75,uv.x));',
    '    vec3 smokeCol = mix(vec3(.16,.07,.05), vec3(.55,.25,.15), s2);',
    '    c = mix(c, smokeCol, dens * area * .55 * uSmoke); }',
    '  if(uFire > 0.){ vec2 fp = vec2(uv.x*aspect*3., uv.y*2.2 + t*1.3);',
    '    float f = fbm(fp) * fbm(fp*1.9 - vec2(0., t*.6)); float base = pow(uv.y, 3.5);',
    '    float flame = smoothstep(.12, .35, f*base*2.2);',
    '    float light = base * (.75 + .25*sin(t*7.+n2(vec2(t*2.,0.))*6.));',
    '    c += vec3(1.,.42,.1) * light * .28 * uFire;',
    '    c += mix(vec3(1.,.35,.05), vec3(1.,.8,.4), flame) * flame * .55 * uFire; }',
    '  if(uEmbers > 0.){ vec3 acc = vec3(0.);',
    '    for(int L=0; L<3; L++){ float fl = float(L); float sc = 9. + fl*7.;',
    '      vec2 p = vec2(uv.x*aspect, uv.y)*sc; p.y += t*(.9 + fl*.5); p.x += sin(p.y*.5 + fl*2.)*.6 + uMouse.x*fl*1.5;',
    '      vec2 id = floor(p), f = fract(p); float rnd = h21(id + fl*31.);',
    '      if(rnd > .62){ vec2 pos = vec2(h21(id+.3), h21(id+.7))*.8+.1; vec2 dv = f - pos; dv.y *= .55;',
    '        float size = .035 + .05*h21(id+1.1) - fl*.008; float flick = .6 + .4*sin(t*(8.+rnd*10.) + rnd*40.);',
    '        float life = smoothstep(.0,.25,uv.y);',
    '        acc += mix(vec3(1.,.35,.05), vec3(1.,.85,.5), h21(id+2.)) * smoothstep(size, 0., length(dv)) * flick * life * (1.2 - fl*.25); } }',
    '    c += acc * uEmbers; }',
    '  if(g > 0.) c *= .92 + .08*sin(uv.y*uRes.y*1.5 + t*60.);',
    '  vec2 vq = uv - .5; vq.x *= aspect*.8;',
    '  c *= mix(1., smoothstep(1.05, .25, length(vq)), uVignette);',
    '  c += (h21(uv*uRes + fract(t)*100.) - .5) * .04 * uGrain;',
    '  o = vec4(c, 1.);',
    '}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  var U = {};
  ['uTex', 'uRes', 'uTexRes', 'uMouse', 'uFocus', 'uTime', 'uGlitchBurst', 'uGlitchSeed'].concat(Object.keys(LAYERS))
    .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  // Same art the <picture> shows; the focus point matches its object-position.
  var still = host.querySelector('img');
  var img = new Image();
  var texRes = [2560, 1440], ready = false;
  img.decoding = 'async';
  img.onload = function () {
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    texRes = [img.naturalWidth, img.naturalHeight]; ready = true;
    host.appendChild(canvas);
    host.classList.add('fx-on');
  };
  img.src = still ? (still.currentSrc || still.src) : 'assets/cover.jpg';

  var mouse = [0, 0], mouseS = [0, 0];
  window.addEventListener('pointermove', function (e) {
    mouse = [e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5];
  }, { passive: true });

  // Glitch like the game's main menu: every 5-12 s a 80-180 ms burst, a new frame every 30-60 ms; the hero copy
  // jitters on the same frames (UAS2DMainMenuWidget::TickGlitch).
  var copy = document.querySelector('.hero-copy');
  var burst = 0, seed = 0, glitchLeft = 0, stepLeft = 0, cooldown = 3 + Math.random() * 4;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function tickGlitch(dt) {
    if (glitchLeft <= 0) {
      cooldown -= dt;
      if (cooldown <= 0) { cooldown = rand(5, 12); glitchLeft = rand(0.08, 0.18); stepLeft = 0; }
      return;
    }
    glitchLeft -= dt; stepLeft -= dt;
    if (glitchLeft <= 0) {
      burst = 0;
      if (copy) { copy.style.transform = ''; copy.style.opacity = ''; }
      return;
    }
    if (stepLeft > 0) return;
    stepLeft = rand(0.03, 0.06);
    burst = rand(0.5, 1); seed = rand(0, 100);
    if (copy) {
      var skew = Math.random() < 0.25 ? ' skewX(' + rand(-1.5, 1.5).toFixed(2) + 'deg)' : '';
      copy.style.transform = 'translate(' + rand(-2.5, 2.5).toFixed(1) + 'px,' + rand(-0.5, 0.5).toFixed(1) + 'px)' + skew;
      copy.style.opacity = Math.random() < 0.25 ? rand(0.86, 0.95).toFixed(2) : '';
    }
  }

  var visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(host);
  }

  // Follow the still image's CSS object-position (it changes per breakpoint).
  var focus = [0.64, 0.3];
  function readFocus() {
    if (!still) return focus;
    var p = getComputedStyle(still).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; });
    return (p.length === 2 && !isNaN(p[0]) && !isNaN(p[1])) ? p : focus;
  }

  var start = performance.now(), last = start;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!ready || !visible) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.max(1, Math.floor(canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); focus = readFocus(); }
    tickGlitch(dt);
    mouseS = [mouseS[0] + (mouse[0] - mouseS[0]) * dt * 3, mouseS[1] + (mouse[1] - mouseS[1]) * dt * 3];
    gl.uniform1i(U.uTex, 0);
    gl.uniform2f(U.uRes, w, h);
    gl.uniform2f(U.uTexRes, texRes[0], texRes[1]);
    gl.uniform2f(U.uFocus, focus[0], focus[1]);
    gl.uniform2f(U.uMouse, mouseS[0], mouseS[1]);
    gl.uniform1f(U.uTime, (now - start) / 1000);
    gl.uniform1f(U.uGlitchBurst, burst);
    gl.uniform1f(U.uGlitchSeed, seed);
    for (var k in LAYERS) gl.uniform1f(U[k], LAYERS[k]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  requestAnimationFrame(frame);
})();
