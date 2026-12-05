export interface ApiResponse<T = any> {
  success: boolean;
  msg?: string;
  message?: string;
  data: T;
  timestamp?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T = any> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorResponse {
  success?: false;
  msg?: string;
  message?: string;
  error?: string;
  details?: Record<string, string[]>;
  statusCode?: number;
}
