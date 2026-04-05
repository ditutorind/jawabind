// settings.js - Configuration Management for JawabInd

const Settings = {
  KEYS: {
    GROQ_API: 'jawabind_groq_key',
    GEMINI_API: 'jawabind_gemini_key',
    HF_TOKEN: 'jawabind_hf_token',
    DEFAULT_MODEL: 'jawabind_default_model',
    AUTO_FALLBACK: 'jawabind_auto_fallback',
    HF_MODEL: 'jawabind_hf_model'
  },

  DEFAULTS: {
    DEFAULT_MODEL: 'gemini-2.5-flash',
    AUTO_FALLBACK: true,
    HF_MODEL: 'stabilityai/stable-diffusion-2-1'
  },

  // Get value from localStorage
  get(key) {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (e) {
      console.error('Error getting setting:', e);
      return null;
    }
  },

  // Set value to localStorage
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('Error saving setting:', e);
      showToast('❌ Gagal simpan settings!');
      return false;
    }
  },

  // Get API keys
  getGroqKey() { return this.get(this.KEYS.GROQ_API); },
  getGeminiKey() { return this.get(this.KEYS.GEMINI_API); },
  getHFToken() { return this.get(this.KEYS.HF_TOKEN); },

  // Get preferences
  getDefaultModel() { 
    return this.get(this.KEYS.DEFAULT_MODEL) || this.DEFAULTS.DEFAULT_MODEL; 
  },
  
  getAutoFallback() { 
    return this.get(this.KEYS.AUTO_FALLBACK) ?? this.DEFAULTS.AUTO_FALLBACK; 
  },
  
  getHFModel() { 
    return this.get(this.KEYS.HF_MODEL) || this.DEFAULTS.HF_MODEL; 
  },

  // Save all settings from form
  saveFromForm() {
    const groqKey = document.getElementById('groqApiKey')?.value.trim();
    const geminiKey = document.getElementById('geminiApiKey')?.value.trim();
    const hfToken = document.getElementById('hfToken')?.value.trim();
    const defaultModel = document.getElementById('defaultModel')?.value;
    const autoFallback = document.getElementById('autoFallback')?.checked;
    const hfModel = document.getElementById('hfModel')?.value;

    if (groqKey) this.set(this.KEYS.GROQ_API, groqKey);
    if (geminiKey) this.set(this.KEYS.GEMINI_API, geminiKey);
    if (hfToken) this.set(this.KEYS.HF_TOKEN, hfToken);
    if (defaultModel) this.set(this.KEYS.DEFAULT_MODEL, defaultModel);
    this.set(this.KEYS.AUTO_FALLBACK, autoFallback);
    if (hfModel) this.set(this.KEYS.HF_MODEL, hfModel);

    showToast('✅ Settings berhasil disimpan! 🎉');
    return true;
  },

  // Load settings into form
  loadToForm() {
    const groqInput = document.getElementById('groqApiKey');
    const geminiInput = document.getElementById('geminiApiKey');
    const hfInput = document.getElementById('hfToken');
    const modelSelect = document.getElementById('defaultModel');
    const fallbackCheck = document.getElementById('autoFallback');
    const hfModelSelect = document.getElementById('hfModel');

    if (groqInput) groqInput.value = this.getGroqKey() || '';
    if (geminiInput) geminiInput.value = this.getGeminiKey() || '';
    if (hfInput) hfInput.value = this.getHFToken() || '';
    if (modelSelect) modelSelect.value = this.getDefaultModel();
    if (fallbackCheck) fallbackCheck.checked = this.getAutoFallback();
    if (hfModelSelect) hfModelSelect.value = this.getHFModel();
  },

  // Clear all data
  clearAllData() {
    if (confirm('⚠️ Yakin mau hapus SEMUA data lokal? Ini gak bisa dibalik!')) {
      Object.values(this.KEYS).forEach(key => localStorage.removeItem(key));
      localStorage.removeItem('jawabind_history');
      localStorage.removeItem('jawabind_current_chat');
      showToast('🗑️ Semua data lokal sudah dihapus!');
      return true;
    }
    return false;
  },

  // Check if API is configured
  isConfigured() {
    return !!(this.getGeminiKey() || this.getGroqKey());
  }
};

// Toast notification helper
function showToast(message, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  
  toast.textContent = message;
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

// Initialize settings on load
document.addEventListener('DOMContentLoaded', () => {
  Settings.loadToForm();
});