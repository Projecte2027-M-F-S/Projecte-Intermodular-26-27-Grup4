// --- CONFIGURACIÓN SUPABASE ---
const SUPABASE_URL = 'https://iecotgtzlzqjsjsvnewq.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllY290Z3R6bHpxanNqc3ZuZXdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NjQzOTUsImV4cCI6MjExMTQ0MDM5NX0.Ll3_ci4ZljVRRmkEvBIHWwaiXAGKksQsFe-nUXufxsw';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  global: {
    headers: {
      apikey: SUPABASE_ANON_KEY
    }
  }
});
// --- UTILIDAD: escapar HTML (evita XSS) ---
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
  { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]
));

// --- MENÚ, ANIMACIONES Y MODALES ORIGINALES ---
const header = document.querySelector('.site-header');
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');

window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 20));
navToggle.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', open);
  navToggle.textContent = open ? '✕' : '☰';
});
navLinks.addEventListener('click', e => {
  if (e.target.closest('a, button')) {
    navLinks.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.textContent = '☰';
  }
});

const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

document.querySelectorAll('[data-modal-open]').forEach(btn => btn.addEventListener('click', () => openModal(btn.dataset.modalOpen)));
document.querySelectorAll('[data-modal-close]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.closest('.modal'))));
document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', e => { if (e.target === modal) closeModal(modal); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal.active').forEach(closeModal); });

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}
function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

// --- AUTENTICACIÓN Y GESTIÓN DE ROLES ---
let currentUser = null;
let currentRole = 'client';

const registerForm = document.querySelector('#registerModal form');
const loginForm = document.querySelector('#loginModal form');
const navActions = document.querySelector('.nav-actions');

registerForm.addEventListener('submit', async e => {
  e.preventDefault();
  const status = registerForm.querySelector('.mini-status');
  const [nameInput, emailInput, passInput] = registerForm.querySelectorAll('input');

  status.textContent = 'Creant compte...';
  const { error } = await db.auth.signUp({
    email: emailInput.value,
    password: passInput.value,
    options: { data: { full_name: nameInput.value } }
  });

  if (error) {
    status.style.color = '#ff6b6b';
    status.textContent = `Error: ${error.message}`;
    return;
  }
  status.style.color = '#6ce7c0';
  status.textContent = 'Compte creat! Ja pots accedir.';
  registerForm.reset();
});

loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const status = loginForm.querySelector('.mini-status');
  const [emailInput, passInput] = loginForm.querySelectorAll('input');

  status.textContent = 'Iniciant sessió...';
  const { data, error } = await db.auth.signInWithPassword({
    email: emailInput.value,
    password: passInput.value
  });

  if (error) {
    status.style.color = '#ff6b6b';
    status.textContent = 'Credencials incorrectes.';
    return;
  }

  status.style.color = '#6ce7c0';
  status.textContent = 'Sessió iniciada!';
  await inicializarSesion(data.user);
  setTimeout(() => {
    closeModal(document.getElementById('loginModal'));
    document.getElementById('areaPrivada').scrollIntoView({ behavior: 'smooth' });
  }, 600);
});

async function inicializarSesion(user) {
  if (!user) return;
  currentUser = user;

  // Obtener el rol desde la tabla perfils
  const { data: perfil } = await db.from('perfils').select('rol, nom').eq('id', user.id).single();
  currentRole = perfil?.rol || 'client';
  const nombre = perfil?.nom || user.email.split('@')[0];

  // Actualizar barra de navegación
  navActions.innerHTML = `
    <a href="#areaPrivada" class="btn btn-ghost" style="border-color:#00b8ff; color:#61e9ff;">
      ${currentRole === 'admin' ? '🛡️ Panell Admin' : '👤 Els meus pressupostos'}
    </a>
    <button class="btn btn-ghost" id="logoutBtn">Sortir (${nombre})</button>
  `;
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await db.auth.signOut();
    location.reload();
  });

  // Configurar vista según el rol
  const areaPrivada = document.getElementById('areaPrivada');
  const quoteForm = document.getElementById('quoteRequestForm');
  const listContainer = document.getElementById('quotesListContainer');
  areaPrivada.style.display = 'block';

  if (currentRole === 'admin') {
    document.getElementById('roleBadge').textContent = 'ADMINISTRACIÓ MFS';
    document.getElementById('panelTitle').textContent = 'Sol·licituds de Pressupost Rebudes';
    document.getElementById('panelSubtitle').textContent = 'Revisa les peticions dels clients, assigna un import o rebutja l\'oferta.';
    quoteForm.style.display = 'none';
    listContainer.style.gridColumn = '1 / -1';
  } else {
    document.getElementById('roleBadge').textContent = 'ÀREA CLIENT';
    document.getElementById('panelTitle').textContent = 'Els teus Pressupostos';
    document.getElementById('panelSubtitle').textContent = 'Envia una nova sol·licitud d\'auditoria i consulta les nostres propostes.';
    quoteForm.style.display = 'block';
    listContainer.style.gridColumn = 'auto';
  }

  cargarPresupuestos();
}

