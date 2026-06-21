let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let allPosts = [];
let activeTag = 'all';
let currentPostId = null;

document.addEventListener('DOMContentLoaded', () => {
  if (token && currentUser) { showApp(); fetchPosts(); }
  else showAuth();
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
  document.getElementById('registerForm').addEventListener('submit', handleRegister);
  document.getElementById('postForm').addEventListener('submit', handlePostSubmit);
});

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((b,i) => b.classList.toggle('active', (tab==='login'&&i===0)||(tab==='register'&&i===1)));
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('authMsg').classList.add('hidden');
}
function showAuthMsg(msg, type) { const el = document.getElementById('authMsg'); el.textContent = msg; el.className = `auth-msg ${type}`; }

async function handleLogin(e) {
  e.preventDefault();
  try {
    const res = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ email: document.getElementById('loginEmail').value, password: document.getElementById('loginPassword').value }) });
    const data = await res.json();
    if (data.success) { token=data.token; currentUser=data.user; localStorage.setItem('token',token); localStorage.setItem('user',JSON.stringify(currentUser)); showApp(); fetchPosts(); }
    else showAuthMsg(data.message,'error');
  } catch { showAuthMsg('Server error','error'); }
}
async function handleRegister(e) {
  e.preventDefault();
  const pw = document.getElementById('regPassword').value;
  if (pw.length < 6) { showAuthMsg('Password must be at least 6 characters','error'); return; }
  try {
    const res = await fetch('/api/auth/register', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name: document.getElementById('regName').value, email: document.getElementById('regEmail').value, password: pw }) });
    const data = await res.json();
    if (data.success) { token=data.token; currentUser=data.user; localStorage.setItem('token',token); localStorage.setItem('user',JSON.stringify(currentUser)); showApp(); fetchPosts(); }
    else showAuthMsg(data.message,'error');
  } catch { showAuthMsg('Server error','error'); }
}
function logout() { token=null; currentUser=null; localStorage.clear(); showAuth(); }
function showAuth() { document.getElementById('authScreen').classList.remove('hidden'); document.getElementById('appScreen').classList.add('hidden'); }
function showApp() {
  document.getElementById('authScreen').classList.add('hidden'); document.getElementById('appScreen').classList.remove('hidden');
  document.getElementById('navAvatar').textContent = currentUser.name.charAt(0).toUpperCase();
  showPage('feed');
}
function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  if (page === 'feed') document.getElementById('feedPage').classList.remove('hidden');
  if (page === 'myposts') { document.getElementById('myPostsPage').classList.remove('hidden'); fetchMyPosts(); }
  if (page === 'profile') { document.getElementById('profilePage').classList.remove('hidden'); loadProfile(); }
  if (page === 'post') document.getElementById('postPage').classList.remove('hidden');
}

async function api(url, method='GET', body=null) {
  const headers = {'Content-Type':'application/json'};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (res.status === 401) { logout(); throw new Error('Session expired'); }
  return res.json();
}

// ===== FEED =====
async function fetchPosts() {
  const el = document.getElementById('postsList');
  el.innerHTML = '<div class="loading"><i class="fas fa-circle-notch fa-spin"></i> Loading posts...</div>';
  try {
    const data = await api('/api/posts');
    if (data.success) { allPosts = data.data; renderTags(); renderPosts(allPosts, el); }
  } catch(e) { el.innerHTML = '<div class="empty">Failed to load posts</div>'; }
}

function renderTags() {
  const tags = ['all', ...new Set(allPosts.flatMap(p => p.tags || []))];
  document.getElementById('tagFilters').innerHTML = tags.map(t => `<button class="tag-btn ${t===activeTag?'active':''}" onclick="filterByTag('${t}')">${t==='all'?'All':'#'+t}</button>`).join('');
}
function filterByTag(tag) { activeTag = tag; renderTags(); filterPosts(); }
function filterPosts() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  let filtered = allPosts;
  if (activeTag !== 'all') filtered = filtered.filter(p => (p.tags||[]).includes(activeTag));
  if (search) filtered = filtered.filter(p => p.title.toLowerCase().includes(search) || p.content.toLowerCase().includes(search));
  renderPosts(filtered, document.getElementById('postsList'));
}

function excerpt(text, len=160) { return text.length > len ? text.slice(0,len) + '...' : text; }
function timeAgo(date) {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff/60) + 'm ago';
  if (diff < 86400) return Math.floor(diff/3600) + 'h ago';
  if (diff < 2592000) return Math.floor(diff/86400) + 'd ago';
  return new Date(date).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
}

