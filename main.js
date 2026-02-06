import { auth, StorageService } from './auth.js';
import { supabase } from './supabase.js';
import emailjs from '@emailjs/browser';

/**
 * EMAILJS CONFIGURATION
 * Replace these placeholders with your actual keys from https://dashboard.emailjs.com/
 */
const EMAILJS_PUBLIC_KEY = "YOUR_PUBLIC_KEY";
const EMAILJS_SERVICE_ID = "YOUR_SERVICE_ID";
const EMAILJS_TEMPLATE_ID = "YOUR_TEMPLATE_ID";

// Initialize EmailJS
emailjs.init(EMAILJS_PUBLIC_KEY);

// --- Performance Utilities ---
/**
 * Debounce function - delays execution until after wait time has elapsed since last call
 */
const debounce = (func, wait) => {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

/**
 * Throttle function - ensures function is called at most once per limit period
 */
const throttle = (func, limit) => {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
};

// --- UI Utilities ---

/**
 * Custom Toast Notification System
 * Replaces native alert() which is unreliable in extension contexts
 */
const showToast = (message, type = 'error', duration = 5000) => {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);

    const style = document.createElement('style');
    style.textContent = `
      #toast-container {
        position: fixed;
        top: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 12px;
        pointer-events: none;
        width: 100%;
        max-width: 400px;
        padding: 0 20px;
      }
      .toast-msg {
        background: white;
        color: #1e293b;
        padding: 16px 20px;
        border-radius: 16px;
        box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
        border: 1px solid rgba(0,0,0,0.05);
        display: flex;
        align-items: flex-start;
        gap: 14px;
        animation: toast-in 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
        pointer-events: auto;
        position: relative;
        overflow: hidden;
      }
      .toast-msg.error { border-left: 5px solid #ef4444; }
      .toast-msg.success { border-left: 5px solid #10b981; }
      .toast-msg.info { border-left: 5px solid #3b82f6; }
      
      .toast-icon { font-size: 1.25rem; margin-top: 2px; }
      .toast-msg.error .toast-icon { color: #ef4444; }
      .toast-msg.success .toast-icon { color: #10b981; }
      .toast-msg.info .toast-icon { color: #3b82f6; }
      
      .toast-content { flex: 1; }
      .toast-title { font-weight: 800; font-size: 0.95rem; margin-bottom: 4px; }
      .toast-body { font-size: 0.85rem; line-height: 1.5; color: #64748b; }
      
      .toast-close { cursor: pointer; opacity: 0.5; transition: 0.2s; padding: 4px; }
      .toast-close:hover { opacity: 1; }
      
      @keyframes toast-in {
        from { transform: translateY(-30px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      @keyframes toast-out {
        from { transform: translateY(0); opacity: 1; }
        to { transform: translateY(-20px) scale(0.95); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  }

  const toast = document.createElement('div');
  toast.className = `toast-msg ${type}`;

  const icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info');
  const title = type === 'success' ? 'Success' : (type === 'error' ? 'Authentication Alert' : 'Heads Up');

  toast.innerHTML = `
    <div class="toast-icon"><i class="fa-solid ${icon}"></i></div>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      <div class="toast-body">${message.replace(/\n/g, '<br>')}</div>
    </div>
    <div class="toast-close"><i class="fa-solid fa-xmark"></i></div>
  `;

  const closeToast = () => {
    toast.style.animation = 'toast-out 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  };

  toast.querySelector('.toast-close').addEventListener('click', closeToast);
  container.appendChild(toast);

  if (duration > 0) {
    setTimeout(closeToast, duration);
  }
};

// --- Authentication & UI Integration ---

/**
 * Updates the Navbar based on Auth State
 */
async function updateNavbar() {
  const navActions = document.querySelector('.nav-actions');
  const user = await auth.getFullUser();

  if (window.location.pathname.includes('dashboard.html')) {
    return;
  }

  if (navActions) {
    if (user) {
      navActions.innerHTML = `
        <a href="/dashboard.html" class="btn btn-primary">
          <i class="fa-solid fa-gauge" style="margin-right: 0.5rem;"></i>
          Dashboard &#8594;
        </a>
      `;

      // Update Hero and CTA buttons on Home Page
      const heroLost = document.getElementById('hero-report-lost');
      const heroFound = document.getElementById('hero-report-found');
      const ctaStarted = document.getElementById('cta-get-started');

      if (heroLost) heroLost.href = '/dashboard.html#report-lost';
      if (heroFound) heroFound.href = '/dashboard.html#report-found';
      if (ctaStarted) ctaStarted.href = '/dashboard.html';
    } else {
      navActions.innerHTML = `
        <a href="/login.html" class="btn btn-outline">Login</a>
        <a href="/signup.html" class="btn btn-primary">Sign Up</a>
      `;
    }
  }
}

/**
 * Handle Signup Form
 */
function handleSignup() {
  const signupForm = document.getElementById('signup-form');
  const googleBtn = document.getElementById('google-signup');

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(signupForm);
      const password = formData.get('password');
      const confirmPassword = formData.get('confirm-password');

      if (password !== confirmPassword) {
        showToast("Passwords don't match!", 'error');
        return;
      }

      try {
        await auth.register({
          fullname: formData.get('fullname'),
          email: formData.get('email'),
          password: password
        });

        // Show Success Modal instead of immediate redirect
        const successModal = document.getElementById('signup-success-modal');
        const closeBtn = document.getElementById('close-signup-success');
        const resendBtn = document.getElementById('resend-verification');
        const userEmail = formData.get('email');

        if (successModal) {
          successModal.classList.add('active');

          closeBtn?.addEventListener('click', () => {
            window.location.href = '/login.html';
          });

          resendBtn?.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
              resendBtn.innerText = 'Sending...';
              resendBtn.style.opacity = '0.5';
              resendBtn.style.pointerEvents = 'none';

              await auth.resendVerification(userEmail);
              showToast('Verification email resent! Please check your inbox.', 'success');

              resendBtn.innerText = 'Email Sent!';
              setTimeout(() => {
                resendBtn.innerText = 'Resend verification email';
                resendBtn.style.opacity = '1';
                resendBtn.style.pointerEvents = 'auto';
              }, 5000);
            } catch (err) {
              showToast(err.message, 'error');
              resendBtn.innerText = 'Resend verification email';
              resendBtn.style.opacity = '1';
              resendBtn.style.pointerEvents = 'auto';
            }
          });
        }
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  }

  if (googleBtn) {
    googleBtn.addEventListener('click', () => auth.signInWithGoogle());
  }
}

/**
 * Handle Login Form
 */
function handleLogin() {
  const loginForm = document.getElementById('login-form');
  const googleBtn = document.getElementById('google-login');

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(loginForm);

      try {
        await auth.login(formData.get('email'), formData.get('password'));
        window.location.href = '/dashboard.html';
      } catch (error) {
        if (error.message.includes('Email not confirmed')) {
          showToast("Your email is not confirmed yet. \nPlease check your inbox for a verification link.", 'error', 0);
        } else if (error.message.includes('Invalid login credentials')) {
          showToast("Invalid email or password. \nIf you don't have an account, please click 'Create Account' below to sign up first.", 'error');
        } else {
          showToast(error.message, 'error');
        }
      }
    });
  }

  if (googleBtn) {
    googleBtn.addEventListener('click', () => auth.signInWithGoogle());
  }
}

/**
 * Handle Contact Form Submission
 */
function handleContactForm() {
  const contactForm = document.getElementById('contact-form');
  if (!contactForm) return;

  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = contactForm.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerText;

    const formData = new FormData(contactForm);
    const name = formData.get('name');
    const email = formData.get('email');
    const subject = formData.get('subject');
    const message = formData.get('message');

    if (!name || !email || !message) {
      showToast("Please fill in all required fields.", 'info');
      return;
    }

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';

      // Send via EmailJS
      await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        from_name: name,
        from_email: email,
        subject: subject,
        message: message,
        reply_to: email,
      });

      submitBtn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Message Sent!';
      submitBtn.style.background = '#10b981';

      showToast(`Thank you ${name}! Your message has been sent successfully.`, 'success');
      contactForm.reset();

      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.innerText = originalBtnText;
        submitBtn.style.background = '';
      }, 3000);

    } catch (error) {
      console.error("Email error:", error);
      showToast("Could not send email. Please ensure items are configured correctly.", 'error');
      submitBtn.disabled = false;
      submitBtn.innerText = originalBtnText;
    }
  });
}

async function renderRecentItems() {
  const container = document.getElementById('items-container');
  if (!container) return;

  try {
    const recentItems = await auth.getAllReports(3);

    if (recentItems.length === 0) {
      if (lastFetchError) {
        container.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 2rem; background: rgba(239, 68, 68, 0.05); border-radius: 24px; border: 1px dashed #ef4444;">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 3rem; color: #ef4444; margin-bottom: 1.5rem; opacity: 0.5;"></i>
            <h3 style="color: var(--text-main); margin-bottom: 0.5rem;">Connection Issue</h3>
            <p style="color: var(--text-dim);">We're having trouble reaching the database. Please try refreshing or check back in a moment.</p>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 2rem; background: rgba(255,255,255,0.5); border-radius: 24px; border: 1px dashed var(--border);">
            <i class="fa-solid fa-cloud-sun" style="font-size: 3rem; color: var(--primary); margin-bottom: 1.5rem; opacity: 0.5;"></i>
            <h3 style="color: var(--text-main); margin-bottom: 0.5rem;">All Quiet on Campus</h3>
            <p style="color: var(--text-dim);">No recent reports to show. Check back later or report something you've found!</p>
          </div>
        `;
      }
      return;
    }

    container.innerHTML = recentItems.map(item => `
      <div class="item-report-card animate" style="min-height: auto;">
         <div class="item-card-image" style="height: 220px;">
            ${item.photo ?
        `<img src="${item.photo}" alt="${item.name}" loading="lazy">` :
        `<div class="placeholder-visual"><i class="fa-solid fa-image"></i></div>`
      }
            <span class="item-card-status ${item.status.toLowerCase()}">${item.status}</span>
         </div>
         <div class="item-card-details">
            <h4>${item.name}</h4>
            <div class="item-card-meta">
               <span><i class="fa-solid fa-location-dot"></i> ${item.location}</span>
               <span><i class="fa-solid fa-calendar"></i> ${item.date}</span>
            </div>
         </div>
         <div class="item-card-footer">
            <span class="item-category-tag">${item.category}</span>
            <a href="/login.html" style="font-size: 0.85rem; font-weight: 700; color: var(--primary); text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
               Details <i class="fa-solid fa-arrow-right-long"></i>
            </a>
         </div>
      </div>
    `).join('');
  } catch (err) {
    console.error("Error loading items:", err);
  }
}

