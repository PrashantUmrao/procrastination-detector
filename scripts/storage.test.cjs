/* eslint-disable @typescript-eslint/no-require-imports -- The isolated test loader intercepts CommonJS imports. */
/* Run with node --test scripts/storage.test.cjs. Requires mongod on PATH. */
const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const Module = require("node:module");
const ts = require("typescript");
const mongoose = require("mongoose");

test("private dashboard storage on an isolated replica set", { timeout: 120000 }, async t => {
  const reservation = net.createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const host = "127.0.0.1:" + port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "procrasti-test-"));
  const uri = "mongodb://" + host + "/storage_test?replicaSet=test";
  process.env.MONGODB_URI = uri;
  let child;
  async function start() {
    child = spawn("mongod", ["--bind_ip", "127.0.0.1", "--port", String(port), "--dbpath", dir,
      "--replSet", "test", "--logpath", path.join(dir, "mongod.log"), "--logappend"], { windowsHide: true, stdio: "ignore" });
    await once(child, "spawn");
    const probe = new mongoose.mongo.MongoClient("mongodb://" + host + "/?directConnection=true", { serverSelectionTimeoutMS: 8000 });
    try {
      await probe.connect();
      const admin = probe.db("admin");
      try { await admin.command({ replSetInitiate: { _id: "test", members: [{ _id: 0, host }] } }); }
      catch (e) { if (e.code !== 23) throw e; }
      for (let i = 0; i < 100; i++) {
        if ((await admin.command({ hello: 1 })).isWritablePrimary) return;
        await new Promise(r => setTimeout(r, 100));
      }
      throw new Error("Test replica failed to elect primary");
    } finally { await probe.close(); }
  }
  async function stop() {
    if (!child || child.exitCode !== null) return;
    const exited = once(child, "exit");
    const admin = new mongoose.mongo.MongoClient("mongodb://" + host + "/?directConnection=true", { serverSelectionTimeoutMS: 2000 });
    try { await admin.db("admin").command({ shutdown: 1, force: true }); }
    catch (e) { if (!(e instanceof mongoose.mongo.MongoNetworkError)) child.kill(); }
    finally { await admin.close(); }
    await exited;
  }
  t.after(async () => { await mongoose.disconnect(); await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  // Only the identity provider and Next request cache are substituted in this test process.
  let identity = null;
  const load = Module._load;
  mock.method(Module, "_load", function(id, ...args) {
    if (id === "@clerk/nextjs/server") return {
      auth: async () => ({ userId: identity }),
      currentUser: async () => ({ id: identity, emailAddresses: [{ emailAddress: identity + "@example.invalid" }] }),
    };
    if (id === "next/cache") return { cacheLife() {}, cacheTag() {}, revalidateTag() {} };
    if (id.startsWith("@/")) id = path.resolve(__dirname, "../src", id.slice(2));
    return load.call(this, id, ...args);
  });
  require.extensions[".ts"] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, file);

  const routes = ["tasks", "habits", "dashboard", "anti-procrastination/insights"].map(n => require("../src/app/api/" + n + "/route.ts"));
  const items = ["tasks", "habits"].map(n => require("../src/app/api/" + n + "/[id]/route.ts"));
  const request = body => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
  const context = id => ({ params: Promise.resolve({ id }) });
  for (const r of routes) assert.equal((await r.GET()).status, 401);
  identity = "test-owner";
  const failures = await Promise.all(routes.map(r => r.GET()));
  assert.deepEqual(failures.map(r => r.status), [503,503,503,503]);
  await start();
  const { dbConnect } = require("../src/lib/mongodb.ts");
  const clients = await Promise.all(Array.from({ length: 16 }, dbConnect));
  assert.equal(new Set(clients).size, 1);
  await mongoose.model("User").init();
  const initial = await Promise.all(routes.map(r => r.GET()));
  assert.deepEqual(initial.map(r => r.status), [200,200,200,200]);
  assert.equal(await mongoose.model("User").countDocuments(), 1);
  for (const r of initial.slice(0,2)) assert.deepEqual(await r.json(), []);
  const empty = await initial[2].json();
  assert.equal(empty.procrastinationScore, null);
  assert.equal(empty.aiInsights.antiProcrastinationScore, null);
  assert(empty.productivityTrends.every(day => day.averageFocusScore === null && day.antiProcrastinationScore === null));
  const ids = [];
  for (const [i,r] of routes.slice(0,2).entries()) {
    const created = await r.POST(request({ title: "Integration test" }));
    assert.equal(created.status, 200);
    const { _id } = await created.json();
    ids.push(_id);
    const patch = i ? { completedToday: true } : { completed: true };
    const results = await Promise.all([1,2].map(() => items[i].PATCH(request(patch), context(_id))));
    assert.deepEqual(results.map(r => r.status), [200,200]);
    let record = (await (await r.GET()).json())[0];
    if (i) assert.equal(record.streak, 1);
    else assert.equal(record.completed, true);
    const key = i ? "habits" : "tasks";
    assert.equal((await r.PUT(request({ [key]: [{ _id, displayOrder: 2 }] }))).status, 200);
    assert.equal((await r.PUT(request({ [key]: [{ _id, displayOrder: 8 }, { _id: new mongoose.Types.ObjectId().toString(), displayOrder: 1 }] }))).status, 409);
    record = (await (await r.GET()).json())[0];
    assert.equal(record.displayOrder, 2);
    identity = "test-other";
    assert.deepEqual(await (await r.GET()).json(), []);
    assert.equal((await items[i].PATCH(request(patch), context(_id))).status, 404);
    assert.equal((await items[i].DELETE(request({}), context(_id))).status, 404);
    identity = "test-owner";
  }
  const extra = await (await routes[1].POST(request({ title: "Routine edit fixture" }))).json();
  const save = { habits: [{ id: ids[1], displayOrder: 0 }], deletedIds: [extra._id], edits: [{ id: ids[1], title: "Edited routine" }] };
  const missing = new mongoose.Types.ObjectId().toString();
  assert.equal((await routes[1].PUT(request({ ...save, habits: [...save.habits, { id: missing, displayOrder: 1 }] }))).status, 409);
  assert.equal((await (await routes[1].GET()).json()).length, 2);
  assert.equal((await routes[1].PUT(request(save))).status, 200);
  assert.equal((await (await routes[1].GET()).json())[0].title, "Edited routine");
  const startedAt = new Date(Date.now() - 60000).toISOString();
  const endedAt = new Date().toISOString();
  const period = { startedAt, endedAt };
  const sessionRoutes = [
    ["focus-sessions", { ...period, mission: "Test", type: "focus", completed: true, duration: 60 }, "FocusSession"],
    ["lock-in", { ...period, mission: "Test", lockDuration: 60, focusTime: 60 }, "LockInSession"],
    ["flow-history", { ...period, duration: 60, sessions: 1 }, "FlowHistory"],
    ["anti-procrastination/session", { ...period, mission: "Test", sessionId: "test-only", sessionStatus: "completed", focusDuration: 60, remainingDuration: 0 }, "AntiProcrastinationSession"],
  ];
  for (const [route, body, model] of sessionRoutes) {
    const handler = require("../src/app/api/" + route + "/route.ts");
    identity = null;
    assert.equal((await handler.POST(request(body))).status, 401);
    identity = "test-owner";
    assert.equal((await handler.POST(request({}))).status, 400);
    const saved = await Promise.all([1, 2].map(() => handler.POST(request(body))));
    assert.deepEqual(saved.map(r => r.status), [200, 200]);
    assert.equal(await mongoose.model(model).countDocuments({ userId: identity }), 1);
    if (route === "anti-procrastination/session") {
      assert.equal((await handler.POST(request({ ...body, sessionStatus: "active" }))).status, 409);
    }
  }
  for (const route of ["analytics/monthly", "analytics/weekly", "analytics/trends", "analytics/heatmap", "focus-sessions/stats", "lock-in/stats"]) {
    const handler = require("../src/app/api/" + route + "/route.ts");
    identity = null;
    assert.equal((await handler.GET()).status, 401);
    identity = "test-owner";
    assert.equal((await handler.GET()).status, 200);
  }
  const dashboard = await (await routes[2].GET()).json();
  assert.equal(dashboard.procrastinationScore, 0);
  assert.equal(dashboard.aiInsights.totalCompleted, 1);
  assert.deepEqual(dashboard.aiInsights, await (await routes[3].GET()).json());
  await mongoose.model("User").updateOne({ clerkId: identity }, { $set: { productionClerkId: "test-migrated-owner" } });
  const priorKey = process.env.CLERK_SECRET_KEY;
  process.env.CLERK_SECRET_KEY = "sk_live_test_fixture";
  identity = "test-migrated-owner";
  assert.equal((await (await routes[0].GET()).json())[0]._id, ids[0]);
  identity = "test-owner";
  if (priorKey === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = priorKey;
  await stop();
  assert.equal((await routes[0].GET()).status, 503);
  await start();
  for (const [i,r] of routes.slice(0,2).entries()) {
    assert.equal((await (await r.GET()).json())[0]._id, ids[i]);
    assert.equal((await items[i].DELETE(request({}), context(ids[i]))).status, 200);
    assert.deepEqual(await (await r.GET()).json(), []);
  }
});
