import * as THREE from "three";

export function fitArenaCamera(camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld();
  const vertical =
    Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2) * 0.92;
  const horizontal = vertical * camera.aspect;
  const corner = new THREE.Vector3();
  let retreat = 0;
  for (const x of [-11, 11])
    for (const y of [-0.5, 1])
      for (const z of [-11, 11]) {
        corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        // In camera space, moving back adds depth without changing X/Y.
        // Unlike projected ratios, this is bounded even behind the near plane.
        retreat = Math.max(
          retreat,
          Math.abs(corner.x) / horizontal + corner.z,
          Math.abs(corner.y) / vertical + corner.z,
          camera.near * 2 + corner.z,
        );
      }
  camera.position.addScaledVector(camera.getWorldDirection(corner), -retreat);
}
