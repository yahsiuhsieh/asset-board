import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../lib/portfolio-scenes.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
});

function deployedScenes(metadata) {
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      if (name === "node:fs/promises" || name === "node:path") return {};
      assert.equal(name, "@/lib/supabase/server");
      return { createServerSupabaseClient: () => ({ storage: { from(bucket) {
        assert.equal(bucket, "property-photos");
        return { async info(key) {
          assert.equal(key, "fixture/aerial/home.webp");
          return { data: { metadata } };
        } };
      } } }) };
    }
  });
  return exports.getPortfolioScene;
}

const property = { latitude: 34, longitude: -117,
  coverPhoto: { storagePath: "fixture/aerial/home.webp", signedUrl: "https://example.invalid/signed-image" }
};

test("a deployed aerial uses its private cover and camera framing without local files", async () => {
  const framing = { aspect: 3.25, x: 0.41, y: 0.55, credit: "Fixture imagery" };
  const scene = await deployedScenes(framing)(property);
  assert.deepEqual({ ...scene }, { ...framing, src: property.coverPhoto.signedUrl });
});

test("incomplete aerial metadata leaves the signed cover available as a regular photo", async () => {
  const scene = await deployedScenes({ aspect: 3, x: 2, y: 0.5, credit: "" })(property);
  assert.equal(scene, null);
});
