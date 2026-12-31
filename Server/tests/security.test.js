const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const http = require("node:http");

test("typing is limited to joined rooms and malformed events are ignored", async () => {
  const { initChatSocket } = require("../modules/chats/chat.socket");
  const handlers = {};
  const sent = [];
  const id = "1".repeat(24);
  const socket = {
    user: {userId:"test", exp:Math.floor(Date.now()/1000)+30},
    rooms:new Set(), join:room=>socket.rooms.add(room),
    on:(event,fn)=>{handlers[event]=fn},
    to:room=>({emit:event=>sent.push([room,event])}),
  };
  initChatSocket({use(){},on:(event,fn)=>fn(socket)});
  handlers.typing({chatId:id});
  assert.equal(sent.length,0);
  socket.join("chat:"+id);
  handlers.typing({chatId:id});
  handlers["stop-typing"]({chatId:id});
  assert.deepEqual(sent,[["chat:"+id,"typing"],["chat:"+id,"stop-typing"]]);
  handlers.typing(null);
  await handlers["send-message"](null);
  handlers.disconnect();
});
process.env.NODE_ENV = "test";
process.env.ALLOWED_ORIGINS = "http://localhost:8081";

test("production requires explicit independent secrets and HTTPS browser origins", () => {
  const run = overrides => spawnSync(process.execPath, ["-e", "require('./config/env')"], {
    cwd: require("node:path").resolve(__dirname, ".."),
    env: { ...process.env, NODE_ENV: "production", MONGODB_URI: "mongodb://localhost/test",
      JWT_ACCESS_SECRET: "a".repeat(40), JWT_REFRESH_SECRET: "b".repeat(40),
      JWT_VERIFICATION_SECRET: "c".repeat(40), ALLOWED_ORIGINS: "https://app.example",
      DISTANCE_MATRIX_GEOCODING_URL: "", ...overrides },
  }).status;
  assert.equal(run({}), 0);
  for (const bad of [{JWT_REFRESH_SECRET:""}, {JWT_ACCESS_SECRET:"short"},
    {JWT_ACCESS_SECRET:"b".repeat(40)}, {ALLOWED_ORIGINS:"*"},
    {ALLOWED_ORIGINS:"http://app.example"}, {MONGODB_URI:""}]) assert.notEqual(run(bad), 0);
});

test("browser origins, response headers and error privacy", async t => {
  const server = http.createServer(require("../app"));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const origin = process.env.ALLOWED_ORIGINS;
  const ok = await fetch(url + "/health", {headers:{origin}});
  assert.equal(ok.headers.get("access-control-allow-origin"), origin);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(url + "/health", {headers:{origin:"https://other.example"}})).status,403);
  const missing = await fetch(url + "/missing?example=private");
  assert.equal(missing.status,404);
  assert.doesNotMatch(await missing.text(), /private/);
  for (const body of ["{private", JSON.stringify({email:{value:"private"}})]) {
    const res = await fetch(url + "/api/auth/login", {method:"POST",headers:{"content-type":"application/json"},body});
    assert.equal(res.status,400);
    assert.doesNotMatch(await res.text(), /private/);
  }
});

test("listing discovery and detail hide private fields while mine retains editing data", async t => {
  const Item = require("../modules/items/item.model");
  const {getItems,getItemById,getMyItems} = require("../modules/items/item.controller");
  const item = {name:"Bike", owner:{username:"sam",email:"private"},status:"AVAILABLE",
    operationId:"private-id", operationHash:"private-hash",
    address:"private", phone:"private",pincode:"private",houseNumber:"private",city:"Pune",state:"MH",
    location:{coordinates:[73,18]}};
  const query = {
    select(fields){assert.equal(fields,"+operationId");return this},
    populate(){return this},skip(){return this},limit(){return this},sort(){return this},lean(){return [item]}
  };
  t.mock.method(Item,"find",()=>query);
  t.mock.method(Item,"countDocuments",async()=>1);
  t.mock.method(Item,"findById",()=>({...query,lean:()=>item}));
  const req = {query:{lat:"18",lng:"73",maxDistance:"5"},params:{id:"1"},user:{userId:"1"}};
  const call = async fn => {
    let result;
    await fn(req,{json:data=>{result=data}},err=>{throw err});
    return result.item || result.items[0];
  };
  for (const fn of [getItems,getItemById]) {
    const result = await call(fn);
    assert.doesNotMatch(JSON.stringify(result),/private|coordinates/);
    assert.equal(result.address,"Pune, MH");
    if (fn===getItems) assert.equal(result.distanceKm,0);
  }
  assert.equal((await call(getMyItems)).phone,"private");
});
