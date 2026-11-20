import * as THREE from 'three';
import { computeLegBindings, hips, knees } from './leg-bindings';

export function rigLegs(model: THREE.Object3D, bindings?: Uint8Array) {
  const body = model.getObjectByName('body') as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >;
  const pos = body.geometry.getAttribute('position');
  const weights =
    bindings?.length === pos.count * 3 ? bindings : computeLegBindings(pos);
  body.geometry.setAttribute('legBind', new THREE.BufferAttribute(weights, 3));
  const rotations = () =>
    Array.from({ length: 6 }, () => new THREE.Quaternion());
  const hipAngles = rotations(),
    kneeAngles = rotations();
  const pivots = (points: number[][]) =>
    Array.from({ length: 6 }, (_, i) => {
      const [x, y, z] = points[i % 3];
      return new THREE.Vector3(i < 3 ? -x : x, y, z);
    });
  const hipPivots = pivots(hips),
    kneePivots = pivots(knees);
  body.material = body.material.clone();
  body.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      hipAngles: { value: hipAngles },
      kneeAngles: { value: kneeAngles },
      hipPivots: { value: hipPivots },
      kneePivots: { value: kneePivots },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 legBind;
        uniform vec4 hipAngles[6], kneeAngles[6];
        uniform vec3 hipPivots[6], kneePivots[6];
        vec3 turnLimb(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        int limb=int(legBind.x); vec2 weights=legBind.yz/255.;
        if(weights.x>0.){
          vec3 n=mix(objectNormal,turnLimb(kneeAngles[limb],objectNormal),weights.y);
          objectNormal=mix(objectNormal,turnLimb(hipAngles[limb],n),weights.x);
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if(weights.x>0.){
          vec3 bent=mix(transformed,kneePivots[limb]+turnLimb(kneeAngles[limb],transformed-kneePivots[limb]),weights.y);
          transformed=mix(transformed,hipPivots[limb]+turnLimb(hipAngles[limb],bent-hipPivots[limb]),weights.x);
        }`,
      );
  };
  const turn = new THREE.Euler();
  return (time: number, lift: number, bank: number) => {
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1,
        pair = i % 3;
      const phase = time * 2.4 + pair * 1.83 + (side < 0 ? 1.12 : 0);
      const flex = Math.sin(phase),
        aft = Math.sin(phase * 0.48 + i);
      hipAngles[i].setFromEuler(
        turn.set(
          lift * (0.075 + flex * 0.055 + aft * 0.024),
          lift * (side * aft * 0.032 + bank * 0.07),
          lift * (side * (0.052 + 0.034 * flex) + bank * 0.09),
        ),
      );
      kneeAngles[i].setFromEuler(
        turn.set(
          lift * (-0.095 + 0.074 * Math.sin(phase - 0.76)),
          0,
          lift * side * 0.047 * Math.sin(phase - 0.48),
        ),
      );
    }
  };
}
