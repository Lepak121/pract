/**
 * IT Service Boryslav - Web Application Core Engine & Server Sync
 * Address: м. Борислав, вул. Д. Галицького, 34
 * Phone: +380503707095 | Email: bodik.b@gmail.com
 */

const API_BASE = window.location.origin.startsWith('http') ? window.location.origin : 'http://localhost:3000';

const STORAGE_KEYS = {
  TICKETS: 'techservice_tickets_v1',
  AUTH: 'techservice_auth_v1'
};

const DEFAULT_TICKETS = [
  {
    id: 'TCK-7102',
    clientName: 'Олександр Михайлович',
    clientPhone: '+380503707095',
    clientEmail: 'bodik.b@gmail.com',
    deviceType: 'Ноутбук',
    deviceModel: 'ASUS ROG Strix G15 (G513)',
    problem: 'Перегрів під час навантаження (95°C), шум вентилятора, самовільне вимкнення.',
    status: 'in_progress',
    statusText: 'В процесі ремонту',
    estimatedCost: '1 200 ₴',
    createdAt: '24.11.2024 11:30',
    technicianNote: 'Проведено розбирання, очищення радіаторів ультразвуком. Проводиться заміна рідкого металу та термопрокладок K5 Pro.',
    clientPhotos: [
      'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&auto=format&fit=crop&q=80'
    ],
    adminPhotos: [
      'https://images.unsplash.com/photo-1591799264318-7e6ef8ddb7ea?w=600&auto=format&fit=crop&q=80'
    ]
  },
  {
    id: 'TCK-5284',
    clientName: 'ТОВ "Галичина-Трейд"',
    clientPhone: '+380671112233',
    clientEmail: 'office@halychyna-trade.ua',
    deviceType: 'Офісна техніка',
    deviceModel: 'БФП Canon i-SENSYS MF3010',
    problem: 'Заминає папір при захопленні, смуги по центру аркуша при друці.',
    status: 'completed',
    statusText: 'Готово до видачі',
    estimatedCost: '850 ₴',
    createdAt: '22.11.2024 09:15',
    technicianNote: 'Замінено вузол термоплівки та ролик захоплення паперу. Проведено повну профілактику та заправку картриджа Canon 725.',
    clientPhotos: [
      'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=600&auto=format&fit=crop&q=80'
    ],
    adminPhotos: []
  },
  {
    id: 'TCK-4190',
    clientName: 'Юрій Ковальчук',
    clientPhone: '+380935554433',
    clientEmail: 'yuriy.k@gmail.com',
    deviceType: 'Сервер / ПЗ для бізнесу',
    deviceModel: 'Сервер HP ProLiant ML350 + 1С:Підприємство',
    problem: 'Розгортання автоматизованого резервного копіювання бази даних, налаштування VPN доступу.',
    status: 'completed',
    statusText: 'Виконано / Акт підписано',
    estimatedCost: '5 400 ₴',
    createdAt: '20.11.2024 14:00',
    technicianNote: 'Налаштовано WireGuard VPN на MikroTik. Створено автоматизований скрипт бекапів у зашифроване хмарне сховище щодня о 02:00.',
    clientPhotos: [],
    adminPhotos: []
  }
];

class TechServiceApp {
  constructor() {
    this.tickets = [];
    this.currentUser = this.loadAuth();
    this.selectedFiles = [];
    this.adminUploadedFiles = [];
    this.isServerConnected = false;
    this.pendingTicketPayload = null;
    this.lockoutCountdownTimer = null;
    
    this.init();
  }

  async init() {
    this.bindEvents();
    this.updateAuthUI();
    this.prefillFormFromUser();
    await this.fetchTicketsFromServer();
    this.renderStats();
  }

  async fetchTicketsFromServer() {
    try {
      const res = await fetch(`${API_BASE}/api/tickets`, { cache: 'no-cache' });
      if (res.ok) {
        const data = await res.json();
        this.tickets = data;
        this.isServerConnected = true;
        this.saveToLocalCache(data);
        return;
      }
    } catch (e) {
      console.warn('Сервер недоступний, використовується локальне сховище', e);
    }

    this.isServerConnected = false;
    this.tickets = this.loadFromLocalCache();
  }

