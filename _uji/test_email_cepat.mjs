import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const E = createRequire(import.meta.url)("../kasir/email-cepat.js");

test("lengkapi: nama depan + akhiran, satu @ saja", () => {
  assert.equal(E.lengkapi("rina.putri", "gmail.com"), "rina.putri@gmail.com");
  assert.equal(E.lengkapi("rina.putri@", "gmail.com"), "rina.putri@gmail.com");
  assert.equal(E.lengkapi("rina.putri@gm", "gmail.com"), "rina.putri@gmail.com");
  assert.equal(E.lengkapi("  Rina.Putri@yahoo.com ", "gmail.com"), "rina.putri@gmail.com");
  assert.equal(E.lengkapi("", "gmail.com"), "");
  assert.equal(E.lengkapi("@", "gmail.com"), "");
});

test("akhiran: muncul saat nama depan diketik, hilang saat domain sudah lengkap", () => {
  assert.deepEqual(E.akhiran(""), []);
  assert.deepEqual(E.akhiran("rina"), ["gmail.com", "yahoo.com", "icloud.com", "outlook.com"]);
  assert.deepEqual(E.akhiran("rina@"), ["gmail.com", "yahoo.com", "icloud.com", "outlook.com"]);
  assert.deepEqual(E.akhiran("rina@y"), ["yahoo.com"]);
  assert.deepEqual(E.akhiran("rina@gmail.com"), []);
  assert.deepEqual(E.akhiran("rina@kantor.co.id"), []);
  assert.deepEqual(E.akhiran("rina putri"), []); // spasi: bukan email, jangan ditawari
});

test("tebak: salah ketik domain umum ditebak", () => {
  for (const [salah, benar] of [
    ["rina@gmial.com", "rina@gmail.com"], ["rina@gmai.com", "rina@gmail.com"],
    ["rina@gmail.co", "rina@gmail.com"], ["rina@gmail.con", "rina@gmail.com"],
    ["rina@gmil.com", "rina@gmail.com"], ["rina@yaho.com", "rina@yahoo.com"],
    ["rina@yahoo.co.di", "rina@yahoo.co.id"], ["rina@icloud.co", "rina@icloud.com"],
    ["rina@hotmial.com", "rina@hotmail.com"], ["Rina@GMIAL.COM", "rina@gmail.com"],
  ]) assert.equal(E.tebak(salah), benar, salah);
});

test("tebak: alamat benar atau domain asing tidak diganggu", () => {
  for (const ok of ["rina@gmail.com", "rina@yahoo.co.id", "rina@kantor.co.id", "rina@unmul.ac.id",
    "rina@proton.me", "rina", "rina@", "", "rina@gmail"]) assert.equal(E.tebak(ok), null, ok);
});
