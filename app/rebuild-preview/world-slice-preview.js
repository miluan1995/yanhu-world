// Experimental, data-driven read-only viewer. No change to production main.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const manifestUrl = '/data/rebuild/F1_d/world-slice.json';
const base = '/data/';
const response = await fetch(manifestUrl);
if (!response.ok) throw new Error('Generate F1_d world-slice manifest first');
const manifest = await response.json();
if (manifest.schema !== 'yanhu-world-slice/v1' || manifest.scope !== 'F1_d') throw new Error('Unexpected slice');
const segment = manifest.segments[0];
const world = new THREE.Scene();
world.background = new THREE.Color(0x263b49);
world.add(new THREE.HemisphereLight(0xe2f1ff,0x8f8371,2.2));
const sun = new THREE.DirectionalLight(0xffeed3,2.6); sun.position.set(150,220,70); world.add(sun);
const view = document.querySelector('#view'), renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2)); view.prepend(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const camera = new THREE.PerspectiveCamera(55,1,0.3,3500);
const controls = new OrbitControls(camera,renderer.domElement); controls.enableDamping = true;
const [x0,z0,x1,z1]=segment.bbox_xz_m, cx=(x0+x1)/2, cz=(z0+z1)/2;
function place(top=false){
  controls.target.set(cx,4,cz);
  camera.position.set(cx+(top?0:260),top?650:130,cz+(top?0.1:275)); controls.update();
}
place();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100,900),new THREE.MeshStandardMaterial({color:0x7b8a7c,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.set(cx,-2,cz);world.add(ground);

const picked = new Map(), IDs = new Set(segment.building_ids);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const res = await fetch(base+segment.lods['0'].file);
if(!res.ok)throw new Error('F1 GLB missing');
const buf = await res.arrayBuffer();
const actualHash = [...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(b=>b.toString(16).padStart(2,'0')).join('');
if(buf.byteLength!==segment.lods['0'].bytes || actualHash!==segment.lods['0'].sha256) throw new Error('GLB hash or length mismatch');
const gltf=await loader.parseAsync(buf,base+'streets/blocks/');
world.add(gltf.scene);
gltf.scene.traverse(o=>{if(o.userData?.footprint_id){const id=o.userData.footprint_id;if(!IDs.has(id)||picked.has(id))throw new Error('Unexpected building '+id);picked.set(id,o);}});
if(picked.size!==IDs.size)throw new Error('Building count mismatch');

function line(points,colour,closed=false,y=0.15){
  const coords=points.map(p=>new THREE.Vector3(p[0],y,p[1]));
  if(closed)coords.push(coords[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(coords),new THREE.LineBasicMaterial({color:colour,transparent:true,opacity:0.8}));
}
for(const r of manifest.roads){
  // Clip long source line segments to the pilot's local bounding envelope.
  const local=r.centerline_xz_m;
  for(let i=1;i<local.length;i++){
    const a=local[i-1],b=local[i];
    if(Math.max(a[0],b[0])<x0-80||Math.min(a[0],b[0])>x1+80||Math.max(a[1],b[1])<z0-80||Math.min(a[1],b[1])>z1+80)continue;
    world.add(line([a,b],0xffbf47));
  }
}
for(const b of manifest.buildings)world.add(line(b.collision.polygon_xz_m,0xe5ba5c,true,-0.85));
const choose=document.querySelector('#building'), details=document.querySelector('#details');
const rows = new Map(manifest.buildings.map(b=>[b.id,b]));
for(const b of manifest.buildings){const opt=document.createElement('option');opt.value=b.id;opt.textContent=b.id;choose.append(opt);}
let selected,outline;
function select(id){
  const b=rows.get(id);if(!b)return;
  if(outline){world.remove(outline);outline.geometry.dispose();outline.material.dispose();}
  outline=line(b.collision.polygon_xz_m,0x64f3ff,true,b.fields.base_y_m.source_value+0.2);world.add(outline);
  selected=id;choose.value=id;details.replaceChildren();
  const lines=[['建筑ID',id],['身份候选',b.fields.identity.candidate||'未知'],['核验状态','未核实 / 估算'],['数据高度',b.fields.height_m.source_value+' m（未实测）'],['模型层数',b.legacy_render.floors+'（估算）'],['模型高度',b.legacy_render.height_m+' m（估算）'],['来源线索',b.fields.identity.source_url_hint||'缺失'],['地理中心',b.center_wgs84.join(', ')],['独立证据线索',b.independent_observations?.map(o=>o.detail).join('；')||'待补']];
  for(const [k,v] of lines){const r=document.createElement('div');r.className='row';r.textContent=k+'：'+v;details.append(r);}
}
choose.addEventListener('change',()=>select(choose.value));select(manifest.buildings[0].id);
const ray=new THREE.Raycaster(), pointer=new THREE.Vector2(), start=new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', e=>start.set(e.clientX,e.clientY));
renderer.domElement.addEventListener('pointerup',e=>{
 if(start.distanceTo(new THREE.Vector2(e.clientX,e.clientY))>5)return;
 const r=renderer.domElement.getBoundingClientRect(); pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
 ray.setFromCamera(pointer,camera);
 for(const hit of ray.intersectObject(gltf.scene,true)){let o=hit.object;while(o&&!o.userData?.footprint_id)o=o.parent;if(o){select(o.userData.footprint_id);break;}}
});
document.querySelector('#top').addEventListener('click',()=>place(true));
document.querySelector('#street').addEventListener('click',()=>place(false));
function resize(){const w=view.clientWidth,h=view.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(view);resize();
document.querySelector('#status').textContent=picked.size+' 栋 · 1 个分块 · GLB SHA-256通过';
window.__slicePreview={count:picked.size,hash:actualHash,selected:()=>selected};
renderer.setAnimationLoop(()=>{controls.update();renderer.render(world,camera);});
