import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groups, stationInfo } from '../src/catalog.js';
import { transform, pose } from '../src/motion.js';

const file = path => readFileSync(new URL('../' + path, import.meta.url));
const raw = file('assets/wheel5.glb');
const end = 20 + raw.readUInt32LE(12);
const doc = JSON.parse(raw.subarray(20, end));
const byRole = role => doc.nodes.filter(n => n.extras.role === role);
const one = role => byRole(role)[0];
const radians = d => d * Math.PI / 180;
const near = (x, y, tol = 1e-6) => assert.ok(Math.abs(x-y) <= tol, x + ' vs ' + y);
const avg = a => a.reduce((s, n) => s+n, 0)/a.length;
const cache = new Map();
function vertices(n) {
  if (cache.has(n)) return cache.get(n);
  const p = doc.meshes[n.mesh].primitives[0];
  const a = doc.accessors[p.attributes.POSITION];
  const v = doc.bufferViews[a.bufferView];
  assert.equal(a.type, 'VEC3');
  assert.equal(a.componentType, 5126);
  assert.equal(p.indices, undefined);
  assert(!n.matrix && !n.translation && !n.rotation && !n.scale && !v.byteStride);
  const start = end + 8 + v.byteOffset + (a.byteOffset || 0);
  const points = Array.from({length:a.count}, (_,i) =>
    [0,1,2].map(j => raw.readFloatLE(start + 12*i + 4*j)));
  cache.set(n, points);
  return points;
}
const wrap = d => (d % 360 + 360) % 360;
const axis = pts => wrap(Math.atan2(avg(pts.map(p=>p[1])),avg(pts.map(p=>p[0]))) * 180 / Math.PI);
const diff = (a,b) => Math.abs(wrap(a - b + 180) - 180);
const limits = (pts,k) => [Math.min(...pts.map(p=>p[k])),Math.max(...pts.map(p=>p[k]))];
const radius = p => Math.hypot(p[0],p[1]);

test('MIT accompanies the generator, standalone HTML and embedded GLB', () => {
  const license = file('LICENSE').toString().replaceAll('\r\n','\n');
  assert.equal(JSON.parse(file('package.json')).license, 'MIT');
  assert.equal(doc.asset.extras.license, 'MIT');
  assert.equal(doc.asset.extras.licenseText,license);
  assert.ok(license.includes(doc.asset.copyright));
  const page = file('index.html').toString().replaceAll('\r\n','\n');
  assert.ok(page.includes(license));
  assert.ok(page.includes(file('THIRD_PARTY_LICENSES.txt').toString().replaceAll('\r\n','\n')));
});

const start = 180, datum = 0.33, rim = 0.45;
const stations = [2, 3, 4];
const expected = i => wrap(start - (i-1)*45);

test('each GLB node belongs to one catalogue entry and the scene is self-contained', () => {
  assert.equal(doc.nodes.length, 48);
  assert.equal(new Set(doc.nodes.map(n=>n.name)).size,doc.nodes.length);
  assert.equal(doc.scenes.length,1);
  assert.deepEqual(doc.scenes[0].nodes, doc.nodes.map((_,i)=>i));
  assert.equal(doc.images,undefined);
  assert.equal(doc.buffers.length,1);
  assert.equal(doc.buffers[0].uri,undefined);
  for (const {extras:m} of doc.nodes) {
    const matched = groups.filter(g=>g.roles.includes(m.role));
    assert.equal(matched.length,1);
    const [entry] = matched;
    assert.ok([entry.id,...(entry.related ?? [])].includes(m.partId));
    assert.ok(Object.keys(m).every(k=>['partId','role','station','side','index','angle'].includes(k)));
  }
  for (const n of doc.nodes) assert.ok(vertices(n).every(p=>p.every(Number.isFinite)));
  assert.deepEqual(groups.map(g=>doc.nodes.filter(n=>g.roles.includes(n.extras.role)).length),[3, 3, 7, 8, 16, 3, 2, 6]);
  assert.deepEqual(byRole('sample').map(n=>n.extras.station),stations);
});

function local(n, angle=n.extras.angle) {
  const a = radians(angle);
  return vertices(n).map(([x,y,z])=>[
    x*Math.cos(a)+y*Math.sin(a), y*Math.cos(a)-x*Math.sin(a), z
  ]);
}

