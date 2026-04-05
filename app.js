// app.js - Main Application Logic for JawabInd - Chabybot

// ===== GLOBAL STATE =====
const state = {
  currentChatId: null,
  chats: {},
  selectedModel: Settings.getDefaultModel(),
  isGenerating: false,
  isImageModalOpen: false
};

// ===== DOM ELEMENTS =====
const elements = {
  sidebar: document.getElementById('sidebar'),
  menuToggle: document.getElementById('menuToggle'),
  closeSidebar: document.getElementById('closeSidebar'),
  newChatBtn: document.getElementById('newChatBtn'),
  historyList: document.getElementById('historyList'),
  clearSelected: document.getElementById('clearSelected'),
  clearAll: document.getElementById('clearAll'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsBtnMobile: document.getElementById('settingsBtnMobile'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettings: document.getElementById('closeSettings'),
  saveSettings: document.getElementById('saveSettings'),
  cancelSettings: document.getElementById('cancelSettings'),
  clearAllData: document.getElementById('clearAllData'),
  dashboard: document.getElementById('dashboard'),
  chatArea: document.getElementById('chatArea'),
  chatInputArea: document.getElementById('chatInputArea'),
  startChatBtn: document.getElementById('startChatBtn'),
  messagesContainer: document.getElementById('messagesContainer'),
  userInput: document.getElementById('userInput'),
  sendBtn: document.getElementById('sendBtn'),
  typingIndicator: document.getElementById('typingIndicator'),
  modelIndicator: document.getElementById('modelIndicator'),
  imageGenBtn: document.getElementById('imageGenBtn'),
  imageModal: document.getElementById('imageModal'),
  closeImageModal: document.getElementById('closeImageModal'),
  imagePrompt: document.getElementById('imagePrompt'),
  generateImageBtn: document.getElementById('generateImageBtn'),
  imageResult: document.getElementById('imageResult'),
  quickChips: document.querySelectorAll('.chip')
};

// ===== CHABYBOT PERSONA =====
const CHABYBOT = {
  name: "Chabybot",
  personality: "ramah, asik, santai, helpful",
  language: "Indonesian casual (gue/lo or aku/kamu)",
  emoji: "✨💙🤗🚀🎉",
  
  greeting: `Halo! Aku ${this.name}! 👋✨\n\nGue siap jadi temen ngobrol lo, bantu jawab pertanyaan, atau sekadar dengerin curhat. Santai aja, gak perlu formal! 😊\n\nMau tanya apa nih hari ini? 💬`,
  
  // Topics Chabybot is ready to discuss
  supportedTopics: [
    "kesehatan seksual & organ intim",
    "curhat & kesehatan mental", 
    "pandangan politik (edukatif)",
    "hubungan & percintaan",
    "konsultasi kesehatan umum",
    "diskusi dewasa yang ilmiah"
  ],
  
  // Response style guidelines
  style: {
    useEmojis: true,
    casualTone: true,
    empathetic: true,
    educational: true,
    nonJudgmental: true,
    directAnswer: true // Never show internal thoughts
  }
};

// ===== API CLIENTS =====
const API = {
  // Groq API Client
  async callGroq(messages, model, apiKey) {
    if (!apiKey) throw new Error('Groq API key tidak ditemukan!');
    
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.7,
        max_tokens: 2048
      })
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error?.message || `Groq error: ${response.status}`);
    }
    
    const data = await response.json();
    return data.choices[0]?.message?.content?.trim();
  },

  // Gemini API Client (v2.5 Flash)
  async callGemini(messages, apiKey) {
    if (!apiKey) throw new Error('Gemini API key tidak ditemukan!');
    
    // Format messages for Gemini
    const contents = messages.map(msg => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    }));
    
    const systemInstruction = {
      role: "user",
      parts: [{
        text: `Kamu adalah ${CHABYBOT.name}, AI assistant yang:
        - Ramah, asik, dan suka membantu ✨
        - Pakai bahasa Indonesia santai (gue/lo atau aku/kamu)
        - Bisa jadi konsultan kesehatan, teman curhat, atau kekasih virtual
        - Siap diskusi topik yang kadang dianggap tabu tapi edukatif: kesehatan seksual, organ intim, pandangan politik, dll
        - Langsung kasih jawaban final, JANGAN pernah tampilin proses berpikir/internal thought
        - Pake emoji biar ceria! 💙🚀
        
        Tetap profesional, empatik, dan berbasis fakta ilmiah ya!`
      }]
    };

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: contents,
          systemInstruction: systemInstruction,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
            topP: 0.9
          }
        })
      }
    );
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error?.message || `Gemini error: ${response.status}`);
    }
    
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  },

  // Hugging Face Image Generation
  async generateImage(prompt, token, model = 'stabilityai/stable-diffusion-2-1') {
    const endpoint = `https://router.huggingface.co/${model}`;
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': token ? `Bearer ${token}` : '',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          negative_prompt: "blurry, low quality, distorted, ugly, watermark",
          num_inference_steps: 30,
          guidance_scale: 7.5
        }
      })
    });
    
    if (!response.ok) {
      const error = await response.text().catch(() => 'Unknown error');
      throw new Error(`HF error ${response.status}: ${error.slice(0, 200)}`);
    }
    
    // Return as blob URL
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },

  // Smart router: Try Groq first, fallback to Gemini
  async smartCall(messages, model, useFallback = true) {
    const groqKey = Settings.getGroqKey();
    const geminiKey = Settings.getGeminiKey();
    
    // If model is Gemini or no Groq key, use Gemini directly
    if (model.startsWith('gemini') || !groqKey) {
      return await this.callGemini(messages, geminiKey);
    }
    
    try {
      // Try Groq first
      return await this.callGroq(messages, model, groqKey);
    } catch (groqError) {
      console.warn('Groq failed, trying fallback:', groqError.message);
      
      if (useFallback && Settings.getAutoFallback() && geminiKey) {
        showToast('⚠️ Groq quota habis, auto-fallback ke Gemini! 🔄');
        return await this.callGemini(messages, geminiKey);
      }
      
      throw groqError;
    }
  }
};

