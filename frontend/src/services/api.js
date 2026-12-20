import axios from 'axios';

const api = axios.create({ baseURL: process.env.REACT_APP_API_URL || '/api' });

let onUnauthorized = null;
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
    }
    return Promise.reject(error);
  }
);

// Party APIs
export const partyAPI = {
  getAll: (params) => api.get('/parties', { params }),
  getById: (id) => api.get(`/parties/${id}`),
  compare: (ids) => api.get('/parties/compare', { params: { ids: ids.join(',') } }),
  create: (data) => api.post('/parties', data),
  update: (id, data) => api.put(`/parties/${id}`, data),
  delete: (id) => api.delete(`/parties/${id}`),
};

// Promise APIs
export const promiseAPI = {
  getAll: (params) => api.get('/promises', { params }),
  getById: (id) => api.get(`/promises/${id}`),
  getStats: () => api.get('/promises/stats/overview'),
  create: (data) => api.post('/promises', data),
  update: (id, data) => api.put(`/promises/${id}`, data),
  delete: (id) => api.delete(`/promises/${id}`),
  vote: (id, type) => api.post(`/promises/${id}/vote`, { type }),
  addEvidence: (id, data) => api.post(`/promises/${id}/evidence`, data),
  getPendingEvidence: () => api.get('/promises/evidence/pending'),
  reviewEvidence: (promiseId, evidenceId, moderationStatus) =>
    api.patch(`/promises/${promiseId}/evidence/${evidenceId}`, { moderationStatus }),
  deleteEvidence: (promiseId, evidenceId) =>
    api.delete(`/promises/${promiseId}/evidence/${evidenceId}`),
};

// Manifesto APIs
export const manifestoAPI = {
  getAll: (params) => api.get('/manifestos', { params }),
  getById: (id) => api.get(`/manifestos/${id}`),
  uploadPDF: (formData) => api.post('/manifestos/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  addText: (data) => api.post('/manifestos/text', data),
  reindex: (id) => api.post(`/manifestos/${id}/reindex`),
  delete: (id) => api.delete(`/manifestos/${id}`),
};

// AI APIs
export const aiAPI = {
  chat: (messages) => api.post('/ai/chat', { messages }),
  askManifesto: (manifestoId, query) => api.post('/ai/ask-manifesto', { manifestoId, query }),
  extractPromises: (manifestoId, category) => api.post('/ai/extract-promises', { manifestoId, category }),
  analyzePromise: (promiseId) => api.post('/ai/analyze-promise', { promiseId }),
  compareManifestos: (manifestoId1, manifestoId2, topic) => api.post('/ai/compare-manifestos', { manifestoId1, manifestoId2, topic }),
};

export default api;
