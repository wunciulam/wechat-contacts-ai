import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CHAT_IMAGES,
  appendChatImages,
} from "../services/chatImageBatch.ts";

test("chat screenshot batch keeps at least 20 images and reports overflow instead of truncating silently", () => {
  const twentyOne = Array.from({ length: 21 }, (_, index) => index);
  const result = appendChatImages([], twentyOne);
  assert.equal(MAX_CHAT_IMAGES, 20);
  assert.equal(result.files.length, 20);
  assert.equal(result.accepted, 20);
  assert.equal(result.rejected, 1);

  const partial = appendChatImages([1, 2, 3], [4, 5, 6], 5);
  assert.deepEqual(partial.files, [1, 2, 3, 4, 5]);
  assert.equal(partial.rejected, 1);
});
