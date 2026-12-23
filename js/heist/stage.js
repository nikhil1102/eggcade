// Light and camera. Every torch is a real light with its own shadows; beams are drawn by walking through the air
// between the camera and the scene, so columns and dinosaur ribs cut them into shafts.
import * as T from '../../vendor/three.module.min.js';
import { buildMuseum } from './museum.js';
import { CAMERA, HALL, torchAt } from './plan.js';
import { rnd } from './kit.js';

export const TORCHES = 8;
const WIDE = .098, NARROW = .056; // beam half-angle, held normally and focused

/* ---------- how a torch looks where it lands ---------- */
const LENS = `
vec3 torchLight( vec3 tint, float angleCos, float coneCos ) { // hot centre, faint reflector rings, a rim in the player's colour
  float r = sqrt( max( 0., 1. - angleCos * angleCos ) / max( 1e-5, 1. - coneCos * coneCos ) );
  if ( r >= 1. || angleCos < 0. ) return vec3( 0. );
  float power = max( tint.r, max( tint.g, tint.b ) );
  vec3 warm = vec3( 1., .9, .74 ) * power;
  float body = smoothstep( 1., .8, r ) * ( .42 + .75 * exp( -r * r * 5. ) ) * ( 1. + .05 * sin( r * 31. ) );
  float rim = exp( -pow( ( r - .87 ) / .07, 2. ) );
  return mix( warm, tint, smoothstep( .5, .84, r ) ) * body + tint * rim * .5;
}`;
const chunk = T.ShaderChunk, swap = (name, a, b) => { if (!chunk[name].includes(a)) throw Error(`three.js changed: ${name}`); chunk[name] = chunk[name].replace(a, b); };
swap('lights_pars_begin', '#if NUM_SPOT_LIGHTS > 0', `${LENS}\n#if NUM_SPOT_LIGHTS > 0`);
swap('lights_pars_begin', 'float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );\n\t\tif ( spotAttenuation > 0.0 ) {', 'vec3 lens = torchLight( spotLight.color, angleCos, spotLight.coneCos );\n\t\tif ( lens.r + lens.g + lens.b > 0.0 ) {');
swap('lights_pars_begin', 'light.color = spotLight.color * spotAttenuation;', 'light.color = lens;');
// The spot of light also lights up what is around it. A torch's reach is set to where it lands, so the shader can find the spot.
swap('lights_pars_begin', 'light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );', 'light.color /= pow( lightDistance, spotLight.decay );');
swap('lights_fragment_begin', 'getSpotLightInfo( spotLight, geometryPosition, directLight );', `if ( spotLight.color.r + spotLight.color.g + spotLight.color.b < .001 ) { directLight.color = vec3( 0. ); directLight.visible = false; directLight.direction = vec3( 0., 1., 0. ); } else {
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		vec3 bounce = spotLight.position - spotLight.direction * ( spotLight.distance - 1.6 ) - geometryPosition; float near2 = dot( bounce, bounce );
		if ( near2 < 64. ) reflectedLight.indirectDiffuse += BRDF_Lambert( material.diffuseColor ) * mix( spotLight.color, vec3( 1., .86, .62 ) * max( spotLight.color.r, max( spotLight.color.g, spotLight.color.b ) ), .7 ) * ( .034 * max( 0., .35 + .65 * dot( geometryNormal, bounce ) / sqrt( near2 ) ) * pow2( 1. - near2 / 64. ) / ( .35 + near2 ) );
		}`);
swap('shadowmap_pars_fragment', 'float getShadow(', `float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		vec3 c = shadowCoord.xyz / shadowCoord.w; c.z += shadowBias;
		if ( c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1. ) return 1.;
		float turn = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), s = 0.;
		for ( int i = 0; i < 10; i ++ ) { float a = float( i ) * 2.39996 + turn, r = sqrt( ( float( i ) + .5 ) / 10. ) * shadowRadius; s += step( c.z, unpackRGBAToDepth( textureLod( shadowMap, c.xy + vec2( cos( a ), sin( a ) ) * r / shadowMapSize, 0. ) ) ); }
		return mix( 1., s / 10., shadowIntensity );
	}
	float getShadowUnused(`);

