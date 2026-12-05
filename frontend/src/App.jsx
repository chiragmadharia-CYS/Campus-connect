import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, CalendarDays, Check, CircleAlert, Compass, LoaderCircle, Search, Sparkles, Ticket, Users, X } from 'lucide-react';
import { API_BASE, createRegistration, getAttendees, getEvent, getEvents, getRegistrations } from './api.js';

const savedUser = localStorage.getItem('campus-connect-user-id') || '';
const savedRole = localStorage.getItem('campus-connect-role') || 'student';

function titleCase(value = '') {
  return String(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function App() {
  const [role, setRole] = useState(['student', 'organizer', 'admin'].includes(savedRole) ? savedRole : 'student');
  const [events, setEvents] = useState([]);
  const [eventsState, setEventsState] = useState('loading');
  const [eventsError, setEventsError] = useState('');
  const [userId, setUserId] = useState(savedUser);
  const [userOptions, setUserOptions] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [registrationsState, setRegistrationsState] = useState('idle');
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All events');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [detailState, setDetailState] = useState('idle');
  const [attendees, setAttendees] = useState([]);
  const [attendeesError, setAttendeesError] = useState('');
  const [adminCounts, setAdminCounts] = useState({});
  const [adminCountsState, setAdminCountsState] = useState('idle');

  const loadEvents = useCallback(async () => {
    setEventsState('loading');
    setEventsError('');
    try {
      const data = await getEvents();
      setEvents(Array.isArray(data) ? data : []);
      setEventsState('ready');
    } catch (error) {
      setEventsError(error.message);
      setEventsState('error');
      setAdminCountsState('error');
    }
  }, []);

  const loadRegistrations = useCallback(async (id) => {
    if (!id.trim()) {
      setRegistrations([]);
      setRegistrationsState('idle');
      return;
    }
    setRegistrationsState('loading');
    try {
      const data = await getRegistrations(id.trim());
      setRegistrations(Array.isArray(data) ? data : []);
      setRegistrationsState('ready');
    } catch (error) {
      setRegistrations([]);
      setRegistrationsState('error');
      setNotice({ kind: 'error', text: error.message });
    }
  }, []);

  useEffect(() => { loadEvents(); }, [loadEvents]);
  useEffect(() => { if (userId) loadRegistrations(userId); }, [userId, loadRegistrations]);
  useEffect(() => {
    if (eventsState !== 'ready') return undefined;
    let cancelled = false;
    setAdminCountsState('loading');
    Promise.all(events.map(async (event) => {
      try {
        const data = await getAttendees(event.id);
        return [event.id, Array.isArray(data) ? data : []];
      } catch {
        return [event.id, null];
      }
    })).then((entries) => {
      if (cancelled) return;
      const lists = Object.fromEntries(entries);
      setAdminCounts(Object.fromEntries(entries.map(([id, list]) => [id, list === null ? null : list.length])));
      const users = new Map();
      Object.values(lists).forEach((list) => {
        if (!Array.isArray(list)) return;
        list.forEach((registration) => {
          const relatedUser = Array.isArray(registration.users) ? registration.users[0] : registration.users;
          const id = relatedUser?.id || registration.user_id;
          if (id && !users.has(id)) users.set(id, { id, email: relatedUser?.email || '' });
        });
      });
      setUserOptions([...users.values()].sort((a, b) => (a.email || a.id).localeCompare(b.email || b.id)));
      setAdminCountsState('ready');
    });
    return () => { cancelled = true; };
  }, [events, eventsState]);

  const filteredEvents = useMemo(() => events.filter((event) => {
    const haystack = `${event.title || ''} ${event.status || ''} ${event.id || ''}`.toLowerCase();
    const matchesSearch = haystack.includes(search.toLowerCase());
    const status = String(event.status || '').toLowerCase();
    const matchesFilter = filter === 'All events' || (filter === 'Open' && status === 'open') || (filter === 'Full' && status === 'full');
    return matchesSearch && matchesFilter;
  }), [events, search, filter]);

  function selectUser(id) {
    if (!id) {
      localStorage.removeItem('campus-connect-user-id');
      setUserId('');
      setRegistrations([]);
      setRegistrationsState('idle');
      return;
    }
    localStorage.setItem('campus-connect-user-id', id);
    if (id === userId) {
      loadRegistrations(id);
      return;
    }
    setUserId(id);
  }

  function switchRole(nextRole) {
    setRole(nextRole);
    localStorage.setItem('campus-connect-role', nextRole);
  }

  async function openDetails(event) {
    setSelectedEvent(event);
    setDetailState('loading');
    setAttendees([]);
    setAttendeesError('');
    try {
      const [details, attendeeData] = await Promise.all([
        getEvent(event.id),
        getAttendees(event.id).catch((error) => { setAttendeesError(error.message); return []; }),
      ]);
      setSelectedEvent(details);
      setAttendees(Array.isArray(attendeeData) ? attendeeData : []);
      setDetailState('ready');
    } catch (error) {
      setDetailState('error');
      setNotice({ kind: 'error', text: error.message });
    }
  }

  async function register(event) {
    if (!userId) {
      document.getElementById('user-id')?.focus();
      setNotice({ kind: 'error', text: 'Add your database user ID above before registering.' });
      return;
    }
    setBusyId(event.id);
    try {
      await createRegistration(userId, event.id);
      setNotice({ kind: 'success', text: `You’re registered for ${event.title}.` });
      await Promise.all([loadRegistrations(userId), loadEvents()]);
      if (selectedEvent?.id === event.id) await openDetails(event);
    } catch (error) {
      setNotice({ kind: error.status === 409 ? 'warning' : 'error', text: error.message });
    } finally {
      setBusyId('');
    }
  }

  const registeredEventIds = new Set(registrations.map((item) => item.event_id));
  const featured = events.find((event) => String(event.status || '').toLowerCase() === 'open') || events[0];
  const navItems = role === 'student'
    ? [{ href: '#discover', label: 'Discover' }, { href: '#my-registrations', label: 'My registrations' }]
    : role === 'organizer'
      ? [{ href: '#owned-events', label: 'Owned events' }, { href: '#roster-help', label: 'Attendee rosters' }]
      : [{ href: '#report-overview', label: 'Overview' }, { href: '#report-events', label: 'Event audit' }];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-area"><a className="brand" href="#top" aria-label="QuadPulse home"><span className="brand-mark"><Sparkles size={19} /></span><span>QuadPulse</span></a><label className="role-switcher"><span>View as</span><select aria-label="Switch user role" value={role} onChange={(event) => switchRole(event.target.value)}><option value="student">Student</option><option value="organizer">Organizer</option><option value="admin">Admin</option></select></label></div>
        <nav className="top-links" aria-label="Main navigation">{navItems.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}</nav>
        <a className="top-cta" href={role === 'student' ? '#discover' : role === 'organizer' ? '#owned-events' : '#report-events'}>{role === 'student' ? 'Explore events' : role === 'organizer' ? 'Your events' : 'View reports'} <ArrowRight size={16} /></a>
      </header>

      <main id="top" className="main-content">
        {role === 'student' && <>
        <section className="welcome-row">
          <div><div className="eyebrow"><span className="live-dot" /> CAMPUS LIFE, IN ONE PLACE</div><h1>Find your <span>next thing.</span></h1><p>Good people, great ideas, and something happening around every corner.</p></div>
          <a className="jump-link" href="#discover">Browse events <ArrowDown size={16} /></a>
        </section>

        {featured && <section className="feature-card" aria-label="Featured event">
          <div className="feature-copy">
            <div className="feature-label"><span className="sparkle-mini"><Sparkles size={13} /></span> PICKED FOR CAMPUS</div>
            <span className={`status-badge ${String(featured.status || '').toLowerCase() === 'open' ? 'open' : 'neutral'}`}>{titleCase(featured.status || 'Campus event')}</span>
            <h2>{featured.title || 'Campus event'}</h2>
            <p className="feature-description">A chance to meet your people, try something new, and make campus yours.</p>
            <div className="feature-meta"><span><Users size={16} />{featured.capacity != null ? `${featured.capacity} seats` : 'Campus community'}</span><span><Ticket size={16} />{registeredEventIds.has(featured.id) ? 'You’re registered' : 'Registration open'}</span></div>
            <div className="feature-actions"><button className="button-primary" onClick={() => register(featured)} disabled={busyId === featured.id || registeredEventIds.has(featured.id)}>{busyId === featured.id ? <LoaderCircle className="spin" size={17} /> : registeredEventIds.has(featured.id) ? <Check size={17} /> : <Ticket size={17} />}{registeredEventIds.has(featured.id) ? 'Registered' : 'Save my seat'}</button><button className="button-quiet" onClick={() => openDetails(featured)}>Event details <ArrowRight size={16} /></button></div>
          </div>
          <div className="feature-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-sun"/><div className="art-block block-one"/><div className="art-block block-two"/><div className="art-caption">MAKE ROOM<br />FOR A LITTLE<br /><strong>WOW.</strong></div><div className="art-sticker">YOUR<br />CAMPUS<br />AWAKENS</div></div>
        </section>}

        <UserIdStrip userId={userId} users={userOptions} usersState={adminCountsState} onSelectUser={selectUser} />

        <section id="discover" className="events-section">
          <div className="section-heading"><div><div className="eyebrow muted">WHAT’S HAPPENING</div><h2>Discover campus events</h2><p>Your next favorite memory could be one click away.</p></div><div className="event-count"><span>{eventsState === 'ready' ? events.length : '—'}</span> events</div></div>
          <div className="toolbar"><div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by event title or status" aria-label="Search events" />{search && <button className="clear-search" onClick={() => setSearch('')} aria-label="Clear search"><X size={15} /></button>}</div><div className="filter-pills" aria-label="Filter events">{['All events', 'Open', 'Full'].map((item) => <button key={item} className={filter === item ? 'filter-pill selected' : 'filter-pill'} onClick={() => setFilter(item)}>{item}</button>)}</div></div>
          {eventsState === 'loading' && <div className="state-card"><LoaderCircle className="spin" size={22} /><span>Finding what’s happening…</span></div>}
          {eventsState === 'error' && <div className="state-card error-state"><CircleAlert size={22} /><div><strong>Events aren’t loading right now</strong><p>{eventsError}</p><button className="text-button" onClick={loadEvents}>Try again <ArrowRight size={15} /></button></div></div>}
          {eventsState === 'ready' && filteredEvents.length === 0 && <div className="state-card empty-state"><Compass size={22} /><span>{events.length ? 'No events match your search yet.' : 'No events have been posted yet. Check back soon.'}</span></div>}
          {eventsState === 'ready' && filteredEvents.length > 0 && <div className="events-grid">{filteredEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} registered={registeredEventIds.has(event.id)} busy={busyId === event.id} onRegister={() => register(event)} onDetails={() => openDetails(event)} />)}</div>}
        </section>

        <section id="my-registrations" className="registrations-section">
          <div className="section-heading compact"><div><div className="eyebrow muted">YOUR SAVED SPOTS</div><h2>My registrations</h2><p>All the events you’ve signed up for, together.</p></div><span className="registration-count">{registrationsState === 'ready' ? registrations.length : '—'} saved</span></div>
          {!userId && <div className="state-card empty-state"><Ticket size={21} /><span>Select your user ID above to see your registrations.</span><a href="#user-id">Choose user ID <ArrowRight size={15} /></a></div>}
          {userId && registrationsState === 'loading' && <div className="state-card"><LoaderCircle className="spin" size={22} /><span>Loading your registrations…</span></div>}
          {userId && registrationsState === 'error' && <div className="state-card error-state"><CircleAlert size={21} /><span>Couldn’t load registrations. Check the ID and try again.</span><button className="text-button" onClick={() => loadRegistrations(userId)}>Try again <ArrowRight size={15} /></button></div>}
          {userId && registrationsState === 'ready' && (registrations.length ? <div className="registration-list">{registrations.map((item) => <RegistrationRow key={item.id} item={item} onEvent={() => item.events?.id && openDetails(item.events)} />)}</div> : <div className="state-card empty-state"><CalendarDays size={21} /><span>No registrations yet. Pick an event you like and save your spot.</span><a href="#discover">Browse events <ArrowRight size={15} /></a></div>)}
        </section>
        </>}
        {role === 'organizer' && <OrganizerDashboard events={events} eventsState={eventsState} eventsError={eventsError} userId={userId} users={userOptions} usersState={adminCountsState} onSelectUser={selectUser} registrations={registrations} registrationsState={registrationsState} registeredEventIds={registeredEventIds} busyId={busyId} onRegister={register} onDetails={openDetails} onReload={loadEvents} />}
        {role === 'admin' && <AdminDashboard events={events} eventsState={eventsState} eventsError={eventsError} counts={adminCounts} countsState={adminCountsState} userId={userId} users={userOptions} usersState={adminCountsState} onSelectUser={selectUser} registrations={registrations} registrationsState={registrationsState} onReload={loadEvents} onDetails={openDetails} />}
        <footer className="footer"><a className="brand footer-brand" href="#top"><span className="brand-mark"><Sparkles size={16} /></span><span>QuadPulse</span></a><span>Made for the moments between classes.</span><a href={`${API_BASE}/`} target="_blank" rel="noreferrer">API status <span className="live-dot" /></a></footer>
      </main>

      {notice && <div className={`toast ${notice.kind}`} role="status"><span className="toast-icon">{notice.kind === 'success' ? <Check size={17} /> : <CircleAlert size={17} />}</span><span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="Dismiss message"><X size={16} /></button></div>}
      {selectedEvent && <EventModal event={selectedEvent} state={detailState} attendees={attendees} attendeesError={attendeesError} registered={registeredEventIds.has(selectedEvent.id)} busy={busyId === selectedEvent.id} onRegister={() => register(selectedEvent)} onClose={() => setSelectedEvent(null)} />}
    </div>
  );
}

