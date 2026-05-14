import axios from 'axios';
import { ApprovalNotification } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api/v1';
const BASE_URL = `${API_URL}/notifications`;

// Get auth token from localStorage
const getAuthToken = () => {
  return localStorage.getItem('lumina_auth_token');
};

// Create axios instance with auth interceptor
const api = axios.create({
  baseURL: BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const notificationsAPI = {
  // List notifications (optionally filtered by userId)
  list: async (params?: { userId?: string }): Promise<ApprovalNotification[]> => {
    const response = await api.get('/', { params });
    return response.data.data;
  },

  // Create new notification
  create: async (notification: Partial<ApprovalNotification>): Promise<ApprovalNotification> => {
    const response = await api.post('/', notification);
    return response.data.data;
  },

  // Mark notification as read
  markAsRead: async (id: string): Promise<ApprovalNotification> => {
    const response = await api.put(`/${id}/read`);
    return response.data.data;
  },

  // Delete notification
  delete: async (id: string): Promise<void> => {
    await api.delete(`/${id}`);
  },
};
