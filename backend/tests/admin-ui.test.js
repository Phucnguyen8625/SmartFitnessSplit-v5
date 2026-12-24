const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "../admin/index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const section = (start, end) => script.slice(script.indexOf(start), script.indexOf(end, script.indexOf(start)));
const photos = JSON.parse(script.match(/const exercisePhotos = (\{[\s\S]*?\});/)[1]);

class Element {
  constructor(tag, text) {
    this.tag = tag;
    this.textContent = text;
    this.children = [];
    this.value = "";
    this.style = {};
  }
  replaceChildren() { this.children = []; }
  append(node) { this.children.push(node); node.parent = this; }
  remove() { this.parent.children = this.parent.children.filter((x) => x !== this); }
  querySelector(tag) { return this.children.find((x) => x.tag === tag); }
  get lastChild() { return this.children.at(-1); }
}
function el(parent, tag, text) {
  const n = new Element(tag, text);
  parent.append(n);
  return n;
}

test("Admin JS và ảnh mặc định cùng danh sách bài tập mobile", () => {
  new vm.Script(script);
  const sourcePath = path.join(__dirname, "../../mobile/src/data/exercisePhotos.js");
  // Docker builds only the backend. Compare both sets when testing the whole checkout.
  if (fs.existsSync(sourcePath)) {
    const mobile = fs.readFileSync(sourcePath, "utf8").replace("export const exercisePhotos", "const exercisePhotos");
    assert.deepEqual(photos, new Function(mobile + "\nreturn exercisePhotos")());
  }
  assert.equal(Object.keys(photos).length, 16);
  const renderPhotos = new Function("el", "exercisePhotos",
    section("function renderPhotos(", "function art(") + "\nreturn renderPhotos")(el, photos);
  const area = new Element("div");
  renderPhotos(area, { id: 1, name: "Pullup" }, true);
  assert.equal(area.children.length, 2);
  assert.deepEqual(area.children.map((img) => img.src), photos[1]);
  assert.equal(area.children[0].loading, "lazy");
  const image = "data:image/jpeg;base64,AAAA";
  renderPhotos(area, { id: 1, name: "Pullup", image });
  assert.deepEqual(area.children.map((img) => img.src), [image]);
  area.children[0].onerror();
  assert.deepEqual(area.children.map((img) => img.src), photos[1]);
  for (const img of [...area.children]) img.onerror();
  assert.equal(area.children[0].className, "photo-empty");
});

test("Mục thành viên chỉ hiện tài khoản và lọc trạng thái", () => {
  const nodes = Object.fromEntries(["members", "findUser", "accountFilter"].map(k => [k, new Element("div")]));
  const users = [
    { id: "one", name: "Nguyễn An", email: "a@example.com", username: "an", blocked: false },
    { id: "two", name: "Bình", email: "b@example.com", username: "binh", blocked: true },
  ];
  const actCalls = [];
  const view = new Function("$", "el", "users", "gridTable", "cells", "pageOf", "button", "act",
    "let userPage=0; " + section("const norm = ", "function renderPhotos(") +
    section("function showUsers()", "function gridTable(") +
    "\nreturn { showUsers };")(
    k => nodes[k], el, users,
    (p, headers) => { const table = el(p, "table"); el(table, "header", headers); return table; },
    (t, values) => { const tr = el(t, "tr"); values.forEach(v => el(tr, "td", v)); return tr; },
    rows => rows,
    (p, title, fn) => { const b = el(p, "button", title); b.click = fn; },
    (...args) => actCalls.push(args)
  );
  const rows = () => nodes.members.children[0].children.slice(1);
  view.showUsers();
  assert.equal(rows().length, 2);
  assert.deepEqual(rows()[0].lastChild.lastChild.children.map(b => b.textContent), ["Chỉnh sửa", "Khóa", "Xóa"]);
  rows()[0].lastChild.lastChild.children[1].click();
  assert.equal(actCalls[0][1], "block");
  nodes.accountFilter.value = "blocked";
  view.showUsers();
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].children[0].textContent, "binh");
  nodes.accountFilter.value = "";
  nodes.findUser.value = "nguyen an";
  view.showUsers();
  assert.equal(rows()[0].children[0].textContent, "an");
});

test("Admin chỉ quản lý hệ thống, không có tab theo dõi hoặc chỉnh lịch cá nhân", () => {
  for (const id of ["agenda", "feedback", "scheduleMember", "scheduleDetail", "plots", "queue", "notices"])
    assert.ok(!html.includes('id="' + id + '"'), id);
  for (const fn of ["calendar", "scheduleMembers", "scheduleList", "logs", "charts", "excel"])
    assert.ok(!script.includes("function " + fn + "("), fn);
  const nodes = Object.fromEntries(["stamp", "cards", "services", "beat"].map(k => [k, new Element("div")]));
  const dashboard = new Function("$", "el", "users", "c", "symbol", "animateNumber", "short", 
    section("function dashboard(", "async function lookup(") + "\nreturn dashboard")(
      k => nodes[k], (p,t,v) => { const n = el(p,t,v); n.style.setProperty = () => {}; return n; },
      [{ blocked: false }, { blocked: true }], { exercises: [{ active: true }, { active: false }] },
      () => {}, (n,v) => n.textContent = v, d => d);
  dashboard({today:"2026-12-18", database:"MySQL", weather:"Demo", telegram:false});
  assert.deepEqual(nodes.cards.children.map(n => n.children[1].textContent), [2, 1, 1, 1]);
});
