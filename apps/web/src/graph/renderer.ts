/**
 * WebGL2 renderer for large node-link graphs.
 * - Nodes: one instanced quad per node, shaded as a signed-distance circle with
 *   outline, alert halo and selection ring. One draw call for every node.
 * - Links: one line segment per link; backbone links get an animated dash that
 *   shows flow direction. One draw call for every link.
 */

const NODE_VS = `#version 300 es
in vec2 a_corner;
in vec2 a_pos;
in vec4 a_style;   // rgb, radius (css px)
in float a_flags;  // bit0 outline, bit1 halo, bit2 hidden, bit3 selected, bit4 dimmed
uniform vec2 u_viewport;  // device px
uniform float u_scale;
uniform vec2 u_translate; // css px
uniform float u_dpr;
out vec2 v_local;
out vec3 v_color;
out float v_flags;
out float v_r;
float bit(float f, float b) { return mod(floor(f / b), 2.0); }
void main() {
  float r = a_style.w * clamp(sqrt(u_scale), 0.6, 2.0) * u_dpr;
  float extent = r + 12.0 * u_dpr;
  vec2 screen = (a_pos * u_scale + u_translate) * u_dpr;
  vec2 p = screen + a_corner * extent;
  vec2 clip = p / u_viewport * 2.0 - 1.0;
  gl_Position = bit(a_flags, 4.0) > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip.x, -clip.y, 0.0, 1.0);
  v_local = a_corner * extent;
  v_color = a_style.rgb;
  v_flags = a_flags;
  v_r = r;
}`;

const NODE_FS = `#version 300 es
precision highp float;
in vec2 v_local;
in vec3 v_color;
in float v_flags;
in float v_r;
uniform vec3 u_ring;
uniform vec3 u_select;
uniform float u_dpr;
out vec4 o;
float bit(float f, float b) { return mod(floor(f / b), 2.0); }
vec4 over(vec4 top, vec4 bottom) { return top + bottom * (1.0 - top.a); }
float band(float d, float center, float halfWidth) {
  return 1.0 - smoothstep(halfWidth - 0.75 * u_dpr, halfWidth + 0.75 * u_dpr, abs(d - center));
}
void main() {
  float d = length(v_local);
  vec4 col = vec4(0.0);
  if (bit(v_flags, 2.0) > 0.5) {
    float h = band(d, v_r + 5.0 * u_dpr, 0.75 * u_dpr) * 0.6;
    col = over(vec4(v_color * h, h), col);
  }
  float fill = 1.0 - smoothstep(v_r - 0.75 * u_dpr, v_r + 0.75 * u_dpr, d);
  vec3 c = v_color;
  if (bit(v_flags, 1.0) > 0.5) {
    float inner = 1.0 - smoothstep(v_r - 2.25 * u_dpr, v_r - 0.75 * u_dpr, d);
    c = mix(u_ring, v_color, inner);
  }
  col = over(vec4(c * fill, fill), col);
  if (bit(v_flags, 8.0) > 0.5) {
    float s = band(d, v_r + 9.0 * u_dpr, 1.0 * u_dpr);
    col = over(vec4(u_select * s, s), col);
  }
  if (bit(v_flags, 16.0) > 0.5) col *= 0.22;
  if (col.a < 0.004) discard;
  o = col;
}`;

const LINE_VS = `#version 300 es
in vec2 a_pos;
in float a_dist;
in float a_kind;
uniform vec2 u_viewport;
uniform float u_scale;
uniform vec2 u_translate;
uniform float u_dpr;
out float v_dist;
out float v_kind;
void main() {
  vec2 screen = (a_pos * u_scale + u_translate) * u_dpr;
  vec2 clip = screen / u_viewport * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_dist = a_dist * u_scale;
  v_kind = a_kind;
}`;

const LINE_FS = `#version 300 es
precision highp float;
in float v_dist;
in float v_kind;
uniform vec3 u_link;
uniform vec3 u_accent;
uniform float u_time;
out vec4 o;
void main() {
  int k = int(v_kind + 0.5);
  vec4 c;
  if (k == 0) {
    float on = step(0.45, fract((v_dist - u_time * 40.0) / 12.0));
    float a = mix(0.25, 1.0, on);
    c = vec4(u_accent * a, a);
  } else if (k == 1) {
    c = vec4(u_link * 0.85, 0.85);
  } else if (k == 2) {
    c = vec4(u_link * 0.4, 0.4);
  } else if (k == 3) {
    c = vec4(u_accent, 1.0);
  } else {
    discard;
  }
  o = c;
}`;

export const LINE_HIGHLIGHT = 3;
export const LINE_HIDDEN = 4;

export interface View {
  scale: number;
  tx: number;
  ty: number;
  width: number; // css px
  height: number;
  dpr: number;
}

export interface Colors {
  ring: [number, number, number];
  link: [number, number, number];
  accent: [number, number, number];
  select: [number, number, number];
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const make = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.isContextLost() ? 'The WebGL context was lost.' : gl.getShaderInfoLog(s) || 'Shader compile failed.');
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program link failed');
  return p;
}