test('measure each pocket, its seat, both feet and all eight dividers from vertices', () => {
  const pockets = byRole('pocket');
  assert.equal(pockets.length,8);
  for (const [i,n] of pockets.entries()) {
    const a = expected(i+1);
    assert.equal(n.extras.station,i+1);
    assert.equal(stationInfo(i+1).angle,a);
    assert.equal(n.extras.angle,a);
    const middle = axis(vertices(n).slice(0,72));
    near(diff(middle,a),0,1e-5);
    near(diff(axis(vertices(byRole('divider')[i])),a-22.5),0,1e-5);
    const wall = local(n);
    const box = j=>wall.slice(j*36,(j+1)*36);
    const seat = limits(box(2),0);
    near(seat[1],datum-.022);
    for (let j=0;j<2;j++) {
      near(limits(box(j),0)[0],seat[1]);
      near(Math.min(...box(j).map(p=>Math.abs(p[1]))),.022);
      near(limits(box(j+3),0)[0],seat[0]);
      near(limits(box(j+3),0)[1],seat[1]);
      const feet = box(3+j).map(p=>Math.abs(p[2]));
      near(Math.min(...feet),.040);
      near(Math.max(...feet),.048);
    }
    for (let beat=0; beat<8; beat++) {
      const t = transform(n.extras,0,{...pose(0),turn:-45*beat});
      near(diff(middle+t.spin*180/Math.PI,expected(i+1+beat)),0,1e-5);
    }
  }
  for (const n of byRole('sample')) {
    const pts = local(n);
    near(limits(pts,0)[0],datum-.022);
    near(limits(pts,0)[1],datum+.066);
    assert.ok(pts.every(p=>Math.abs(p[1])<.022 && Math.abs(p[2])<.04));
    near((limits(pts,1)[0]+limits(pts,1)[1])/2,0);
  }
});

test('window centres coincide with the pockets and the cheeks meet the supports', () => {
  assert.deepEqual(byRole('plate').map(n=>n.extras.side),[-1,1]);
  for (const n of byRole('plate')) {
    const pts = vertices(n);
    const axial = pts.map(p=>p[2]*n.extras.side);
    near(Math.min(...axial),.048);
    near(Math.max(...axial),.062);
    near(Math.min(...pts.map(radius)),rim*.28);
    near(Math.max(...pts.map(radius)),rim);
    const spokes=pts.slice(2*128*24);
    assert.equal(spokes.length,8*108);
    for (let i=0;i<8;i++) near(diff(axis(spokes.slice(108*i,108*i+108)),22.5+45*i),0,1e-5);
  }
  for (const n of byRole('divider')) near(Math.max(...vertices(n).map(p=>Math.abs(p[2]))),.048);
  near(Math.max(...vertices(one('shaft')).map(radius)),.045);
  near(Math.min(...vertices(one('hub')).map(radius)),.045);
  near(Math.max(...vertices(one('hub')).map(radius)),rim*.28);
});

const primitiveCache = new Map();
function boxes(n,k,state) {
  const m = transform(n.extras,k,state);
  const a = radians(n.extras.angle ?? (n.extras.role==='divider' ? expected(n.extras.index)-22.5 : 0));
  if (!primitiveCache.has(n)) {
    const src = vertices(n);
    const count = 36;
    assert.equal(src.length%count,0);
    const pieces = [];
    for(let i=0;i<src.length;i+=count){
      const local = src.slice(i,i+count).map(([x,y,z])=>
        [x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a),z]);
      const intervals=[0,1,2].map(j=>limits(local,j));
      pieces.push({c:intervals.map(([v,w])=>(v+w)/2),h:intervals.map(([v,w])=>(w-v)/2)});
    }
    primitiveCache.set(n,pieces);
  }
  const cs = Math.cos(m.spin+a), sn = Math.sin(m.spin+a);
  return primitiveCache.get(n).map(({c:[u,v,z],h:[hx,hy,hz]})=>({
    x:m.xyz[0]+u*m.stretch*cs-v*sn, y:m.xyz[1]+u*m.stretch*sn+v*cs, z:z+m.xyz[2],
    hx:hx*m.stretch, hy, hz, cs, sn, name:n.name,
  }));
}
function clash(a,b) {
  const eps = 2e-7;
  if (Math.abs(a.z-b.z) >= a.hz+b.hz-eps) return false;
  const dx=b.x-a.x, dy=b.y-a.y;
  const c=Math.abs(a.cs*b.cs+a.sn*b.sn),s=Math.abs(a.sn*b.cs-a.cs*b.sn);
  return Math.abs(dx*a.cs+dy*a.sn)<a.hx+c*b.hx+s*b.hy-eps &&
    Math.abs(dy*a.cs-dx*a.sn)<a.hy+s*b.hx+c*b.hy-eps &&
    Math.abs(dx*b.cs+dy*b.sn)<b.hx+c*a.hx+s*a.hy-eps &&
    Math.abs(dy*b.cs-dx*b.sn)<b.hy+s*a.hx+c*a.hy-eps;
}

// The test uses the moving parts' oriented boxes, with touching faces allowed.
const inspected = ["pocket", "divider", "sample", "strip"];
function checkGeometry(k,state) {
  const pieces = inspected.flatMap(role=>byRole(role).flatMap(n=>boxes(n,k,state)));
  for (let i=0;i<pieces.length;i++) {
    for (let j=0;j<i;j++) {
      const a = pieces[i], b = pieces[j];
      if (clash(a,b)) assert.fail(a.name+' intersects '+b.name+' at '+JSON.stringify({k,state}));
    }
  }
}

