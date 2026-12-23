import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const TEX = 512;
const N = TEX * TEX;
const canvas = document.querySelector("#simCanvas");

function makeTextureCanvas() {
  const element = document.createElement("canvas");
  element.width = element.height = TEX;
  const context = element.getContext("2d");
  const image = context.createImageData(TEX, TEX);
  return { element, context, image, pixels: image.data };
}

const albedo = makeTextureCanvas();
const normal = makeTextureCanvas();
const displacement = makeTextureCanvas();
const roughness = makeTextureCanvas();

const height = new Float32Array(N);
const skinGrain = new Float32Array(N);
const callus = new Float32Array(N);
const core = new Float32Array(N);
const crack = new Float32Array(N);
const blood = new Float32Array(N);
const infection = new Float32Array(N);
const necrosis = new Float32Array(N);
const soften = new Float32Array(N);
const asepsis = new Float32Array(N);
const heal = new Float32Array(N);

let baseSkinPixels = null;
let currentMode = "before";

function hash2(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, octaves = 4) {
  let value = 0, amplitude = 0.5, frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise2(x * frequency, y * frequency);
    frequency *= 2.04;
    amplitude *= 0.5;
  }
  return value;
}

function voronoiEdge(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const distance = Math.hypot(cx + hash2(cx, cy) - x, cy + hash2(cx + 17.3, cy + 9.2) - y);
      if (distance < d1) {
        d2 = d1;
        d1 = distance;
      } else if (distance < d2) {
        d2 = distance;
      }
    }
  }
  return d2 - d1;
}

for (let y = 0; y < TEX; y++) {
  const ny = y / TEX;
  for (let x = 0; x < TEX; x++) {
    const nx = x / TEX;
    const i = y * TEX + x;
    skinGrain[i] =
      Math.sin(ny * 180 + fbm(nx * 10, ny * 10, 3) * 12) * 0.03 +
      noise2(nx * 140, ny * 140) * 0.05;
  }
}

const callusSpots = [
  [0.50,0.78,0.20,0.98],[0.39,0.74,0.15,0.90],[0.61,0.75,0.15,0.88],
  [0.48,0.30,0.20,0.95],[0.62,0.28,0.15,0.92],[0.36,0.34,0.15,0.90],
  [0.51,0.66,0.15,0.80]
];

const coreSpots = [
  [0.43,0.30,0.052,1.08],[0.57,0.32,0.048,1.02],[0.62,0.25,0.042,0.96],
  [0.36,0.37,0.045,0.98],[0.49,0.76,0.056,1.12],[0.42,0.82,0.042,0.94],
  [0.56,0.81,0.042,0.92],[0.50,0.40,0.040,0.90]
];