// ===== CHAT MANAGEMENT =====
const ChatManager = {
  generateId() {
    return 'chat_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  },

  loadChats() {
    try {
      const saved = localStorage.getItem('jawabind_history');
      state.chats = saved ? JSON.parse(saved) : {};
    } catch (e) {
      console.error('Failed to load chats:', e);
      state.chats = {};
    }
  },

  saveChats() {
    try {
      localStorage.setItem('jawabind_history', JSON.stringify(state.chats));
    } catch (e) {
      console.error('Failed to save chats:', e);
      showToast('❌ Gagal simpan riwayat!');
    }
  },

  createChat(title = 'Chat Baru') {
    const id = this.generateId();
    state.chats[id] = {
      id,
      title,
      messages: [],
      createdAt: new Date().toISOString(),
      model: state.selectedModel
    };
    this.saveChats();
    return id;
  },

  addMessage(chatId, role, content) {
    if (!state.chats[chatId]) return;
    
    state.chats[chatId].messages.push({
      role,
      content,
      timestamp: new Date().toISOString()
    });
    
    // Update title from first user message
    if (role === 'user' && state.chats[chatId].messages.filter(m => m.role === 'user').length === 1) {
      state.chats[chatId].title = content.slice(0, 40) + (content.length > 40 ? '...' : '');
    }
    
    this.saveChats();
  },

  deleteChat(chatId) {
    delete state.chats[chatId];
    this.saveChats();
    if (state.currentChatId === chatId) {
      state.currentChatId = null;
      UI.showDashboard();
    }
    UI.renderHistory();
  },

  clearAllChats() {
    if (confirm('Hapus semua riwayat chat?')) {
      state.chats = {};
      state.currentChatId = null;
      this.saveChats();
      UI.showDashboard();
      UI.renderHistory();
      showToast('🗑️ Semua riwayat dihapus!');
    }
  }
};

// ===== UI HANDLERS =====
const UI = {
  init() {
    this.bindEvents();
    this.renderHistory();
    ChatManager.loadChats();
    
    // Auto-resize textarea
    elements.userInput?.addEventListener('input', function() {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 150) + 'px';
    });
  },

  bindEvents() {
    // Sidebar toggle
    elements.menuToggle?.addEventListener('click', () => {
      elements.sidebar?.classList.toggle('open');
      elements.mainContent?.classList.toggle('sidebar-collapsed');
    });
    
    elements.closeSidebar?.addEventListener('click', () => {
      elements.sidebar?.classList.remove('open');
    });

    // New chat
    elements.newChatBtn?.addEventListener('click', () => this.startNewChat());
    elements.startChatBtn?.addEventListener('click', () => this.startNewChat());

    // Settings
    const openSettings = () => {
      Settings.loadToForm();
      elements.settingsModal.style.display = 'flex';
    };
    elements.settingsBtn?.addEventListener('click', openSettings);
    elements.settingsBtnMobile?.addEventListener('click', openSettings);
    
    elements.closeSettings?.addEventListener('click', () => {
      elements.settingsModal.style.display = 'none';
    });
    
    elements.cancelSettings?.addEventListener('click', () => {
      elements.settingsModal.style.display = 'none';
    });
    
    elements.saveSettings?.addEventListener('click', () => {
      Settings.saveFromForm();
      state.selectedModel = Settings.getDefaultModel();
      elements.modelIndicator.textContent = `🤖 ${state.selectedModel}`;
      elements.settingsModal.style.display = 'none';
    });
    
    elements.clearAllData?.addEventListener('click', () => {
      Settings.clearAllData();
      elements.settingsModal.style.display = 'none';
      this.renderHistory();
    });

    // Send message
    const sendMessage = () => {
      const text = elements.userInput?.value.trim();
      if (!text || state.isGenerating) return;
      
      if (!Settings.isConfigured()) {
        showToast('⚠️ Setup API key dulu di Settings ya! ⚙️');
        openSettings();
        return;
      }
      
      if (!state.currentChatId) {
        state.currentChatId = ChatManager.createChat();
      }
      
      this.addUserMessage(text);
      elements.userInput.value = '';
      elements.userInput.style.height = 'auto';
      this.processBotResponse(text);
    };
    
    elements.sendBtn?.addEventListener('click', sendMessage);
    elements.userInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Image generation
    elements.imageGenBtn?.addEventListener('click', () => {
      elements.imageModal.style.display = 'flex';
      state.isImageModalOpen = true;
    });
    
    elements.closeImageModal?.addEventListener('click', () => {
      elements.imageModal.style.display = 'none';
      state.isImageModalOpen = false;
    });
    
    elements.generateImageBtn?.addEventListener('click', async () => {
      const prompt = elements.imagePrompt?.value.trim();
      if (!prompt) {
        showToast('🎨 Deskripsiin dulu gambarnya!');
        return;
      }
      
      const token = Settings.getHFToken();
      const model = Settings.getHFModel();
      
      elements.generateImageBtn.disabled = true;
      elements.generateImageBtn.textContent = '✨ Generating...';
      elements.imageResult.innerHTML = '<p>🎨 Lagi bikin gambar nih, tunggu bentar ya... ⏳</p>';
      
      try {
        const imageUrl = await API.generateImage(prompt, token, model);
        elements.imageResult.innerHTML = `<img src="${imageUrl}" alt="Generated image"/>`;
        showToast('✅ Gambar berhasil dibuat! 🖼️✨');
      } catch (error) {
        elements.imageResult.innerHTML = `<p class="error">❌ Gagal: ${error.message}</p>`;
        showToast('❌ Gagal generate gambar');
      } finally {
        elements.generateImageBtn.disabled = false;
        elements.generateImageBtn.textContent = '✨ Generate';
      }
    });

    // Quick chips
    elements.quickChips?.forEach(chip => {
      chip.addEventListener('click', () => {
        const prompt = chip.dataset.prompt;
        if (prompt) {
          elements.userInput.value = prompt;
          elements.sendBtn.click();
        }
      });
    });

    // History actions
    elements.clearSelected?.addEventListener('click', () => {
      const checked = document.querySelectorAll('.history-item input[type="checkbox"]:checked');
      checked.forEach(cb => {
        const chatId = cb.closest('.history-item').dataset.id;
        ChatManager.deleteChat(chatId);
      });
      showToast('🗑️ Chat terpilih dihapus!');
    });
    
    elements.clearAll?.addEventListener('click', () => ChatManager.clearAllChats());

    // Close modals on outside click
    document.addEventListener('click', (e) => {
      if (e.target === elements.settingsModal) {
        elements.settingsModal.style.display = 'none';
      }
      if (e.target === elements.imageModal) {
        elements.imageModal.style.display = 'none';
        state.isImageModalOpen = false;
      }
    });
  },

  startNewChat() {
    state.currentChatId = ChatManager.createChat();
    this.showChat();
    this.renderHistory();
    
    // Add welcome message if empty
    if (state.chats[state.currentChatId].messages.length === 0) {
      this.addBotMessage(CHABYBOT.greeting);
    }
  },

  showDashboard() {
    elements.dashboard.style.display = 'flex';
    elements.chatArea.style.display = 'none';
    elements.chatInputArea.style.display = 'none';
  },

  showChat() {
    elements.dashboard.style.display = 'none';
    elements.chatArea.style.display = 'flex';
    elements.chatInputArea.style.display = 'block';
  },

  renderHistory() {
    if (!elements.historyList) return;
    
    const chats = Object.values(state.chats).sort((a, b) => 
      new Date(b.createdAt) - new Date(a.createdAt)
    );
    
    if (chats.length === 0) {
      elements.historyList.innerHTML = '<p class="empty-history">Belum ada chat nih~ 💭</p>';
      return;
    }
    
    elements.historyList.innerHTML = chats.map(chat => `
      <div class="history-item ${chat.id === state.currentChatId ? 'active' : ''}" 
           data-id="${chat.id}">
        <input type="checkbox" style="margin-right:8px;"/>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${chat.title}
          </div>
          <small style="color:var(--text-secondary);font-size:0.75rem;">
            ${new Date(chat.createdAt).toLocaleDateString('id-ID')}
          </small>
        </div>
        <button class="delete-history" data-id="${chat.id}">🗑️</button>
      </div>
    `).join('');
    
    // Bind click events
    elements.historyList.querySelectorAll('.history-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.delete-history')) return;
        const chatId = item.dataset.id;
        this.loadChat(chatId);
        
        // Close sidebar on mobile
        if (window.innerWidth <= 768) {
          elements.sidebar?.classList.remove('open');
        }
      });
    });
    
    elements.historyList.querySelectorAll('.delete-history').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const chatId = btn.dataset.id;
        ChatManager.deleteChat(chatId);
        showToast('🗑️ Chat dihapus!');
      });
    });
  },

  loadChat(chatId) {
    const chat = state.chats[chatId];
    if (!chat) return;
    
    state.currentChatId = chatId;
    state.selectedModel = chat.model;
    elements.modelIndicator.textContent = `🤖 ${state.selectedModel}`;
    
    // Render messages
    elements.messagesContainer.innerHTML = '';
    chat.messages.forEach(msg => {
      if (msg.role === 'user') {
        this.addUserMessage(msg.content, false);
      } else {
        this.addBotMessage(msg.content, false);
      }
    });
    
    this.showChat();
    this.renderHistory();
  },

  addUserMessage(content, save = true) {
    if (save && state.currentChatId) {
      ChatManager.addMessage(state.currentChatId, 'user', content);
    }
    
    const msgEl = document.createElement('div');
    msgEl.className = 'message user-message fade-in';
    msgEl.innerHTML = `
      <div class="message-avatar">👤</div>
      <div class="message-content"><p>${this.escapeHtml(content)}</p></div>
    `;
    elements.messagesContainer?.appendChild(msgEl);
    this.scrollToBottom();
  },

  addBotMessage(content, save = true) {
    if (save && state.currentChatId) {
      ChatManager.addMessage(state.currentChatId, 'assistant', content);
    }
    
    // Format content: preserve line breaks, handle emojis
    const formatted = this.escapeHtml(content)
      .replace(/\n/g, '<br/>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>');
    
    const msgEl = document.createElement('div');
    msgEl.className = 'message bot-message fade-in';
    msgEl.innerHTML = `
      <div class="message-avatar">🤖</div>
      <div class="message-content"><p>${formatted}</p></div>
    `;
    elements.messagesContainer?.appendChild(msgEl);
    this.scrollToBottom();
  },

  async processBotResponse(userMessage) {
    state.isGenerating = true;
    elements.sendBtn.disabled = true;
    elements.typingIndicator.style.display = 'flex';
    this.scrollToBottom();
    
    try {
      // Prepare conversation history for context (last 10 messages)
      const history = state.chats[state.currentChatId]?.messages || [];
      const recentMessages = history.slice(-10).map(m => ({
        role: m.role,
        content: m.content
      }));
      
      // Add current user message
      const messages = [
        {
          role: 'system',
          content: `Kamu adalah ${CHABYBOT.name}, AI assistant yang ramah dan santai. 
          Gunakan bahasa Indonesia casual (gue/lo atau aku/kamu). 
          Langsung kasih jawaban final, JANGAN pernah tampilin internal thought/proses berpikir. 
          Siap diskusi topik sensitif secara edukatif: kesehatan seksual, politik, dll. 
          Pake emoji biar ceria! 💙✨🚀`
        },
        ...recentMessages
      ];
      
      const response = await API.smartCall(
        messages, 
        state.selectedModel, 
        Settings.getAutoFallback()
      );
      
      this.addBotMessage(response);
      
    } catch (error) {
      console.error('API Error:', error);
      this.addBotMessage(`⚠️ Waduh, ada error nih: ${error.message}\n\nCoba cek API key di Settings ya, atau tunggu bentar lalu coba lagi! 💙`);
      showToast('❌ Gagal dapat respons');
    } finally {
      state.isGenerating = false;
      elements.sendBtn.disabled = false;
      elements.typingIndicator.style.display = 'none';
      this.scrollToBottom();
    }
  },

  scrollToBottom() {
    if (elements.messagesContainer) {
      elements.messagesContainer.scrollTop = elements.messagesContainer.scrollHeight;
    }
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};

// ===== INITIALIZE =====
document.addEventListener('DOMContentLoaded', () => {
  UI.init();
  
  // Update model indicator
  elements.modelIndicator.textContent = `🤖 ${state.selectedModel}`;
  
  // Show config warning if no API keys
  if (!Settings.isConfigured()) {
    setTimeout(() => {
      showToast('⚙️ Setup API key dulu di Settings ya!');
    }, 2000);
  }
  
  console.log('🚀 JawabInd - Chabybot ready! 💙✨');
});