function UserIdStrip({ userId, users, usersState, onSelectUser }) {
  return <section className="user-strip" aria-label="Set your database user ID">
    <div className="user-strip-copy"><span className="user-icon"><Users size={17} /></span><div><strong>Select your user ID</strong><small>Choose a registered user to load their registrations.</small></div></div>
    <div className="user-form"><label className="sr-only" htmlFor="user-id">Choose a user ID</label><select id="user-id" value={userId} onChange={(event) => onSelectUser(event.target.value)} disabled={usersState === 'loading' || usersState === 'idle'}><option value="">{usersState === 'loading' || usersState === 'idle' ? 'Loading available IDs…' : usersState === 'error' ? 'Could not load user IDs' : users.length ? 'Choose a user ID' : 'No registered IDs found'}</option>{userId && !users.some((user) => user.id === userId) && <option value={userId}>{userId} · current selection</option>}{users.map((user) => <option key={user.id} value={user.id}>{user.email ? `${user.email} · ${user.id}` : user.id}</option>)}</select>
      {usersState === 'ready' && users.length === 0 && <span className="user-empty-hint">IDs appear here once a user is registered for an event.</span>}
    </div>
  </section>;
}

function UserSearchResults({ userId, registrations, state, onEvent }) {
  if (!userId) return null;
  return <section className="user-results" aria-live="polite">
    <div className="user-results-heading"><strong>Results for this user ID</strong><span>{state === 'ready' ? `${registrations.length} registrations` : ''}</span></div>
    {state === 'loading' && <p>Searching registrations…</p>}
    {state === 'error' && <p>Couldn’t load registrations. Check the UUID and try again.</p>}
    {state === 'ready' && registrations.length === 0 && <p>No registrations were found for this ID.</p>}
    {state === 'ready' && registrations.length > 0 && <div className="registration-list">{registrations.map((item) => <RegistrationRow key={item.id} item={item} onEvent={() => item.events?.id && onEvent(item.events)} />)}</div>}
  </section>;
}

