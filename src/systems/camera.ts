// 카메라: 플레이어(또는 놀이기구 중심)를 따라가고 Q/E 로 부드럽게 회전, 관람차에서 줌아웃.
import { BALANCE } from '../config/balance';
import { approach, approachAngle } from './mathx';

export interface Camera {
  x: number;
  y: number;
  yaw: number;
  targetYaw: number;
  zoom: number;
}

export const createCamera = (x: number, y: number): Camera => ({ x, y, yaw: 0, targetYaw: 0, zoom: 1 });

export interface CameraInput {
  /** -1(Q) .. 1(E) */
  rotate: number;
  followX: number;
  followY: number;
  /** 자동 회전 rad/s (탑승 연출) */
  autoSpin: number;
  zoom: number;
}

export function updateCamera(c: Camera, dtSec: number, i: CameraInput): void {
  c.targetYaw += (i.rotate * BALANCE.camera.yawSpeed + i.autoSpin) * dtSec;
  c.yaw = approachAngle(c.yaw, c.targetYaw, BALANCE.camera.yawEase, dtSec);
  if (Math.abs(c.targetYaw) > BALANCE.camera.wrapAt) {
    const shift = Math.sign(c.targetYaw) * BALANCE.camera.wrapAt;
    c.targetYaw -= shift;
    c.yaw -= shift;
  }
  c.x = approach(c.x, i.followX, BALANCE.camera.followEase, dtSec);
  c.y = approach(c.y, i.followY, BALANCE.camera.followEase, dtSec);
  c.zoom = approach(c.zoom, i.zoom, BALANCE.camera.zoomEase, dtSec);
}
