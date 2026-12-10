import assert from "node:assert/strict";
import test from "node:test";
import { loadTs } from "./support/load-ts.mjs";

function deployedScenes(metadata) {
  const { getPortfolioScene } = loadTs("lib/portfolio-scenes.ts", {
    mocks: {
      "node:fs/promises": {},
      "node:path": {},
      "@/lib/supabase/server": {
        createServerSupabaseClient: () => ({ storage: { from(bucket) {
          assert.equal(bucket, "property-photos");
          return { async info(key) {
            assert.equal(key, "fixture/aerial/home.webp");
            return { data: { metadata } };
          } };
        } } })
      }
    }
  });
  return getPortfolioScene;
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


test("photo signing batches new paths and reuses URLs only within their lifetime", async () => {
  let now = 0;
  const requests = [];
  const { getSignedPropertyPhotoUrls } = loadTs("lib/property-photos.ts", {
    globals: { Date: { now: () => now } },
    mocks: {
      "@/lib/supabase/server": {
        createServerSupabaseClient: () => ({ storage: { from() {
          return {
            async createSignedUrls(paths, lifetime) {
              requests.push({ paths: Array.from(paths), lifetime });
              return { data: paths.map(path => ({ path, signedUrl: path + "?" + now })) };
            },
            async createSignedUrl(path, lifetime) {
              requests.push({ paths: [path], lifetime });
              return { data: { signedUrl: path + "?" + now } };
            }
          };
        } } })
      }
    }
  });

  await getSignedPropertyPhotoUrls(["a", "b", "a"]);
  now = 30 * 60 * 1000;
  assert.equal((await getSignedPropertyPhotoUrls(["a"])).get("a"), "a?0");
  now = 50 * 60 * 1000;
  assert.equal((await getSignedPropertyPhotoUrls(["a"])).get("a"), "a?3000000");
  assert.deepEqual(requests, [{ paths: ["a", "b"], lifetime: 3600 }, { paths: ["a"], lifetime: 3600 }]);
});
