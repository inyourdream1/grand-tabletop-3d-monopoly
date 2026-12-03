export type CameraMode = 'steady' | 'follow';

export type AutoCameraAction = 'none' | 'gentle_frame' | 'follow_orbit';

/**
 * Pure camera framing policy:
 * - 'steady' (default): Never zooms or orbits automatically during AI turns. On human turns,
 *   applies only gentle, orientation-preserving framing unless the user has manually orbited.
 * - 'follow': Dynamically tracks active rolls and token hops unless the user manually orbits.
 */
export function resolveAutoCameraAction(
  mode: CameraMode,
  isHumanActor: boolean,
  userHasManualOrbit: boolean,
): AutoCameraAction {
  if (userHasManualOrbit) return 'none';
  if (mode === 'steady') {
    return isHumanActor ? 'gentle_frame' : 'none';
  }
  return 'follow_orbit';
}
