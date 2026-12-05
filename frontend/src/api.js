// This frontend talks only to the deployed Render API.
export const API_BASE = 'https://campus-connect-jfuf.onrender.com';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
  } catch {
    throw new Error('Could not reach the Campus Connect API. Check the connection and try again.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const getEvents = () => request('/api/events');
export const getEvent = (id) => request(`/api/events/${encodeURIComponent(id)}`);
export const getRegistrations = (userId) => request(`/api/me/registrations?user_id=${encodeURIComponent(userId)}`);
export const getAttendees = (eventId) => request(`/api/events/${encodeURIComponent(eventId)}/registrations`);
export const createRegistration = (userId, eventId) => request('/api/registrations', {
  method: 'POST',
  body: JSON.stringify({ user_id: userId, event_id: eventId }),
});