// Inline styles for dynamic item components
const style = document.createElement('style');
style.textContent = `
  .item-card { overflow: hidden; }
  .item-visual { height: 180px; display: flex; align-items: center; justify-content: center; font-size: 4rem; border-bottom: 1px solid var(--border); }
  .status-tag { display: inline-block; padding: 0.25rem 0.75rem; border-radius: 4px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; margin-bottom: 1rem; }
  .status-tag.lost { background: #fee2e2; color: #dc2626; }
  .status-tag.found { background: #d1fae5; color: #059669; }
  .card-actions-wrapper button i { pointer-events: none; }
`;
document.head.appendChild(style);

// State (Global for optimistic updates)
const CACHE_KEY = 'foundex_reports_cache';
let CACHED_REPORTS = JSON.parse(sessionStorage.getItem(CACHE_KEY) || '[]');
let isReportsLoaded = CACHED_REPORTS.length > 0;
let lastFetchError = null;
let sessionFetched = false; // Ensures we fetch fresh data at least once per tab/session

const persistReports = (reports) => {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(reports));
  } catch (e) {
    if (e.name === 'QuotaExceededError' || e.message.includes('quota')) {
      console.warn("Storage quota exceeded, optimizing cache...");
      try {
        // Optimization: Only strip actual image data (base64), keep Supabase URLs
        const optimizedReports = reports.map(r => {
          const isBase64 = r.photo && r.photo.startsWith('data:');
          return isBase64 ? { ...r, photo: null } : r;
        });
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(optimizedReports));
      } catch (innerE) {
        // Fallback: Strip all photos if even URLs are too much (unlikely)
        const minimal = reports.map(r => ({ ...r, photo: null }));
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(minimal));
      }
    }
  }
};

