import { worldToGeo } from './airfields';
import type { AeroTelemetry, CameraMode, FlightLogSample } from './types';

/**
 * Flight Session Telemetry Logger
 * Mirrors Assets/Scripts/Data/SessionLogger.cs in the Unity 6 URP codebase.
 */
export class FlightSessionLogger {
  private samples: FlightLogSample[] = [];
  private lastSampleTime = -1;
  private startTime = 0;
  private totalDistanceM = 0;
  private lastX: number | null = null;
  private lastZ: number | null = null;
  private maxSpeedKmh = 0;
  private maxAltM = 0;

  public reset(): void {
    this.samples = [];
    this.lastSampleTime = -1;
    this.startTime = 0;
    this.totalDistanceM = 0;
    this.lastX = null;
    this.lastZ = null;
    this.maxSpeedKmh = 0;
    this.maxAltM = 0;
  }

  public recordFrame(
    elapsedSec: number,
    telemetry: AeroTelemetry,
    cameraMode: CameraMode,
    score: number,
    event?: string
  ): void {
    if (this.samples.length === 0) {
      this.startTime = elapsedSec;
    }

    if (this.lastX !== null && this.lastZ !== null) {
      const stepDist = Math.hypot(telemetry.posX - this.lastX, telemetry.posZ - this.lastZ);
      if (stepDist < 150) {
        this.totalDistanceM += stepDist;
      }
    }
    this.lastX = telemetry.posX;
    this.lastZ = telemetry.posZ;

    if (telemetry.airspeedKmh > this.maxSpeedKmh) this.maxSpeedKmh = telemetry.airspeedKmh;
    if (telemetry.altitudeM > this.maxAltM) this.maxAltM = telemetry.altitudeM;

    const shouldSample = Boolean(event) || this.lastSampleTime < 0 || elapsedSec - this.lastSampleTime >= 0.5;
    if (!shouldSample) return;

    this.lastSampleTime = elapsedSec;
    const geo = worldToGeo(telemetry.posX, telemetry.posZ);

    this.samples.push({
      timeSec: Number((elapsedSec - this.startTime).toFixed(2)),
      vehicle: telemetry.vehicleKind,
      lat: Number(geo.lat.toFixed(6)),
      lng: Number(geo.lng.toFixed(6)),
      x: Number(telemetry.posX.toFixed(1)),
      y: Number(telemetry.altitudeM.toFixed(1)),
      z: Number(telemetry.posZ.toFixed(1)),
      speedKts: Number(telemetry.airspeedKts.toFixed(1)),
      speedKmh: Number(telemetry.airspeedKmh.toFixed(1)),
      aglM: Number(telemetry.aglM.toFixed(1)),
      verticalSpeedMs: Number(telemetry.verticalSpeedMs.toFixed(2)),
      headingDeg: Number(telemetry.headingDeg.toFixed(1)),
      pitchDeg: Number(telemetry.pitchDeg.toFixed(1)),
      rollDeg: Number(telemetry.rollDeg.toFixed(1)),
      cameraMode,
      score,
      event,
    });

    // Cap in-memory buffer cleanly at 3600 entries (~30 minutes at 2 Hz)
    if (this.samples.length > 3600) {
      this.samples.shift();
    }
  }

  public getSamples(): FlightLogSample[] {
    return this.samples;
  }

  public getStats() {
    const last = this.samples[this.samples.length - 1];
    return {
      count: this.samples.length,
      durationSec: last ? last.timeSec : 0,
      distanceKm: this.totalDistanceM / 1000,
      maxSpeedKmh: this.maxSpeedKmh,
      maxAltM: this.maxAltM,
    };
  }

  public toCsv(): string {
    const header = [
      'time_s',
      'vehicle',
      'lat',
      'lng',
      'x_m',
      'alt_y_m',
      'z_m',
      'speed_kmh',
      'speed_kts',
      'agl_m',
      'vspeed_ms',
      'heading_deg',
      'pitch_deg',
      'roll_deg',
      'camera_mode',
      'score',
      'event',
    ].join(',');
    const rows = this.samples.map((s) =>
      [
        s.timeSec,
        s.vehicle,
        s.lat,
        s.lng,
        s.x,
        s.y,
        s.z,
        s.speedKmh,
        s.speedKts,
        s.aglM,
        s.verticalSpeedMs,
        s.headingDeg,
        s.pitchDeg,
        s.rollDeg,
        s.cameraMode,
        s.score,
        s.event ? `"${s.event.replace(/"/g, '""')}"` : '',
      ].join(',')
    );
    return [header, ...rows].join('\n');
  }

  public toJson(): string {
    return JSON.stringify(
      {
        simulator: 'Quy Nhon 15km Helicopter & AeroLab Simulator (Educational Arcade)',
        coordinateConvention: '+Y Up, +Z Forward (Unity) / -Z North (Web)',
        stats: this.getStats(),
        samples: this.samples,
      },
      null,
      2
    );
  }
}