test('101 disassembly positions, matched fasteners and separated rotor parts', () => {
  assert.throws(()=>transform(one('hub').extras,.5,pose(0)),RangeError);
  for (let j=0;j<=100;j++) {
    const k=j/100;
    checkGeometry(k,null);
    const get=role=>transform(one(role).extras,k).xyz;
    const plateZ = byRole('plate').map(n=>transform(n.extras,k).xyz[2]);
    near(plateZ[0],-plateZ[1]);
    if (k) assert.ok(get('shaft')[2]>get('hub')[2] && plateZ[1]>get('shaft')[2]);
    for(const n of byRole('pocket')) {
      const cap=byRole('caps').find(m=>m.extras.station===n.extras.station);
      assert.deepEqual(transform(n.extras,k),transform(cap.extras,k));
    }
    for(const n of doc.nodes) {
      const m=transform(n.extras,k);
      assert.ok([...m.xyz,m.spin,m.stretch].every(Number.isFinite));
    }

  }
});

test('naming a destination does not light its port during a turn', () => {
  const state = pose(.341);
  assert.equal(state.label, '转至 03');
  assert.equal(state.station, null);
});

test('the active station matches the tracked pocket in full and detail playback', () => {
  const pocket = byRole('pocket').find(n => n.extras.station === stations[0]);
  const angle = axis(vertices(pocket).slice(0, 72));
  for (const slow of [false, true]) {
    for (let j = 0; j <= 1000; j++) {
      const state = pose(j / 1000, slow);
      if (!Number.isInteger(state.turn / 45)) {
        assert.equal(state.station, null);
        continue;
      }
      assert.equal(state.station, stations[0] - state.turn / 45);
      const {spin} = transform(pocket.extras, 0, state);
      near(diff(angle + spin * 180 / Math.PI, stationInfo(state.station).angle), 0, 1e-5);
    }
  }
  assert.equal(pose(1).station, 4);
});

for (const slow of [false,true]) test((slow?'Detail':'Full')+' motion along 1001 positions', () => {
  let previous = 0;
  const dwells = new Set();
  for(let j=0;j<=1000;j++) {
    const state=pose(j/1000,slow);
    assert.ok(state.label.length>0);
    assert.ok(state.turn<=previous && state.turn>=-90-1e-6);
    previous=state.turn;
    if (Number.isInteger(state.turn/45)) dwells.add(state.turn);
    for(const n of doc.nodes) {
      const t=transform(n.extras,0,state);
      assert.ok([...t.xyz,t.spin,t.stretch].every(Number.isFinite));
    }
    checkGeometry(0,state);
    for (const blade of byRole('blade')) {
      const m=transform(blade.extras,0,state);
      near(m.spin,0);
      const a=radians(blade.extras.angle);
      const shift=m.xyz[0]*Math.cos(a)+m.xyz[1]*Math.sin(a);
      assert.ok(Math.hypot(...m.xyz)<=.023001);
      near(m.xyz[0]*Math.sin(a),m.xyz[1]*Math.cos(a));
      const i=blade.extras.index;
      if (i===2) near(shift,0);
      else {
        near(shift,i===1 ? -state.right : -state.left);
        if (shift<0) near(state.turn,i===1 ? -90 : 0);
      }
    }
    for (const track of byRole('guide')) near(transform(track.extras,0,state).spin,0);
  }
  if (!slow) {
    near(previous,-90);
    for(let a=0;a>=-90;a-=45) assert.ok(dwells.has(a));
  }
});

test('guide arcs clear the rotor and the tool channel stays open', () => {
  assert.deepEqual(byRole('blade').map(n=>n.extras.angle),[40, 90, 140]);
  for(const n of byRole('blade')) {
    const pts=local(n);
    assert.ok(pts.every(p=>Math.abs(p[2])<.02301));
    near(limits(pts,0)[0],rim+(n.extras.index===2 ? .012 : .035));
    near(avg(limits(pts.slice(0,36),1)),0);
  }
  for(const n of byRole('guide')) {
    const pts=vertices(n);
    near(Math.min(...pts.map(radius)),0.47);
    near(Math.min(...pts.map(p=>Math.abs(p[2]))),.023);
    near(diff(axis(pts.slice(0,6)),20),0,1e-5);
    near(diff(axis(pts.slice(6,12)),160),0,1e-5);
  }
});

test('each marker sits on the front face and moves with its own load', () => {
  for(const n of byRole('strip')) {
    const pack=byRole('sample').find(p=>p.extras.station===n.extras.station);
    near(limits(vertices(n),2)[0],limits(vertices(pack),2)[1]);
    for(const k of [0,.25,.75,1]) {
      assert.deepEqual(transform(n.extras,k),transform(pack.extras,k));
      assert.deepEqual(transform(n.extras,0,pose(k)),transform(pack.extras,0,pose(k)));
    }
  }
});

test('the two outer tools move in sequence around the fixed centre bar', () => {
  near(pose(.12).left,.023);
  near(pose(.12).right,0);
  near(pose(.5).left+pose(.5).right,0);
  near(pose(.88).left,0);
  near(pose(.88).right,.023);
  assert.equal(vertices(one('bolts')).length,10*8*12);
  near(limits(vertices(one('bolts')),2)[0],.062);
});