// Fetch Logic
let fetchPromise = null; // Mutex to prevent concurrent database tags
const fetchReports = async (force = false) => {
  // 1. Return cached if we already have a success this session and no force refresh
  if (!force && sessionFetched && !lastFetchError && CACHED_REPORTS.length > 0) return CACHED_REPORTS;

  if (fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    try {
      lastFetchError = null;

      // Add timeout safety
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Database connection timeout")), 25000)
      );

      const freshReports = await Promise.race([
        auth.getAllReports(),
        timeoutPromise
      ]);

      CACHED_REPORTS = freshReports || [];
      persistReports(CACHED_REPORTS);
      isReportsLoaded = true;
      sessionFetched = true;
      lastFetchError = null; // Clear any previous error on success
      return CACHED_REPORTS;
    } catch (e) {
      console.error("Fetch error:", e);
      lastFetchError = e;
      // If we have sessionStorage data, keep it and don't clear it
      if (CACHED_REPORTS.length === 0) {
        CACHED_REPORTS = JSON.parse(sessionStorage.getItem(CACHE_KEY) || '[]');
      }
      isReportsLoaded = true; // Stop the loader even on error
      return CACHED_REPORTS;
    }
  })();

  try {
    const result = await fetchPromise;
    return result;
  } finally {
    fetchPromise = null;
  }
};

// Expose to window for manual retry button
window.manualRetryFetch = () => {
  isReportsLoaded = false;
  lastFetchError = null;
  const activeBtn = document.querySelector('.filter-actions .btn.active');
  const filterType = activeBtn ? activeBtn.innerText : 'Summary';
  renderGrid('All', filterType);
};