function shadePixel(i) {
  const p = i * 4;
  let r = baseSkinPixels ? baseSkinPixels[p] : 204;
  let g = baseSkinPixels ? baseSkinPixels[p + 1] : 155;
  let b = baseSkinPixels ? baseSkinPixels[p + 2] : 127;
  let rough = 0.68;

  const healing = heal[i];
  if (healing > 0.02) {
    r = r * (1 - healing * 0.25) + 236 * healing * 0.25;
    g = g * (1 - healing * 0.25) + 194 * healing * 0.25;
    b = b * (1 - healing * 0.25) + 170 * healing * 0.25;
    rough -= healing * 0.18;
  }

  const c = Math.min(1, callus[i]);
  if (c > 0.02) {
    r = r * (1 - c * 0.88) + (188 + soften[i] * 40) * c * 0.88;
    g = g * (1 - c * 0.88) + (152 + soften[i] * 44) * c * 0.88;
    b = b * (1 - c * 0.88) + (78 + soften[i] * 56) * c * 0.88;
    rough = rough * (1 - c) + (0.95 - soften[i] * 0.25) * c;
  }

  const co = Math.min(1, core[i]);
  if (co > 0.04) {
    const tip = co > 0.45 ? (co - 0.45) / 0.55 : 0;
    r = r * (1 - co * 0.92) + (124 * (1 - tip) + 36 * tip) * co * 0.92;
    g = g * (1 - co * 0.92) + (82 * (1 - tip) + 20 * tip) * co * 0.92;
    b = b * (1 - co * 0.92) + (34 * (1 - tip) + 12 * tip) * co * 0.92;
    rough = Math.max(rough, 0.85);
  }

  const ck = Math.min(1, crack[i]);
  if (ck > 0.04) {
    r = r * (1 - ck * 0.92) + 52 * ck * 0.92;
    g = g * (1 - ck * 0.92) + 24 * ck * 0.92;
    b = b * (1 - ck * 0.92) + 18 * ck * 0.92;
    rough = 0.96;
  }

  const bl = Math.min(1, blood[i]);
  if (bl > 0.04) {
    r = r * (1 - bl * 0.9) + 168 * bl * 0.9;
    g = g * (1 - bl * 0.9) + 16 * bl * 0.9;
    b = b * (1 - bl * 0.9) + 22 * bl * 0.9;
    rough = rough * (1 - bl) + 0.16 * bl;
  }

  const inf = Math.min(1, infection[i]);
  if (inf > 0.03) {
    const pus = Math.max(0, (inf - 0.35) / 0.65);
    r = r * (1 - inf * 0.88) + (185 * (1 - pus) + 154 * pus) * inf * 0.88;
    g = g * (1 - inf * 0.88) + (58 * (1 - pus) + 168 * pus) * inf * 0.88;
    b = b * (1 - inf * 0.88) + (48 * (1 - pus) + 52 * pus) * inf * 0.88;
    rough = rough * (1 - inf) + 0.28 * inf;
  }

  const nec = Math.min(1, necrosis[i]);
  if (nec > 0.03) {
    const dead = Math.max(0, (nec - 0.3) / 0.7);
    r = r * (1 - nec * 0.96) + (58 * (1 - dead) + 20 * dead) * nec * 0.96;
    g = g * (1 - nec * 0.96) + (24 * (1 - dead) + 16 * dead) * nec * 0.96;
    b = b * (1 - nec * 0.96) + (42 * (1 - dead) + 20 * dead) * nec * 0.96;
    rough = 0.92;
  }

  albedo.pixels[p] = Math.max(0, Math.min(255, r));
  albedo.pixels[p + 1] = Math.max(0, Math.min(255, g));
  albedo.pixels[p + 2] = Math.max(0, Math.min(255, b));
  albedo.pixels[p + 3] = 255;

  const roughValue = Math.round(Math.max(0, Math.min(1, rough)) * 255);
  roughness.pixels[p] = roughness.pixels[p + 1] = roughness.pixels[p + 2] = roughValue;
  roughness.pixels[p + 3] = 255;

  const hValue = 0.5 + callus[i] * 0.36 - core[i] * 0.44 -
    crack[i] * 0.46 - necrosis[i] * 0.34 + infection[i] * 0.14 + skinGrain[i];
  height[i] = Math.max(0, Math.min(1, hValue));
  const dValue = Math.round(height[i] * 255);
  displacement.pixels[p] = displacement.pixels[p + 1] = displacement.pixels[p + 2] = dValue;
  displacement.pixels[p + 3] = 255;
}