function OrganizerDashboard({ events, eventsState, eventsError, userId, users, usersState, onSelectUser, registrations, registrationsState, registeredEventIds, busyId, onRegister, onDetails, onReload }) {
  const ownedEvents = userId ? events.filter((event) => event.organizer_id === userId) : [];
  return <>
    <section className="welcome-row role-welcome"><div><div className="eyebrow"><span className="live-dot" /> ORGANIZER STUDIO</div><h1>Your events, <span>in motion.</span></h1><p>See your campus events and open attendee rosters.</p></div><a className="jump-link" href="#owned-events">View your events <ArrowDown size={16} /></a></section>
    <UserIdStrip userId={userId} users={users} usersState={usersState} onSelectUser={onSelectUser} />
    <UserSearchResults userId={userId} registrations={registrations} state={registrationsState} onEvent={onDetails} />
    <section id="owned-events" className="events-section role-section"><div className="section-heading"><div><div className="eyebrow muted">EVENTS LINKED TO YOUR USER ID</div><h2>Owned events &amp; attendees</h2><p>Open event details to inspect its live attendee roster.</p></div><span className="registration-count">{ownedEvents.length} events</span></div>
      {eventsState === 'loading' && <div className="state-card"><LoaderCircle className="spin" size={22} /><span>Loading your events…</span></div>}
      {eventsState === 'error' && <div className="state-card error-state"><CircleAlert size={21} /><span>{eventsError}</span><button className="text-button" onClick={onReload}>Try again <ArrowRight size={15} /></button></div>}
      {eventsState === 'ready' && !userId && <div className="state-card empty-state"><Ticket size={21} /><span>Enter your organizer user ID above to see events assigned to you.</span><a href="#user-id">Add user ID <ArrowRight size={15} /></a></div>}
      {eventsState === 'ready' && userId && ownedEvents.length === 0 && <div className="state-card empty-state"><CalendarDays size={21} /><span>No events are linked to this organizer ID yet.</span></div>}
      {eventsState === 'ready' && ownedEvents.length > 0 && <div className="events-grid">{ownedEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} registered={registeredEventIds.has(event.id)} busy={busyId === event.id} onRegister={() => onRegister(event)} onDetails={() => onDetails(event)} />)}</div>}
    </section>
    <div id="roster-help" className="role-note"><Users size={19} /><span>Choose <strong>Details</strong> on an event to load its attendee list from the live registrations endpoint.</span></div>
  </>;
}

