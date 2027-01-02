// Integer data textures updated a few rows at a time. three has no partial upload
// for a texture this size, so the GL texture is ours and handed to three as ready.
import * as THREE from "three";
type Kind = "rgba32ui" | "rgba16ui" | "rgba32f";
export class RawTexture {
  readonly texture: THREE.DataTexture;
  private readonly gl: WebGL2RenderingContext;
  private readonly handle: WebGLTexture;
  private readonly format: number;
  private readonly type: number;
  readonly bytes: number;
  /** The same bytes in a WebGPU buffer, kept in step, when there is a device to hold them. */
  readonly buffer: GPUBuffer | null = null;
  static device: GPUDevice | null = null;
  constructor(private readonly renderer: THREE.WebGLRenderer, kind: Kind, readonly width: number, readonly height: number) {
    const gl = (this.gl = renderer.getContext() as WebGL2RenderingContext);
    const [internal, format, type, size] = kind === "rgba32ui" ? [gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 16] : kind === "rgba16ui" ? [gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, 8] : [gl.RGBA32F, gl.RGBA, gl.FLOAT, 16];
    this.format = format; this.type = type; this.bytes = width * height * size;
    if (RawTexture.device) this.buffer = RawTexture.device.createBuffer({ size: this.bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.handle = gl.createTexture()!;
    renderer.state.bindTexture(gl.TEXTURE_2D, this.handle);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, width, height);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    this.texture = new THREE.DataTexture();
    const props = (renderer.properties as unknown as { get(t: unknown): Record<string, unknown> }).get(this.texture);
    props.__webglTexture = this.handle; props.__webglInit = true;
    renderer.state.unbindTexture();
  }
  /** Give it all back: something of another size takes its place. */
  free(): void { this.buffer?.destroy(); this.gl.deleteTexture(this.handle); }
  /** Write whole rows from `row`; `data` must be a multiple of the row length. */
  write(row: number, data: Uint32Array | Uint16Array | Float32Array): void {
    // Beyond the last row both cards would drop it and go on.
    if (row + data.length / 4 / this.width > this.height) throw new Error(`the rays' table has ${this.height} rows, and row ${row + data.length / 4 / this.width} was written`);
    if (this.buffer) RawTexture.device!.queue.writeBuffer(this.buffer, (row * this.width * this.bytes) / this.width / this.height, data as Uint32Array<ArrayBuffer>);
    const gl = this.gl;
    this.renderer.state.activeTexture(gl.TEXTURE0);
    this.renderer.state.bindTexture(gl.TEXTURE_2D, this.handle);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, this.width, data.length / 4 / this.width, this.format, this.type, data);
    this.renderer.state.unbindTexture();
  }
}
/** First-fit rows of an atlas: a tile takes a run of rows and gives it back when it goes. */
export class RowAllocator {
  private free: [number, number][];
  constructor(first: number, rows: number) { this.free = [[first, rows]]; }
  take(rows: number): number {
    const i = this.free.findIndex(([, n]) => n >= rows);
    if (i < 0) return -1;
    const run = this.free[i]!, at = run[0];
    if (run[1] === rows) this.free.splice(i, 1); else { run[0] += rows; run[1] -= rows; }
    return at;
  }
  give(at: number, rows: number): void {
    this.free.push([at, rows]);
    this.free.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < this.free.length; ) { const a = this.free[i - 1]!, b = this.free[i]!; if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.free.splice(i, 1); } else i++; }
  }
}
