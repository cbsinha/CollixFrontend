const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const localBackend = `${window.location.protocol}//${window.location.hostname}:5000`;

export const environment = {
  // In production the backend is served through the same origin by the project's nginx setup.
  // Locally, keep the Angular dev server on its CORS-allowed port and call Express directly.
  apiUrl: localHost ? `${localBackend}/api/v1` : `${window.location.origin}/api/v1`,
  socketUrl: localHost ? localBackend : window.location.origin,
};
