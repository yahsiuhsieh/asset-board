import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("../../", import.meta.url));

export function loadTs(path, { mocks = {}, globals = {}, require: customRequire } = {}) {
  const modules = new Map();

  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;

    const source = readFileSync(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022
      }
    });
    const module = { exports: {} };
    modules.set(filename, module);

    vm.runInNewContext(outputText, {
      Date,
      Intl,
      URL,
      URLSearchParams,
      fetch: async () => { throw new Error("Unexpected fetch call."); },
      exports: module.exports,
      module,
      ...globals,
      require(specifier) {
        if (Object.hasOwn(mocks, specifier)) return mocks[specifier];
        if (customRequire) return customRequire(specifier);

        const base = specifier.startsWith("@/") ? resolve(root, specifier.slice(2))
          : specifier.startsWith("./") || specifier.startsWith("../")
            ? resolve(dirname(filename), specifier)
            : null;
        const dependency = base && [base + ".ts", base + ".tsx", base + "/index.ts"].find(existsSync);
        if (dependency) return load(dependency);
        throw new Error(`Unexpected import in test module: ${specifier}`);
      }
    }, { filename });

    return module.exports;
  }

  return load(resolve(root, path));
}