function AdminDashboard({ events, eventsState, eventsError, counts, countsState, userId, users, usersState, onSelectUser, registrations, registrationsState, onReload, onDetails }) {
  const knownCounts = Object.values(counts).filter((count) => count !== null);
  const totalRegistrations = knownCounts.reduce((sum, count) => sum + count, 0);
  const openEvents = events.filter((event) => String(event.status || '').toLowerCase() === 'open').length;
  const fillable = events.filter((event) => Number(event.capacity) > 0 && counts[event.id] != null);
  const fillRate = fillable.length ? Math.round(fillable.reduce((sum, event) => sum + (counts[event.id] / Number(event.capacity)), 0) / fillable.length * 100) : null;
  const ready = eventsState === 'ready';
  return <>
    <section className="welcome-row role-welcome"><div><div className="eyebrow"><span className="live-dot" /> ADMIN REPORTS</div><h1>Campus event <span>overview.</span></h1><p>A live snapshot of event activity and registrations.</p></div><a className="jump-link" href="#report-events">Event audit <ArrowDown size={16} /></a></section>
    {eventsState === 'error' && <div className="state-card error-state"><CircleAlert size={21} /><span>{eventsError}</span><button className="text-button" onClick={onReload}>Try again <ArrowRight size={15} /></button></div>}
    <UserIdStrip userId={userId} users={users} usersState={usersState} onSelectUser={onSelectUser} />
    <UserSearchResults userId={userId} registrations={registrations} state={registrationsState} onEvent={onDetails} />
    <section id="report-overview" className="admin-stats">
      <article className="stat-card"><span className="stat-icon purple"><CalendarDays size={19} /></span><span className="stat-label">Total events</span><strong>{ready ? events.length : '—'}</strong><small>Across the campus</small></article>
      <article className="stat-card"><span className="stat-icon green"><Ticket size={19} /></span><span className="stat-label">Registrations</span><strong>{countsState === 'ready' ? totalRegistrations : '—'}</strong><small>{countsState === 'loading' ? 'Counting registrations…' : 'Across listed events'}</small></article>
      <article className="stat-card"><span className="stat-icon peach"><Compass size={19} /></span><span className="stat-label">Open events</span><strong>{ready ? openEvents : '—'}</strong><small>Currently marked open</small></article>
      <article className="stat-card"><span className="stat-icon blue"><Users size={19} /></span><span className="stat-label">Avg. capacity fill</span><strong>{fillRate == null ? '—' : `${fillRate}%`}</strong><small>{fillable.length ? 'For events with capacity' : 'Waiting for roster data'}</small></article>
    </section>
    <section id="report-events" className="events-section role-section"><div className="section-heading"><div><div className="eyebrow muted">LIVE DATABASE VIEW</div><h2>Event audit</h2><p>Event capacity, organizer IDs, and registration totals.</p></div><span className="registration-count">{ready ? events.length : '—'} records</span></div>
      {eventsState === 'loading' && <div className="state-card"><LoaderCircle className="spin" size={22} /><span>Loading event report…</span></div>}
      {ready && events.length === 0 && <div className="state-card empty-state"><CalendarDays size={21} /><span>No events are available for this report.</span></div>}
      {ready && events.length > 0 && <div className="audit-list">{events.map((event) => {
        const count = counts[event.id];
        const capacity = Number(event.capacity) || 0;
        const percent = capacity && count != null ? Math.min(100, Math.round(count / capacity * 100)) : 0;
        return <article className="audit-row" key={event.id}><div className="audit-main"><span className={`status-badge ${String(event.status || '').toLowerCase() === 'open' ? 'open' : 'neutral'}`}>{titleCase(event.status || 'Unknown')}</span><strong>{event.title || 'Untitled event'}</strong><small>Organizer · {event.organizer_id || 'Not assigned'}</small></div><div className="audit-capacity"><div><span>Registrations</span><strong>{count == null ? 'Unavailable' : `${count}${capacity ? ` / ${capacity}` : ''}`}</strong></div><div className="capacity-track"><span style={{ width: `${percent}%` }} /></div></div><button className="row-action" onClick={() => onDetails(event)} aria-label={`View ${event.title || 'event'} details`}><ArrowRight size={17} /></button></article>;
      })}</div>}
    </section>
    <div className="role-note"><CircleAlert size={18} /><span>Role switching changes this dashboard view only. The connected API has no sign-in or role authorization.</span></div>
  </>;
}

