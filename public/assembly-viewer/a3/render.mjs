import * as T from "../three.module.min.js";
// Studio illumination shared by both render paths. Geometry and depth are preserved even without WebGL.
const pi = Math.PI;
function rgbOf(mat) {
  let c = mat.color.clone().convertLinearToSRGB();
  return [c.r, c.g, c.b];
}
export function createRenderer(host) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", "A3 · Zum Drehen ziehen");
  host.appendChild(canvas);
  let renderer;
  try {
    const ctx = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    if (ctx)
      renderer = new T.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        context: ctx,
      });
  } catch {}
  if (!renderer) return cpu(canvas);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const all = new Map();
  function material(src) {
    if (all.has(src)) return all.get(src);
    const m = new T.ShaderMaterial({
      uniforms: {
        base: { value: new T.Vector3(...rgbOf(src)) },
        opacity: { value: src.opacity },
        polish: { value: src.metalness },
        rough: { value: src.roughness },
      },
      side: T.DoubleSide,
      transparent: src.transparent,
      depthWrite: !src.transparent,
      vertexShader: `varying vec3 N; varying vec3 local;
  void main(){ N=normalMatrix*normal;local=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 N;varying vec3 local;
  uniform vec3 base; uniform float opacity,polish,rough;
  void main(){
   vec3 n=normalize(N);if(n.z<0.)n=-n;
   float t=clamp(.65+n.y*.34+n.z*.17-n.x*.13,.22,1.28);
   vec3 r=reflect(vec3(0.,0.,-1.),n);float rim=pow(1.-abs(n.z),3.);
   float sky=smoothstep(.15,.55,r.y)*(.18+.40*polish);
   float box=pow(max(0.,dot(r,normalize(vec3(-.6,.6,.51)))),22.)+.9*pow(max(0.,dot(r,normalize(vec3(.26,.64,-.74)))),40.);
   float strip=smoothstep(.32,.43,r.y)*(1.-smoothstep(.47,.52+rough*.52,r.y));
   float spec=(box*.68+strip*.34+rim*.31)*(1.-rough)*(.25+polish);
   vec3 c=base*(t+sky)*vec3(.99,1.,1.02)+vec3(.93,.97,1.)*spec+rim*vec3(.028,.039,.048);
   gl_FragColor=vec4(clamp(c,.0,1.),opacity);
  }`,
    });
    m.forceSinglePass = true;
    all.set(src, m);
    return m;
  }
  return {
    canvas,
    material,
    resize: (w, h) => renderer.setSize(w, h, false),
    render: (scene, camera) => renderer.render(scene, camera),
    cpu: false,
    dispose() {
      for (const mat of all.values()) mat.dispose();
      all.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
// Orthographic z-buffer. Depth-tested triangles, interpolated normals, two passes for glazing.
function cpu(canvas) {
  const ctx = canvas.getContext("2d", { alpha: true }),
    cache = new Map(),
    tmp = new T.Matrix4(),
    vp = new T.Matrix4(),
    normal = new T.Matrix3();
  let W = 1,
    H = 1,
    frame,
    zbuf,
    baseW,
    baseH,
    coords = new Float32Array(0);
  function resize(w, h) {
    baseW = w;
    baseH = h;
  }
  function render(scene, camera, drag = false) {
    const scale = drag
      ? Math.min(1, 580 / baseW)
      : Math.min(1.65, 1500 / baseW);
    const w = Math.round(baseW * scale),
      h = Math.round(baseH * scale);
    if (!w || !h) return;
    if (!frame || w !== W || h !== H) {
      W = w;
      H = h;
      canvas.width = w;
      canvas.height = h;
      frame = ctx.createImageData(w, h);
      zbuf = new Float32Array(w * h);
    }
    const out = frame.data;
    out.fill(0);
    zbuf.fill(Infinity);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const trans = [];
    scene.traverseVisible((o) => {
      if (o.isMesh) {
        if (o.material.opacity < 1) trans.push(o);
        else draw(o);
      }
    });
    for (const o of trans) draw(o);
    ctx.putImageData(frame, 0, 0);
    function draw(o) {
      const geo = o.geometry,
        pos = geo.attributes.position.array,
        norms = geo.attributes.normal.array,
        ids = geo.index.array;
      const mat = o.material;
      const m = tmp.multiplyMatrices(vp, o.matrixWorld).elements;
      const n = normal.getNormalMatrix(
        new T.Matrix4().multiplyMatrices(
          camera.matrixWorldInverse,
          o.matrixWorld,
        ),
      ).elements;
      if (coords.length < pos.length * 2)
        coords = new Float32Array(pos.length * 2);
      const p = coords,
        b = mat.b,
        metal = mat.m,
        shine = (1 - mat.r) * (0.25 + metal),
        a = mat.a;
      for (let j = 0, k = 0; j < pos.length; j += 3, k += 6) {
        let x = pos[j],
          y = pos[j + 1],
          z = pos[j + 2];
        p[k] = (m[0] * x + m[4] * y + m[8] * z + m[12] + 1) * w * 0.5;
        p[k + 1] = (1 - m[1] * x - m[5] * y - m[9] * z - m[13]) * h * 0.5;
        p[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        x = norms[j];
        y = norms[j + 1];
        z = norms[j + 2];
        let nx = n[0] * x + n[3] * y + n[6] * z,
          ny = n[1] * x + n[4] * y + n[7] * z,
          nz = n[2] * x + n[5] * y + n[8] * z;
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        let ry = 2 * ny * nz,
          rx = 2 * nx * nz,
          rz = 2 * nz * nz - 1,
          rim = (1 - nz) ** 3;
        let f =
          (0.65 +
            ny * 0.34 +
            nz * 0.17 -
            nx * 0.13 +
            Math.min(1, Math.max(0, (ry - 0.15) * 2.5)) *
              (0.18 + 0.4 * metal)) *
          255;
        let l = Math.max(0, -rx * 0.605 + ry * 0.605 + rz * 0.515),
          l2 = Math.max(0, rx * 0.26 + ry * 0.64 - rz * 0.728);
        let box = (l > 0.6 ? l ** 22 : 0) + (l2 > 0.68 ? 0.9 * l2 ** 40 : 0);
        let strip = Math.max(
          0,
          Math.min(
            1,
            (ry - 0.32) * 9,
            (0.52 + mat.r * 0.52 - ry) / (0.05 + mat.r * 0.52),
          ),
        );
        let spec =
          255 *
          ((box * 0.68 + strip * 0.34 + rim * 0.31) * shine + rim * 0.036);
        p[k + 3] = b[0] * f + spec * 0.93;
        p[k + 4] = b[1] * f + spec * 0.97;
        p[k + 5] = b[2] * f + spec;
      }
      for (let i = 0; i < ids.length; i += 3) {
        const u = ids[i] * 6,
          v = ids[i + 1] * 6,
          t = ids[i + 2] * 6;
        let x = p[u],
          y = p[u + 1],
          bx = p[v],
          by = p[v + 1],
          cx = p[t],
          cy = p[t + 1];
        let minx = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
          maxx = Math.min(w - 1, Math.floor(Math.max(x, bx, cx)));
        if (minx > maxx) continue;
        let miny = Math.max(0, Math.ceil(Math.min(y, by, cy))),
          maxy = Math.min(h - 1, Math.floor(Math.max(y, by, cy)));
        if (miny > maxy) continue;
        bx -= x;
        by -= y;
        cx -= x;
        cy -= y;
        const det = bx * cy - cx * by;
        if (Math.abs(det) < 0.00001) continue;
        const dx1 = cy / det,
          dx2 = -by / det,
          dy1 = -cx / det,
          dy2 = bx / det;
        for (let py = miny; py <= maxy; py++) {
          let f = (minx - x) * dx1 + (py - y) * dy1,
            g = (minx - x) * dx2 + (py - y) * dy2;
          for (
            let px = minx, off = py * w + px;
            px <= maxx;
            px++, off++, f += dx1, g += dx2
          ) {
            let h1 = 1 - f - g;
            if (f < -0.00001 || g < -0.00001 || h1 < -0.00001) continue;
            let dz = h1 * p[u + 2] + f * p[v + 2] + g * p[t + 2];
            if (dz >= zbuf[off]) continue;
            zbuf[off] = dz;
            let off4 = off * 4;
            let r = h1 * p[u + 3] + f * p[v + 3] + g * p[t + 3],
              gg = h1 * p[u + 4] + f * p[v + 4] + g * p[t + 4],
              bb = h1 * p[u + 5] + f * p[v + 5] + g * p[t + 5];
            if (a === 1 || !out[off4 + 3]) {
              out[off4] = r;
              out[off4 + 1] = gg;
              out[off4 + 2] = bb;
              out[off4 + 3] = 255 * a;
            } else {
              out[off4] = out[off4] * (1 - a) + r * a;
              out[off4 + 1] = out[off4 + 1] * (1 - a) + gg * a;
              out[off4 + 2] = out[off4 + 2] * (1 - a) + bb * a;
            }
          }
        }
      }
    }
  }
  function material(src) {
    if (!cache.has(src))
      cache.set(src, {
        b: rgbOf(src),
        m: src.metalness,
        r: src.roughness,
        a: src.opacity,
        opacity: src.opacity,
        side: T.DoubleSide,
      });
    return cache.get(src);
  }
  return {
    canvas,
    material,
    resize,
    render,
    cpu: true,
    dispose() {
      cache.clear();
    },
  };
}