export class GraphRenderer {
  readonly gl: WebGL2RenderingContext;
  private nodeProg: WebGLProgram;
  private lineProg: WebGLProgram;
  private nodeVao: WebGLVertexArrayObject;
  private lineVao: WebGLVertexArrayObject;
  private posBuf: WebGLBuffer;
  private styleBuf: WebGLBuffer;
  private flagBuf: WebGLBuffer;
  private lineBuf: WebGLBuffer;
  private count = 0;
  private linkCount = 0;
  private links: Int32Array = new Int32Array(0);
  private lineData: Float32Array = new Float32Array(0);
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  drawCalls = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.nodeProg = compile(gl, NODE_VS, NODE_FS);
    this.lineProg = compile(gl, LINE_VS, LINE_FS);

    // Nodes: static corner quad + per-instance attributes.
    this.nodeVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.nodeVao);
    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.attr(this.nodeProg, 'a_corner', 2, 0);
    this.posBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    this.attr(this.nodeProg, 'a_pos', 2, 1);
    this.styleBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.styleBuf);
    this.attr(this.nodeProg, 'a_style', 4, 1);
    this.flagBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
    this.attr(this.nodeProg, 'a_flags', 1, 1);

    // Links: interleaved x, y, dist, kind per vertex.
    this.lineVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.lineVao);
    this.lineBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    const stride = 16;
    const loc = (n: string) => gl.getAttribLocation(this.lineProg, n);
    gl.enableVertexAttribArray(loc('a_pos'));
    gl.vertexAttribPointer(loc('a_pos'), 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc('a_dist'));
    gl.vertexAttribPointer(loc('a_dist'), 1, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(loc('a_kind'));
    gl.vertexAttribPointer(loc('a_kind'), 1, gl.FLOAT, false, stride, 12);
    gl.bindVertexArray(null);
  }

  private attr(prog: WebGLProgram, name: string, size: number, divisor: number) {
    const gl = this.gl;
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(loc, divisor);
  }

  private u(prog: WebGLProgram, name: string) {
    const key = (prog === this.nodeProg ? 'n:' : 'l:') + name;
    if (!this.uniforms.has(key)) this.uniforms.set(key, this.gl.getUniformLocation(prog, name));
    return this.uniforms.get(key)!;
  }

  setGraph(count: number, links: Int32Array) {
    this.count = count;
    this.links = links;
    this.linkCount = links.length / 2;
    this.lineData = new Float32Array(this.linkCount * 8);
  }

  /** Per-node style: rgb + radius (4 floats) and a flags float. */
  setNodeStyle(style: Float32Array, flags: Float32Array) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.styleBuf);
    gl.bufferData(gl.ARRAY_BUFFER, style, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
    gl.bufferData(gl.ARRAY_BUFFER, flags, gl.DYNAMIC_DRAW);
  }

  /** Uploads positions and rebuilds the link vertex buffer with the given per-link kinds. */
  setPositions(positions: Float32Array, lineKinds: Uint8Array) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
    const L = this.lineData;
    const links = this.links;
    for (let i = 0; i < this.linkCount; i++) {
      const s = links[i * 2]!;
      const t = links[i * 2 + 1]!;
      const x1 = positions[s * 2]!, y1 = positions[s * 2 + 1]!;
      const x2 = positions[t * 2]!, y2 = positions[t * 2 + 1]!;
      const k = lineKinds[i]!;
      const o = i * 8;
      L[o] = x1; L[o + 1] = y1; L[o + 2] = 0; L[o + 3] = k;
      L[o + 4] = x2; L[o + 5] = y2; L[o + 6] = Math.hypot(x2 - x1, y2 - y1); L[o + 7] = k;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, L, gl.DYNAMIC_DRAW);
  }

  render(view: View, colors: Colors, background: [number, number, number], time: number) {
    const gl = this.gl;
    const w = Math.round(view.width * view.dpr);
    const h = Math.round(view.height * view.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const common = (prog: WebGLProgram) => {
      gl.uniform2f(this.u(prog, 'u_viewport'), w, h);
      gl.uniform1f(this.u(prog, 'u_scale'), view.scale);
      gl.uniform2f(this.u(prog, 'u_translate'), view.tx, view.ty);
      gl.uniform1f(this.u(prog, 'u_dpr'), view.dpr);
    };

    gl.useProgram(this.lineProg);
    common(this.lineProg);
    gl.uniform3fv(this.u(this.lineProg, 'u_link'), colors.link);
    gl.uniform3fv(this.u(this.lineProg, 'u_accent'), colors.accent);
    gl.uniform1f(this.u(this.lineProg, 'u_time'), time);
    gl.bindVertexArray(this.lineVao);
    gl.drawArrays(gl.LINES, 0, this.linkCount * 2);

    gl.useProgram(this.nodeProg);
    common(this.nodeProg);
    gl.uniform3fv(this.u(this.nodeProg, 'u_ring'), colors.ring);
    gl.uniform3fv(this.u(this.nodeProg, 'u_select'), colors.select);
    gl.bindVertexArray(this.nodeVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
    this.drawCalls = 2;
  }

  /** Frees GPU resources but keeps the context, so the canvas can be reused (React remounts in development). */
  dispose() {
    const gl = this.gl;
    for (const b of [this.posBuf, this.styleBuf, this.flagBuf, this.lineBuf]) gl.deleteBuffer(b);
    gl.deleteVertexArray(this.nodeVao);
    gl.deleteVertexArray(this.lineVao);
    gl.deleteProgram(this.nodeProg);
    gl.deleteProgram(this.lineProg);
    this.uniforms.clear();
  }
}