function updateNormals(x0 = 1, y0 = 1, x1 = TEX - 2, y1 = TEX - 2) {
  const strength = 5.5;
  for (let y = Math.max(1, y0); y <= Math.min(TEX - 2, y1); y++) {
    for (let x = Math.max(1, x0); x <= Math.min(TEX - 2, x1); x++) {
      const i = y * TEX + x;
      const tl = height[i-TEX-1], t = height[i-TEX], tr = height[i-TEX+1];
      const l = height[i-1], r = height[i+1];
      const bl = height[i+TEX-1], b = height[i+TEX], br = height[i+TEX+1];
      const dx = (tr + 2*r + br) - (tl + 2*l + bl);
      const dy = (bl + 2*b + br) - (tl + 2*t + tr);
      let nx = -dx * strength, ny = -dy * strength, nz = 1;
      const length = Math.hypot(nx, ny, nz);
      nx /= length; ny /= length; nz /= length;
      const p = i * 4;
      normal.pixels[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normal.pixels[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normal.pixels[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normal.pixels[p + 3] = 255;
    }
  }
}

const albedoTexture = new THREE.CanvasTexture(albedo.element);
albedoTexture.colorSpace = THREE.SRGBColorSpace;
const normalTexture = new THREE.CanvasTexture(normal.element);
const displacementTexture = new THREE.CanvasTexture(displacement.element);
const roughnessTexture = new THREE.CanvasTexture(roughness.element);

function flushTextures() {
  albedo.context.putImageData(albedo.image, 0, 0);
  normal.context.putImageData(normal.image, 0, 0);
  displacement.context.putImageData(displacement.image, 0, 0);
  roughness.context.putImageData(roughness.image, 0, 0);
  albedoTexture.needsUpdate = normalTexture.needsUpdate =
    displacementTexture.needsUpdate = roughnessTexture.needsUpdate = true;
}

function applyPreset(mode) {
  currentMode = mode;
  for (let y = 0; y < TEX; y++) {
    const ny = y / TEX;
    for (let x = 0; x < TEX; x++) {
      const nx = x / TEX;
      const i = y * TEX + x;
      if (mode === "clean") {
        callus[i] = core[i] = crack[i] = blood[i] = infection[i] = necrosis[i] = 0;
        soften[i] = 0.15;
        asepsis[i] = 1;
        heal[i] = 0.92;
        shadePixel(i);
        continue;
      }

      const texture = fbm(nx * 14, ny * 14, 4);
      let callusValue = 0;
      for (const [cx,cy,radius,strength] of callusSpots) {
        const distance = Math.hypot(nx-cx, ny-cy);
        if (distance < radius) {
          callusValue = Math.max(callusValue, Math.pow(1-distance/radius,1.35)*strength);
        }
      }
      callus[i] = Math.min(1.1, callusValue*(0.65+0.55*texture));

      let coreValue = 0;
      for (const [cx,cy,radius,strength] of coreSpots) {
        const distance = Math.hypot(nx-cx, ny-cy);
        if (distance < radius) {
          coreValue = Math.max(coreValue, Math.pow(1-distance/radius,1.55)*strength);
        }
      }
      core[i] = coreValue;

      const heelZone = Math.exp(-(((nx-0.50)/0.24)**2 + ((ny-0.78)/0.18)**2));
      const edge = voronoiEdge(nx*18+texture*0.7, ny*18+texture*0.7);
      crack[i] = Math.min(1, (edge<0.095 ? 1-edge/0.095 : 0)*heelZone);
      blood[i] = crack[i]>0.6 ? (crack[i]-0.5)*0.8 : 0;

      if (mode === "infected") {
        const infectionZone = Math.exp(-(((nx-0.45)/0.14)**2 + ((ny-0.34)/0.14)**2));
        const necrosisZone = Math.exp(-(((nx-0.48)/0.08)**2 + ((ny-0.78)/0.08)**2));
        infection[i] = Math.min(1, infectionZone*(0.7+0.5*texture));
        necrosis[i] = Math.min(1, necrosisZone*(0.8+0.4*texture));
        blood[i] = Math.max(blood[i], infectionZone*0.35);
        asepsis[i] = 0;
      } else {
        infection[i] = necrosis[i] = 0;
        asepsis[i] = 0.25;
      }
      soften[i] = 0;
      heal[i] = 0;
      shadePixel(i);
    }
  }
  updateNormals();
  flushTextures();
  updateMetrics();
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference:"high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf8f9fa);

const camera = new THREE.PerspectiveCamera(36, 512/680, 0.05, 50);
camera.position.set(2.55,-2.15,2.75);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.target.set(0,-0.05,0.15);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const keyLight = new THREE.DirectionalLight(0xfff8f0, 2.2);
keyLight.position.set(3.2,-4,3.6);
keyLight.castShadow = true;
scene.add(keyLight);
scene.add(new THREE.DirectionalLight(0xd2e3fc,0.85));
scene.add(new THREE.HemisphereLight(0xffffff,0xe8eaed,0.75));

const footMaterial = new THREE.MeshPhysicalMaterial({
  map: albedoTexture,
  normalMap: normalTexture,
  normalScale: new THREE.Vector2(1.4,1.4),
  displacementMap: displacementTexture,
  displacementScale: 0.14,
  displacementBias: -0.07,
  roughnessMap: roughnessTexture,
  roughness: 1,
  metalness: 0.02,
  clearcoat: 0.08,
  clearcoatRoughness: 0.45
});

const footGroup = new THREE.Group();
scene.add(footGroup);
let paintTargets = [];

function applyPlanarUV(geometry, box) {
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count*2);
  const width = Math.max(0.001, box.max.x-box.min.x);
  const length = Math.max(0.001, box.max.z-box.min.z);
  for (let i=0;i<position.count;i++) {
    uv[i*2] = THREE.MathUtils.clamp((position.getX(i)-box.min.x)/width,0.01,0.99);
    uv[i*2+1] = THREE.MathUtils.clamp(1-(position.getZ(i)-box.min.z)/length,0.01,0.99);
  }
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
}

function buildFoot() {
  footGroup.clear();
  paintTargets=[];
  const geometry = new THREE.SphereGeometry(1,140,140);
  const position = geometry.attributes.position;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const zWidth=z*2.05;
    const widthProfile=0.60+0.38*THREE.MathUtils.smoothstep(z,-0.85,0.55)-0.16*Math.max(0,z-0.55);
    const xWidth=x*widthProfile+Math.sin(z*1.3)*0.07;
    let yWidth;
    if (y<0) {
      const arch=Math.exp(-(((x-0.35)/0.55)**2+((z+0.05)/0.48)**2))*0.22;
      yWidth=y*(0.40-arch)-0.05;
    } else {
      yWidth=y*(0.48+0.42*THREE.MathUtils.smoothstep(0.65,-0.7,z));
    }
    position.setXYZ(i,xWidth,yWidth,zWidth);
  }
  geometry.computeVertexNormals();
  applyPlanarUV(geometry,new THREE.Box3(
    new THREE.Vector3(-1.05,-0.8,-2.1),
    new THREE.Vector3(1.05,1.2,2.1)
  ));
  const mesh=new THREE.Mesh(geometry,footMaterial);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  footGroup.add(mesh);
  paintTargets.push(mesh);
}

buildFoot();

const toolRig = new THREE.Group();
const shaft = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045,0.045,1.3,16),
  new THREE.MeshPhysicalMaterial({color:0xbcc3c9,metalness:0.88,roughness:0.22})
);
shaft.position.y=0.8;
const bur = new THREE.Mesh(
  new THREE.CylinderGeometry(0.03,0.08,0.28,16),
  new THREE.MeshPhysicalMaterial({color:0x7f878d,metalness:0.92,roughness:0.32})
);
bur.position.y=0.14;
const disc = new THREE.Mesh(
  new THREE.CylinderGeometry(0.22,0.22,0.03,28),
  new THREE.MeshPhysicalMaterial({color:0xdadce0,metalness:0.84,roughness:0.36})
);
disc.position.y=0.07;
disc.visible=false;
toolRig.add(shaft,bur,disc);
toolRig.visible=false;
scene.add(toolRig);

