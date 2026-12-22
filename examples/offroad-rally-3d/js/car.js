/* 3D 四驱越野拉力（offroad-rally-3d）· js/car.js —— 四驱越野皮卡/巴吉车模 + 悬挂视觉 + 尘埃粒子
 * 车模全程序化：侧面轮廓 Shape 挤出车身（bevel 圆角）+ 挤出座舱玻璃 + 镀铬防滚架/保险杠 + emissive 灯；
 * 四轮 = 胎（cylinder 轴沿 X）+ 轮毂；悬挂 = 四轮 heightAt 采样 → 车身高度/俯仰/侧倾（lerp 平滑）。
 * 尘埃 = 世界空间 Points 池 + 自定义 ShaderMaterial（按 age 淡出/增大），颜色随场景。 */

const WHEEL_R = 0.42;
const WHEEL_X = 1.0;       // 轮距半宽（车身半宽 ~0.94，轮略外抛似轮眉）
const WHEEL_Z = 1.32;      // 轴距半长
const RIDE_H = 0.46;       // 车身离地基准

export function buildCar(THREE, kit, biome) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const geoOwned = [], matOwned = [];
  const keepG = (g) => (geoOwned.push(g), g);
  const keepM = (m) => (matOwned.push(m), m);

  /* ---- 材质 ---- */
  const paintMat = keepM(new THREE.MeshStandardMaterial({ color: '#d84315', metalness: 0.75, roughness: 0.28, envMapIntensity: 1.25 }));
  const darkMat = keepM(new THREE.MeshStandardMaterial({ color: '#1c1e22', metalness: 0.4, roughness: 0.7 }));
  const chromeMat = keepM(new THREE.MeshStandardMaterial({ color: '#d8dce2', metalness: 1.0, roughness: 0.15, envMapIntensity: 1.6 }));
  const glassMat = keepM(new THREE.MeshStandardMaterial({ color: '#101820', metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.7, envMapIntensity: 1.8 }));
  const tireMat = keepM(new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.92, metalness: 0 }));
  const hubMat = keepM(new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.9, roughness: 0.3, envMapIntensity: 1.4 }));
  const headMat = keepM(new THREE.MeshStandardMaterial({ color: '#3a3a36', emissive: new THREE.Color('#fff6dc'), emissiveIntensity: 2.2 }));
  const tailMat = keepM(new THREE.MeshStandardMaterial({ color: '#3a2222', emissive: new THREE.Color('#ff3020'), emissiveIntensity: 1.8 }));

  /* ---- 车身：侧面轮廓挤出（长度轴 → 局部 Z，前 = +Z） ---- */
  const s = new THREE.Shape();
  s.moveTo(-2.05, 0.28);
  s.lineTo(-2.05, 0.62);
  s.lineTo(-2.0, 0.95);
  s.lineTo(-0.9, 0.95);
  s.lineTo(-0.75, 1.42);
  s.lineTo(0.35, 1.5);
  s.lineTo(0.95, 1.02);
  s.lineTo(1.55, 0.88);
  s.lineTo(2.1, 0.72);
  s.lineTo(2.15, 0.34);
  s.lineTo(2.0, 0.24);
  s.lineTo(-1.9, 0.24);
  s.closePath();
  const bodyGeo = keepG(new THREE.ExtrudeGeometry(s, { depth: 1.76, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 }));
  bodyGeo.rotateY(-Math.PI / 2);          // 长度 → +Z，宽度 → X
  bodyGeo.translate(0.88, 0, 0);          // 宽度居中
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  body.add(bodyMesh);

  // 座舱玻璃（略内缩的第二层挤出）
  const g2 = new THREE.Shape();
  g2.moveTo(-0.7, 1.0);
  g2.lineTo(-0.6, 1.36);
  g2.lineTo(0.28, 1.44);
  g2.lineTo(0.86, 1.0);
  g2.closePath();
  const glassGeo = keepG(new THREE.ExtrudeGeometry(g2, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }));
  glassGeo.rotateY(-Math.PI / 2);
  glassGeo.translate(0.75, 0, 0);
  body.add(new THREE.Mesh(glassGeo, glassMat));

  // 底盘护板 / 前后保险杠 / 防滚架
  const skirtGeo = keepG(new THREE.BoxGeometry(1.82, 0.22, 3.9));
  const skirt = new THREE.Mesh(skirtGeo, darkMat);
  skirt.position.y = 0.26;
  body.add(skirt);
  const bumpGeo = keepG(new THREE.BoxGeometry(1.7, 0.34, 0.4));
  const bumpF = new THREE.Mesh(bumpGeo, chromeMat);
  bumpF.position.set(0, 0.42, 2.12);
  const bumpR = new THREE.Mesh(bumpGeo, darkMat);
  bumpR.position.set(0, 0.46, -2.02);
  body.add(bumpF, bumpR);
  const rollGeo = keepG(new THREE.TorusGeometry(0.62, 0.05, 8, 14, Math.PI));
  const roll = new THREE.Mesh(rollGeo, chromeMat);
  roll.position.set(0, 0.98, -1.45);
  roll.castShadow = true;
  body.add(roll);

  // 灯
  const lampGeo = keepG(new THREE.BoxGeometry(0.3, 0.14, 0.1));
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(lampGeo, headMat);
    h.position.set(sx * 0.6, 0.74, 2.14);
    const t = new THREE.Mesh(lampGeo, tailMat);
    t.position.set(sx * 0.62, 0.8, -2.06);
    body.add(h, t);
  }

  /* ---- 四轮：pivot（转向）→ spin（滚动）→ 胎 + 毂 ---- */
  const tireGeo = keepG(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.34, 18));
  tireGeo.rotateZ(Math.PI / 2);           // 轴 → X
  const hubGeo = keepG(new THREE.CylinderGeometry(0.23, 0.23, 0.37, 10));
  hubGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [wx, wz, front] of [[-WHEEL_X, WHEEL_Z, 1], [WHEEL_X, WHEEL_Z, 1], [-WHEEL_X, -WHEEL_Z, 0], [WHEEL_X, -WHEEL_Z, 0]]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0, wz);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    spin.add(tire, hub);
    pivot.add(spin);
    root.add(pivot);
    wheels.push({ pivot, spin, front, wx, wz });
  }

  /* ---- 尘埃粒子（世界空间 Points 池） ---- */
  const N = 220;
  const dPos = new Float32Array(N * 3);
  const dAge = new Float32Array(N).fill(1);
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('aAge', new THREE.BufferAttribute(dAge, 1));
  const dMat = keepM(new THREE.ShaderMaterial({
    uniforms: { map: { value: kit.dust }, color: { value: new THREE.Color(biome.dust) }, px: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: [
      'uniform float px;',
      'attribute float aAge;',
      'varying float vA;',
      'void main() {',
      '  vA = 1.0 - aAge;',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_PointSize = (1.1 + aAge * 2.6) * px * (150.0 / max(1.0, -mv.z));',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D map;',
      'uniform vec3 color;',
      'varying float vA;',
      'void main() {',
      '  vec4 t = texture2D(map, gl_PointCoord);',
      '  float a = t.a * vA * 0.5;',
      '  if (a < 0.02) discard;',
      '  gl_FragColor = vec4(color, a);',
      '}',
    ].join('\n'),
  }));
  const dustPoints = new THREE.Points(dGeo, dMat);
  dustPoints.frustumCulled = false;
  let dCursor = 0, dAcc = 0;

  /* ---- 每帧更新 ---- */
  let curPitch = 0, curRoll = 0, spin = 0;
  const LIFE = 0.7;

  /**
   * update(state, track, dt, opts { dustK, reducedMotion })
   * state = physics 状态（x/z/heading/v/steerVis）；track 提供 heightAt。
   */
  function update(st, track, dt, opts) {
    const h = st.heading;
    const sh = Math.sin(h), ch = Math.cos(h);
    root.position.set(st.x, 0, st.z);
    root.rotation.y = h;

    // 四轮接地高度（世界坐标 → 同源 heightAt）
    let fAvg = 0, rAvg = 0, lAvg = 0, rrAvg = 0;
    const gy = [];
    for (const w of wheels) {
      const lx = w.wx, lz = w.wz;
      const wx = st.x + lx * ch + lz * sh;
      const wz = st.z - lx * sh + lz * ch;
      const y = track.heightAt(wx, wz);
      gy.push(y);
      w.pivot.position.y = y + WHEEL_R;
      if (w.front) fAvg += y; else rAvg += y;
      if (w.wx < 0) lAvg += y; else rrAvg += y;
    }
    fAvg /= 2; rAvg /= 2; lAvg /= 2; rrAvg /= 2;

    // 车身：高度 = 四轮均值 + 基准；俯仰/侧倾 = 前后/左右高差（lerp 平滑）
    const rideY = (fAvg + rAvg + lAvg + rrAvg) / 4 + RIDE_H;
    const tPitch = Math.atan2(fAvg - rAvg, WHEEL_Z * 2);
    const tRoll = Math.atan2(lAvg - rrAvg, WHEEL_X * 2);
    const k = Math.min(1, 8 * dt);
    curPitch += (tPitch - curPitch) * k;
    curRoll += (tRoll - curRoll) * k;
    body.position.y = rideY;
    body.rotation.x = -curPitch;
    body.rotation.z = -curRoll;

    // 轮滚动 + 前轮转向
    spin += (st.v / WHEEL_R) * dt;
    for (const w of wheels) {
      w.spin.rotation.x = spin;
      if (w.front) w.pivot.rotation.y = st.steerVis;
    }

    // 尘埃：速度 × 离路系数决定 spawn 率（世界空间，后轴两侧）
    const surf = track.surfaceAt(st.x, st.z);
    const offK = surf.kind === 'off' || surf.kind === 'edge' ? 1 : 0.35;
    const rate = Math.max(0, Math.abs(st.v) - 4) * 1.6 * offK * (opts.dustK || 1) * (opts.reducedMotion ? 0.4 : 1);
    dAcc += rate * dt;
    while (dAcc >= 1) {
      dAcc -= 1;
      const i = dCursor;
      dCursor = (dCursor + 1) % N;
      const side = dAcc % 2 < 1 ? 1 : -1;
      const bx = st.x - sh * 1.3 + ch * side * WHEEL_X;
      const bz = st.z - ch * 1.3 - sh * side * WHEEL_X;
      dPos[i * 3] = bx + (Math.random() - 0.5) * 0.5;
      dPos[i * 3 + 1] = track.heightAt(bx, bz) + 0.22;
      dPos[i * 3 + 2] = bz + (Math.random() - 0.5) * 0.5;
      dAge[i] = 0;
    }
    for (let i = 0; i < N; i++) {
      if (dAge[i] < 1) {
        dAge[i] = Math.min(1, dAge[i] + dt / LIFE);
        dPos[i * 3 + 1] += 0.55 * dt;
      }
    }
    dGeo.attributes.position.needsUpdate = true;
    dGeo.attributes.aAge.needsUpdate = true;
  }

  return {
    root, dustPoints, update,
    setPxScale(px) { dMat.uniforms.px.value = px; },
    dispose() {
      for (const g of geoOwned) g.dispose();
      for (const m of matOwned) m.dispose();
      dGeo.dispose();
    },
  };
}