import { useEffect } from 'react';
import { poseStore, type Pose } from './poses';

/**
 * Sets the vault pose while a page is mounted. The pose is compared by value,
 * so passing a new object with the same contents does not restart the easing.
 */
export function usePose(pose: Pose) {
  const key = JSON.stringify(pose);
  useEffect(() => {
    poseStore.set(JSON.parse(key) as Pose);
  }, [key]);
}