let activeTool="grinder";
let rpm=24, pressure=4, skinTemp=34, pointerDown=false;
const pointer=new THREE.Vector2();
const raycaster=new THREE.Raycaster();

function applyAtUV(uv,dt) {
  const cx=uv.x*TEX, cy=(1-uv.y)*TEX;
  const radius=activeTool==="disc"?32:activeTool==="spoon"?14:activeTool==="blade"?17:activeTool==="grinder"?20:34;
  const radiusSquared=radius*radius;
  const x0=Math.max(0,Math.floor(cx-radius)),x1=Math.min(TEX-1,Math.ceil(cx+radius));
  const y0=Math.max(0,Math.floor(cy-radius)),y1=Math.min(TEX-1,Math.ceil(cy+radius));
  const pressureFactor=pressure/5, rpmFactor=rpm/24;

  for (let y=y0;y<=y1;y++) {
    for (let x=x0;x<=x1;x++) {
      const dx=x-cx,dy=y-cy;
      const distanceSquared=dx*dx+dy*dy;
      if(distanceSquared>radiusSquared) continue;
      const falloff=1-Math.sqrt(distanceSquared)/radius;
      const strength=falloff*falloff;
      const i=y*TEX+x;
      if(activeTool==="softener") soften[i]=Math.min(1,soften[i]+dt*2*strength);
      else if(activeTool==="spray") skinTemp=Math.max(32,skinTemp-dt*0.08*strength);
      else if(activeTool==="wash") {
        asepsis[i]=Math.min(1,asepsis[i]+dt*2.5*strength);
        infection[i]=Math.max(0,infection[i]-dt*1.45*strength);
        blood[i]=Math.max(0,blood[i]-dt*0.35*strength);
      } else if(activeTool==="stopblood") blood[i]=Math.max(0,blood[i]-dt*2.8*strength);
      else if(activeTool==="balm") {
        if(infection[i]<0.15&&necrosis[i]<0.1) {
          heal[i]=Math.min(1,heal[i]+dt*1.7*strength);
          crack[i]=Math.max(0,crack[i]-dt*0.9*strength);
          blood[i]=Math.max(0,blood[i]-dt*0.6*strength);
        }
      } else {
        const softBoost=1+soften[i]*1.7;
        const speed=(activeTool==="blade"?2:activeTool==="grinder"?1.3:activeTool==="spoon"?1.45:0.95)*softBoost*pressureFactor*rpmFactor;
        if(activeTool==="spoon"&&core[i]>0.03) {
          core[i]=Math.max(0,core[i]-dt*speed*1.65*strength);
          if(pressureFactor>1.25&&core[i]<0.18) blood[i]=Math.min(1,blood[i]+dt*1.4*strength);
        } else if(callus[i]>0.03) {
          callus[i]=Math.max(0,callus[i]-dt*speed*strength);
          if(activeTool==="grinder"||activeTool==="disc") core[i]=Math.max(0,core[i]-dt*speed*0.25*strength);
          skinTemp=Math.min(56,skinTemp+dt*0.015*rpmFactor*pressureFactor);
        } else {
          const abuse=(activeTool==="blade"?1.7:0.9)*Math.max(0.15,pressureFactor-0.35);
          crack[i]=Math.min(1,crack[i]+dt*abuse*1.1*strength);
          blood[i]=Math.min(1,blood[i]+dt*abuse*1.7*strength);
          asepsis[i]=Math.max(0,asepsis[i]-dt*1.8*strength);
          if(blood[i]>0.35&&asepsis[i]<0.35) infection[i]=Math.min(1,infection[i]+dt*abuse*0.95*strength);
          if(skinTemp>46.5||infection[i]>0.55) necrosis[i]=Math.min(1,necrosis[i]+dt*(abuse*0.85+0.35)*strength);
        }
      }
      shadePixel(i);
    }
  }
  updateNormals(x0-2,y0-2,x1+2,y1+2);
  flushTextures();
  updateMetrics();
  if(navigator.vibrate) navigator.vibrate(activeTool==="spray"?4:8);
}

