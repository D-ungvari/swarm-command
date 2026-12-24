/**
 * The look of units and structures, in GLSL. `readSurface` turns the vertex attributes and two tiling
 * textures into a material; `RE_Direct` and `addModelLight` are the lighting on top of Three.js.
 *
 * All positions are in rest space (tiles), so patterns stay glued to a part while it moves.
 */
export const SURFACE_GLSL = /* glsl */`
struct Surface {
  vec3 paint; float rough; float metal;
  /** Ambient light that reaches this point, 0..1. */
  float light;
  vec3 slope;
  vec3 glow;
  /** Clear second layer: varnish, spit, polish. */
  float coat; float coatRough;
  /** Share of the sun's broad highlight that is left; dull horn and flesh would glare otherwise. */
  float gloss;
  /** Light bleeding past the terminator, and light shining through from behind. */
  vec3 scatter; float through;
};
Surface surface;
struct Layer { vec2 mask; vec3 slope; };
vec3 triWeight;

/** Texture from three sides. blur skips that many mip levels, for soft patches without the fine pattern. */
Layer readLayer(sampler2D map, vec3 p, float blur) {
  vec4 x = texture2D(map, p.zy, blur);
  vec4 y = texture2D(map, p.xz, blur);
  vec4 z = texture2D(map, p.xy, blur);
  Layer l;
  l.mask = x.ba * triWeight.x + y.ba * triWeight.y + z.ba * triWeight.z;
  vec4 sx = x * 2.0 - 1.004;
  vec4 sy = y * 2.0 - 1.004;
  vec4 sz = z * 2.0 - 1.004;
  l.slope = vec3(0.0, sx.y, sx.x) * triWeight.x + vec3(sy.x, 0.0, sy.y) * triWeight.y + vec3(sz.x, sz.y, 0.0) * triWeight.z;
  return l;
}

float saturate1(float v) { return clamp(v, 0.0, 1.0); }

/** Anti-aliased line of a given width in tiles. Fades out when thinner than a pixel instead of shimmering. */
float inkLine(float d, float width, float px) {
  return (1.0 - smoothstep(width * 0.5 - px * 0.25, width * 0.5 + px * 0.75, abs(d))) * min(1.0, width / px);
}

/** Matches volumeLight in kit/occlusion.ts. */
float volumeLight(vec3 n) {
  vec3 s = n * uVolumeTexel;
  float near = texture(uVolume, vVolume + s * 1.4).r;
  #if SHADING > 1
    float far = texture(uVolume, vVolume + s * 3.4).r;
  #else
    float far = near * 0.7;
  #endif
  return max(0.0, 1.0 - max(0.0, near - 0.3) * 1.15) * (1.0 - far * 0.55);
}

void readSurface() {
  int kind = int(vStyle.x + 0.5);
  int pattern = int(vStyle.y + 0.5);
  float seed = vStyle.z;
  vec3 n = normalize(vRestN.xyz);
  triWeight = abs(n);
  triWeight = triWeight * triWeight * triWeight;
  triWeight /= triWeight.x + triWeight.y + triWeight.z + 1e-5;
  float px = max(length(dFdx(vRest.xyz)), length(dFdy(vRest.xyz))) + 1e-5;
  // Fine grain is for close-ups: at game size only the large forms stay, so nothing flickers
  float close = 1.0 - smoothstep(0.004, 0.0125, px);
  float coarse = 1.0 - close;

  // Multisampling reads varyings a little outside thin triangles, so nothing below may trust their range
  // Paint in the owner's colour: the base colour only sets how light it is
  vec3 paint = max(vPaint.rgb, 0.0);
  float value = dot(paint, vec3(0.3, 0.59, 0.11));
  float teamValue = dot(vTeam.rgb, vec3(0.3, 0.59, 0.11));
  vec3 livery = mix(vTeam.rgb, vec3(teamValue * 1.5), 0.08) * (0.1 + value * 1.4);
  paint = mix(paint, livery + paint * 0.06, saturate1(vPaint.a));

  float crease = saturate1(vShape.y);
  float ridge = saturate1(vShape.z);
  float wear = saturate1(vShape.w);
  #if SHADING > 0
    surface.light = volumeLight(n) * (1.0 - crease * 0.75);
  #else
    surface.light = vShape.x * (1.0 - crease * 0.75);
  #endif
  // Where dirt settles: folds, joints and undersides
  float shelter = saturate1(1.0 - surface.light * 1.12);

  surface.rough = saturate1(vMat.y);
  surface.metal = saturate1(vMat.x);
  surface.slope = vec3(0.0);
  surface.glow = paint * vMat.z;
  surface.coat = 0.0;
  surface.coatRough = 0.25;
  surface.gloss = 1.0;
  surface.scatter = vec3(0.0);
  surface.through = 0.0;

  // Place on the plate, in tiles from its middle, and the way to its border
  vec2 extent = vec2(abs(vFace.z), vFace.w);
  vec2 at = vFace.xy * extent;
  vec2 gap = extent - abs(at);
  bool plate = extent.y > 0.004;
  float narrow = extent.y;
  float border = plate && vFace.z > 0.0 ? min(gap.x, gap.y) : 1.0;

  if (kind == 5 || kind == 1 || kind == 6) {
    vec3 shift = seed * vec3(3.17, 7.71, 5.33);
    // Small machines get finer wear, so chips never look like camouflage
    float grain = clamp(abs(vRest.w) / 16.0, 0.8, 1.9);
    Layer fine = readLayer(uHard, vRest.xyz * 2.3 * grain + shift, 0.0);
    fine.mask = mix(fine.mask, vec2(0.5, 0.12), coarse * 0.35);
    fine.slope *= close;
    #if SHADING > 1
      Layer broad = readLayer(uHard, vRest.xyz * 0.52 * grain + shift.zxy, 0.0);
      // Rain and oil run down the sides
      vec2 side = triWeight.xz / (triWeight.x + triWeight.z + 1e-4);
      float run = texture2D(uHard, vec2(vRest.z * 2.6 + seed, vRest.y * 0.23)).b * side.x + texture2D(uHard, vec2(vRest.x * 2.6 + seed, vRest.y * 0.23)).b * side.y;
      float streak = smoothstep(0.52, 0.86, run) * (1.0 - abs(n.y));
    #else
      // The fine wear stands in for the broad one, held back so that dirt does not turn into speckles
      Layer broad = fine;
      broad.mask = mix(broad.mask, vec2(0.5, 0.12), 0.65);
      float streak = 0.0;
    #endif
    float ragged = fine.mask.x * 0.72 + broad.mask.x * 0.28;
    // Worn borders never get thinner than a pixel, so plates stay apart from afar
    float rimLight = exp(-max(0.0, border) / max(0.011, px * 1.1));
    float exposed = max(ridge, rimLight * 0.8) * mix(0.35, 1.0, surface.light);
    surface.slope = fine.slope * (kind == 5 ? 0.38 : kind == 1 ? 0.6 : 0.5);

    float groove = 0.0;
    float lip = 0.0;
    float bolt = 0.0;
    // Panels between seams differ in shade; that still reads when the seams themselves are too fine
    float panel = 1.0;
    #if SHADING > 1
    if (plate && narrow > 0.02 && kind != 6 && pattern != 1) {
      float inset = clamp(narrow * 0.3, 0.012, 0.055);
      int seam = pattern;
      if (seam == 0) {
        float pick = fract(seed * 7.31);
        seam = kind == 1 || narrow < 0.035 ? 1 : pick < 0.4 ? 2 : pick < 0.7 ? 4 : 1;
        // A seam parallel to the box only suits outlines that are boxes
        if (seam == 2 && vFace.z < 0.0) seam = 4;
      }
      float width = clamp(narrow * 0.036, 0.0022, 0.007);
      if (seam == 2 || seam == 3) {
        float d = min(gap.x, gap.y) - inset;
        panel = mix(1.1, 0.84, smoothstep(-px, px, d));
        groove = inkLine(d, width, px);
        lip = inkLine(d - width, width, px);
      } else if (seam == 4 && extent.x < 3.9) {
        float pitch = extent.x / (1.0 + floor(extent.x / (narrow * 1.7)));
        float across = at.x / pitch * 0.5 + fract(seed * 3.7) * 0.6;
        float d = (fract(across) - 0.5) * pitch * 2.0;
        float cell = floor(across) + seed * 9.0;
        panel = 0.8 + 0.34 * mix(fract(cell * 0.618), fract((cell + 1.0) * 0.618), smoothstep(-px, px, d));
        groove = inkLine(d, width, px);
        lip = inkLine(d - width, width, px);
      }
      if (seam == 3) {
        float r = length(gap - inset * 1.9);
        float size = clamp(inset * 0.42, 0.005, 0.016);
        bolt = (1.0 - smoothstep(size - px, size + px, r)) * min(1.0, size / px);
        groove = max(groove * (1.0 - bolt), inkLine(r - size * 1.25, size * 0.5, px));
      }
    }
    #endif
    if (pattern == 5) {
      float pitch = plate ? max(0.02, narrow * 1.5) : 0.06;
      float d = plate ? at.x + at.y : vRest.x + vRest.y + vRest.z;
      float wave = abs(fract(d / pitch * 0.5) - 0.5) * 2.0 - 0.5;
      paint = mix(paint, vec3(0.016), smoothstep(-px / pitch, px / pitch, wave));
    } else if (pattern == 6 && plate) {
      float w = narrow * 0.24;
      paint = mix(paint, vec3(0.55, 0.57, 0.58), (1.0 - smoothstep(w - px, w + px, abs(at.y))) * 0.85);
    } else if (pattern == 7 && plate) {
      float pitch = clamp(narrow * 0.42, 0.014, 0.06);
      float f = fract(at.x / pitch);
      float inside = smoothstep(0.0, px + 0.002, min(gap.x, gap.y) - narrow * 0.12);
      float slat = smoothstep(0.42, 0.5, f) * (1.0 - smoothstep(0.92, 1.0, f));
      float shown = min(1.0, pitch * 0.4 / px);
      paint *= mix(1.0, mix(0.42, mix(0.05, 1.15, slat), shown), inside);
      surface.light *= mix(1.0, mix(0.5, mix(0.25, 1.0, slat), shown), inside);
    }

    if (kind == 5) {
      // No two plates left the paint shop alike, and some were replaced
      float shade = fract(seed * 13.7);
      paint *= 0.72 + shade * 0.42 - step(0.8, fract(seed * 29.3)) * 0.3;
      paint *= 1.0 + vec3(0.1, 0.0, -0.08) * (fract(seed * 5.13) - 0.5);
      paint *= mix(0.5, 1.06, n.y * 0.5 + 0.5) * (0.6 + broad.mask.x * 0.52 + ragged * 0.24);
      // Bleached in patches where the sun hits, a lighter worn band along the borders
      float luma = dot(paint, vec3(0.3, 0.59, 0.11));
      // Warm team colours pale much sooner to the eye than blue ones
      float keep = 1.0 - 0.65 * vPaint.a * saturate1((vTeam.r - vTeam.b) * 2.5);
      float bleached = saturate1(n.y * 1.2) * (0.05 + 0.26 * smoothstep(0.45, 0.75, broad.mask.x));
      // Towards a lighter, dustier shade of itself: plain grey would turn red paint pink
      paint = mix(paint, mix(paint * 1.35, luma * vec3(1.25, 1.12, 0.92), 0.45) + 0.006, saturate1(bleached + exposed * 0.3) * keep);
      paint *= 0.75 + 0.25 * keep;
      paint *= panel * (1.0 + exposed * 0.75);
      surface.rough += (broad.mask.x - 0.5) * 0.28 - exposed * 0.05 + coarse * 0.06;
      surface.coat = 0.3;
      surface.gloss = 0.7;
      surface.coatRough = 0.3 + broad.mask.x * 0.15;

      float amount = wear * (exposed * 0.8 + 0.12 + 0.1 * smoothstep(0.55, 0.8, broad.mask.x));
      float chip = smoothstep(0.86, 0.89, ragged + amount);
      float primer = smoothstep(0.825, 0.85, ragged + amount) * (1.0 - chip);
      paint = mix(paint, vec3(0.055, 0.05, 0.048) + paint * 0.25, primer * 0.8);
      paint = mix(paint, vec3(0.3, 0.31, 0.33), chip * 0.85);
      surface.metal = mix(surface.metal, 0.9, chip);
      surface.rough = mix(surface.rough, 0.36, chip);
      surface.coat *= 1.0 - max(chip, primer);
      float scratch = smoothstep(0.55, 0.95, fine.mask.y) * wear;
      paint = mix(paint, vec3(luma * 0.7 + 0.12), scratch * 0.45);
      surface.slope += fine.slope * (chip + primer) * 0.5;
    } else if (kind == 1) {
      paint *= (0.72 + broad.mask.x * 0.5) * (1.0 + (fract(seed * 13.7) - 0.5) * 0.24);
      // Brushed grain, bright handled edges, heat and oil in between
      paint *= 0.86 + fine.mask.y * 0.55;
      surface.rough += 0.2 * (broad.mask.x - 0.5) + fine.mask.y * 0.12 - exposed * 0.14;
      paint = mix(paint, paint * 1.5 + vec3(0.09, 0.09, 0.095), exposed * (0.35 + 0.65 * ragged) * (0.4 + wear * 0.8));
      paint = mix(paint, paint * vec3(1.05, 0.82, 0.6), smoothstep(0.6, 0.85, broad.mask.x) * 0.35);
    } else {
      paint *= 0.75 + broad.mask.x * 0.6;
      paint += vec3(0.03, 0.028, 0.026) * exposed;
    }

    paint *= 1.0 - groove * 0.62;
    surface.light *= 1.0 - groove * 0.4;
    paint *= 1.0 + lip * 0.3;
    paint = mix(paint, vec3(0.2, 0.205, 0.215), bolt * 0.7);

    float grime = saturate1(shelter * 1.35 * (0.3 + ragged * 1.2) + streak * (0.35 + 0.7 * wear) * (0.5 + shelter) + smoothstep(0.55, 0.2, broad.mask.x) * 0.95 * wear - 0.08);
    grime = max(grime, groove * 0.4);
    paint = mix(paint, vec3(0.026, 0.021, 0.018), grime * 0.68);
    surface.rough = mix(surface.rough, 0.78, grime * 0.75);
    surface.metal *= 1.0 - grime * 0.6;
    surface.coat *= 1.0 - grime;
    // Dust kicked up from the ground
    float dust = step(0.0, vRest.w) * exp(-max(0.0, vRest.y) / 0.2) * (0.3 + ragged * 0.9) * (0.6 + 0.4 * abs(n.y));
    dust += saturate1(n.y) * smoothstep(0.55, 0.85, broad.mask.x) * 0.9 * wear;
    dust = saturate1(dust * 0.75);
    paint = mix(paint, vec3(0.14, 0.115, 0.085), dust * 0.62);
    surface.rough = mix(surface.rough, 0.92, dust);
    surface.metal *= 1.0 - dust * 0.8;
    surface.coat *= 1.0 - dust;
  } else if (kind == 2 || kind == 3 || kind == 10 || kind == 11) {
    float bone = saturate1(vMat.w - 1.0);
    float shell = saturate1(vMat.w) * (1.0 - bone);
    float web = saturate1(-vMat.w);
    float flesh = 1.0 - max(bone, max(shell, web));
    Layer fine = readLayer(uSoft, vRest.xyz * 1.8, 0.0);
    fine.mask = mix(fine.mask, vec2(0.42, 0.1), coarse * 0.8);
    fine.slope *= close;
    #if SHADING > 1
      Layer broad = readLayer(uSoft, vRest.zxy * 0.41 + 0.37, 3.0);
    #else
      Layer broad = fine;
    #endif
    float mottle = broad.mask.x * 1.25;
    surface.slope = fine.slope * (flesh * 1.5 + shell * 0.35 + web * 0.7 + bone * 0.2) + broad.slope * (0.7 - shell * 0.5 - bone * 0.55) * (0.4 + 0.6 * close);

    vec3 meat = mix(paint, vec3(value), 0.12) * (0.34 + 0.5 * mottle + 0.36 * fine.mask.x);
    // Blood shows in the folds and between the pores, fat on the ridges
    meat = mix(meat, meat * vec3(1.2, 0.5, 0.5), saturate1((1.0 - fine.mask.x) * 0.55 + shelter * 0.8));
    meat = mix(meat, meat * vec3(0.5, 0.3, 0.52), saturate1(fine.mask.y * 0.5 + broad.mask.y * 0.6));
    meat = mix(meat, meat * 1.4 + vec3(0.035, 0.022, 0.014), ridge * 0.6);

    // Horn grown in layers: near black at the root, richer over the back, pale where it thins out
    float growth = (vRest.z + vRest.y * 0.45 + abs(vRest.x) * 0.3) * 12.0 + broad.mask.x * 0.7;
    float layerEdge = (0.5 + 0.5 * sin(growth * 6.283)) * (1.0 - smoothstep(0.012, 0.03, px));
    vec3 horn = paint * mix(0.5, 1.2, saturate1(mottle * 0.9)) * (0.84 + 0.3 * fine.mask.x) * (1.0 - layerEdge * 0.26);
    horn = mix(horn, horn * vec3(0.6, 0.62, 0.95), smoothstep(0.35, 0.75, broad.mask.x) * 0.3);
    horn = mix(horn, paint * 1.45 + vec3(0.05, 0.03, 0.022), ridge * (0.35 + 0.4 * fine.mask.x));
    horn *= mix(vec3(1.0), vec3(0.42, 0.32, 0.38), shelter);

    float ring = 0.5 + 0.5 * sin((vRest.x + vRest.y * 1.3 + vRest.z) * 95.0 + broad.mask.x * 9.0);
    ring = mix(0.5, ring, saturate1(0.035 / px - 1.0));
    vec3 tusk = paint * (0.86 + 0.14 * ring) * (0.75 + 0.5 * mottle);
    tusk = mix(tusk, tusk * vec3(0.5, 0.32, 0.2), saturate1(shelter * 1.3 + broad.mask.y * 0.3));
    tusk = mix(tusk, tusk * 1.25 + 0.02, ridge * 0.5);

    vec3 skin = paint * (0.7 + 0.5 * mottle);
    skin = mix(skin, skin * vec3(0.32, 0.16, 0.24), saturate1(fine.mask.y * 0.8 + broad.mask.y * 0.8));

    paint = meat * flesh + horn * shell + tusk * bone + skin * web;
    // Spit and slime lie in patches
    float wet = smoothstep(0.52, 0.72, broad.mask.x + (1.0 - fine.mask.x) * 0.12);
    surface.rough += flesh * (0.16 - wet * 0.24) + shell * (0.2 - ridge * 0.1) + (0.5 - fine.mask.x) * 0.12;
    // Shell shines along its edges, not across the dome
    surface.coat = flesh * (0.08 + wet * 0.55) + shell * (0.06 + ridge * 0.6 + wet * 0.1) + bone * 0.35 + web * 0.3;
    surface.gloss = 0.4 + ridge * 0.3 + (flesh * wet + bone) * 0.2;
    surface.coatRough = 0.2 + 0.08 * (1.0 - wet) + flesh * 0.04;
    surface.scatter = vec3(1.0, 0.3, 0.2) * (flesh * 0.42 + web * 0.6 + bone * 0.25) + vec3(0.5, 0.13, 0.16) * shell * (0.2 + ridge * 0.45);
    surface.through = web + flesh * 0.06 + shell * ridge * 0.3;
    // Dried mud on the feet
    float mud = step(0.0, vRest.w) * exp(-max(0.0, vRest.y) / 0.07) * (0.4 + 0.6 * fine.mask.x);
    paint = mix(paint, vec3(0.055, 0.04, 0.034), saturate1(mud) * 0.5);
    surface.coat *= 1.0 - saturate1(mud) * 0.7;
  } else if (kind == 4) {
    Layer fine = readLayer(uHard, vRest.xyz * 0.8, 0.0);
    paint *= 0.55 + fine.mask.x * 0.7 + (fine.mask.y - 0.2) * 0.12;
    paint *= mix(vec3(0.45, 0.43, 0.42), vec3(1.0), surface.light);
    paint *= 1.0 + ridge * 0.25;
    surface.slope = fine.slope * 1.1;
  } else if (kind == 7) {
    surface.coat = 1.0;
    surface.coatRough = 0.07;
  } else if (kind != 8 && kind != 9) {
    paint *= mix(vec3(0.4, 0.37, 0.38), vec3(1.0), surface.light) * (1.0 + ridge * 0.2);
    surface.coat = vMat.y < 0.5 ? 0.4 : 0.0;
  }
  surface.paint = paint;
}

/** Light given off by the surface itself. */
vec3 surfaceGlow(float facing) {
  float strength = vMat.z;
  int kind = int(vStyle.x + 0.5);
  if (strength < 0.004 && kind != 7) return vec3(0.0);
  vec3 c = vPaint.rgb;
  if (kind == 8) {
    // Hot in the middle of the lens or flame, deep colour at its border
    float core = facing * facing;
    if (vFace.w > 0.002 && vFace.z < 3.9) {
      vec2 q = 1.0 - abs(vFace.xy);
      core = smoothstep(0.0, 0.8, min(q.x, q.y));
    }
    return strength * (c * c * 0.35 + c * core * 0.75 + mix(c, vec3(1.0), 0.7) * core * core * core * 0.45);
  }
  if (kind == 9) {
    float t = uTime * 0.05;
    vec2 a = texture2D(uSoft, vRest.xz * 0.55 + vec2(t, t * 0.6)).ba;
    vec2 b = texture2D(uSoft, vRest.zx * 0.8 - vec2(t * 0.7, t) + a.x * 0.1).ba;
    float swirl = saturate1((a.x + b.x) * 0.95 - 0.25);
    return strength * mix(c * c * 0.4, c * 1.15 + c.g * vec3(0.1, 0.12, 0.05), swirl * swirl) * (0.75 + 0.35 * facing);
  }
  if (kind == 7) {
    // Look into the glass: bands of light at some depth, dark toward the rim
    vec3 eye = normalize(vViewPosition);
    vec3 deep = vRest.xyz - vec3(dot(eye, vToViewX), dot(eye, vToViewY), 0.0) * 0.05;
    float bands = 0.55 + 0.45 * sin(deep.y * 160.0 + sin(deep.x * 30.0) * 1.5);
    float lit = smoothstep(0.25, 1.0, facing);
    lit *= lit * mix(1.0, 0.35, smoothstep(-0.2, 0.75, normalize(vRestN.xyz).y));
    return mix(c * c * 0.6, c * 1.25, lit) * (strength * (0.2 + 1.1 * bands * lit) + 0.02);
  }
  if (kind == 2 || kind == 10) return surface.paint * strength * (0.7 + 0.6 * facing);
  return c * strength;
}
`;