function renderPosts(posts, container) {
  if (!posts.length) { container.innerHTML = '<div class="empty"><i class="fas fa-feather-alt"></i>No posts found. Be the first to write one!</div>'; return; }
  container.innerHTML = posts.map(p => `
    <div class="post-card" onclick="openPost('${p._id}')">
      ${p.coverImage ? `<img class="post-cover" src="${p.coverImage}" alt="${p.title}" onerror="this.style.display='none'">` : ''}
      <div class="post-card-body">
        <div class="post-author-row">
          <div class="author-avatar">${(p.author?.name||'?').charAt(0).toUpperCase()}</div>
          <div><div class="author-name">${p.author?.name||'Unknown'}</div><div class="post-date">${timeAgo(p.createdAt)}</div></div>
        </div>
        <div class="post-card-title">${escapeHtml(p.title)}</div>
        <div class="post-card-excerpt">${escapeHtml(excerpt(p.content))}</div>
        ${p.tags && p.tags.length ? `<div class="post-tags">${p.tags.map(t=>`<span class="post-tag">#${t}</span>`).join('')}</div>` : ''}
        <div class="post-meta">
          <span><i class="fas fa-heart ${p.isLiked?'liked':''}"></i> ${p.likeCount||0}</span>
          <span><i class="fas fa-comment"></i> ${p.commentCount||0}</span>
        </div>
      </div>
    </div>`).join('');
}

function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str; return div.innerHTML; }

// ===== SINGLE POST =====
async function openPost(id) {
  currentPostId = id;
  showPage('post');
  const el = document.getElementById('postDetail');
  el.innerHTML = '<div class="loading"><i class="fas fa-circle-notch fa-spin"></i> Loading...</div>';
  try {
    const data = await api(`/api/posts/${id}`);
    if (data.success) renderPostDetail(data.data);
  } catch(e) { el.innerHTML = '<div class="empty">Failed to load post</div>'; }
}

function renderPostDetail(post) {
  const isOwner = currentUser && post.author._id === currentUser.id;
  document.getElementById('postDetail').innerHTML = `
    ${post.coverImage ? `<img class="post-detail-cover" src="${post.coverImage}" alt="${post.title}" onerror="this.style.display='none'">` : ''}
    <h1 class="post-detail-title">${escapeHtml(post.title)}</h1>
    <div class="post-detail-author">
      <div class="author-avatar-lg">${post.author.name.charAt(0).toUpperCase()}</div>
      <div><div class="author-name">${post.author.name}</div><div class="post-date">${timeAgo(post.createdAt)}</div></div>
      ${isOwner ? `<div class="post-owner-actions"><button class="btn-secondary" onclick="editPost('${post._id}')"><i class="fas fa-pen"></i> Edit</button><button class="btn-danger" onclick="deletePost('${post._id}')"><i class="fas fa-trash"></i> Delete</button></div>` : ''}
    </div>
    ${post.tags && post.tags.length ? `<div class="post-tags">${post.tags.map(t=>`<span class="post-tag">#${t}</span>`).join('')}</div>` : ''}
    <div class="post-detail-content">${escapeHtml(post.content)}</div>
    <div class="post-actions-bar">
      <button class="like-btn ${post.isLiked?'liked':''}" onclick="toggleLike('${post._id}')"><i class="fas fa-heart"></i> <span id="likeCount">${post.likeCount}</span> Likes</button>
    </div>
    <div class="comments-section">
      <h3>Comments (${post.comments.length})</h3>
      <div class="comment-form">
        <textarea id="commentText" placeholder="Add a comment..."></textarea>
        <button onclick="addComment('${post._id}')"><i class="fas fa-paper-plane"></i></button>
      </div>
      <div id="commentsList">${renderComments(post.comments)}</div>
    </div>`;
}

function renderComments(comments) {
  if (!comments.length) return '<p style="color:var(--muted);font-size:0.88rem">No comments yet. Be the first!</p>';
  return comments.map(c => `
    <div class="comment-item">
      <div class="author-avatar">${(c.author?.name||'?').charAt(0).toUpperCase()}</div>
      <div class="comment-body">
        <div class="comment-header"><span class="comment-author">${c.author?.name||'Unknown'}</span><span class="comment-date">${timeAgo(c.createdAt)}</span></div>
        <div class="comment-text">${escapeHtml(c.text)}</div>
        ${currentUser && c.author?._id === currentUser.id ? `<button class="comment-delete" onclick="deleteComment('${c.post}','${c._id}')">Delete</button>` : ''}
      </div>
    </div>`).join('');
}