function updateMetrics() {
  let c=0,co=0,cr=0,b=0,inf=0,n=0,h=0,count=0;
  for(let i=0;i<N;i+=8) {
    count++;
    c+=callus[i];co+=core[i];cr+=crack[i];b+=blood[i];inf+=infection[i];n+=necrosis[i];h+=heal[i];
  }
  const pCallus=Math.min(100,Math.round(c/count*420));
  const pCore=Math.min(100,Math.round(co/count*2600));
  const pCrack=Math.min(100,Math.round(cr/count*1800));
  const pBlood=Math.min(100,Math.round(b/count*2200));
  const pInfect=Math.min(100,Math.round(inf/count*1400));
  const pNecrosis=Math.min(100,Math.round(n/count*1800));
  const pHeal=Math.min(100,Math.round(h/count*110));
  let overall=Math.max(0,Math.min(100,Math.round(100-(pCallus*.25+pCore*.22+pCrack*.18+pBlood*.30+pInfect*.45+pNecrosis*.75)+pHeal*.2)));
  if(currentMode==="clean") overall=100;
  if(currentMode==="infected") overall=12;
  if(currentMode==="before") overall=Math.min(overall,12);
  document.querySelector("#overallScore").textContent=`${overall}%`;
  document.querySelector("#overallScore").style.color=pNecrosis>15?"#202124":overall>75?"#1e8e3e":overall>45?"#e37400":"#d93025";
  document.querySelector("#scaleMarker").style.left=`${overall}%`;
  const set=(valueId,barId,value)=> {
    document.querySelector(valueId).textContent=`${value}%`;
    document.querySelector(barId).style.width=`${value}%`;
  };
  set("#vCallus","#bCallus",pCallus);
  set("#vCores","#bCores",pCore);
  set("#vCracks","#bCracks",pCrack);
  set("#vBlood","#bBlood",pBlood);
  set("#vInfect","#bInfect",pInfect);
  set("#vNecro","#bNecro",pNecrosis);
  set("#vHeal","#bHeal",pHeal);
  document.querySelector("#vHeat").textContent=`${skinTemp.toFixed(1)} °C`;
  document.querySelector("#bHeat").style.width=`${Math.max(10,Math.min(100,(skinTemp-32)/24*100))}%`;
}

applyPreset("before");