function EventCard({ event, index, registered, busy, onRegister, onDetails }) {
  const status = String(event.status || 'upcoming').toLowerCase();
  const closed = ['full', 'closed', 'cancelled', 'canceled'].includes(status);
  const color = ['peach', 'lavender', 'mint', 'blue'][index % 4];
  return <article className="event-card">
    <button className={`event-art ${color}`} onClick={onDetails} aria-label={`View ${event.title || 'event'} details`}><span className="art-number">0{index + 1}</span><span className="art-shape shape-a"/><span className="art-shape shape-b"/><span className="art-words">GOOD<br />THINGS<br /><b>GROW.</b></span><span className="art-icon"><CalendarDays size={23} /></span></button>
    <div className="card-content"><div className="card-topline"><span className={`status-badge ${status === 'open' ? 'open' : closed ? 'closed' : 'neutral'}`}><span className="badge-dot" />{titleCase(event.status || 'Upcoming')}</span><button className="more-link" onClick={onDetails}>Details <ArrowRight size={14} /></button></div><h3>{event.title || 'Untitled event'}</h3><div className="event-meta"><span><Users size={15} />{event.capacity != null ? `${event.capacity} spots` : 'Campus event'}</span><span className="event-id">{String(event.id || '').slice(0, 8)}</span></div><div className="card-bottom"><span className="seats-note">{event.capacity != null ? `${event.capacity} seat capacity` : 'Come as you are'}</span><button className={registered ? 'register-button registered' : 'register-button'} disabled={busy || closed || registered} onClick={onRegister}>{busy ? <LoaderCircle className="spin" size={15} /> : registered ? <Check size={15} /> : <ArrowRight size={16} />}{registered ? 'Saved' : closed ? 'Closed' : 'Register'}</button></div></div>
  </article>;
}