async function toggleLike(postId) {
  try {
    const data = await api(`/api/posts/${postId}/like`, 'POST');
    if (data.success) {
      document.getElementById('likeCount').textContent = data.likeCount;
      document.querySelector('.like-btn').classList.toggle('liked', data.isLiked);
    }
  } catch(e) { showToast(e.message, 'error'); }
}

async function addComment(postId) {
  const text = document.getElementById('commentText').value.trim();
  if (!text) { showToast('Comment cannot be empty', 'error'); return; }
  try {
    const data = await api(`/api/posts/${postId}/comments`, 'POST', { text });
    if (data.success) { document.getElementById('commentText').value = ''; openPost(postId); showToast('Comment added', 'success'); }
    else showToast(data.message, 'error');
  } catch(e) { showToast(e.message, 'error'); }
}

async function deleteComment(postId, commentId) {
  if (!confirm('Delete this comment?')) return;
  try { await api(`/api/posts/${postId}/comments/${commentId}`, 'DELETE'); openPost(postId); showToast('Comment deleted', 'success'); }
  catch(e) { showToast(e.message, 'error'); }
}

// ===== MY POSTS =====
async function fetchMyPosts() {
  const el = document.getElementById('myPostsList');
  el.innerHTML = '<div class="loading"><i class="fas fa-circle-notch fa-spin"></i> Loading...</div>';
  try {
    const data = await api(`/api/posts?author=${currentUser.id}`);
    if (data.success) renderPosts(data.data, el);
  } catch(e) { el.innerHTML = '<div class="empty">Failed to load</div>'; }
}

// ===== POST EDITOR =====
function openPostEditor(post=null) {
  document.getElementById('postForm').reset();
  document.getElementById('postId').value = post?._id || '';
  document.getElementById('postModalTitle').textContent = post ? 'Edit Post' : 'Write a New Post';
  if (post) {
    document.getElementById('postTitle').value = post.title;
    document.getElementById('postContent').value = post.content;
    document.getElementById('postCoverImage').value = post.coverImage || '';
    document.getElementById('postTags').value = (post.tags||[]).join(', ');
  }
  document.getElementById('postModal').classList.remove('hidden');
}
function closePostEditor() { document.getElementById('postModal').classList.add('hidden'); }

async function editPost(id) {
  const data = await api(`/api/posts/${id}`);
  if (data.success) openPostEditor(data.data);
}

async function deletePost(id) {
  if (!confirm('Delete this post permanently?')) return;
  try { await api(`/api/posts/${id}`, 'DELETE'); showToast('Post deleted', 'success'); showPage('feed'); fetchPosts(); }
  catch(e) { showToast(e.message, 'error'); }
}

async function handlePostSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('postId').value;
  const tags = document.getElementById('postTags').value.split(',').map(t=>t.trim()).filter(Boolean);
  const payload = { title: document.getElementById('postTitle').value, content: document.getElementById('postContent').value, coverImage: document.getElementById('postCoverImage').value, tags };
  try {
    const data = id ? await api(`/api/posts/${id}`,'PUT',payload) : await api('/api/posts','POST',payload);
    if (data.success) { closePostEditor(); showToast(id?'Post updated':'Post published!','success'); fetchPosts(); if(id) openPost(id); }
    else showToast(data.message,'error');
  } catch(e) { showToast(e.message,'error'); }
}

// ===== PROFILE =====
function loadProfile() {
  document.getElementById('profileAvatar').textContent = currentUser.name.charAt(0).toUpperCase();
  document.getElementById('profileName').value = currentUser.name;
  document.getElementById('profileEmail').value = currentUser.email;
  document.getElementById('profileBio').value = currentUser.bio || '';
}
async function updateProfile() {
  const payload = { name: document.getElementById('profileName').value, bio: document.getElementById('profileBio').value };
  try {
    const data = await api('/api/auth/me', 'PUT', payload);
    if (data.success) { currentUser = { ...currentUser, ...data.user }; localStorage.setItem('user', JSON.stringify(currentUser)); document.getElementById('navAvatar').textContent = currentUser.name.charAt(0).toUpperCase(); showToast('Profile updated', 'success'); }
  } catch(e) { showToast(e.message, 'error'); }
}

function showToast(msg, type='') { const t=document.getElementById('toast'); t.textContent=msg; t.className=`toast ${type}`; t.classList.remove('hidden'); setTimeout(()=>t.classList.add('hidden'),2500); }
