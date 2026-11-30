import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { lessons } from "../server/learning-content.js";
import { learningChapters } from "../src/lib/learningCatalog.ts";

// The video ids come from the server's lesson content; this file never writes them.
const videoIds = lessons.flatMap((lesson) =>
  lesson.videoEmbedUrl
    ? [new URL(lesson.videoEmbedUrl).pathname.split("/").pop()]
    : [],
);

const srcFiles = readdirSync(new URL("../src/", import.meta.url), {
  recursive: true,
})
  .map(String)
  .filter((file) => /\.(ts|tsx|css|json)$/.test(file))
  .map((file) => ({
    file: file.replaceAll("\\", "/"),
    text: readFileSync(new URL("../src/" + file.replaceAll("\\", "/"), import.meta.url), "utf8"),
  }));

test("cada aula tem hasVideo igual à existência do vídeo no servidor", () => {
  assert.equal(learningChapters.length, lessons.length);
  for (const lesson of lessons) {
    const chapter = learningChapters.find((item) => item.id === lesson.id);
    assert.ok(chapter, "sem capítulo para " + lesson.id);
    assert.equal(chapter.hasVideo, Boolean(lesson.videoEmbedUrl), lesson.id);
  }
  assert.equal(videoIds.length, 7, "as 7 aulas devem ter vídeo no servidor");
});

test("o catálogo do navegador não guarda nenhuma URL de vídeo", () => {
  for (const chapter of learningChapters)
    assert.equal("videoEmbedUrl" in chapter, false, chapter.id);
});

test("nenhum id de vídeo aparece em src/", () => {
  for (const { file, text } of srcFiles)
    for (const id of videoIds)
      assert.ok(!text.includes(id), file + " traz um id de vídeo");
});

test("youtube-nocookie só aparece na validação e no player", () => {
  const allowed = new Set([
    "lib/learningCatalog.ts",
    "components/LearningVideo.tsx",
  ]);
  for (const { file, text } of srcFiles) {
    if (!text.includes("youtube-nocookie")) continue;
    assert.ok(allowed.has(file), file + " cita youtube-nocookie");
  }
});