function RegistrationRow({ item, onEvent }) {
  const event = item.events || {};
  return <article className="registration-row"><div className="reg-event-icon"><Ticket size={19} /></div><div className="reg-main"><strong>{event.title || 'Campus event'}</strong><span>{item.created_at ? new Date(item.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Registration saved'}{event.status ? ` · ${titleCase(event.status)}` : ''}</span></div><span className="reg-id">#{String(item.id || '').slice(0, 8)}</span><button className="row-action" onClick={onEvent} disabled={!event.id} aria-label="View event details"><ArrowRight size={17} /></button></article>;
}

function EventModal({ event, state, attendees, attendeesError, registered, busy, onRegister, onClose }) {
  const capacity = event.capacity == null ? 'Not listed' : `${event.capacity} seats`;
  return <div className="modal-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}><section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-art"><span className="modal-art-label">CAMPUS HAPPENING</span><span className="modal-big-type">SHOW UP<br />AS YOU.</span><span className="modal-art-sun"/></div><button className="modal-close" onClick={onClose} aria-label="Close details"><X size={19} /></button><div className="modal-content"><span className={`status-badge ${String(event.status || '').toLowerCase() === 'open' ? 'open' : 'neutral'}`}>{titleCase(event.status || 'Campus event')}</span><h2 id="modal-title">{event.title || 'Campus event'}</h2>{state === 'loading' && <div className="inline-loading"><LoaderCircle className="spin" size={18} /> Loading live event details…</div>}{state === 'error' && <p className="modal-error">Could not load this event’s details. You can still browse events.</p>}{state === 'ready' && <><div className="detail-facts"><div><Users size={17} /><span><small>Capacity</small><strong>{capacity}</strong></span></div><div><Compass size={17} /><span><small>Status</small><strong>{titleCase(event.status || 'Upcoming')}</strong></span></div><div><Ticket size={17} /><span><small>Event ID</small><strong className="id-value">{event.id}</strong></span></div></div><div className="attendee-block"><div className="attendee-heading"><strong>Campus community</strong><span>{attendees.length} registered</span></div>{attendeesError ? <p className="attendee-empty">Attendee list is unavailable right now.</p> : attendees.length ? <div className="attendee-list">{attendees.map((reg) => <div className="attendee" key={reg.id}><span className="avatar-dot">{(reg.users?.email || '?').slice(0, 1).toUpperCase()}</span><span>{reg.users?.email || 'Registered attendee'}</span><Check size={15} /></div>)}</div> : <p className="attendee-empty">No one’s on the list yet. You could be first.</p>}</div></>}{state !== 'error' && <button className="button-primary modal-register" onClick={onRegister} disabled={busy || registered || ['full', 'closed', 'cancelled', 'canceled'].includes(String(event.status || '').toLowerCase())}>{busy ? <LoaderCircle className="spin" size={17} /> : registered ? <Check size={17} /> : <Ticket size={17} />}{registered ? 'You’re registered' : 'Register for this event'}</button>}</div></section></div>;
}

export default App;