// --- CLIENTE: ENVIAR SOLICITUD DE PRESUPUESTO ---
const quoteRequestForm = document.getElementById('quoteRequestForm');
quoteRequestForm.addEventListener('submit', async e => {
  e.preventDefault();
  const status = document.getElementById('quoteStatus');
  status.textContent = 'Enviant sol·licitud...';

  const fd = new FormData(quoteRequestForm);
  const { error } = await db.from('pressupostos').insert([{
    client_id: currentUser.id,
    client_nom: currentUser.user_metadata?.full_name || currentUser.email,
    client_email: currentUser.email,
    empresa: fd.get('company'),
    servei: fd.get('service'),
    descripcio: fd.get('description')
  }]);

  if (error) {
    status.style.color = '#ff6b6b';
    status.textContent = 'Error en enviar la petició.';
    return;
  }

  status.style.color = '#6ce7c0';
  status.textContent = 'Sol·licitud enviada correctament!';
  quoteRequestForm.reset();
  cargarPresupuestos();
});

// --- CARGAR Y RENDERIZAR PRESUPUESTOS (CLIENTE Y ADMIN) ---
async function cargarPresupuestos() {
  const container = document.getElementById('quotesList');
  container.innerHTML = '<p style="color:var(--muted)">Carregant pressupostos...</p>';

  const { data, error } = await db
    .from('pressupostos')
    .select('*')
    .order('creat_el', { ascending: false });

  if (error || !data || data.length === 0) {
    container.innerHTML = '<div class="card"><p>Encara no hi ha cap sol·licitud de pressupost registrada.</p></div>';
    return;
  }

  container.innerHTML = data.map(item => {
    const coloresEstado = {
      pendent: '#ffc969',
      pressupostat: '#63f0bb',
      rebutjat: '#ff6b6b'
    };
    const etiquetasEstado = {
      pendent: '⏳ PENDENT DE REVISIÓ',
      pressupostat: `✅ PRESSUPOSTAT: ${esc(item.import_ofert)}€`,
      rebutjat: '❌ OFERTA REBUTJADA'
    };

    const controlesAdmin = currentRole === 'admin' ? `
      <div style="margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line); display: grid; gap: 10px;">
        <div style="display: grid; grid-template-columns: 140px 1fr; gap: 10px;">
          <input type="number" step="0.01" id="precio-${item.id}" placeholder="Import (€)" value="${esc(item.import_ofert)}" 
            style="border:1px solid var(--line); background:#07101b; color:#fff; border-radius:8px; padding:8px 12px;" />
          <input type="text" id="msg-${item.id}" placeholder="Comentari / Condicions per al client..." value="${esc(item.resposta_admin)}" 
            style="border:1px solid var(--line); background:#07101b; color:#fff; border-radius:8px; padding:8px 12px;" />
        </div>
        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <button class="btn btn-primary" onclick="responderPresupuesto('${item.id}', 'pressupostat')">Enviar Pressupost</button>
          <button class="btn btn-ghost" style="border-color:#ff6b6b; color:#ff6b6b;" onclick="responderPresupuesto('${item.id}', 'rebutjat')">Rebutjar Oferta</button>
        </div>
      </div>
    ` : '';

    return `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <span style="color:var(--cyan); font-weight:800; font-size:.8rem;">${esc(item.servei).toUpperCase()} · ${esc(item.empresa || 'Particular')}</span>
          <strong style="color:${coloresEstado[item.estat]}; font-size:.85rem;">${etiquetasEstado[item.estat]}</strong>
        </div>
        ${currentRole === 'admin' ? `<p style="font-size:.82rem; color:#8fa4bb; margin-bottom:8px;">Client: <b>${esc(item.client_nom)}</b> (${esc(item.client_email)})</p>` : ''}
        <p style="color:#dbe8f7;">${esc(item.descripcio)}</p>
        
        ${item.resposta_admin ? `
          <div style="margin-top:14px; padding:12px; background:rgba(0,184,255,.08); border-left:3px solid var(--blue); border-radius:6px;">
            <small style="color:var(--cyan); font-weight:700; display:block;">Resposta de l'equip MFS:</small>
            <p style="font-size:.9rem; color:#fff; margin-top:4px;">${esc(item.resposta_admin)}</p>
          </div>
        ` : ''}
        
        ${controlesAdmin}
      </article>
    `;
  }).join('');
}

// --- ADMIN: ACEPTAR/COTIZAR O RECHAZAR PRESUPUESTO ---
window.responderPresupuesto = async function(id, nuevoEstado) {
  const precioInput = document.getElementById(`precio-${id}`).value;
  const mensajeInput = document.getElementById(`msg-${id}`).value;

  if (nuevoEstado === 'pressupostat' && (!precioInput || Number(precioInput) <= 0)) {
    alert('Introdueix un import vàlid en euros abans d\'enviar el pressupost.');
    return;
  }

  const { error } = await db
    .from('pressupostos')
    .update({
      estat: nuevoEstado,
      import_ofert: nuevoEstado === 'pressupostat' ? Number(precioInput) : null,
      resposta_admin: mensajeInput || (nuevoEstado === 'rebutjat' ? 'Ho sentim, actualment no podem cobrir aquest abast.' : 'Pressupost aprovat.')
    })
    .eq('id', id);

  if (error) {
    alert('Error en actualitzar el pressupost: ' + error.message);
    return;
  }

  cargarPresupuestos();
};

// Mantener el formulario de contacto público funcionando como aviso
document.getElementById('contactForm').addEventListener('submit', e => {
  e.preventDefault();
  document.getElementById('formStatus').textContent = 'Per demanar un pressupost formal, registra\'t o accedeix al teu compte a la part superior.';
});

// Comprobar sesión activa al recargar
db.auth.getUser().then(({ data }) => {
  if (data?.user) inicializarSesion(data.user);
});

document.getElementById('year').textContent = new Date().getFullYear();