const updateMetrics = (allReports) => {
  const totalReports = allReports.length;
  const foundReports = allReports.filter(r => r.status === 'Found').length;
  const trustValue = totalReports > 0 ? Math.min(95 + (foundReports / totalReports) * 5, 99.9).toFixed(1) : "98.5";

  // Calculate Average Recovery Time
  const resolvedItems = allReports.filter(r => r.status === 'Found' && r.created_at && r.updated_at);
  let avgRecoveryTime = "N/A";

  if (resolvedItems.length > 0) {
    const totalDays = resolvedItems.reduce((sum, item) => {
      const reportedDate = new Date(item.created_at);
      const resolvedDate = new Date(item.updated_at);
      const diffTime = Math.abs(resolvedDate - reportedDate);
      const diffDays = diffTime / (1000 * 60 * 60 * 24);
      return sum + diffDays;
    }, 0);

    const avgDays = (totalDays / resolvedItems.length).toFixed(1);
    avgRecoveryTime = `${avgDays} ${avgDays === '1.0' ? 'Day' : 'Days'}`;
  }

  const totalEl = document.getElementById('stat-total-reports');
  const matchesEl = document.getElementById('stat-matches-found');
  const trustEl = document.getElementById('stat-trust');
  const recoveryEl = document.getElementById('stat-recovery-time');

  if (totalEl) totalEl.innerText = totalReports;
  if (matchesEl) matchesEl.innerText = foundReports.toString().padStart(2, '0');
  if (trustEl) trustEl.innerText = `${trustValue}%`;
  if (recoveryEl) recoveryEl.innerText = avgRecoveryTime;
};

