import { WeekDay } from '../enums';

export interface BranchDto {
  id: string;
  code: string;
  name: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  timezone: string;
  workingDays: WeekDay[];
  managerUserId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface DesignationDto {
  id: string;
  code: string;
  title: string;
  level: number;
  isActive: boolean;
}

export interface ShiftDto {
  id: string;
  branchId: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  graceLateMinutes: number;
  graceEarlyMinutes: number;
  isOvernight: boolean;
  isRotational: boolean;
  isActive: boolean;
}

export interface BranchHolidayDto {
  id: string;
  branchId: string;
  name: string;
  holidayDate: string;
  isOptional: boolean;
  description: string | null;
}
