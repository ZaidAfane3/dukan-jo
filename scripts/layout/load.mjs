/* Loads the project's own TypeScript in plain Node, for the layout check's sample data (seed.mjs): the same code the
   site runs, turned to JavaScript by the TypeScript the project already has. Style files are left out. */
import Module, { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

export function loader(root) {
  const require = createRequire(path.join(root, "package.json"));
  const ts = require("typescript");
  const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
  const own = (m, file) => m._compile(ts.transpileModule(readFileSync(file, "utf8"), { fileName: file, compilerOptions }).outputText, file);
  Module._extensions[".ts"] = own;
  Module._extensions[".tsx"] = own;
  Module._extensions[".css"] = () => {};
  const resolve = Module._resolveFilename;
  Module._resolveFilename = (name, ...rest) => resolve(name.startsWith("@/") ? path.join(root, name.slice(2)) : name, ...rest);
  return (file) => require(path.join(root, file));
}
