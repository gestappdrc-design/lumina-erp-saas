/**
 * API Response Types
 */

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    tenantId: string;
    role: string;
    permissions?: string | string[];
    requirePasswordChange?: boolean;
  };
  message?: string;
}

export interface LoginResponse extends AuthResponse {}

export interface RegisterResponse extends AuthResponse {}

export interface MeResponse {
  success: boolean;
  user?: {
    id: string;
    email: string;
    name: string;
    tenantId: string;
    role: string;
    permissions?: string | string[];
    requirePasswordChange?: boolean;
  };
}