  loadFromLocalCache() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TICKETS);
      if (data) return JSON.parse(data);
    } catch (e) {}
    this.saveToLocalCache(DEFAULT_TICKETS);
    return DEFAULT_TICKETS;
  }

  saveToLocalCache(tickets) {
    this.tickets = tickets;
    try {
      localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(tickets));
    } catch (e) {}
  }

  loadAuth() {
    try {
      const auth = localStorage.getItem(STORAGE_KEYS.AUTH);
      if (auth) return JSON.parse(auth);
    } catch (e) {}
    return null;
  }

  saveAuth(user) {
    this.currentUser = user;
    if (user) {
      localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.AUTH);
    }
    this.updateAuthUI();
    this.prefillFormFromUser();
  }

  prefillFormFromUser() {
    const form = document.getElementById('repair-request-form');
    if (!form) return;
    if (this.currentUser && this.currentUser.role === 'client') {
      if (form.client_name && !form.client_name.value) form.client_name.value = this.currentUser.name || '';
      if (form.client_phone && !form.client_phone.value) form.client_phone.value = this.currentUser.phone || '';
    }
  }

  bindEvents() {
    // Mobile navigation drawer
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileDrawer = document.getElementById('mobile-drawer');
    const closeDrawerBtn = document.getElementById('close-drawer-btn');
    const drawerOverlay = document.getElementById('drawer-overlay');

    const toggleDrawer = (open) => {
      if (open) {
        mobileDrawer.classList.remove('-translate-x-full');
        drawerOverlay.classList.remove('opacity-0', 'pointer-events-none');
        document.body.style.overflow = 'hidden';
      } else {
        mobileDrawer.classList.add('-translate-x-full');
        drawerOverlay.classList.add('opacity-0', 'pointer-events-none');
        document.body.style.overflow = '';
      }
    };

    if (mobileMenuBtn) mobileMenuBtn.addEventListener('click', () => toggleDrawer(true));
    if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', () => toggleDrawer(false));
    if (drawerOverlay) drawerOverlay.addEventListener('click', () => toggleDrawer(false));

    document.querySelectorAll('.drawer-link').forEach(link => {
      link.addEventListener('click', () => toggleDrawer(false));
    });

    // File Upload Handler (Client Form)
    const dropzone = document.getElementById('client-dropzone');
    const fileInput = document.getElementById('client-file-input');
    const previewContainer = document.getElementById('client-photo-previews');

    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      
      ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          dropzone.classList.add('dragover');
        });
      });

      ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          dropzone.classList.remove('dragover');
        });
      });

      dropzone.addEventListener('drop', (e) => {
        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
        this.handleClientFiles(files, previewContainer);
      });

      fileInput.addEventListener('change', (e) => {
        const files = Array.from(e.target.files);
        this.handleClientFiles(files, previewContainer);
      });
    }

    // Repair Request Form Submit
    const requestForm = document.getElementById('repair-request-form');
    if (requestForm) {
      requestForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submitRepairRequest(requestForm);
      });
    }

    // Ticket Tracker Search
    const trackerForm = document.getElementById('tracker-form');
    if (trackerForm) {
      trackerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('tracker-query');
        if (input && input.value) {
          this.trackTicket(input.value.trim());
        }
      });
    }

    // Initialize CAPTCHA ("Я не робот") widget
    this.initCaptcha();

    // Auth Modal open/close
    const authModal = document.getElementById('auth-modal');
    const openAuthBtns = document.querySelectorAll('.open-auth-modal');
    const closeAuthBtn = document.getElementById('close-auth-modal');

    openAuthBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this.resetCaptcha();
        this.openModal(authModal);
      });
    });

    if (closeAuthBtn) {
      closeAuthBtn.addEventListener('click', () => this.closeModal(authModal));
    }

    // Portal / Cabinet open buttons
    const openPortalBtns = document.querySelectorAll('.open-portal-btn');
    openPortalBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.currentUser) {
          this.openModal(authModal);
        } else {
          this.openPortalView();
        }
      });
    });

    // Auth Switcher Tabs (Login vs Register)
    const tabLoginBtn = document.getElementById('tab-login-btn');
    const tabRegisterBtn = document.getElementById('tab-register-btn');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    if (tabLoginBtn && tabRegisterBtn) {
      tabLoginBtn.addEventListener('click', () => {
        tabLoginBtn.className = 'flex-1 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-900 shadow-sm transition';
        tabRegisterBtn.className = 'flex-1 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-900 transition';
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
      });

      tabRegisterBtn.addEventListener('click', () => {
        tabRegisterBtn.className = 'flex-1 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-900 shadow-sm transition';
        tabLoginBtn.className = 'flex-1 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-900 transition';
        registerForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
      });
    }

    // Login Form Submit (with progressive brute-force lockout)
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleLogin();
      });
    }

    // Registration Form Submit
    if (registerForm) {
      registerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleRegister();
      });
    }

    // Sign out button
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        this.saveAuth(null);
        this.closeModal(document.getElementById('portal-modal'));
        this.showToast('Ви вийшли з облікового запису', 'info');
      });
    }
  }

  handleClientFiles(files, container) {
    if (!files.length) return;
    
    files.forEach(file => {
      if (file.size > 8 * 1024 * 1024) {
        this.showToast(`Файл ${file.name} завеликий (макс. 8 МБ)`, 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target.result;
        this.selectedFiles.push(base64);
        this.renderThumbnail(base64, container, () => {
          const idx = this.selectedFiles.indexOf(base64);
          if (idx > -1) this.selectedFiles.splice(idx, 1);
        });
      };
      reader.readAsDataURL(file);
    });
  }

  renderThumbnail(src, container, onRemove) {
    if (!container) return;
    const div = document.createElement('div');
    div.className = 'relative group w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shadow-sm';
    div.innerHTML = `
      <img src="${src}" alt="Попередній перегляд" class="w-full h-full object-cover">
      <button type="button" class="absolute top-1 right-1 bg-red-600/90 hover:bg-red-500 text-white rounded-full p-1 transition shadow">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
        </svg>
      </button>
    `;
    div.querySelector('button').addEventListener('click', () => {
      div.remove();
      if (onRemove) onRemove();
    });
    container.appendChild(div);
  }

  // Handle Client Registration
  async handleRegister() {
    const name = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const password = document.getElementById('reg-password').value.trim();
    const email = document.getElementById('reg-email') ? document.getElementById('reg-email').value.trim() : '';

    if (!name || !phone || !password) {
      this.showToast('Будь ласка, заповніть обов\'язкові поля', 'error');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, password, email })
      });
      const data = await res.json();

      if (res.ok && data.success) {
        this.saveAuth(data.user);
        this.closeModal(document.getElementById('auth-modal'));
        this.showToast(`Акаунт створено! Ласкаво просимо, ${data.user.name}`, 'success');

        // If there was a pending ticket waiting for login, submit it now!
        if (this.pendingTicketPayload) {
          await this.createTicketOnServer(this.pendingTicketPayload);
          this.pendingTicketPayload = null;
        } else {
          this.openPortalView();
        }
      } else {
        this.showToast(data.message || 'Помилка реєстрації', 'error');
      }
    } catch (e) {
      this.showToast('Сервер недоступний для реєстрації', 'error');
    }
  }

  // Submit repair request
  async submitRepairRequest(form) {
    const name = form.client_name.value.trim();
    const phone = form.client_phone.value.trim();
    const deviceType = form.device_type.value;
    const deviceModel = form.device_model.value.trim();
    const problem = form.device_problem.value.trim();

    if (!name || !phone || !deviceModel) {
      this.showToast('Будь ласка, заповніть обов’язкові поля', 'error');
      return;
    }

    const payload = {
      clientName: name,
      clientPhone: phone,
      deviceType: deviceType,
      deviceModel: deviceModel,
      problem: problem,
      clientPhotos: [...this.selectedFiles]
    };

    // If client is not signed in, require registration or login
    if (!this.currentUser) {
      this.pendingTicketPayload = payload;
      this.openModal(document.getElementById('auth-modal'));
      this.showToast('Увійдіть або зареєструйтесь для подачі заявки', 'info');
      
      // Auto pre-fill phone and name into registration tab
      const regName = document.getElementById('reg-name');
      const regPhone = document.getElementById('reg-phone');
      const loginId = document.getElementById('login-identifier');
      if (regName) regName.value = name;
      if (regPhone) regPhone.value = phone;
      if (loginId) loginId.value = phone;
      return;
    }

    // Client is logged in -> create ticket immediately
    await this.createTicketOnServer(payload);
  }

  async createTicketOnServer(payload) {
    let createdTicket = null;

    try {
      const res = await fetch(`${API_BASE}/api/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const json = await res.json();
        createdTicket = json.ticket;
        this.tickets.unshift(createdTicket);
        this.saveToLocalCache(this.tickets);
        this.showToast('Заявку успішно збережено в кабінеті!', 'success');
      }
    } catch (e) {
      console.warn('Серверний запит не вдався, зберігаємо в кеш', e);
    }

    if (!createdTicket) {
      const randomId = 'TCK-' + Math.floor(1000 + Math.random() * 9000);
      const now = new Date();
      const dateFormatted = `${now.getDate().toString().padStart(2, '0')}.${(now.getMonth() + 1).toString().padStart(2, '0')}.${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      createdTicket = {
        id: randomId,
        ...payload,
        status: 'diagnostic',
        statusText: 'Прийнято на діагностику',
        estimatedCost: 'Розраховується після діагностики',
        createdAt: dateFormatted,
        technicianNote: 'Заявку збережено в кабінеті. Очікується пристрій у сервісному центрі (вул. Д. Галицького, 34).',
        adminPhotos: []
      };
      this.tickets.unshift(createdTicket);
      this.saveToLocalCache(this.tickets);
      this.showToast('Заявку збережено локально', 'info');
    }

    // Reset Form
    const form = document.getElementById('repair-request-form');
    if (form) {
      form.device_model.value = '';
      form.device_problem.value = '';
    }
    this.selectedFiles = [];
    const previewContainer = document.getElementById('client-photo-previews');
    if (previewContainer) previewContainer.innerHTML = '';

    this.showTicketSuccessModal(createdTicket);
    this.renderStats();
  }

  showTicketSuccessModal(ticket) {
    const modal = document.getElementById('ticket-success-modal');
    if (!modal) return;

    document.getElementById('success-ticket-id').textContent = ticket.id;
    document.getElementById('success-ticket-device').textContent = `${ticket.deviceType}: ${ticket.deviceModel}`;

    this.openModal(modal);
  }

  trackTicket(idQuery) {
    const cleanQuery = idQuery.toUpperCase().replace('#', '').trim();
    const ticket = this.tickets.find(t => t.id === cleanQuery || (t.clientPhone && t.clientPhone.includes(cleanQuery)));

    if (!ticket) {
      this.showToast(`Квитанцію за запитом "${idQuery}" не знайдено`, 'error');
      return;
    }

    this.renderTicketDetailsModal(ticket);
  }

  renderTicketDetailsModal(ticket) {
    const modal = document.getElementById('ticket-tracker-modal');
    if (!modal) return;

    document.getElementById('track-id-badge').textContent = ticket.id;
    document.getElementById('track-client-name').textContent = ticket.clientName;
    document.getElementById('track-device-title').textContent = `${ticket.deviceType} • ${ticket.deviceModel}`;
    document.getElementById('track-price').textContent = ticket.estimatedCost;
    document.getElementById('track-problem').textContent = ticket.problem;
    document.getElementById('track-tech-note').textContent = ticket.technicianNote || 'Діагностика триває';

    const steps = [
      { key: 'diagnostic', label: 'Діагностика' },
      { key: 'waiting', label: 'Деталі' },
      { key: 'in_progress', label: 'Ремонт' },
      { key: 'completed', label: 'Готово' }
    ];

    const currentIdx = steps.findIndex(s => s.key === ticket.status);
    const actualIdx = currentIdx === -1 ? (ticket.status === 'issued' ? 3 : 0) : currentIdx;

    const timelineContainer = document.getElementById('track-timeline');
    if (timelineContainer) {
      timelineContainer.innerHTML = steps.map((step, idx) => {
        const isDone = idx <= actualIdx;
        const isCurrent = idx === actualIdx;
        return `
          <div class="flex items-center flex-1 min-w-[70px] relative">
            <div class="flex flex-col items-center w-full">
              <div class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] transition ${
                isDone 
                  ? 'bg-[#ff6036] text-white shadow-md shadow-orange-500/30' 
                  : 'bg-slate-100 text-slate-400 border border-slate-200'
              }">
                ${isDone ? '✓' : (idx + 1)}
              </div>
              <span class="text-[10px] mt-1 text-center font-bold ${isCurrent ? 'text-[#ff6036]' : (isDone ? 'text-slate-800' : 'text-slate-400')}">
                ${step.label}
              </span>
            </div>
            ${idx < steps.length - 1 ? `<div class="absolute top-3 left-1/2 w-full h-0.5 ${idx < actualIdx ? 'bg-[#ff6036]' : 'bg-slate-200'} -z-0"></div>` : ''}
          </div>
        `;
      }).join('');
    }

    const resolvePhotoUrl = (url) => (url && url.startsWith('/uploads/')) ? API_BASE + url : url;

    const clientPhotosContainer = document.getElementById('track-client-photos');
    if (clientPhotosContainer) {
      if (ticket.clientPhotos && ticket.clientPhotos.length > 0) {
        clientPhotosContainer.innerHTML = ticket.clientPhotos.map(url => {
          const fullUrl = resolvePhotoUrl(url);
          return `
            <a href="${fullUrl}" target="_blank" class="block w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:scale-105 transition">
              <img src="${fullUrl}" alt="Фото несправності" class="w-full h-full object-cover">
            </a>
          `;
        }).join('');
      } else {
        clientPhotosContainer.innerHTML = '<span class="text-[11px] text-slate-400 italic">Немає фото від клієнта</span>';
      }
    }

    const techPhotosContainer = document.getElementById('track-tech-photos');
    if (techPhotosContainer) {
      if (ticket.adminPhotos && ticket.adminPhotos.length > 0) {
        techPhotosContainer.innerHTML = ticket.adminPhotos.map(url => {
          const fullUrl = resolvePhotoUrl(url);
          return `
            <a href="${fullUrl}" target="_blank" class="block w-16 h-16 rounded-2xl overflow-hidden border border-emerald-300 shadow-sm hover:scale-105 transition">
              <img src="${fullUrl}" alt="Фото ремонту" class="w-full h-full object-cover">
            </a>
          `;
        }).join('');
      } else {
        techPhotosContainer.innerHTML = '<span class="text-[11px] text-slate-400 italic">Фото інженера ще не додано</span>';
      }
    }

    this.openModal(modal);
  }

  // ================= CAPTCHA ("Я НЕ РОБОТ") LOGIC =================
  initCaptcha() {
    this.captchaToken = null;
    this.captchaChallengeId = null;

    const checkboxBtn = document.getElementById('captcha-checkbox-btn');
    const refreshBtn = document.getElementById('captcha-refresh-btn');

    if (checkboxBtn) {
      checkboxBtn.addEventListener('click', () => {
        if (this.captchaToken) return; // Already verified
        this.loadCaptchaChallenge();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        this.loadCaptchaChallenge();
      });
    }
  }

  resetCaptcha() {
    this.captchaToken = null;
    this.captchaChallengeId = null;

    const widget = document.getElementById('captcha-widget');
    const box = document.getElementById('captcha-box');
    const spinner = document.getElementById('captcha-spinner');
    const check = document.getElementById('captcha-check');
    const label = document.getElementById('captcha-label');
    const challenge = document.getElementById('captcha-challenge');

    if (widget) widget.className = 'p-3 rounded-2xl bg-slate-50 border border-slate-200 transition-all';
    if (box) box.className = 'w-6 h-6 rounded-lg bg-white border-2 border-slate-300 group-hover:border-[#ff6036] flex items-center justify-center transition-all shadow-sm shrink-0';
    if (spinner) spinner.classList.add('hidden');
    if (check) check.classList.add('hidden');
    if (label) {
      label.textContent = 'Я не робот';
      label.className = 'text-xs font-bold text-slate-700 select-none';
    }
    if (challenge) challenge.classList.add('hidden');
  }

  async loadCaptchaChallenge() {
    const spinner = document.getElementById('captcha-spinner');
    const challengeEl = document.getElementById('captcha-challenge');
    const questionEl = document.getElementById('captcha-question');
    const optionsEl = document.getElementById('captcha-options');
    const widget = document.getElementById('captcha-widget');

    if (widget) widget.className = 'p-3 rounded-2xl bg-slate-50 border border-slate-200 transition-all';
    if (spinner) spinner.classList.remove('hidden');

    try {
      const res = await fetch(`${API_BASE}/api/auth/captcha`);
      const data = await res.json();
      if (spinner) spinner.classList.add('hidden');

      if (!res.ok || !data.success) {
        this.showToast('Не вдалося завантажити перевірку', 'error');
        return;
      }

      this.captchaChallengeId = data.id;
      if (questionEl) questionEl.textContent = data.question;
      if (optionsEl) {
        optionsEl.innerHTML = '';
        data.options.forEach(opt => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = opt;
          btn.className = 'py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#ff6036] hover:bg-orange-50 text-slate-800 text-xs font-extrabold transition shadow-sm';
          btn.addEventListener('click', () => this.verifyCaptchaOption(opt));
          optionsEl.appendChild(btn);
        });
      }
      if (challengeEl) challengeEl.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    } catch (e) {
      if (spinner) spinner.classList.add('hidden');
      this.showToast('Сервер недоступний для перевірки', 'error');
    }
  }

  async verifyCaptchaOption(answer) {
    const spinner = document.getElementById('captcha-spinner');
    const check = document.getElementById('captcha-check');
    const box = document.getElementById('captcha-box');
    const label = document.getElementById('captcha-label');
    const challengeEl = document.getElementById('captcha-challenge');
    const widget = document.getElementById('captcha-widget');

    if (spinner) spinner.classList.remove('hidden');

    try {
      const res = await fetch(`${API_BASE}/api/auth/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: this.captchaChallengeId, answer })
      });
      const data = await res.json();
      if (spinner) spinner.classList.add('hidden');

      if (res.ok && data.success) {
        this.captchaToken = data.captchaToken;
        if (challengeEl) challengeEl.classList.add('hidden');
        if (check) check.classList.remove('hidden');
        if (box) box.className = 'w-6 h-6 rounded-lg bg-emerald-50 border-2 border-emerald-500 flex items-center justify-center transition-all shadow-sm shrink-0';
        if (widget) widget.className = 'p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 transition-all';
        if (label) {
          label.textContent = 'Я не робот • Перевірено';
          label.className = 'text-xs font-bold text-emerald-700 select-none';
        }
      } else {
        this.showToast(data.message || 'Невірна відповідь', 'error');
        this.loadCaptchaChallenge();
      }
    } catch (e) {
      if (spinner) spinner.classList.add('hidden');
      this.showToast('Помилка перевірки', 'error');
    }
  }

  // Handle Login with Progressive Admin Brute-Force Protection
  async handleLogin() {
    const loginInput = document.getElementById('login-identifier').value.trim();
    const passInput = document.getElementById('login-password').value;

    if (!this.captchaToken) {
      const widget = document.getElementById('captcha-widget');
      if (widget) widget.className = 'p-3 rounded-2xl bg-rose-50 border border-rose-300 transition-all';
      this.showToast('Будь ласка, підтвердіть, що ви не робот', 'error');
      this.loadCaptchaChallenge();
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          login: loginInput,
          password: passInput,
          captchaToken: this.captchaToken
        })
      });
      const data = await res.json();

      // Check HTTP 429: Admin Lockout Triggered
      if (res.status === 429 || data.locked) {
        this.resetCaptcha();
        this.triggerAdminLockoutUI(data.retryAfter, data.message);
        this.showToast(data.message, 'error');
        return;
      }

      if (data.captchaRequired) {
        this.resetCaptcha();
        this.showToast(data.message || 'Пройдіть перевірку «Я не робот»', 'error');
        this.loadCaptchaChallenge();
        return;
      }

      if (res.ok && data.success) {
        this.clearAdminLockoutUI();
        this.resetCaptcha();
        this.saveAuth(data.user);
        this.closeModal(document.getElementById('auth-modal'));
        this.showToast(`Успішний вхід: ${data.user.name}`, 'success');

        if (this.pendingTicketPayload && data.user.role === 'client') {
          await this.createTicketOnServer(this.pendingTicketPayload);
          this.pendingTicketPayload = null;
        } else {
          this.openPortalView();
        }
        return;
      } else {
        this.showToast(data.message || 'Помилка авторизації', 'error');
      }
    } catch (e) {
      this.showToast('Сервер недоступний для авторизації', 'error');
    }
  }

  // Live countdown and disable button for progressive admin lockout
  triggerAdminLockoutUI(seconds, message) {
    const banner = document.getElementById('admin-lockout-banner');
    const msgEl = document.getElementById('lockout-message');
    const submitBtn = document.getElementById('login-submit-btn');

    if (!banner) return;
    banner.classList.remove('hidden');

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }

    let timeLeft = seconds || 10;
    if (this.lockoutCountdownTimer) clearInterval(this.lockoutCountdownTimer);

    const updateText = () => {
      if (msgEl) msgEl.textContent = `3 невірні спроби! Доступ заблоковано на ${timeLeft} сек.`;
    };
    updateText();

    this.lockoutCountdownTimer = setInterval(() => {
      timeLeft--;
      if (timeLeft <= 0) {
        clearInterval(this.lockoutCountdownTimer);
        this.clearAdminLockoutUI();
      } else {
        updateText();
      }
    }, 1000);
  }

  clearAdminLockoutUI() {
    if (this.lockoutCountdownTimer) clearInterval(this.lockoutCountdownTimer);
    const banner = document.getElementById('admin-lockout-banner');
    const submitBtn = document.getElementById('login-submit-btn');

    if (banner) banner.classList.add('hidden');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
  }

  updateAuthUI() {
    const authStatusBadge = document.getElementById('auth-status-badge');
    const authStatusText = document.getElementById('auth-status-text');

    if (this.currentUser) {
      const isAdm = this.currentUser.role === 'admin';
      const label = isAdm ? 'Панель Адміна' : 'Кабінет';
      if (authStatusText) authStatusText.textContent = label;
      if (authStatusBadge) {
        authStatusBadge.className = isAdm 
          ? 'open-portal-btn px-4 py-2 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 cursor-pointer shadow-sm'
          : 'open-portal-btn px-4 py-2 rounded-full text-xs font-bold bg-orange-100 text-[#ff6036] border border-orange-200 flex items-center gap-1.5 cursor-pointer shadow-sm';
      }
    } else {
      if (authStatusText) authStatusText.textContent = 'Кабінет';
      if (authStatusBadge) {
        authStatusBadge.className = 'open-portal-btn glass-pill px-4 py-2 text-xs font-bold text-slate-800 hover:text-[#ff6036] flex items-center gap-1.5 transition cursor-pointer';
      }
    }
  }

  openPortalView() {
    const portalModal = document.getElementById('portal-modal');
    if (!portalModal) return;

    const adminView = document.getElementById('portal-admin-view');
    const clientView = document.getElementById('portal-client-view');
    const userTitle = document.getElementById('portal-user-title');
    const userRoleBadge = document.getElementById('portal-role-badge');

    if (this.currentUser.role === 'admin') {
      adminView.classList.remove('hidden');
      clientView.classList.add('hidden');
      userTitle.textContent = this.currentUser.name;
      userRoleBadge.textContent = 'Адміністратор';
      userRoleBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200';
      this.renderAdminTicketsTable();
    } else {
      adminView.classList.add('hidden');
      clientView.classList.remove('hidden');
      userTitle.textContent = this.currentUser.phone || this.currentUser.name;
      userRoleBadge.textContent = 'Клієнт';
      userRoleBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-[#ff6036] border border-orange-200';
      this.renderClientOrders();
    }

    this.openModal(portalModal);
  }

  renderAdminTicketsTable() {
    const tbody = document.getElementById('admin-tickets-tbody');
    if (!tbody) return;

    if (this.tickets.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-slate-400 text-xs">Немає зареєстрованих квитанцій</td></tr>';
      return;
    }

    tbody.innerHTML = this.tickets.map(t => {
      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50 transition text-xs">
          <td class="p-2.5 font-mono font-bold text-[#ff6036]">${t.id}</td>
          <td class="p-2.5">
            <div class="font-bold text-slate-800">${t.clientName}</div>
            <div class="text-[10px] text-slate-500 font-mono">${t.clientPhone}</div>
          </td>
          <td class="p-2.5">
            <div class="font-medium text-slate-800">${t.deviceType}</div>
            <div class="text-[10px] text-slate-400 truncate max-w-[140px]">${t.deviceModel}</div>
          </td>
          <td class="p-2.5">
            <select class="admin-status-changer text-[11px] rounded-lg bg-white border border-slate-200 px-2 py-1 text-slate-800 font-medium" data-ticket-id="${t.id}">
              <option value="diagnostic" ${t.status === 'diagnostic' ? 'selected' : ''}>Діагностика</option>
              <option value="waiting" ${t.status === 'waiting' ? 'selected' : ''}>Очікує деталей</option>
              <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>В процесі</option>
              <option value="completed" ${t.status === 'completed' ? 'selected' : ''}>Готово</option>
              <option value="issued" ${t.status === 'issued' ? 'selected' : ''}>Видано</option>
            </select>
          </td>
          <td class="p-2.5 font-mono font-bold text-emerald-600">${t.estimatedCost}</td>
          <td class="p-2.5 text-right">
            <button class="edit-ticket-btn px-2.5 py-1 text-[11px] rounded-lg bg-orange-50 hover:bg-orange-100 text-[#ff6036] font-bold border border-orange-200 mr-1 shadow-sm transition" data-id="${t.id}">
              Фото/Ціна
            </button>
            <button class="delete-ticket-btn px-2 py-1 text-[11px] rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-bold border border-red-200" data-id="${t.id}" title="Видалити">
              ✕
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.admin-status-changer').forEach(select => {
      select.addEventListener('change', async (e) => {
        const ticketId = e.target.dataset.ticketId;
        const newStatus = e.target.value;
        const ticket = this.tickets.find(t => t.id === ticketId);
        if (ticket) {
          ticket.status = newStatus;
          const statusLabels = {
            diagnostic: 'Прийнято на діагностику',
            waiting: 'Очікує деталей',
            in_progress: 'В процесі ремонту',
            completed: 'Готово до видачі',
            issued: 'Видано'
          };
          ticket.statusText = statusLabels[newStatus] || newStatus;

          try {
            await fetch(`${API_BASE}/api/tickets/${ticketId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: ticket.status, statusText: ticket.statusText })
            });
          } catch (err) {}

          this.saveToLocalCache([...this.tickets]);
          this.showToast(`Статус ${ticketId} змінено`, 'info');
          this.renderStats();
        }
      });
    });

    tbody.querySelectorAll('.edit-ticket-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ticket = this.tickets.find(t => t.id === btn.dataset.id);
        if (ticket) this.openAdminEditModal(ticket);
      });
    });

    tbody.querySelectorAll('.delete-ticket-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ticketId = btn.dataset.id;
        if (confirm(`Видалити квитанцію ${ticketId}?`)) {
          try {
            await fetch(`${API_BASE}/api/tickets/${ticketId}`, { method: 'DELETE' });
          } catch (e) {}

          this.tickets = this.tickets.filter(t => t.id !== ticketId);
          this.saveToLocalCache(this.tickets);
          this.renderAdminTicketsTable();
          this.renderStats();
          this.showToast(`Квитанцію ${ticketId} видалено`, 'info');
        }
      });
    });
  }

  openAdminEditModal(ticket) {
    const modal = document.getElementById('admin-edit-ticket-modal');
    if (!modal) return;

    document.getElementById('edit-ticket-id').textContent = ticket.id;
    document.getElementById('edit-cost-input').value = ticket.estimatedCost;
    document.getElementById('edit-note-input').value = ticket.technicianNote || '';

    const adminPreviewContainer = document.getElementById('admin-photo-previews');
    adminPreviewContainer.innerHTML = '';
    this.adminUploadedFiles = [...(ticket.adminPhotos || [])];

    this.adminUploadedFiles.forEach(url => {
      const displayUrl = url.startsWith('/uploads/') ? API_BASE + url : url;
      this.renderThumbnail(displayUrl, adminPreviewContainer, () => {
        const idx = this.adminUploadedFiles.indexOf(url);
        if (idx > -1) this.adminUploadedFiles.splice(idx, 1);
      });
    });

    const adminFileInput = document.getElementById('admin-file-input');
    adminFileInput.onchange = (e) => {
      const files = Array.from(e.target.files);
      files.forEach(file => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = event.target.result;
          this.adminUploadedFiles.push(base64);
          this.renderThumbnail(base64, adminPreviewContainer, () => {
            const idx = this.adminUploadedFiles.indexOf(base64);
            if (idx > -1) this.adminUploadedFiles.splice(idx, 1);
          });
        };
        reader.readAsDataURL(file);
      });
    };

    const saveBtn = document.getElementById('save-admin-edit-btn');
    saveBtn.onclick = async () => {
      const newCost = document.getElementById('edit-cost-input').value.trim();
      const newNote = document.getElementById('edit-note-input').value.trim();

      ticket.estimatedCost = newCost;
      ticket.technicianNote = newNote;
      ticket.adminPhotos = [...this.adminUploadedFiles];

      try {
        const res = await fetch(`${API_BASE}/api/tickets/${ticket.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            estimatedCost: newCost,
            technicianNote: newNote,
            adminPhotos: ticket.adminPhotos
          })
        });
        if (res.ok) {
          const json = await res.json();
          ticket.adminPhotos = json.ticket.adminPhotos;
        }
      } catch (e) {}

      this.saveToLocalCache([...this.tickets]);
      this.closeModal(modal);
      this.renderAdminTicketsTable();
      this.showToast(`Квитанцію ${ticket.id} оновлено`, 'success');
    };

    this.openModal(modal);
  }

  renderClientOrders() {
    const container = document.getElementById('client-orders-container');
    if (!container) return;

    const myPhone = this.currentUser.phone ? this.currentUser.phone.replace(/[^0-9]/g, '') : '';
    const myEmail = this.currentUser.email ? this.currentUser.email.toLowerCase() : '';

    const myOrders = this.tickets.filter(t => {
      const tPhone = (t.clientPhone || '').replace(/[^0-9]/g, '');
      const tEmail = (t.clientEmail || '').toLowerCase();
      return (myPhone && tPhone.includes(myPhone)) || (myEmail && tEmail === myEmail) || (tPhone.length > 5 && myPhone.length > 5 && (myPhone.includes(tPhone) || tPhone.includes(myPhone)));
    });

    if (myOrders.length === 0) {
      container.innerHTML = `
        <div class="text-center py-6 px-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-xs">
          <p class="text-slate-500 font-medium">Активних замовлень за вашим номером не знайдено</p>
          <button onclick="document.getElementById('repair-request').scrollIntoView({behavior:'smooth'}); techApp.closeModal(document.getElementById('portal-modal'));" class="mt-3 px-4 py-2 coral-btn text-xs">
            Створити заявку
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = myOrders.map(t => {
      return `
        <div class="p-3.5 rounded-2xl border border-slate-200 bg-white shadow-sm transition text-xs">
          <div class="flex items-center justify-between mb-1.5">
            <span class="font-mono font-bold text-[#ff6036]">${t.id}</span>
            <span class="status-pill status-${t.status}">● ${t.statusText}</span>
          </div>
          <div class="text-slate-900 font-bold">${t.deviceType}: ${t.deviceModel}</div>
          <div class="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
            <div class="text-slate-500">Вартість: <span class="font-black text-emerald-600">${t.estimatedCost}</span></div>
            <button onclick="techApp.renderTicketDetailsModal(techApp.tickets.find(item => item.id === '${t.id}'))" class="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold rounded-lg border border-slate-200 transition">
              Фото & Деталі
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  renderStats() {
    const totalActive = this.tickets.filter(t => t.status !== 'completed' && t.status !== 'issued').length;
    const totalCompleted = this.tickets.filter(t => t.status === 'completed' || t.status === 'issued').length;

    const statActiveElem = document.getElementById('stat-active-repairs');
    const statCompletedElem = document.getElementById('stat-completed-repairs');
    const statTotalElem = document.getElementById('stat-total-tickets');

    if (statActiveElem) statActiveElem.textContent = totalActive;
    if (statCompletedElem) statCompletedElem.textContent = totalCompleted;
    if (statTotalElem) statTotalElem.textContent = this.tickets.length;
  }

  openModal(modal) {
    if (!modal) return;
    modal.classList.remove('hidden');
    setTimeout(() => {
      modal.classList.add('modal-active');
      if (window.lucide) lucide.createIcons();
    }, 10);
  }

  closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('modal-active');
    setTimeout(() => modal.classList.add('hidden'), 200);
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    const colors = {
      success: 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-emerald-500/10',
      error: 'bg-rose-50 border-rose-300 text-rose-900 shadow-rose-500/10',
      info: 'bg-white border-orange-200 text-slate-800 shadow-orange-500/15'
    }[type] || 'bg-white border-slate-200 text-slate-800';

    toast.className = `toast px-3.5 py-2.5 rounded-2xl border shadow-xl flex items-center gap-2.5 text-xs font-bold ${colors}`;
    toast.innerHTML = `
      <span>${type === 'success' ? '✓' : (type === 'error' ? '⚠️' : 'ℹ️')}</span>
      <span class="flex-1">${message}</span>
      <button class="text-slate-400 hover:text-slate-700 text-xs ml-1">✕</button>
    `;

    toast.querySelector('button').onclick = () => toast.remove();
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }
}

let techApp;
document.addEventListener('DOMContentLoaded', () => {
  techApp = new TechServiceApp();
});
