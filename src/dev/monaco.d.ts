// The insides of Monaco that the type check uses: they come without types of their own.
declare module "monaco-editor/languages/features/typescript/lib/typescriptServices.js" { export const typescript: unknown; }
declare module "monaco-editor/languages/features/typescript/lib/lib.js" { export const libFileMap: Record<string, string>; }
declare module "monaco-editor/editor/editor.worker.js?worker" { const W: new () => Worker; export default W; }
declare module "monaco-editor/languages/features/typescript/ts.worker.js?worker" { const W: new () => Worker; export default W; }
