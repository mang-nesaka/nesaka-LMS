import { describe, expect, it } from 'vitest';
import { getAttendanceDeviceIncidentPolicy } from './attendanceDevicePolicy';

describe('attendance device incident policy', () => {
  it('applies a 60-minute cooldown to the first incident', () => {
    expect(getAttendanceDeviceIncidentPolicy(0)).toEqual({
      level: 'COOLDOWN',
      lockMinutes: 60,
      locksDeviceOwner: false,
    });
  });

  it('locks both students for 24 hours after a repeated incident', () => {
    expect(getAttendanceDeviceIncidentPolicy(1)).toEqual({
      level: 'LOCK_24H',
      lockMinutes: 24 * 60,
      locksDeviceOwner: true,
    });
  });
});