// Direct WASM loader — bypasses the wasm-bindgen JS glue which Vite cannot resolve.
// The compiled wasm imports __wbindgen_string_new / __wbindgen_uint8_array_new
// from module "wbg". We provide those in the import object and instantiate the
// binary directly via WebAssembly.instantiate.
// The wasm binary is served as a raw file from /pkg/ (no Vite transform).

const WASM_URL = '/pkg/artificial_life_detector_bg.wasm';

const wasmImports: Record<string, Record<string, any>> = {
  wbg: {
    __wbindgen_string_new: (ptr: number, len: number): string => {
      return new TextDecoder('utf-8').decode(
        new Uint8Array(wasmMemory.buffer, ptr, len)
      );
    },
    __wbindgen_uint8_array_new: (ptr: number, len: number): Uint8Array => {
      return new Uint8Array(wasmMemory.buffer, ptr, len).slice();
    },
  },
};

let wasmMemory: WebAssembly.Memory;
let wasmInstance: any;

export async function initWasm(): Promise<any> {
  if (wasmInstance) return wasmInstance;
  const response = await fetch(WASM_URL);
  if (!response.ok) {
    throw new Error(`Failed to load wasm: ${response.status} ${response.statusText}`);
  }
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, wasmImports);
  wasmMemory = instance.exports.memory as WebAssembly.Memory;
  wasmInstance = instance.exports;
  return wasmInstance;
}
