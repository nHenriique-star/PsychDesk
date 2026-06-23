// ── Supabase config ──────────────────────────────────────────
const SUPABASE_URL  = 'https://nsuvbnkdulrfmyqhchdu.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5zdXZibmtkdWxyZm15cWhjaGR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0MTY4NDQsImV4cCI6MjA5NTk5Mjg0NH0.nSc8QZ7ijwhJCvvip-_Fazj8hwbOJmE5dNJiBSayI0M';

const { createClient } = supabase;
window.db = createClient(SUPABASE_URL, SUPABASE_ANON);

window.APP = {
  user: null,
  profile: null,
};

async function getSession() {
  const { data: { session } } = await db.auth.getSession();
  return session;
}

async function signIn(email, password) {
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

async function signUp(email, password) {
  const { data, error } = await db.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

async function signOut() {
  await db.auth.signOut();
  window.location.reload();
}

function toast(msg, type = 'success') {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

async function initApp() {
  const session = await getSession();
  if (!session) {
    showAuthScreen();
    return;
  }
  APP.user = session.user;
  showDashboard();
  loadPageData('visao');
}

window.addEventListener('DOMContentLoaded', initApp);