// Render Function
const renderGrid = async (filter = 'All', viewType = 'Summary', user = undefined) => {
  const gridContainer = document.getElementById('items-grid');
  const noItemsMsg = document.getElementById('no-items');
  if (!gridContainer) return;

  const currentUser = (user !== undefined) ? user : await auth.getCurrentUser();

  try {
    // 1. Unified Render Function for Cards
    const renderItems = (items) => {
      let displayList = [...items];
      const view = viewType.trim();
      const filterVal = filter.trim();

      if (view === 'Summary') {
        // No extra filter
      } else if (view === 'MyItems') {
        displayList = currentUser ? displayList.filter(i => i.user_id === currentUser.id) : [];
      } else if (view === 'Lost') {
        displayList = displayList.filter(i => i.status.toLowerCase() === 'lost');
      } else if (view === 'Found') {
        displayList = displayList.filter(i => i.status.toLowerCase() === 'found');
      } else if (view === 'Messages' || view === 'Profile') {
        return false;
      }

      if (filterVal !== 'All') {
        displayList = displayList.filter(i => i.status.toLowerCase() === filterVal.toLowerCase());
      }

      if (displayList.length === 0) {
        if (noItemsMsg) {
          // Only show the scary "Connection Disturbance" if we have ABSOLUTELY no history
          // If we have history (even an empty array []), show the normal empty state with a subtle warning.
          const hasHistory = sessionStorage.getItem(CACHE_KEY) !== null;

          if (lastFetchError && !hasHistory) {
            noItemsMsg.innerHTML = `
              <div style="text-align: center; padding: 2rem; color: #ef4444;">
                <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 1rem;"></i>
                <p><strong>Connection Disturbance</strong></p>
                <p style="font-size: 0.85rem; opacity: 0.8;">The database is taking too long to respond. We've shown your last cached data, but fresh updates might be delayed.</p>
                <button onclick="manualRetryFetch()" class="btn btn-outline" style="margin-top: 1.5rem; font-size: 0.85rem; padding: 0.6rem 1.2rem; border-radius: 12px; font-weight: 700;">
                   <i class="fa-solid fa-arrows-rotate"></i> Retry Connection
                </button>
              </div>
            `;
          } else {
            // Normal empty state
            noItemsMsg.innerHTML = `
              <div style="text-align: center; padding: 3rem 1rem; color: var(--text-dim);">
                <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; margin-bottom: 1rem; opacity: 0.3;"></i>
                <p style="font-weight: 600; font-size: 1.1rem; color: var(--text-main);">No reports found</p>
                <p style="font-size: 0.9rem;">${filterVal !== 'All' ? `You don't have any items marked as ${filterVal}.` : 'Start reporting lost or found items to see them here.'}</p>
                ${lastFetchError ? '<p style="font-size: 0.8rem; color: #ef4444; margin-top: 1rem;"><i class="fa-solid fa-circle-exclamation"></i> (Sync currently unavailable - showing offline data)</p>' : ''}
              </div>
            `;
          }
          noItemsMsg.style.display = 'block';
        }
        gridContainer.innerHTML = '';
      } else {
        if (noItemsMsg) noItemsMsg.style.display = 'none';
        gridContainer.innerHTML = displayList.map(item => `
          <div class="item-report-card animate">
             <div class="item-card-image">
                ${item.photo ?
            `<img src="${item.photo}" alt="${item.name}" loading="lazy">` :
            `<div class="placeholder-visual"><i class="fa-solid fa-image"></i></div>`
          }
                <span class="item-card-status ${item.status.toLowerCase()}">${item.status}</span>
             </div>
             <div class="item-card-details">
                <h4>${item.name}</h4>
                <div class="item-card-meta">
                   <span><i class="fa-solid fa-location-dot"></i> ${item.location}</span>
                   <span><i class="fa-solid fa-calendar"></i> ${item.date}</span>
                </div>
             </div>
             <div class="item-card-footer">
                <span class="item-category-tag">${item.category}</span>
                <div class="card-actions-wrapper">
                   ${currentUser && item.user_id === currentUser.id ?
            `
                     ${item.status === 'Lost' ?
              `<button data-action="resolve" data-id="${item.id}" class="btn-resolve" title="Mark as Found">
                         <i class="fa-solid fa-circle-check"></i>
                       </button>` : ''
            }
                     <button data-action="delete" data-id="${item.id}" class="btn-delete" title="Delete Report">
                       <i class="fa-solid fa-trash-can"></i>
                     </button>` :
            `
                     <button data-action="chat" data-receiver="${item.user_id}" data-id="${item.id}" data-name="${item.name}" class="btn-contact" title="Chat with Reporter">
                       <i class="fa-solid fa-comment"></i> Chat
                     </button>
                    `
          }
                </div>
             </div>
          </div>
        `).join('');
      }
      updateMetrics(items);
      return true;
    };

    // 2. Show Skeletons ONLY if we have absolutely no cache and no data
    if (CACHED_REPORTS.length === 0 && !isReportsLoaded && viewType === 'Summary') {
      gridContainer.innerHTML = Array(6).fill(0).map(() => `
        <div class="skeleton-card">
          <div class="skeleton skeleton-image"></div>
          <div class="skeleton skeleton-title"></div>
          <div class="skeleton skeleton-text"></div>
          <div class="skeleton skeleton-text short"></div>
        </div>
      `).join('');
      if (noItemsMsg) noItemsMsg.style.display = 'none';
    }

    // 3. Instant Cache Rendering (Crucial for page navigation speed)
    if (CACHED_REPORTS.length > 0 && viewType !== 'Messages' && viewType !== 'Profile') {
      renderItems(CACHED_REPORTS);
    }

    // 4. Background Sync (Network Request) - Fire and forget for standard views
    // Only fetch if visible to avoid throttling errors in background tabs
    if (document.visibilityState === 'visible') {
      if (viewType === 'Summary' || viewType === 'MyItems' || viewType === 'Lost' || viewType === 'Found') {
        fetchReports().then(() => {
          // Re-render if we are still on the same view after sync completes
          if (viewType === 'Summary' || viewType === 'MyItems' || viewType === 'Lost' || viewType === 'Found') {
            renderItems(CACHED_REPORTS);
          }
        });
      } else {
        await fetchReports();
      }
    } else {
      console.log("Tab backgrounded, skipping network sync until visibility change.");
    }

    // 5. Special View Logic
    if (viewType === 'Messages') {
      const messages = await auth.getMessages();
      if (messages.length === 0) {
        gridContainer.innerHTML = '';
        if (noItemsMsg) {
          noItemsMsg.innerHTML = '<p>No messages yet.</p>';
          noItemsMsg.style.display = 'block';
        }
        return;
      }
      if (noItemsMsg) noItemsMsg.style.display = 'none';
      gridContainer.innerHTML = messages.map(msg => `
        <div class="card message-card" style="padding: 1.5rem; border-left: 4px solid var(--primary); margin-bottom: 1rem;">
          <strong>From: ${msg.sender_name || 'User'}</strong>
          <p>${msg.content}</p>
          <small>${new Date(msg.created_at).toLocaleString()}</small>
        </div>
      `).join('');
    } else if (viewType === 'Profile') {
      if (!currentUser) return;
      gridContainer.innerHTML = `
        <div class="card" style="grid-column: 1 / -1; padding: 2rem; text-align: center;">
          <h2>${currentUser.fullname}</h2>
          <p>${currentUser.email}</p>
        </div>
      `;
    } else {
      // Final re-render with fresh data from network
      renderItems(CACHED_REPORTS);
    }

  } catch (err) {
    console.error("Render error:", err);
    if (gridContainer && CACHED_REPORTS.length === 0) {
      gridContainer.innerHTML = '<p style="text-align:center;">Network error. Please refresh.</p>';
    }
  }
};

/**
 * Dashboard Setup - One-time listener initialization
 */
let dashboardInitialized = false;
function initDashboard() {
  if (dashboardInitialized || !window.location.pathname.includes('dashboard.html')) return;

  // Search logic
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', debounce((e) => {
      const activeBtn = document.querySelector('.filter-actions .btn.active');
      const view = document.querySelector('.sidebar-nav .nav-item.active')?.dataset.view || 'Summary';
      renderGrid(e.target.value || 'All', view);
    }, 300));
  }

  // Filter button logic
  const filterBtns = document.querySelectorAll('.filter-actions .btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filterType = btn.innerText;
      const searchVal = document.getElementById('search-input')?.value || 'All';
      renderGrid(searchVal, filterType);
    });
  });

  // Sidebar View Switching
  const navItems = document.querySelectorAll('.sidebar-nav .nav-item');
  const gridTitle = document.getElementById('grid-title');

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      const view = item.dataset.view;
      if (!view || item.getAttribute('href') !== '#') return;
      e.preventDefault();
      navItems.forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      if (gridTitle) gridTitle.innerText = item.querySelector('span').innerText;
      const searchVal = document.getElementById('search-input')?.value || 'All';
      const filterType = document.querySelector('.filter-actions .btn.active')?.innerText || 'Summary';
      renderGrid(searchVal, view);
      if (window.innerWidth <= 1024) toggleSidebar(false);
    });
  });

  // Sidebar Toggle Logic
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const toggleBtn = document.getElementById('sidebar-toggle');
  const closeBtn = document.getElementById('sidebar-close');

  const toggleSidebar = (show) => {
    sidebar?.classList.toggle('open', show);
    overlay?.classList.toggle('active', show);
    document.body.style.overflow = show ? 'hidden' : '';
  };

  toggleBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    toggleSidebar(true);
  });

  closeBtn?.addEventListener('click', () => toggleSidebar(false));
  overlay?.addEventListener('click', () => toggleSidebar(false));
  document.getElementById('logout-btn-sidebar')?.addEventListener('click', () => auth.logout());

  // Unified Event Delegation for Dashboard Action Buttons
  // This replaces inline onclick handlers (blocked by Extension CSP)
  const grid = document.getElementById('items-grid');
  if (grid && !grid.dataset.listenerAttached) {
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.id) return;

      const id = btn.dataset.id;
      const action = btn.dataset.action;

      if (action === 'resolve') {
        window.markItemAsFound(id);
      } else if (action === 'delete') {
        window.deleteItemReport(id);
      } else if (action === 'chat') {
        window.openChat(btn.dataset.receiver, id, btn.dataset.name);
      }
    });
    grid.dataset.listenerAttached = "true";
  }

  dashboardInitialized = true;
}

/**
 * Dashboard Sync - Reactive state hydration
 */
// State Management for Deduplication
let LAST_SYNCED_USER_ID = null;

async function syncDashboardState(sessionUser = null) {
  if (!window.location.pathname.includes('dashboard.html')) return;

  // 1. Identify User (Try local cache first for zero-latency)
  let user = sessionUser || auth.getCurrentUser();

  // 2. Immediate UI Feedback (Non-blocking)
  const welcomeMsg = document.getElementById('welcome-msg');
  if (user && welcomeMsg) {
    welcomeMsg.innerText = `Welcome, ${user.fullname}`;
  }

  // 3. Fallback to Full Sync if no user or to refresh metadata
  if (!user) {
    user = await auth.getFullUser();
  }

  if (!user) {
    console.log("No session detected, redirecting...");
    window.location.href = '/login.html';
    return;
  }

  // Double check welcome msg if it was updated from full sync
  if (welcomeMsg) welcomeMsg.innerText = `Welcome, ${user.fullname}`;

  // 3. Reset Internal State ONLY if user changed
  if (LAST_SYNCED_USER_ID !== null && LAST_SYNCED_USER_ID !== user.id) {
    isReportsLoaded = false;
    CACHED_REPORTS = [];
    sessionStorage.removeItem(CACHE_KEY);
    lastFetchError = null;
  }

  LAST_SYNCED_USER_ID = user.id;

  // 4. Trigger Grid Hydration (This now handles its own background fetch)
  renderGrid('All', 'Summary', user);
}

// Reactive Auth Pulse
supabase.auth.onAuthStateChange(async (event, session) => {
  try {
    console.log("⚡ Auth Event:", event);

    // Update Navbar silently in background
    updateNavbar();

    if (["SIGNED_IN", "INITIAL_SESSION", "USER_UPDATED", "TOKEN_REFRESHED"].includes(event)) {
      const user = session ? {
        id: session.user.id,
        fullname: session.user.user_metadata?.fullname || session.user.user_metadata?.full_name || session.user.email.split('@')[0],
        email: session.user.email
      } : await auth.getFullUser();

      if (user) {
        initDashboard();
        syncDashboardState(user);
      }
    } else if (event === "SIGNED_OUT") {
      if (window.location.pathname.includes('dashboard.html')) {
        window.location.href = '/login.html';
      }
    }
  } catch (err) {
    console.error("Auth listener error:", err);
  }
});

// Re-sync when tab becomes visible again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && window.location.pathname.includes('dashboard.html')) {
    console.log("Tab focused, checking for fresh data...");
    // Only force if we have a previous error or no fresh data this session
    const shouldForce = lastFetchError !== null || !sessionFetched;
    syncDashboardState();
  }
});

async function initDashboardSync() {
  // Logic now handled by onAuthStateChange for better reactivity
  initDashboard();
}

// Global initialization for generic modals
const modal = document.getElementById('report-modal');
const openModalBtn = document.getElementById('btn-new-report-sidebar');
const closeModalBtn = document.getElementById('close-modal');
const cancelModalBtn = document.getElementById('cancel-report');
const reportForm = document.getElementById('report-form');
const toggleModal = () => { modal?.classList.toggle('active'); };

openModalBtn?.addEventListener('click', (e) => { e.preventDefault(); toggleModal(); });
closeModalBtn?.addEventListener('click', toggleModal);
cancelModalBtn?.addEventListener('click', toggleModal);

reportForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(reportForm);
  const photoFile = formData.get('photo');

  const compressImage = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 600;
          let width = img.width;
          let height = img.height;

          if (width > MAX_WIDTH) {
            height = height * (MAX_WIDTH / width);
            width = MAX_WIDTH;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.5));
        };
      };
    });
  };

  let photoData = null;
  if (photoFile && photoFile.size > 0) {
    if (photoFile.size > 5 * 1024 * 1024) {
      showToast("File is too large. Please upload an image smaller than 5MB.", 'error');
      return;
    }
    photoData = await compressImage(photoFile);
  }

  const submitBtn = reportForm.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn.innerText;
  submitBtn.innerText = 'Submitting...';
  submitBtn.disabled = true;

  try {
    const finalPhoto = photoData ? await StorageService.upload(photoData) : null;
    const itemData = {
      name: formData.get('name'),
      category: formData.get('category'),
      status: formData.get('status'),
      location: formData.get('location'),
      description: formData.get('description'),
      photo: finalPhoto
    };

    const newItem = await auth.createReport(itemData);
    CACHED_REPORTS.unshift(newItem);

    showToast('Report submitted successfully! You can now find it in your dashboard.', 'success', 0);

    // Force a fresh fetch to ensure all items (including the new one) have images
    const activeNavItem = document.querySelector('.nav-item.active');
    if (activeNavItem && activeNavItem.dataset.view !== 'Summary') {
      activeNavItem.click();
    } else {
      renderGrid('All', 'Summary', await auth.getCurrentUser());
    }

    fetchReports(true); // Background force-update
    toggleModal();
    reportForm.reset();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    submitBtn.innerText = originalBtnText;
    submitBtn.disabled = false;
  }
});

// Handle auto-opening modal from homepage
if (window.location.hash === '#report-lost' || window.location.hash === '#report-found') {
  toggleModal();
  const statusSelect = document.getElementById('status');
  if (statusSelect) {
    statusSelect.value = window.location.hash === '#report-lost' ? 'Lost' : 'Found';
  }
  history.replaceState(null, null, ' ');
}

// --- Chat Logic ---
const chatModal = document.getElementById('chat-modal');
const chatForm = document.getElementById('chat-form');
const chatHistory = document.getElementById('chat-history');
const chatTitle = document.getElementById('chat-title');
const closeChatBtn = document.getElementById('close-chat-modal');

const toggleChatModal = () => chatModal?.classList.toggle('active');
closeChatBtn?.addEventListener('click', toggleChatModal);

const renderChatHistory = async (itemId) => {
  if (!chatHistory) return;
  const user = await auth.getCurrentUser();
  const allMessages = await auth.getMessages();
  const filteredMessages = allMessages.filter(m => m.item_id === itemId);

  if (filteredMessages.length === 0) {
    chatHistory.innerHTML = '<p style="text-align: center; color: var(--text-dim);">Start your conversation...</p>';
    return;
  }

  chatHistory.innerHTML = filteredMessages.map(msg => `
    <div class="message-bubble ${msg.sender_id === user.id ? 'message-sent' : 'message-received'} animate">
      ${msg.content}
    </div>
  `).join('');
  chatHistory.scrollTop = chatHistory.scrollHeight;
};

window.openChat = async (receiverId, itemId, itemName) => {
  document.getElementById('chat-receiver-id').value = receiverId;
  document.getElementById('chat-item-id').value = itemId;
  if (chatTitle) chatTitle.innerText = `Chat about ${itemName}`;
  toggleChatModal();
  await renderChatHistory(itemId);
};

chatForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const content = input.value;
  const receiver_id = document.getElementById('chat-receiver-id').value;
  const item_id = document.getElementById('chat-item-id').value;

  try {
    await auth.sendMessage({ receiver_id, item_id, content });
    input.value = '';
    await renderChatHistory(item_id);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Custom Confirmation Helper (Reliable for Extensions)
const showConfirm = ({ title, message, color = "#ef4444", icon = "fa-triangle-exclamation" }) => {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-message');
    const iconContainer = document.getElementById('confirm-icon');
    const proceedBtn = document.getElementById('confirm-proceed');
    const cancelBtn = document.getElementById('confirm-cancel');

    if (!modal) return resolve(false);

    titleEl.innerText = title;
    msgEl.innerText = message;
    iconContainer.innerHTML = `<i class="fa-solid ${icon}"></i>`;
    iconContainer.style.color = color;
    proceedBtn.style.background = color;
    proceedBtn.style.borderColor = color;

    const cleanup = (result) => {
      modal.classList.remove('active');
      proceedBtn.removeEventListener('click', onProceed);
      cancelBtn.removeEventListener('click', onCancel);
      resolve(result);
    };

    const onProceed = () => cleanup(true);
    const onCancel = () => cleanup(false);

    proceedBtn.addEventListener('click', onProceed);
    cancelBtn.addEventListener('click', onCancel);
    modal.classList.add('active');
  });
};

// Global Handlers
window.markItemAsFound = async (reportId) => {
  console.log("Action: markItemAsFound", reportId);
  const confirmation = await showConfirm({
    title: "Mark as Found?",
    message: "This will move the item to the 'Found' list and notify stakeholders.",
    color: "var(--primary)",
    icon: "fa-circle-check"
  });

  if (!confirmation) return;

  try {
    const item = CACHED_REPORTS.find(i => i.id === reportId);
    if (item) item.status = 'Found';

    // Optimistic UI update
    const activeNavItem = document.querySelector('.nav-item.active');
    if (activeNavItem) {
      activeNavItem.click();
    } else {
      renderGrid();
    }

    await auth.markAsFound(reportId);
  } catch (err) {
    console.error("Mark found error:", err);
    showToast("Could not update status: " + err.message, 'error');
  }
};

window.deleteItemReport = async (reportId) => {
  console.log("Action: deleteItemReport", reportId);
  const confirmation = await showConfirm({
    title: "Delete Report?",
    message: "This action is permanent and cannot be undone.",
    color: "#ef4444",
    icon: "fa-trash-can"
  });

  if (!confirmation) return;

  const previousReports = [...CACHED_REPORTS];
  const activeNavItem = document.querySelector('.nav-item.active');

  try {
    // 1. Optimistic UI update
    CACHED_REPORTS = CACHED_REPORTS.filter(i => i.id !== reportId);
    if (activeNavItem) {
      activeNavItem.click();
    } else {
      renderGrid();
    }

    // 2. Network call
    await auth.deleteReport(reportId);
  } catch (err) {
    console.error("Delete error:", err);
    CACHED_REPORTS = previousReports;
    if (activeNavItem) {
      activeNavItem.click();
    } else {
      renderGrid();
    }
    showToast(`Deletion Failed: ${err.message || 'The server could not process the request.'}`, 'error');
  }
};

const updateCopyrightYear = () => {
  const yearEl = document.querySelector('.footer-bottom p');
  if (yearEl) {
    const currentYear = new Date().getFullYear();
    yearEl.innerHTML = `&copy; ${currentYear} FoundeX Campus Service. Made with &hearts; for MAJU Students.`;
  }
};

const initBackToTop = () => {
  const btn = document.createElement('button');
  btn.id = 'back-to-top';
  btn.innerHTML = '<i class="fa-solid fa-arrow-up"></i>';
  btn.className = 'btn-back-to-top';
  document.body.appendChild(btn);

  window.addEventListener('scroll', () => {
    if (window.scrollY > 500) {
      btn.classList.add('visible');
    } else {
      btn.classList.remove('visible');
    }
  });

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
};

document.addEventListener('DOMContentLoaded', () => {
  // 1. Mandatory UI setup (Static)
  updateCopyrightYear();
  initBackToTop();

  // 2. Attach Interactive Handlers IMMEDIATELY (Non-blocking)
  // This ensures buttons work even if data is still fetching.
  handleSignup();
  handleLogin();
  handleContactForm();
  initDashboard(); // Setup dashboard listeners

  // 3. Background Hydration (Async)
  // We fire these but don't 'await' them here so they don't block the handlers above.
  renderRecentItems();
  updateNavbar();
});
