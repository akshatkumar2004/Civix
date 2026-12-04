import { apiClient } from './apiClient.js';

export async function registerUser({ name, email, password }) {
  const response = await apiClient.post('/auth/register', {
    name,
    email,
    password,
  });
  return response.data;
}

export async function loginUser({ email, password }) {
  const response = await apiClient.post('/auth/login', {
    email,
    password,
  });
  return response.data;
}

export async function logoutUser() {
  const response = await apiClient.post('/auth/logout');
  return response.data;
}

export async function getCurrentUser() {
  const response = await apiClient.get('/auth/me');
  return response.data;
}

export async function fetchAdminOverview() {
  const response = await apiClient.get('/admin/overview');
  return response.data;
}