// A pixel only pays for the lights that reach it. This is what keeps eight torches smooth.
const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
chunk.lights_fragment_begin = chunk.lights_fragment_begin.replaceAll(call, `if ( directLight.color.r + directLight.color.g + directLight.color.b > .0004 ) { ${call} }`)
  .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \)/g, 'if ( directLight.color.r + directLight.color.g + directLight.color.b > .0004 && dot( directLight.direction, geometryNormal ) > 0. ) directLight.color *= ( receiveShadow )');

/* ---------- drawing over the whole screen ---------- */
const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function pass(uniforms, fragment, extra = {}) {
  const mat = new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: `varying vec2 v;\n${fragment}`, ...extra });
  const m = new T.Mesh(tri, mat); m.frustumCulled = false; const s = new T.Scene(); s.add(m); return { u: uniforms, draw(gl, to) { gl.setRenderTarget(to); gl.render(s, flat); } };
}
const target = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
const arr = (n, f) => Array.from({ length: n }, (_, i) => f(i));

function surroundings(gl) { // something for gold and glass to reflect
  const s = new T.Scene(); s.background = new T.Color('#0b0d14');
  const b = (x, y, z, w, h, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  b(-6, 4, 0, 2, 6, '#7fa4ff', 5); b(5, 6, 5, 4, 2, '#ffdca0', 7); b(-3, 1, 7, 3, 1.5, '#fff0d0', 6); b(2, -5, 2, 9, 9, '#a08a66', .5); b(7, 2, -3, 1, 6, '#5be0c0', 1.4);
  const p = new T.PMREMGenerator(gl), t = p.fromScene(s, .03).texture; p.dispose(); return t;
}

export function createStage(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.BasicShadowMap; gl.shadowMap.autoUpdate = false; gl.toneMapping = T.NoToneMapping; gl.info.autoReset = false;
  const scene = new T.Scene(); scene.background = new T.Color('#010204'); const room = surroundings(gl);
  const museum = buildMuseum(scene), M = museum.m;
  const shiny = [M.brass, M.gold, M.sign, M.steel, M.gem, M.crystal, M.glass, M.ruby, M.sapphire, M.gemEye, M.marble].map(m => { m.envMap = room; return [m, m.envMapIntensity]; }); // only shiny things reflect the room
  const camera = new T.PerspectiveCamera(38, 16 / 9, .5, 60), base = new T.Vector3(...CAMERA.at), look = new T.Vector3(...CAMERA.look);
  camera.layers.enable(1); // the main view also sees dust

  const moon = new T.DirectionalLight('#7ea4ff', 2.6); moon.position.set(-17, 13.6, -4.6); moon.target.position.set(0, 0, .2); moon.castShadow = true;
  Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 10, bottom: -9, near: 1, far: 44 }); moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -.0012; moon.shadow.normalBias = .03; moon.shadow.radius = 2.2;
  const house = new T.DirectionalLight('#ffe2b4', 0); house.position.set(4.5, 6.4, 15); house.target.position.set(0, 3.4, -5); house.castShadow = true;
  Object.assign(house.shadow.camera, { left: -13, right: 13, top: 10, bottom: -9, near: 1, far: 40 }); house.shadow.mapSize.set(2048, 2048); house.shadow.bias = -.001; house.shadow.normalBias = .03; house.shadow.radius = 5; house.shadow.autoUpdate = false; house.shadow.needsUpdate = true;
  const sky = new T.HemisphereLight('#4a68b8', '#2a2440', 1); const star = new T.PointLight('#ffe3ae', 0, 5.5, 1.3); scene.add(moon, moon.target, house, house.target, sky, star); // star: shows off whoever was just caught

  const torches = arr(TORCHES, () => {
    const lamp = new T.SpotLight('#fff', 0, 60, WIDE, 1, 1.4);
    lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0009; lamp.shadow.normalBias = .02; lamp.shadow.radius = 1.9; lamp.shadow.camera.near = 2.5; lamp.shadow.camera.far = 40; lamp.shadow.autoUpdate = false; lamp.shadow.needsUpdate = true;
    scene.add(lamp, lamp.target);
    return { lamp, tint: new T.Color('#fff'), x: 0, y: 0, tx: 0, ty: 0, on: false, focus: 0, wantFocus: 0, power: 0, lit: 0, from: new T.Vector3(0, 1.35, 12.6), home: new T.Vector3(0, 1.35, 12.6), dir: new T.Vector3(0, 0, -1), hit: new T.Vector3(), angle: WIDE };
  });

  /* what the air and dust need to know about the torches */
  const air = {
    tPos: { value: arr(TORCHES, () => new T.Vector3()) }, tDir: { value: arr(TORCHES, () => new T.Vector3(0, 0, -1)) }, tTint: { value: arr(TORCHES, () => new T.Vector3()) }, tCos: { value: new Float32Array(TORCHES).fill(.99) }, time: { value: 0 },
  };
  const lens = `uniform vec3 tPos[${TORCHES}]; uniform vec3 tDir[${TORCHES}]; uniform vec3 tTint[${TORCHES}]; uniform float tCos[${TORCHES}]; uniform float time;\n${LENS}`;

  /* floating dust, only visible inside a beam */
  const n = 1500, spot = new Float32Array(n * 3), kind = new Float32Array(n); for (let i = 0; i < n; i++) { spot.set([rnd(-10, 10), rnd(.2, 8), rnd(-5, 11)], i * 3); kind[i] = rnd(); }
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(spot, 3)); dg.setAttribute('kind', new T.BufferAttribute(kind, 1));
  const dustU = { ...air, px: { value: 1 } };
  const dust = new T.Points(dg, new T.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute float kind; varying vec3 c; uniform float px; ${lens}
      void main() { vec3 p = position; float k = kind * 40.; p += vec3( sin( time * .13 + k ) * .7, mod( time * ( .03 + kind * .05 ) + k, 8. ) * .5 - 2., cos( time * .11 + k * 1.7 ) * .6 );
        c = vec3( 0. ); for ( int i = 0; i < ${TORCHES}; i ++ ) { vec3 d = p - tPos[i]; float l = length( d ); c += torchLight( tTint[i], dot( d / l, tDir[i] ), tCos[i] ) / pow( l, 1.4 ); }
        c *= .16 * ( .5 + .5 * sin( time * ( 1. + kind * 2. ) + k ) ); vec4 m = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * m; gl_PointSize = clamp( px * ( .5 + kind ) / -m.z, 1., 9. ); if ( c.r + c.g + c.b < .002 ) gl_Position = vec4( 2., 2., 2., 1. ); }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length( gl_PointCoord - .5 ) * 2.; gl_FragColor = vec4( c * smoothstep( 1., .1, d ), 1. ); }' }));
  dust.frustumCulled = false; dust.layers.set(1); scene.add(dust);

  /* polished floor */
  const mirror = target({ depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), flip = new T.PerspectiveCamera(), mirrorU = { mirrorMap: { value: mirror.texture }, mirrorMat: { value: new T.Matrix4() } };
  museum.floor.material.onBeforeCompile = s => {
    Object.assign(s.uniforms, mirrorU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mirrorMat; varying vec4 mirrorAt;').replace('#include <project_vertex>', '#include <project_vertex>\nmirrorAt = mirrorMat * modelMatrix * vec4( position, 1. );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mirrorMap; varying vec4 mirrorAt;').replace('#include <opaque_fragment>', `
      vec2 at = mirrorAt.xy / mirrorAt.w; vec3 seen = vec3( 0. ); float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
      for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 2.4 + spin, r = sqrt( ( float( i ) + .5 ) / 8. ); seen += min( texture2D( mirrorMap, at + vec2( cos( a ) * .003, sin( a ) * .008 ) * r, 2.2 ).rgb, vec3( 5. ) ); }
      float facing = saturate( dot( normalize( vViewPosition ), normal ) ); outgoingLight += seen / 8. * ( .13 + .8 * pow( 1. - facing, 3.2 ) ) * ( .7 + .5 * diffuseColor.r );
      #include <opaque_fragment>`);
  };

  /* the picture, built up in steps */
  const main = target({ depthBuffer: true }), past = [target(), target()], mixed = target(); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const beams = target(), soft = target(), down = arr(5, () => target()), up = arr(4, () => target());
  const shade = i => `{ vec4 q = tMat[${i}] * vec4( p, 1. ); vec3 c = q.xyz / q.w; if ( q.w > 0. && abs( c.x - .5 ) < .5 && abs( c.y - .5 ) < .5 ) s = step( c.z - .0008, dot( texture2D( tMap[${i}], c.xy ), UNPACK ) ); }`;
  const beamPass = pass({ ...air, depth: { value: main.depthTexture }, inv: { value: new T.Matrix4() }, eye: { value: new T.Vector3() }, tMap: { value: arr(TORCHES, () => null) }, tMat: { value: arr(TORCHES, () => new T.Matrix4()) }, mMap: { value: null }, mMat: { value: new T.Matrix4() }, moon: { value: new T.Vector3() } }, `
    uniform sampler2D depth; uniform mat4 inv; uniform vec3 eye; uniform sampler2D tMap[${TORCHES}]; uniform mat4 tMat[${TORCHES}]; uniform sampler2D mMap; uniform mat4 mMat; uniform vec3 moon; ${lens}
    const vec4 UNPACK = vec4( 255. / 256., 255. / 65536., 255. / 16777216., 1. / 16777216. );
    float haze( vec3 p ) { p += vec3( time * .12, -time * .05, time * .07 ); return 1. + .34 * sin( p.x * 1.3 + sin( p.y * 1.7 + time * .1 ) ) * sin( p.y * 1.1 + p.z * .9 ) + .2 * sin( p.x * 3.1 + p.z * 2.3 ) * sin( p.y * 2.9 - p.x ); }
    // where a sight line enters and leaves a cone
    bool cone( vec3 o, vec3 d, vec3 a, float k, float far, out vec2 r ) {
      float da = dot( d, a ), oa = dot( o, a ), k2 = k * k, A = da * da - k2, B = da * oa - k2 * dot( d, o ), C = oa * oa - k2 * dot( o, o ), D = B * B - A * C; r = vec2( 0., far );
      if ( D < 0. ) return false; D = sqrt( D ); float t0 = ( -B - D ) / A, t1 = ( -B + D ) / A; if ( t0 > t1 ) { float s = t0; t0 = t1; t1 = s; }
      if ( A < 0. ) { r = vec2( max( 0., t0 ), min( far, t1 ) ); if ( oa + da * ( r.x + r.y ) * .5 < 0. ) return false; }
      else if ( C > 0. && oa > 0. ) r = t0 > 0. ? vec2( 0., min( far, t0 ) ) : vec2( 0., far ); else r = vec2( max( 0., t1 ), far );
      return r.y > r.x; }
    void main() {
      float z = texture2D( depth, v ).r; vec4 w = inv * vec4( vec3( v, z ) * 2. - 1., 1. ); vec3 ray = w.xyz / w.w - eye; float far = length( ray ); ray /= far;
      ivec2 g = ivec2( gl_FragCoord.xy ) & 3; int bx = g.x ^ g.y; float jit = ( float( ( ( bx & 1 ) << 3 ) | ( ( g.y & 1 ) << 2 ) | ( bx & 2 ) | ( ( g.y & 2 ) >> 1 ) ) + .5 ) / 16.;
      vec3 sum = vec3( 0. ); vec2 r;
      ${arr(TORCHES, i => `if ( tTint[${i}].r + tTint[${i}].g + tTint[${i}].b > .01 && cone( eye - tPos[${i}], ray, tDir[${i}], tCos[${i}], far, r ) ) { float st = ( r.y - r.x ) / 12.; vec3 a = vec3( 0. );
        for ( int k = 0; k < 12; k ++ ) { vec3 p = eye + ray * ( r.x + st * ( float( k ) + jit ) ), d = p - tPos[${i}]; float l = length( d ), s = 1.; ${shade(i)} if ( s > 0. ) a += torchLight( tTint[${i}], dot( d / l, tDir[${i}] ), tCos[${i}] ) * haze( p ) / pow( l, 1.4 ); }
        sum += a * st * .0046; }`).join('\n')}
      if ( moon.b > .001 ) { float end = min( far, 26. ), st = ( end - 9. ) / 22.; float a = 0.; if ( st > 0. ) for ( int k = 0; k < 22; k ++ ) { vec3 p = eye + ray * ( 9. + st * ( float( k ) + jit ) ); vec3 c = ( mMat * vec4( p, 1. ) ).xyz; if ( p.x > -10.9 && abs( c.x - .5 ) < .5 && abs( c.y - .5 ) < .5 ) a += step( c.z - .001, dot( texture2D( mMap, c.xy ), UNPACK ) ) * haze( p ); } sum += moon * a * st; }
      gl_FragColor = vec4( sum, far ); }`);
  const softPass = pass({ map: { value: beams.texture }, px: { value: new T.Vector2() } }, `uniform sampler2D map; uniform vec2 px; void main() { float mid = texture2D( map, v ).a, W = 0.; vec3 s = vec3( 0. ); for ( int x = 0; x < 4; x ++ ) for ( int y = 0; y < 4; y ++ ) { vec4 c = texture2D( map, v + ( vec2( x, y ) - 1.5 ) * px ); float w = exp( -abs( c.a - mid ) * .8 ); s += c.rgb * w; W += w; } gl_FragColor = vec4( s / W, mid ); }`);
  // Each frame is drawn a fraction of a pixel off, then blended with the ones before it: smooth edges, calm shadows, for almost nothing.
  const joinPass = pass({ map: { value: main.texture }, air: { value: soft.texture } }, 'uniform sampler2D map, air; void main() { gl_FragColor = vec4( texture2D( map, v ).rgb + texture2D( air, v ).rgb, 1. ); }');
  const calm = pass({ map: { value: mixed.texture }, old: { value: null }, depth: { value: main.depthTexture }, inv: { value: new T.Matrix4() }, was: { value: new T.Matrix4() }, px: { value: new T.Vector2() }, keep: { value: 0 } }, `uniform sampler2D map, old, depth; uniform mat4 inv, was; uniform vec2 px; uniform float keep;
    vec3 squash( vec3 c ) { return c / ( 1. + max( c.r, max( c.g, c.b ) ) ); } vec3 grow( vec3 c ) { return c / max( 1e-4, 1. - max( c.r, max( c.g, c.b ) ) ); }
    void main() { vec3 mid = vec3( 0. ), m1 = vec3( 0. ), m2 = vec3( 0. ); float z = 1.; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) { vec2 q = v + vec2( x, y ) * px; vec3 c = squash( texture2D( map, q ).rgb ); if ( x == 0 && y == 0 ) mid = c; m1 += c; m2 += c * c; z = min( z, texture2D( depth, q ).r ); }
      m1 /= 9.; vec3 dev = sqrt( max( vec3( 0. ), m2 / 9. - m1 * m1 ) ) * 1.35; vec4 w = inv * vec4( vec3( v, z ) * 2. - 1., 1. ); vec4 b = was * vec4( w.xyz / w.w, 1. ); vec2 q = b.xy / b.w * .5 + .5;
      float k = keep * step( abs( q.x - .5 ), .5 ) * step( abs( q.y - .5 ), .5 ); vec3 h = clamp( squash( texture2D( old, q ).rgb ), m1 - dev, m1 + dev ); gl_FragColor = vec4( grow( mix( mid, h, k ) ), 1. ); }`);
  const downPass = pass({ map: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } }, `uniform sampler2D map; uniform vec2 px; uniform float first; vec3 t( float x, float y ) { return min( texture2D( map, v + vec2( x, y ) * px ).rgb, vec3( 24. ) ); }
    void main() { vec3 c = t( 0., 0. ) * .25 + ( t( -1., -1. ) + t( 1., -1. ) + t( -1., 1. ) + t( 1., 1. ) ) * .125 + ( t( -2., 0. ) + t( 2., 0. ) + t( 0., -2. ) + t( 0., 2. ) ) * .0625; if ( first > 0. ) { float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( .75, 2.6, l ); } gl_FragColor = vec4( c, 1. ); }`);
  const upPass = pass({ map: { value: null }, add: { value: null }, px: { value: new T.Vector2() } }, `uniform sampler2D map, add; uniform vec2 px; void main() { vec3 c = texture2D( map, v ).rgb * 4.; for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( i < 2 ? -1. : 1., ( i & 1 ) == 0 ? -1. : 1. ); c += texture2D( map, v + o * px ).rgb + 2. * texture2D( map, v + ( i < 2 ? vec2( o.y, 0. ) : vec2( 0., o.y ) ) * px ).rgb; } gl_FragColor = vec4( c / 16. + texture2D( add, v ).rgb, 1. ); }`);
  const last = pass({ map: { value: null }, glow: { value: up[0].texture }, time: air.time, lights: { value: 0 }, alarm: { value: 0 }, fade: { value: 1 }, aspect: { value: 1.78 } }, `uniform sampler2D map, glow; uniform float time, lights, alarm, fade, aspect;
    vec3 film( vec3 x ) { x = mat3( .59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777 ) * x; x = ( x * ( x + .0245786 ) - .000090537 ) / ( x * ( .983729 * x + .432951 ) + .238081 ); return clamp( mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 ) * x, 0., 1. ); }
    void main() { vec2 q = ( v - .5 ) * vec2( aspect, 1. ); float e = dot( q, q ); vec2 split = ( v - .5 ) * e * .0022;
      vec3 c = vec3( texture2D( map, v - split ).r, texture2D( map, v ).g, texture2D( map, v + split ).b ) + texture2D( glow, v ).rgb * .11;
      vec2 o = vec2( dFdx( v.x ), dFdy( v.y ) ); vec3 round = ( texture2D( map, v + vec2( o.x, 0. ) ).rgb + texture2D( map, v - vec2( o.x, 0. ) ).rgb + texture2D( map, v + vec2( 0., o.y ) ).rgb + texture2D( map, v - vec2( 0., o.y ) ).rgb ) * .25; c = max( c * .75, c + clamp( ( c - round ) * .28, -.12, .12 ) ); // a touch of crispness
      c *= mix( 1. - .42 * smoothstep( .15, 1.05, e ), 1. - .16 * smoothstep( .3, 1.1, e ), lights ); c += vec3( .5, .012, .012 ) * alarm * ( .03 + dot( c, vec3( .4 ) ) + .1 * e );
      c = film( c * 1.12 ) * fade; c = mix( c * 12.92, 1.055 * pow( c, vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) );
      float grain = fract( sin( dot( gl_FragCoord.xy + mod( time, 7. ) * 91.7, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5; gl_FragColor = vec4( c + grain * .022, 1. ); }`);

  /* size, and dropping detail on slower computers */
  let fresh = true, turn = 0, W = 0, H = 0, quality = 1, slow = 0, frames = 0;
  function size() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, most = Math.sqrt(2.6e6 / (w * h)); // about 1440p
    const k = Math.min(devicePixelRatio || 1, most, 2) * quality; W = Math.max(2, Math.round(w * k)); H = Math.max(2, Math.round(h * k));
    gl.setSize(W, H, false); for (const t of [main, mixed, ...past]) t.setSize(W, H); fresh = true; mirror.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); const bw = Math.round(W / 2.2), bh = Math.round(H / 2.2); beams.setSize(bw, bh); soft.setSize(bw, bh);
    down.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); up.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.max(CAMERA.wide / camera.aspect, .33)) * 180 / Math.PI; camera.updateProjectionMatrix(); last.u.aspect.value = camera.aspect; dustU.px.value = H * .026;
  }
  addEventListener('resize', size); size();
  function watchSpeed(dt) { // two rough seconds in a row: draw fewer pixels
    if (document.hidden || dt > .3) return; slow += dt; if (++frames < 90) return;
    if (slow / frames > 1 / 46 && quality > .45) { quality *= .84; size(); } slow = frames = 0;
  }

  const v = new T.Vector3(), o = new T.Vector3(), view = new T.Matrix4(), before = new T.Matrix4(); let sway = 0;
  // From a point on the screen (-1..1 each way) to where that is in the museum.
  function reach(x, y, out) {
    v.set(x, y, .5).unproject(camera).sub(camera.position).normalize(); o.copy(camera.position); let t = 60;
    if (v.z < 0) t = Math.min(t, (HALL.back + .1 - o.z) / v.z); if (v.y < 0) t = Math.min(t, -o.y / v.y); if (v.y > 0) t = Math.min(t, (HALL.h - o.y) / v.y); if (v.x) t = Math.min(t, (Math.sign(v.x) * HALL.x - o.x) / v.x);
    return out.copy(o).addScaledVector(v, t);
  }
  const state = { shake: 0, lights: 0, wantLights: 0, alarm: 0, fade: 0, wantFade: 1 };
  function update(dt, time) {
    air.time.value = time; const lit = state.lights += (state.wantLights - state.lights) * (1 - Math.exp(-dt * 5)); state.fade += (state.wantFade - state.fade) * (1 - Math.exp(-dt * 1.6)); state.alarm = Math.max(0, state.alarm - dt * .55);
    sway += dt; camera.position.set(base.x + Math.sin(sway * .11) * .34, base.y + Math.sin(sway * .17) * .1, base.z); if (state.shake > .001) { camera.position.x += Math.sin(time * 71) * state.shake * .05; camera.position.y += Math.sin(time * 57) * state.shake * .07; state.shake *= Math.exp(-dt * 7); } camera.lookAt(look); camera.updateMatrixWorld();
    const flash = state.alarm * (.55 + .45 * Math.sin(time * 9));
    moon.intensity = 2.6 * (1 - lit * .8); sky.intensity = 1.25 + lit * 2.1; sky.color.set('#4a68b8').lerp(warm, lit); sky.groundColor.set('#2a2440').lerp(brown, lit);
    house.intensity = 2.7 * lit; house.shadow.autoUpdate = lit > .01; for (const [m, k] of shiny) m.envMapIntensity = k * (.1 + lit * .55); museum.m.bulb.color.set('#2a241c').lerp(bright, lit);
    last.u.lights.value = lit; last.u.alarm.value = flash; last.u.fade.value = state.fade;
    museum.dino.head.rotation.y = -.32 + Math.sin(time * .2) * .012;
    torches.forEach((t, i) => {
      const k = 1 - Math.exp(-dt * 26); t.x += (t.tx - t.x) * k; t.y += (t.ty - t.y) * k; t.focus += (t.wantFocus - t.focus) * (1 - Math.exp(-dt * 14)); t.from.lerp(t.home, 1 - Math.exp(-dt * 4));
      t.power = t.on ? Math.min(1, t.power + dt * 1.9) : Math.max(0, t.power - dt * 7);
      const flick = t.power < 1 && t.on ? [0, .7, .1, 0, .9, .35, .8, 1][Math.min(7, t.power * 8 | 0)] : t.power * (1 + .012 * Math.sin(time * 23 + i * 2)); t.lit = flick;
      const p = (205 + 170 * t.focus) * flick * (1 - lit * .5); t.angle = WIDE + (NARROW - WIDE) * t.focus;
      reach(t.x, t.y, t.hit); t.lamp.position.copy(t.from); t.lamp.position.x += Math.sin(time * 1.3 + i) * .015; t.lamp.target.position.copy(t.hit); t.dir.copy(t.hit).sub(t.lamp.position).normalize();
      t.lamp.color.copy(t.tint); t.lamp.intensity = p; t.lamp.angle = t.angle; t.lamp.shadow.needsUpdate = p > .01;
      t.lamp.distance = t.hit.distanceTo(t.lamp.position) + .7;
      air.tPos.value[i].copy(t.lamp.position); air.tDir.value[i].copy(t.dir); air.tTint.value[i].set(t.tint.r, t.tint.g, t.tint.b).multiplyScalar(p * (1 - lit)); air.tCos.value[i] = Math.cos(t.angle);
    });
  }
  const warm = new T.Color('#ffe8c8'), brown = new T.Color('#7a6448'), bright = new T.Color(9, 6.6, 3.8);
  function draw(dt) {
    gl.info.reset(); gl.shadowMap.needsUpdate = true;
    // the floor's reflection: look from under the floor, upside down
    flip.fov = camera.fov; flip.aspect = camera.aspect; flip.near = camera.near; flip.far = camera.far; flip.position.copy(camera.position); flip.position.y *= -1; flip.up.set(0, -1, 0); v.copy(look); v.y *= -1; flip.lookAt(v); flip.updateMatrixWorld(); flip.projectionMatrix.copy(camera.projectionMatrix); flip.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrorU.mirrorMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(flip.projectionMatrix).multiply(flip.matrixWorldInverse);
    museum.floor.visible = false; gl.setRenderTarget(mirror); gl.clear(); gl.render(scene, flip); museum.floor.visible = true;
    turn++; const hal = (i, b) => { let f = 1, o = 0; while (i) { f /= b; o += f * (i % b); i = i / b | 0; } return o - .5; }, P = camera.projectionMatrix, still = view.copy(P).multiply(camera.matrixWorldInverse);
    P.elements[8] += 2 * hal(turn % 8 + 1, 2) / W; P.elements[9] += 2 * hal(turn % 8 + 1, 3) / H; camera.projectionMatrixInverse.copy(P).invert();
    gl.setRenderTarget(main); gl.clear(); gl.render(scene, camera);
    const b = beamPass.u; b.inv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); b.eye.value.copy(camera.position);
    torches.forEach((t, i) => { b.tMap.value[i] = t.lamp.shadow.map?.texture || null; b.tMat.value[i].copy(t.lamp.shadow.matrix); }); b.mMap.value = moon.shadow.map?.texture || null; b.mMat.value.copy(moon.shadow.matrix); b.moon.value.set(.0042, .0068, .0135).multiplyScalar((1 - state.lights) * 1.5);
    beamPass.draw(gl, beams); softPass.u.px.value.set(1 / beams.width, 1 / beams.height); softPass.draw(gl, soft);
    joinPass.draw(gl, mixed); const now = past[turn & 1], c = calm.u; c.old.value = past[turn + 1 & 1].texture; c.inv.value.copy(b.inv.value); c.was.value.copy(before); c.px.value.set(1 / W, 1 / H); c.keep.value = fresh ? 0 : .88; fresh = false; calm.draw(gl, now); before.copy(still);
    camera.updateProjectionMatrix(); last.u.map.value = now.texture;
    let from = now; down.forEach((t, i) => { downPass.u.map.value = from.texture; downPass.u.px.value.set(1 / from.width, 1 / from.height); downPass.u.first.value = i ? 0 : 1; downPass.draw(gl, t); from = t; });
    for (let i = 3; i >= 0; i--) { upPass.u.map.value = from.texture; upPass.u.add.value = down[i].texture; upPass.u.px.value.set(1 / from.width, 1 / from.height); upPass.draw(gl, up[i]); from = up[i]; }
    last.draw(gl, null); if (dt) watchSpeed(dt);
  }
  // Spread the torches along the front so everybody's beam comes from its own place.
  function seat(ids) { ids.forEach((id, i) => { const t = torches[id]; t.home.set(...torchAt(i, ids.length)); if (t.power === 0) t.from.copy(t.home); }); }
  const compile = () => gl.compile(scene, camera), project = (x, y, z) => { v.set(x, y, z).project(camera); return [v.x * .5 + .5, .5 - v.y * .5]; };
  return { gl, star, scene, camera, museum, torches, state, update, draw, seat, project, compile, size, get quality() { return quality; }, set quality(q) { quality = q; size(); } };
}
