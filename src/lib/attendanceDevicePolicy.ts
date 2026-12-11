export const DEVICE_COOLDOWN_MINUTES = 60;
export const DEVICE_INCIDENT_WINDOW_HOURS = 24;
export const DEVICE_REPEAT_LOCK_HOURS = 24;

export type AttendanceDeviceIncidentLevel = 'COOLDOWN' | 'LOCK_24H';

export function getAttendanceDeviceIncidentPolicy(recentIncidentCount: number) {
  const repeated = recentIncidentCount > 0;
  return {
    level: (repeated ? 'LOCK_24H' : 'COOLDOWN') as AttendanceDeviceIncidentLevel,
    lockMinutes: repeated ? DEVICE_REPEAT_LOCK_HOURS * 60 : DEVICE_COOLDOWN_MINUTES,
    locksDeviceOwner: repeated,
  };
}