function resize() {
  const rect=canvas.parentElement.getBoundingClientRect();
  renderer.setSize(rect.width,rect.height,false);
  camera.aspect=rect.width/rect.height;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize",resize);
resize();

document.querySelectorAll(".tool-btn").forEach(button=>{
  button.addEventListener("click",()=>{
    document.querySelectorAll(".tool-btn").forEach(other=>other.classList.remove("active"));
    button.classList.add("active");
    activeTool=button.dataset.tool;
    bur.visible=activeTool==="grinder";
    disc.visible=activeTool==="disc";
  });
});

document.querySelector("#rpmSlider").addEventListener("input",event=>{
  rpm=Number(event.target.value);
  document.querySelector("#rpmLabel").textContent=`${rpm} 000`;
});
document.querySelector("#pressSlider").addEventListener("input",event=>{
  pressure=Number(event.target.value);
  document.querySelector("#pressLabel").textContent=pressure<=3?"Лёгкий":pressure<=6?"Средний":"Сильный";
});
document.querySelector("#dispSlider").addEventListener("input",event=>{
  const value=Number(event.target.value)/100;
  footMaterial.displacementScale=value;
  footMaterial.displacementBias=-value*0.5;
  document.querySelector("#dispLabel").textContent=value.toFixed(2);
});

document.querySelectorAll(".preset-button[data-mode]").forEach(button=>{
  button.addEventListener("click",()=>{
    document.querySelectorAll(".preset-button[data-mode]").forEach(other=>other.classList.remove("active"));
    button.classList.add("active");
    applyPreset(button.dataset.mode);
  });
});

document.querySelectorAll(".preset-button[data-view]").forEach(button=>{
  button.addEventListener("click",()=>{
    document.querySelectorAll(".preset-button[data-view]").forEach(other=>other.classList.remove("active"));
    button.classList.add("active");
    if(button.dataset.view==="diag") {
      camera.position.set(2.55,-2.15,2.75);
      controls.target.set(0,-0.05,0.15);
    } else if(button.dataset.view==="bottom") {
      camera.position.set(0.1,-4.6,0.55);
      controls.target.set(0,-0.1,0.1);
    } else {
      camera.position.set(-2.2,-1.5,-2.9);
      controls.target.set(0,-0.1,-0.7);
    }
    controls.update();
  });
});

canvas.addEventListener("pointerdown",event=>{
  if(event.button!==0) return;
  pointerDown=true;
});
canvas.addEventListener("pointerup",()=>{pointerDown=false;});
canvas.addEventListener("pointercancel",()=>{pointerDown=false;});

const gltfLoader=new GLTFLoader();
function loadScan(file) {
  if(!file) return;
  const url=URL.createObjectURL(file);
  gltfLoader.load(url,gltf=>{
    footGroup.clear();
    paintTargets=[];
    baseSkinPixels=null;
    const model=gltf.scene;
    const box=new THREE.Box3().setFromObject(model);
    const center=box.getCenter(new THREE.Vector3());
    const size=box.getSize(new THREE.Vector3());
    const scale=4.2/Math.max(size.x,size.y,size.z,0.001);
    model.position.sub(center).multiplyScalar(scale);
    model.scale.setScalar(scale);
    const normalizedBox=new THREE.Box3().setFromObject(model);
    model.traverse(object=>{
      if(!object.isMesh) return;
      if(!object.geometry.attributes.uv) applyPlanarUV(object.geometry,normalizedBox);
      object.material=footMaterial;
      object.castShadow=true;
      object.receiveShadow=true;
      paintTargets.push(object);
    });
    footGroup.add(model);
    URL.revokeObjectURL(url);
    applyPreset("before");
  });
}
document.querySelector("#glbInput").addEventListener("change",event=>loadScan(event.target.files?.[0]));

const clock=new THREE.Clock();
const up=new THREE.Vector3(0,1,0);
function animate() {
  requestAnimationFrame(animate);
  const dt=Math.min(0.05,clock.getDelta());
  if(skinTemp>34) skinTemp=Math.max(34,skinTemp-dt*0.7);
  const rect=canvas.getBoundingClientRect();
  raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObjects(paintTargets,false);
  if(hits.length&&hits[0].uv) {
    const hit=hits[0];
    const worldNormal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    toolRig.visible=true;
    toolRig.position.copy(hit.point);
    toolRig.quaternion.setFromUnitVectors(up,worldNormal);
    bur.rotation.y+=dt*rpm*1.4;
    disc.rotation.y+=dt*rpm*1.4;
    if(pointerDown) applyAtUV(hit.uv,dt);
  } else {
    toolRig.visible=false;
  }
  controls.update();
  renderer.render(scene,camera);
}

canvas.addEventListener("pointermove",event=>{
  const rect=canvas.getBoundingClientRect();
  pointer.x=((event.clientX-rect.left)/rect.width)*2-1;
  pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
});

animate();