export const SURFACE_LIGHT_GLSL = /* glsl */`
/** GGX highlight of the clear layer, water-like. */
float coatHighlight(vec3 l, vec3 v, vec3 n, float rough) {
  vec3 h = normalize(l + v);
  float a = rough * rough;
  float nh = saturate(dot(n, h));
  float lh = saturate(dot(l, h));
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float f = 0.04 + 0.96 * pow(1.0 - lh, 5.0);
  return min(3.0, a * a * f / (12.566 * d * d * max(0.12, lh * lh)));
}

void RE_Direct_Unit(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 before = reflectedLight.directSpecular;
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directSpecular = mix(before, reflectedLight.directSpecular, surface.gloss);
  float nl = dot(geometryNormal, directLight.direction);
  float wrapped = saturate((nl + 0.5) / 1.5);
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(material.diffuseContribution) * surface.scatter * max(0.0, wrapped * wrapped - saturate(nl) * 0.55);
  if (surface.coat > 0.01) reflectedLight.directSpecular += directLight.color * saturate(nl) * surface.coat * coatHighlight(directLight.direction, geometryViewDir, geometryNormal, surface.coatRough);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Unit

/** Cool back light and a soft fill, only for models, so they stand off the ground. Tinted by the sky of the map. */
void addModelLight(vec3 n, vec3 v, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  #if NUM_HEMI_LIGHTS > 0
    vec3 sky = hemisphereLights[0].skyColor;
    vec3 back = normalize((viewMatrix * vec4(0.55, 0.5, -0.67, 0.0)).xyz);
    vec3 fill = normalize((viewMatrix * vec4(0.75, 0.25, 0.6, 0.0)).xyz);
    float nv = saturate(dot(n, v));
    float grazing = (1.0 - nv) * (1.0 - nv);
    // Along the contour, away from the sun: strong enough to part dark units from dark ground, the fraction of vTeam.w says how much a model may stand out
    reflectedLight.indirectSpecular += sky * grazing * saturate(dot(n, back) * 0.8 + 0.3) * (0.1 + fract(vTeam.w) * 0.6 + surface.coat * 0.15);
    reflectedLight.indirectDiffuse += sky * material.diffuseContribution * saturate(dot(n, fill)) * 0.14;
  #endif
  #if NUM_DIR_LIGHTS > 0 && SHADING > 1
    if (surface.through > 0.01) {
      vec3 sun = directionalLights[0].direction;
      float glow = saturate(-dot(n, sun)) * 0.8 + pow(saturate(dot(-v, sun)), 3.0);
      reflectedLight.directDiffuse += directionalLights[0].color * BRDF_Lambert(material.diffuseContribution) * vec3(1.5, 0.75, 0.6) * glow * surface.through;
    }
  #endif
}
`;
