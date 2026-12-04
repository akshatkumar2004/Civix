import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getApiErrorMessage(error, fallback = 'Something went wrong') {
  if (error?.response?.data?.errors?.length) {
    return error.response.data.errors.map((item) => item.message).join(' ');
  }
  return error?.response?.data?.message || error?.message || fallback;
}
