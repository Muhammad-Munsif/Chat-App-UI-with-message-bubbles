
/* ═══════════════════════════════════════════════════════════════
   EMAILJS CONFIG — replace with your own keys
   Get free account: https://www.emailjs.com/
   ═══════════════════════════════════════════════════════════════ */
const EMAILJS = {
  PUBLIC_KEY: 'tOdj8_5EBkDLEGKXq',
  SERVICE_ID: 'YOUR_SERVICE_ID',
  OTP_TEMPLATE_ID: 'YOUR_OTP_TEMPLATE_ID',
  RESET_TEMPLATE_ID: 'YOUR_RESET_TEMPLATE_ID',
  FROM_NAME: 'WaveChat',
  enabled: false  // ← set true after adding real keys
};
try { if (window.emailjs) emailjs.init(EMAILJS.PUBLIC_KEY); } catch (e) { }
/* ═══════════════════════════════════════════════════════════════
   APP
   ═══════════════════════════════════════════════════════════════ */
(function () {
  /* ---------- state ---------- */
  let currentUser = null, currentChatId = null, currentChatUser = null;
  let localStream = null, callTimerInterval = null, callSeconds = 0, isCallMuted = false, isVideoEnabled = true;
  let pendingOtp = null, pendingOtpEmail = null;
  const demoUsers = [
    { id: 'user1', name: 'John Doe', avatar: 'user-tie', status: 'online', lastSeen: 'now', email: 'john@example.com' },
    { id: 'user2', name: 'Alice Smith', avatar: 'user-graduate', status: 'online', lastSeen: '2m', email: 'alice@example.com' },
    { id: 'user3', name: 'Mike Johnson', avatar: 'user-ninja', status: 'away', lastSeen: '30m', email: 'mike@example.com' },
    { id: 'user4', name: 'Sarah Brown', avatar: 'user-astronaut', status: 'offline', lastSeen: '2h', email: 'sarah@example.com' }
  ];
  const toneOf = id => id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 8;
  let messages = JSON.parse(localStorage.getItem('wavechat_messages'));
  if (!messages) {
    messages = {
      'conv_user1': [
        { id: 1, text: 'Hey! How are you?', sender: 'user1', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ts: Date.now(), type: 'text' },
        { id: 2, text: 'Welcome to WaveChat! Start messaging now.', sender: 'user1', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ts: Date.now(), type: 'text' }
      ],
      'conv_user2': [{ id: 1, text: 'Hi there! Ready to chat?', sender: 'user2', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ts: Date.now(), type: 'text' }],
      'conv_user3': [{ id: 1, text: 'Project files are ready for review', sender: 'user3', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ts: Date.now(), type: 'text' }]
    };
    localStorage.setItem('wavechat_messages', JSON.stringify(messages));
  }
  let conversations = JSON.parse(localStorage.getItem('wavechat_conversations'));
  if (!conversations) {
    conversations = {};
    demoUsers.forEach(u => {
      conversations[`conv_${u.id}`] = { userId: u.id, lastMessage: u.id === 'user1' ? 'Hey! How are you?' : 'Hello! Ready to chat?', lastMessageTime: new Date().toISOString(), unreadCount: u.id === 'user1' ? 1 : 0 };
    });
    localStorage.setItem('wavechat_conversations', JSON.stringify(conversations));
  }
  /* ---------- DOM ---------- */
  const $ = id => document.getElementById(id);
  const authContainer = $('authContainer'), mainApp = $('mainApp'), sidebar = $('sidebar'), overlay = $('overlay');
  const themeToggle = $('themeToggle'), logoutBtn = $('logoutBtn'), onlineUsers = $('onlineUsers'), conversationsList = $('conversationsList');
  const welcomeScreen = $('welcomeScreen'), chatMessages = $('chatMessages'), messagesContainer = $('messagesContainer'), scrollBottomBtn = $('scrollBottomBtn');
  const currentUserDisplayName = $('currentUserDisplayName'), currentUserEmail = $('currentUserEmail');
  const chatUserName = $('chatUserName'), chatUserAvatar = $('chatUserAvatar'), chatUserStatus = $('chatUserStatus'), chatUserStatusText = $('chatUserStatusText');
  const messageInput = $('messageInput'), sendButton = $('sendButton'), attachBtn = $('attachBtn');
  const audioCallBtn = $('audioCallBtn'), videoCallBtn = $('videoCallBtn'), emailChatBtn = $('emailChatBtn');
  const attachmentMenu = $('attachmentMenu'), searchInput = $('searchInput'), onlineCount = $('onlineCount'), menuToggle = $('menuToggle'), profileBtn = $('profileBtn');
  const incomingCallModal = $('incomingCallModal'), incomingCallAvatar = $('incomingCallAvatar'), incomingCallName = $('incomingCallName'), incomingCallType = $('incomingCallType');
  const callModal = $('callModal'), callUserName = $('callUserName'), callUserAvatar = $('callUserAvatar'), callStatus = $('callStatus');
  const localVideo = $('localVideo'), remoteVideo = $('remoteVideo');
  const callMuteBtn = $('callMuteBtn'), callVideoBtn = $('callVideoBtn'), callTimer = $('callTimer');
  const acceptCallBtn = $('acceptCallBtn'), declineCallBtn = $('declineCallBtn'), endCallBtn = $('endCallBtn'), minimizeCallBtn = $('minimizeCallBtn'), shareScreenBtn = $('shareScreenBtn');
  const photoInput = $('photoInput'), fileInput = $('fileInput');
  /* ---------- helpers ---------- */
  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 text-white px-5 py-2.5 rounded-full font-medium z-[3000] shadow-2xl grad-bg animate-rise max-w-[85vw] text-center';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }
  function scrollToBottom() {
    setTimeout(() => { if (messagesContainer) messagesContainer.scrollTop = messagesContainer.scrollHeight; }, 80);
  }
  function isNearBottom(el, thr = 80) { return !el || el.scrollHeight - el.scrollTop - el.clientHeight <= thr; }
  function updateScrollBottomButton() {
    if (!messagesContainer || !scrollBottomBtn) return;
    scrollBottomBtn.classList.toggle('hidden', isNearBottom(messagesContainer, 120));
  }
  function escapeHtml(s) { return !s ? '' : s.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }
  function updateUI() {
    if (currentUser) {
      currentUserDisplayName.textContent = currentUser.displayName;
      currentUserEmail.textContent = currentUser.email;
      currentUserAvatar.classList.remove(...[...currentUserAvatar.classList].filter(c => c.startsWith('avatar-tone-')));
      currentUserAvatar.classList.add(`avatar-tone-${toneOf(currentUser.uid || 'current')}`);
    }
  }
  function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  /* ---------- conversation list ---------- */
  function loadConversations() {
    if (!conversationsList) return;
    conversationsList.innerHTML = '';
    Object.entries(conversations).forEach(([cid, data]) => {
      const u = demoUsers.find(u => u.id === data.userId);
      if (u) addConvItem(cid, u, data);
    });
  }
  function addConvItem(cid, user, data) {
    const div = document.createElement('div');
    div.className = `flex items-center gap-3 px-4 py-3 mx-2.5 my-1 rounded-2xl cursor-pointer transition
      hover:bg-[var(--bg-hover)]
      ${currentChatId === cid ? 'text-white shadow-lg grad-bg' : ''}`;
    div.setAttribute('data-convid', cid);
    div.onclick = () => selectChat(cid, user);
    const unread = data.unreadCount || 0;
    div.innerHTML = `
      <div class="relative">
        <div class="w-11 h-11 rounded-xl flex items-center justify-center text-white avatar-tone-${toneOf(user.id)}"><i class="fas fa-${user.avatar}"></i></div>
        <span class="absolute -bottom-px -right-px w-3 h-3 rounded-full bg-[var(--${user.status === 'online' ? 'success' : user.status === 'away' ? 'warning' : 'text-2'}${user.status === 'offline' ? ']' : '']) ]border - 2 border - [var(--bg - surface)]"></span>
      </div >
      <div class="flex-1 min-w-0">
        <div class="flex justify-between items-center gap-2">
          <span class="font-bold truncate">${escapeHtml(user.name)}</span>
          <span class="text-xs opacity-70 shrink-0">${user.lastSeen}</span>
        </div>
        <p class="text-sm opacity-70 truncate">${escapeHtml((data.lastMessage || 'Say hello!').substring(0, 40))}</p>
      </div>
      ${ unread > 0 ? `<span class="text-[0.68rem] font-bold px-2.5 py-1 rounded-full min-w-[22px] text-center ${currentChatId === cid ? 'bg-white/25' : 'grad-bg text-white'}">${unread}</span>` : '' } `;
    conversationsList.appendChild(div);
  }
  /* ---------- chat select ---------- */
  function selectChat(cid, user) {
    if (!user) return;
    currentChatId = cid; currentChatUser = user;
    chatUserName.textContent = user.name;
    chatUserAvatar.innerHTML = `< i class="fas fa-${user.avatar}" ></i > `;
    chatUserAvatar.classList.remove(...[...chatUserAvatar.classList].filter(c=>c.startsWith('avatar-tone-')));
    chatUserAvatar.classList.add(`avatar - tone - ${ toneOf(user.id) } `);
    chatUserStatus.className = `absolute - bottom - px - right - px w - 3 h - 3 rounded - full border - 2 border - [var(--bg - surface)]bg - [var(--${ user.status === 'online' ? 'success' : user.status === 'away' ? 'warning' : 'text-2' }${
      user.status === 'offline' ? ']' : '']) ]`;
    chatUserStatusText.textContent = user.status==='online'?'Online':user.status==='away'?'Away':'Offline';
    audioCallBtn.disabled = false; videoCallBtn.disabled = false; emailChatBtn.disabled = false;
    welcomeScreen.classList.add('hidden'); chatMessages.classList.remove('hidden');

    if (conversations[cid]?.unreadCount) {
      conversations[cid].unreadCount = 0;
      localStorage.setItem('wavechat_conversations', JSON.stringify(conversations));
      loadConversations();
    }
    loadMessages(cid);
    document.querySelectorAll('[data-convid]').forEach(el =>
      el.classList.toggle('text-white', el.getAttribute('data-convid') === cid));
    if (window.innerWidth < 768) closeSidebar();
  }

  /* ---------- messages ---------- */
  function dayLabel(key) {
    const today = new Date().toDateString();
    const y = new Date(Date.now()-864e5).toDateString();
    if (key === today) return 'Today';
    if (key === y) return 'Yesterday';
    return new Date(key).toLocaleDateString([], { weekday:'short', month:'short', day:'numeric' });
  }
  function loadMessages(cid) {
    if (!chatMessages) return;
    chatMessages.innerHTML = '';
    const msgs = messages[cid] || [];
    let lastDay = null;
    msgs.forEach((msg, i) => {
      const msgDate = msg.ts ? new Date(msg.ts) : new Date();
      const dKey = msgDate.toDateString();
      if (dKey !== lastDay) {
        const div = document.createElement('div');
        div.className = 'flex justify-center mt-5 mb-2 sticky top-0 z-[2]';
        div.innerHTML = `< span class="bg-[var(--bg-surface)] border border-[var(--border)] px-3 py-1 rounded-full text-[0.7rem] font-semibold text-[var(--text-2)] shadow-sm" > ${ dayLabel(dKey) }</span > `;
        chatMessages.appendChild(div);
        lastDay = dKey;
      }
      const isOut = msg.sender === 'current';
      const prev = msgs[i-1], next = msgs[i+1];
      const groupStart = !prev || prev.sender !== msg.sender;
      const groupEnd   = !next || next.sender !== msg.sender
      const row = document.createElement('div');
      row.className = `flex gap - 2 items - end min - w - 0 animate - fadeIn ${ isOut ? 'justify-end' : '' } ${ groupStart ? 'mt-3.5' : 'mt-0.5' } `;
      row.dataset.msgid = String(msg.id || '');
      let content = escapeHtml(msg.text);
      if (msg.type === 'image') content = `< img src = "${msg.text}" class="max-w-full rounded-xl max-h-56 cursor-pointer" onclick = "window.open(this.src)" alt = "" > `;
      else if (msg.type === 'location') content = `< i class="fas fa-map-marker-alt mr-1" ></i > <a href="${msg.text}" target="_blank" rel="noopener" class="underline">My Location</a>`;
      else if (msg.type === 'file') content = `< i class="fas fa-paperclip mr-1" ></i > ${ escapeHtml(msg.text) } `;
      const bubbleBase = 'max-w-[75%] md:max-w-[75%] max-sm:max-w-[88%] px-3.5 py-2.5 text-[0.94rem] leading-snug break-words shadow-sm relative';
      const tailIn  = groupEnd ? 'rounded-bl-[4px]' : '';
      const tailOut = groupEnd ? 'rounded-br-[4px]' : '';

      if (!isOut && currentChatUser) {
        row.innerHTML = `
        < div class="w-11 h-11 rounded-xl flex items-center justify-center text-white avatar-tone-${toneOf(currentChatUser.id)} ${groupStart?'':'invisible'}" > <i class="fas fa-${currentChatUser.avatar}"></i></div >
          <div class="${bubbleBase} bg-[var(--in-bubble)] text-[var(--text-1)] rounded-[18px] ${tailIn}">
            ${content}
            <div class="flex items-center justify-end gap-1.5 mt-1 text-[0.68rem] opacity-70 ${groupEnd?'':'invisible'}">${msg.time}</div>
          </div>`;
      } else {
        const status = msg.status || 'sent';
        const isSeen = status === 'seen';
        row.innerHTML = `
            < div class="${bubbleBase} bg-[var(--out-bubble)] text-white rounded-[18px] ${tailOut}" >
              ${ content }
      <div class="flex items-center justify-end gap-1.5 mt-1 text-[0.68rem] opacity-70 ${groupEnd?'':'invisible'}">
        ${msg.time}
        <span class="message-status ${isSeen?'seen':''} inline-flex items-center" data-status="${status}" aria-label="Message ${status}">
          <i class="fas ${isSeen?'fa-check-double':'fa-check'} text-[0.8rem] ${isSeen?'text-sky-300':''}"></i>
        </span>
      </div>
          </div > `;
      }
      chatMessages.appendChild(row);
    });
    scrollToBottom();
    updateScrollBottomButton();
  }
  /* ---------- message send ---------- */
  function saveAndSend(text, type='text', rawUrl=null) {
    if (!text.trim() || !currentChatId || !currentUser) return false;
    const newMsg = { id:Date.now(), text:rawUrl||text, sender:'current', time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}), ts:Date.now(), type, status:'sent' };
    if (!messages[currentChatId]) messages[currentChatId] = [];
    messages[currentChatId].push(newMsg);
    localStorage.setItem('wavechat_messages', JSON.stringify(messages));
    if (conversations[currentChatId]) {
      conversations[currentChatId].lastMessage = text.substring(0,40);
      conversations[currentChatId].lastMessageTime = new Date().toISOString();
      localStorage.setItem('wavechat_conversations', JSON.stringify(conversations));
      loadConversations();
    }
    loadMessages(currentChatId);
    setTimeout(() => {
      if (currentChatUser) {
        setMessageStatus(currentChatId, newMsg.id, 'seen');
        const reply = { id:Date.now()+1, text:'Thanks for your message! 👍', sender:currentChatUser.id, time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}), ts:Date.now(), type:'text' };
        messages[currentChatId].push(reply);
        localStorage.setItem('wavechat_messages', JSON.stringify(messages));
        if (conversations[currentChatId]) {
          conversations[currentChatId].unreadCount = (conversations[currentChatId].unreadCount || 0) + 1;
          localStorage.setItem('wavechat_conversations', JSON.stringify(conversations));
          loadConversations();
        }
        loadMessages(currentChatId);
      }
    }, 1500);
    return true;
  }
  function setMessageStatus(cid, msgId, status) {
    if (!cid || !msgId) return;
    const list = messages[cid];
    if (Array.isArray(list)) {
      const m = list.find(x => String(x.id) === String(msgId));
      if (m) { m.status = status; localStorage.setItem('wavechat_messages', JSON.stringify(messages)); }
    }
  }
  function sendMessage() {
    const txt = messageInput.value.trim();
    if (txt && currentChatId && currentUser) { saveAndSend(txt, 'text', txt); messageInput.value = ''; }
  }
  /* ---------- online strip ---------- */
  function loadOnlineUsers() {
    const online = demoUsers.filter(u => u.status === 'online');
    onlineCount.textContent = online.length;
    onlineUsers.innerHTML = '';
    online.forEach(u => {
      const div = document.createElement('div');
      div.className = 'flex flex-col items-center gap-1.5 cursor-pointer min-w-[66px] active:scale-95 transition';
      div.onclick = () => selectChat(`conv_${ u.id } `, u);
      div.innerHTML = `
        < div class="relative" >
          <div class="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-lg avatar-tone-${toneOf(u.id)}"><i class="fas fa-${u.avatar}"></i></div>
          <span class="absolute -bottom-px -right-px w-3 h-3 rounded-full bg-[var(--success)] border-2 border-[var(--bg-surface)]"></span>
        </div >
        <span class="text-xs font-medium">${u.name.split(' ')[0]}</span>`;
      onlineUsers.appendChild(div);
    });
  }
  /* ═══════════════ EMAIL ═══════════════ */
  async function sendOtpEmail(toEmail) {
    const code = String(Math.floor(100000 + Math.random()*900000));
    pendingOtp = code; pendingOtpEmail = toEmail;
    if (!EMAILJS.enabled) {
      // Demo fallback: show code in toast (no real email)
      showToast(`📧 Demo OTP for ${ toEmail }: ${ code } `);
      return true;
    }
    try {
      await emailjs.send(EMAILJS.SERVICE_ID, EMAILJS.OTP_TEMPLATE_ID, {
        to_email: toEmail,
        from_name: EMAILJS.FROM_NAME,
        otp_code: code,
        message: `Your WaveChat verification code is ${ code }. It expires in 10 minutes.`
      });
      showToast(`OTP sent to ${ toEmail } `);
      return true;
    } catch (err) {
      console.error('EmailJS OTP error:', err);
      showToast('Email failed — check console / EmailJS keys');
      return false;
    }
  }
  async function sendResetEmail(toEmail) {
    if (!EMAILJS.enabled) {
      showToast(`📧 Demo reset link would be sent to ${ toEmail } `);
      return true;
    }
    try {
      await emailjs.send(EMAILJS.SERVICE_ID, EMAILJS.RESET_TEMPLATE_ID, {
        to_email: toEmail,
        from_name: EMAILJS.FROM_NAME,
        reset_link: `${ location.origin }${ location.pathname } #reset = ${ btoa(toEmail) } `
      });
      showToast(`Reset link sent to ${ toEmail } `);
      return true;
    } catch (err) {
      console.error('EmailJS reset error:', err);
      showToast('Reset email failed');
      return false;
    }
  }
  function emailChat() {
    if (!currentChatUser || !currentChatId) return showToast('Select a chat first');
    const msgs = messages[currentChatId] || [];
    const bodyLines = msgs.slice(-20).map(m => {
      const who = m.sender === 'current' ? 'You' : currentChatUser.name;
      return `[${ m.time }] ${ who }: ${ m.type === 'text' ? m.text : `[${m.type}] ${m.text}` } `;
    });
    const subject = encodeURIComponent(`WaveChat conversation with ${ currentChatUser.name } `);
    const body = encodeURIComponent(
      `Conversation export from WaveChat\n\nChat with: ${ currentChatUser.name } <${currentChatUser.email}>\n` +
        `Exported: ${new Date().toLocaleString()}\n\n---\n\n` +
        bodyLines.join('\n') +
        `\n\n---\nSent via WaveChat`
        );
        window.location.href = `mailto:${currentChatUser.email}?subject=${subject}&body=${body}`;
        showToast('Opening your email app...');
  }
        function emailProfile() {
    if (!currentUser) return;
        const subject = encodeURIComponent(`WaveChat profile — ${currentUser.displayName}`);
        const body = encodeURIComponent(
        `Hi,\n\nConnect with me on WaveChat!\n\nName: ${currentUser.displayName}\nEmail: ${currentUser.email}\n\n— Sent from WaveChat`
        );
        window.location.href = `mailto:?subject=${subject}&body=${body}`;
        showToast('Opening email app...');
  }
        /* ---------- auth ---------- */
        function finishLogin(user, msg) {
          currentUser = user;
        localStorage.setItem('wavechat_current_user', JSON.stringify(user));
        localStorage.setItem('wavechat_logged_in', 'true');
        updateUI(); loadConversations(); loadOnlineUsers();
        authContainer.classList.add('hidden'); mainApp.classList.remove('hidden');
        showToast(msg);
    setTimeout(() => { const f = document.querySelector('[data-convid]'); if (f) f.click(); }, 200);
  }
        function login() {
    const email = $('loginEmail').value.trim();
        const password = $('loginPassword').value;
        const errEl = $('loginEmailErr');
        if (!isValidEmail(email)) {errEl.classList.remove('hidden'); return; }
        errEl.classList.add('hidden');
        if (!password) return showToast('Enter password');
        finishLogin({uid:'currentUser', displayName:email.split('@')[0], email }, `Welcome ${email.split('@')[0]}!`);
  }
        function register() {
    const name = $('registerName').value.trim();
        const email = $('registerEmail').value.trim();
        const password = $('registerPassword').value;
        const errEl = $('registerEmailErr');
        if (!isValidEmail(email)) {errEl.classList.remove('hidden'); return; }
        errEl.classList.add('hidden');
        if (!name || !password) return showToast('Fill all fields');
        finishLogin({uid:'currentUser', displayName:name, email }, `Welcome ${name}!`);
  }
        function logout() {
          currentUser = null; currentChatId = null; currentChatUser = null;
        localStorage.removeItem('wavechat_current_user'); localStorage.removeItem('wavechat_logged_in');
        authContainer.classList.remove('hidden'); mainApp.classList.add('hidden');
        showToast('Logged out');
  }
        /* ---------- calls ---------- */
        async function startAudioCall() {
    if (!currentUser || !currentChatUser) return showToast('Select a chat first');
        try {localStream = await navigator.mediaDevices.getUserMedia({ audio: true }); showIncomingCall('audio'); }
        catch {showToast('Microphone access needed'); }
  }
        async function startVideoCall() {
    if (!currentUser || !currentChatUser) return showToast('Select a chat first');
        try {localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480 } }); showIncomingCall('video'); }
        catch {showToast('Camera access needed'); }
  }
        function showIncomingCall(type) {
          incomingCallAvatar.innerHTML = `<i class="fas fa-${currentChatUser.avatar}"></i>`;
    incomingCallAvatar.classList.remove(...[...incomingCallAvatar.classList].filter(c=>c.startsWith('avatar-tone-')));
        incomingCallAvatar.classList.add(`avatar-tone-${toneOf(currentChatUser.id)}`);
        incomingCallName.textContent = currentChatUser.name;
        incomingCallType.textContent = `Incoming ${type} call...`;
        incomingCallModal.classList.remove('hidden'); incomingCallModal.classList.add('flex');
  }
        function acceptCall() {
          incomingCallModal.classList.add('hidden'); incomingCallModal.classList.remove('flex');
        if (localStream && localVideo) localVideo.srcObject = localStream;
        callUserName.textContent = currentChatUser.name;
        callUserAvatar.innerHTML = `<i class="fas fa-${currentChatUser.avatar}"></i>`;
    callUserAvatar.classList.remove(...[...callUserAvatar.classList].filter(c=>c.startsWith('avatar-tone-')));
        callUserAvatar.classList.add(`avatar-tone-${toneOf(currentChatUser.id)}`);
        callStatus.textContent = 'Connected';
    setTimeout(() => {
      const c = document.createElement('canvas'); c.width=640; c.height=480;
        const ctx = c.getContext('2d'); ctx.fillStyle='#2d3748'; ctx.fillRect(0,0,640,480);
        ctx.fillStyle='#3b82f6'; ctx.font='bold 70px Inter'; ctx.fillText(currentChatUser.name.charAt(0), 280, 260);
        if (remoteVideo) remoteVideo.srcObject = c.captureStream(10);
    }, 500);
        callModal.classList.remove('hidden'); callModal.classList.add('flex');
        startCallTimer();
  }
        function declineCall() {
    if (localStream) {localStream.getTracks().forEach(t => t.stop()); localStream=null; }
        incomingCallModal.classList.add('hidden'); incomingCallModal.classList.remove('flex');
        showToast('Call declined');
  }
        function endCall() {
    if (localStream) {localStream.getTracks().forEach(t => t.stop()); localStream=null; }
        callModal.classList.add('hidden'); callModal.classList.remove('flex');
        if (callTimerInterval) clearInterval(callTimerInterval);
        showToast('Call ended');
  }
        function startCallTimer() {
          callSeconds = 0; if (callTimerInterval) clearInterval(callTimerInterval);
    callTimerInterval = setInterval(() => {
          callSeconds++;
        const m = Math.floor(callSeconds/60), s = callSeconds%60;
        callTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }, 1000);
  }
        function toggleCallMute() {
    if (!localStream) return;
        isCallMuted = !isCallMuted;
    localStream.getAudioTracks().forEach(t => t.enabled = !isCallMuted);
        const i = callMuteBtn.querySelector('i');
        if (i) i.className = isCallMuted ? 'fas fa-microphone-slash' : 'fas fa-microphone';
  }
        function toggleCallVideo() {
    if (!localStream) return;
        isVideoEnabled = !isVideoEnabled;
    localStream.getVideoTracks().forEach(t => t.enabled = isVideoEnabled);
        const i = callVideoBtn.querySelector('i');
        if (i) i.className = isVideoEnabled ? 'fas fa-video' : 'fas fa-video-slash';
  }
        async function shareScreen() {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({video:true });
        if (localVideo) localVideo.srcObject = s;
        showToast('Screen sharing started');
    } catch {showToast('Screen share cancelled'); }
  }
        /* ---------- ui ---------- */
        function toggleSidebar() {sidebar.classList.toggle('max-md:-translate-x-full'); sidebar.classList.toggle('max-md:translate-x-0'); overlay.classList.toggle('hidden'); }
        function closeSidebar() {sidebar.classList.add('max-md:-translate-x-full'); sidebar.classList.remove('max-md:translate-x-0'); overlay.classList.add('hidden'); }
        function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
        document.body.setAttribute('data-theme', isDark ? 'light' : 'dark');
        localStorage.setItem('theme', isDark ? 'light' : 'dark');
        const i = themeToggle.querySelector('i');
        if (i) i.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
  }
        function initTheme() {
    if (localStorage.getItem('theme') === 'dark') {
          document.documentElement.setAttribute('data-theme', 'dark');
        document.body.setAttribute('data-theme', 'dark');
        const i = themeToggle.querySelector('i');
        if (i) i.className = 'fas fa-moon';
    }
  }
        function checkLoginStatus() {
    if (localStorage.getItem('wavechat_logged_in') === 'true' && localStorage.getItem('wavechat_current_user')) {
          currentUser = JSON.parse(localStorage.getItem('wavechat_current_user'));
        updateUI(); loadConversations(); loadOnlineUsers();
        authContainer.classList.add('hidden'); mainApp.classList.remove('hidden');
      setTimeout(() => { const f = document.querySelector('[data-convid]'); if (f) f.click(); }, 300);
    }
  }
        /* ---------- tab switching ---------- */
        function setAuthTab(name) {
          ['login', 'register', 'otp'].forEach(t => {
            const f = $(`${t}Form`);
            if (f) f.classList.toggle('hidden', t !== name);
          });
    document.querySelectorAll('.auth-tab').forEach(tab => {
      const isActive = tab.dataset.tab === name;
        tab.classList.toggle('grad-bg', isActive);
        tab.classList.toggle('text-white', isActive);
        tab.classList.toggle('text-[var(--text-2)]', !isActive);
    });
  }
        /* ---------- init ---------- */
        function init() {
          initTheme(); checkLoginStatus();
        setAuthTab('login');
    document.querySelectorAll('.auth-tab').forEach(tab => {
          tab.addEventListener('click', () => setAuthTab(tab.dataset.tab));
    });
        $('doLogin').addEventListener('click', login);
        $('doRegister').addEventListener('click', register);
    $('forgotPwdBtn').addEventListener('click', () => {
      const email = $('loginEmail').value.trim();
        if (!isValidEmail(email)) return showToast('Enter a valid email first');
        sendResetEmail(email);
    });
    $('sendOtpBtn').addEventListener('click', async () => {
      const email = $('otpEmail').value.trim();
        if (!isValidEmail(email)) return showToast('Enter a valid email');
        const ok = await sendOtpEmail(email);
        if (ok) $('otpVerifyBlock').classList.remove('hidden');
    });
    $('verifyOtpBtn').addEventListener('click', () => {
      const entered = $('otpInput').value.trim();
        if (!pendingOtp || !pendingOtpEmail) return showToast('Request a code first');
        if (entered !== pendingOtp) return showToast('Invalid code');
        finishLogin({uid:'currentUser', displayName:pendingOtpEmail.split('@')[0], email:pendingOtpEmail }, 'Verified — welcome!');
        pendingOtp = null; pendingOtpEmail = null;
    });
        themeToggle.addEventListener('click', toggleTheme);
        logoutBtn.addEventListener('click', logout);
        sendButton.addEventListener('click', sendMessage);
    messageInput.addEventListener('keypress', e => { if (e.key === 'Enter' && messageInput.value.trim()) sendMessage(); });
    attachBtn.addEventListener('click', () => attachmentMenu.classList.toggle('hidden'));
        audioCallBtn.addEventListener('click', startAudioCall);
        videoCallBtn.addEventListener('click', startVideoCall);
        emailChatBtn.addEventListener('click', emailChat);
        acceptCallBtn.addEventListener('click', acceptCall);
        declineCallBtn.addEventListener('click', declineCall);
        endCallBtn.addEventListener('click', endCall);
    minimizeCallBtn.addEventListener('click', () => {callModal.classList.add('hidden'); callModal.classList.remove('flex'); showToast('Call minimized'); });
        callMuteBtn.addEventListener('click', toggleCallMute);
        callVideoBtn.addEventListener('click', toggleCallVideo);
        shareScreenBtn.addEventListener('click', shareScreen);
        menuToggle.addEventListener('click', toggleSidebar);
        overlay.addEventListener('click', closeSidebar);
        profileBtn.addEventListener('click', emailProfile);
        scrollBottomBtn.addEventListener('click', scrollToBottom);
        messagesContainer.addEventListener('scroll', updateScrollBottomButton, {passive:true });
    searchInput.addEventListener('input', e => {
      const term = e.target.value.toLowerCase();
      document.querySelectorAll('[data-convid]').forEach(i => {
        const n = i.querySelector('.font-bold')?.textContent.toLowerCase() || '';
        i.style.display = n.includes(term) ? 'flex' : 'none';
      });
    });
    window.addEventListener('resize', () => { if (window.innerWidth >= 768) closeSidebar(); });
        window.addEventListener('resize', updateScrollBottomButton);
    document.addEventListener('click', e => {
      if (attachmentMenu && attachBtn && !attachmentMenu.contains(e.target) && !attachBtn.contains(e.target))
        attachmentMenu.classList.add('hidden');
    });
    $('photoAttach').addEventListener('click', () => {photoInput.click(); attachmentMenu.classList.add('hidden'); });
    $('fileAttach').addEventListener('click', () => {fileInput.click(); attachmentMenu.classList.add('hidden'); });
    $('emailAttach').addEventListener('click', () => {attachmentMenu.classList.add('hidden'); emailChat(); });
    $('locationAttach').addEventListener('click', () => {
          attachmentMenu.classList.add('hidden');
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(p => {
            saveAndSend('📍 My location', 'location', `https://maps.google.com/?q=${p.coords.latitude},${p.coords.longitude}`);
            showToast('Location shared');
          }, () => showToast('Unable to get location'));
      } else showToast('Geolocation not supported');
    });
    photoInput.addEventListener('change', e => {
      if (e.target.files?.[0]) {
        const r = new FileReader();
        r.onload = ev => saveAndSend('📷 Photo', 'image', ev.target.result);
        r.readAsDataURL(e.target.files[0]);
      }
    });
    fileInput.addEventListener('change', e => {
      if (e.target.files?.[0]) {
        const f = e.target.files[0];
        saveAndSend(`📎 File: ${f.name} (${(f.size / 1024).toFixed(1)} KB)`, 'file');
      }
    });
  }
        init();
})();
