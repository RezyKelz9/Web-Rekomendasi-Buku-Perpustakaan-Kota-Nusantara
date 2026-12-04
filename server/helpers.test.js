import test from "node:test";
import assert from "node:assert/strict";
import { isDosenAccount, isDosenEmail, susScore } from "./helpers.js";

test("susScore menjangkau 0-100", () => {
  assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
  assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
});

test("email dosen wajib domain mercbuana", () => {
  assert.equal(isDosenAccount("Dosen/Pengajar"), true);
  assert.equal(isDosenEmail("dosen@mercbuana.ac.id"), true);
  assert.equal(isDosenEmail("Dosen@Mercbuana.AC.ID"), true);
  assert.equal(isDosenEmail("dosen@mercbuana.ac.id.evil.com"), false);
  assert.equal(isDosenEmail("dosen@gmail.com"), false);
});
