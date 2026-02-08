
export interface CarStats {
  rpm: number;
  speed: number;
  coolantTemp: number;
  load: number;
  fuelLevel: number;
  voltage: number;
  mileage: number; // Added mileage tracking
}

export interface MaintenanceRecord {
  id: string;
  title: string;
  interval: number; // in KM
  lastPerformedMileage: number;
}

export interface VehicleInfo {
  brand: string;
  model: string;
  year: string;
  emergencyPhone?: string;
  initialMileage?: number;
}

export interface DiagnosticTroubleCode {
  code: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
}

export interface ServiceCenter {
  name: string;
  address: string;
  rating?: number;
  distance?: string;
  url: string;
  phone?: string;
}

export interface OBDConnectionState {
  isConnected: boolean;
  isConnecting: boolean;
  deviceName: string | null;
  error: string | null;
}

export enum AppTab {
  DASHBOARD = 'dashboard',
  DIAGNOSTICS = 'diagnostics',
  SERVICE = 'service',
  CHAT = 'chat',
  EMERGENCY = 'emergency',
  MAINTENANCE = 'maintenance'
}
