import { useMemo } from 'react';
import axios from 'axios';

const useAxiosWithAuth = () => {
  return useMemo(() => {
    const instance = axios.create({
      baseURL: 'http://localhost:5000/api',
    });

    instance.interceptors.request.use((config) => {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    return instance;
  }, []);
};

export default useAxiosWithAuth;
