"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md"];

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  security_level: string;
  organization_id: string;
  department_ids: string[];
};
type PublisherInfo = {
  id: string;
  name: string;
  email: string;
  department_names: string[];
};
type DocumentItem = {
  id: string;
  title: string;
  filename: string;
  category: string;
  description: string;
  owner_id: string;
  publisher: PublisherInfo | null;
  security_level: string;
  status: string;
  version: number | null;
  processing_status: string | null;
  download_approved: boolean;
  updated_at: string;
};
type ReviewItem = {
  id: string;
  title: string;
  category: string;
  security_level: string;
  owner_id: string;
  updated_at: string;
};
type Department = { id: string; name: string };
type InviteResult = { token: string; expires_at: string; inviteUrl: string };
type Section = "submit" | "published" | "profile";
type ProfileSection = "overview" | "invitations";

async function apiRequest(path: string, options: RequestInit = {}, token = "") {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error("无法连接后端服务，请确认 8000 端口已经启动");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail ?? `请求失败（${response.status}）`);
  return data;
}

const securityLabels: Record<string, string> = {
  ordinary: "普通",
  internal: "内部",
  important: "重要",
  confidential: "机密",
};
const roleLabels: Record<string, string> = {
  member: "普通成员",
  department_admin: "部门管理员",
  system_admin: "系统管理员",
};
const statusLabels: Record<string, string> = {
  draft: "草稿",
  pending_review: "待审核",
  published: "已发布",
  rejected: "已驳回",
  archived: "已归档",
};
const adminRoles = new Set(["system_admin", "department_admin"]);

function isAdminRole(role: string) {
  return adminRoles.has(role);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short" });
}

export default function HomePage() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("change-me-now");
  const [registerToken, setRegisterToken] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerPasswordConfirm, setRegisterPasswordConfirm] = useState("");
  const [activeSection, setActiveSection] = useState<Section>("published");
  const [profileSection, setProfileSection] = useState<ProfileSection>("overview");
  const [query, setQuery] = useState("");
  const [securityFilter, setSecurityFilter] = useState("");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [myDocuments, setMyDocuments] = useState<DocumentItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("综合事务");
  const [description, setDescription] = useState("");
  const [securityLevel, setSecurityLevel] = useState("ordinary");
  const [nickname, setNickname] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteDepartmentId, setInviteDepartmentId] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [inviteSecurityLevel, setInviteSecurityLevel] = useState("ordinary");
  const [generatedInvite, setGeneratedInvite] = useState<InviteResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [reviewActionId, setReviewActionId] = useState("");
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [approvalActionId, setApprovalActionId] = useState("");
  const [expandedDescriptions, setExpandedDescriptions] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const inviteFromUrl = new URLSearchParams(window.location.search).get("invite");
    if (inviteFromUrl) {
      setRegisterToken(inviteFromUrl);
      setAuthMode("register");
    }
    const savedToken = window.localStorage.getItem("platform_token");
    if (!savedToken) return;
    setToken(savedToken);
    apiRequest("/api/auth/me", {}, savedToken)
      .then(async (activeUser) => {
        setUser(activeUser);
        setNickname(activeUser.name);
        try {
          await Promise.all([loadDocuments(savedToken), loadMyDocuments(savedToken)]);
          if (isAdminRole(activeUser.role)) await loadReviews(savedToken);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "加载资料失败");
        }
      })
      .catch(() => {
        window.localStorage.removeItem("platform_token");
        setMessage("登录状态已失效，请重新登录");
      });
  }, []);

  async function loadDocuments(activeToken = token, activeQuery = query, activeSecurityFilter = securityFilter) {
    if (!activeToken) return;
    const params = new URLSearchParams({ q: activeQuery });
    if (activeSecurityFilter) params.set("security_level", activeSecurityFilter);
    const data = await apiRequest(`/api/search?${params.toString()}`, {}, activeToken);
    setDocuments(data.items);
  }

  async function loadMyDocuments(activeToken = token) {
    if (!activeToken) return;
    const data = await apiRequest("/api/documents/mine", {}, activeToken);
    setMyDocuments(data);
  }

  async function loadReviews(activeToken = token) {
    if (!activeToken) return;
    setReviewLoading(true);
    try {
      const data = await apiRequest("/api/reviews", {}, activeToken);
      setReviews(data);
    } finally {
      setReviewLoading(false);
    }
  }

  async function loadDepartments(activeToken = token) {
    if (!activeToken) return;
    const data = await apiRequest("/api/organizations/departments", {}, activeToken);
    setDepartments(data);
  }

  async function finishAuthentication(data: { access_token: string; user: User }) {
    setToken(data.access_token);
    setUser(data.user);
    setNickname(data.user.name);
    window.localStorage.setItem("platform_token", data.access_token);
    await Promise.all([loadDocuments(data.access_token), loadMyDocuments(data.access_token)]);
    if (isAdminRole(data.user.role)) await loadReviews(data.access_token);
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      await finishAuthentication(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!registerToken.trim()) {
      setMessage("请输入管理员提供的邀请码");
      return;
    }
    if (registerPassword.length < 6) {
      setMessage("密码至少需要 6 位");
      return;
    }
    if (registerPassword !== registerPasswordConfirm) {
      setMessage("两次输入的密码不一致");
      return;
    }
    setRegisterLoading(true);
    try {
      const data = await apiRequest("/api/auth/accept-invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: registerToken.trim(), password: registerPassword }),
      });
      await finishAuthentication(data);
      window.history.replaceState({}, "", window.location.pathname);
      setActiveSection("published");
      setMessage("注册成功，已自动登录。现在可以提交和检索资料。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "注册失败");
    } finally {
      setRegisterLoading(false);
    }
  }

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    try {
      await loadDocuments(token, query, securityFilter);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "检索失败");
    }
  }

  async function handleSecurityFilterChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextSecurityFilter = event.target.value;
    setSecurityFilter(nextSecurityFilter);
    try {
      await loadDocuments(token, query, nextSecurityFilter);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "筛选资料失败");
    }
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!token) {
      setMessage("登录状态已失效，请重新登录后再上传");
      return;
    }
    if (!file || !title.trim()) {
      setMessage("请填写资料标题并选择文件");
      return;
    }
    const form = new FormData();
    form.append("title", title.trim());
    form.append("category", category.trim() || "综合事务");
    form.append("description", description.trim());
    form.append("security_level", securityLevel);
    form.append("file", file);
    setUploading(true);
    try {
      const data = await apiRequest("/api/documents", { method: "POST", body: form }, token);
      await apiRequest(`/api/reviews/documents/${data.id}/submit`, { method: "POST" }, token);
      setTitle("");
      setDescription("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setActiveSection("submit");
      setMessage(`资料“${data.title}”上传成功，已自动提交审核。审核通过后会出现在已发布资料中。`);
      await loadMyDocuments(token);
      if (user && isAdminRole(user.role)) await loadReviews(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "上传或提交审核失败");
    } finally {
      setUploading(false);
    }
  }

  function toggleDescription(documentId: string) {
    setExpandedDescriptions((current) => ({ ...current, [documentId]: !current[documentId] }));
  }

  async function handleDownload(item: DocumentItem) {
    if (!token) {
      setMessage("登录状态已失效，请重新登录后再下载");
      return;
    }
    setDownloadingId(item.id);
    setMessage("");
    try {
      const response = await fetch(`${API_BASE}/api/documents/${item.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail ?? `下载失败（${response.status}）`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = item.filename || item.title;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      setMessage(`已开始下载“${item.title}”`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "下载失败");
    } finally {
      setDownloadingId("");
    }
  }

  async function handleDownloadApproval(item: DocumentItem) {
    const nextApproved = !item.download_approved;
    setApprovalActionId(item.id);
    setMessage("");
    try {
      await apiRequest(`/api/documents/${item.id}/download-approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved: nextApproved }),
      }, token);
      setMessage(nextApproved ? `已允许其他成员下载“${item.title}”。` : `已取消“${item.title}”的下载授权。`);
      await Promise.all([loadMyDocuments(token), loadDocuments(token, query, securityFilter)]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新下载授权失败");
    } finally {
      setApprovalActionId("");
    }
  }

  async function handleProfileSave(event: FormEvent) {
    event.preventDefault();
    if (!token || !nickname.trim()) {
      setMessage("昵称不能为空");
      return;
    }
    setProfileSaving(true);
    setMessage("");
    try {
      const data = await apiRequest("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nickname.trim() }),
      }, token);
      setUser(data);
      setNickname(data.name);
      setMessage("个人信息已保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存个人信息失败");
    } finally {
      setProfileSaving(false);
    }
  }

  async function openProfile(nextSection: ProfileSection = "overview") {
    setActiveSection("profile");
    setProfileSection(nextSection);
    if (!token) return;
    setProfileLoading(true);
    try {
      await loadMyDocuments(token);
      if (nextSection === "invitations") await loadDepartments(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "加载个人信息失败");
    } finally {
      setProfileLoading(false);
    }
  }

  async function handleCreateInvitation(event: FormEvent) {
    event.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) {
      setMessage("请填写受邀人的姓名和邮箱");
      return;
    }
    setInviteLoading(true);
    setMessage("");
    try {
      const data = await apiRequest("/api/organizations/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          name: inviteName.trim(),
          department_id: inviteDepartmentId || null,
          role: inviteRole,
          security_level: inviteSecurityLevel,
        }),
      }, token);
      setGeneratedInvite({
        token: data.token,
        expires_at: data.expires_at,
        inviteUrl: window.location.origin + "/?invite=" + encodeURIComponent(data.token),
      });
      setMessage("邀请码已生成，请复制后发送给对方");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "生成邀请码失败");
    } finally {
      setInviteLoading(false);
    }
  }

  async function copyInviteUrl() {
    if (!generatedInvite) return;
    await navigator.clipboard.writeText(generatedInvite.inviteUrl);
    setMessage("注册链接已复制");
  }

  async function handleApprove(documentId: string) {
    setReviewActionId(documentId);
    setMessage("");
    try {
      await apiRequest(`/api/reviews/documents/${documentId}/approve`, { method: "POST" }, token);
      setMessage("资料已审核通过，并已发布到资料库。");
      await Promise.all([loadReviews(token), loadDocuments(token, query), loadMyDocuments(token)]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "审核通过失败");
    } finally {
      setReviewActionId("");
    }
  }

  async function handleReject(documentId: string) {
    const reason = rejectReason[documentId]?.trim() ?? "";
    if (!reason) {
      setMessage("请先填写驳回理由");
      return;
    }
    setReviewActionId(documentId);
    setMessage("");
    try {
      await apiRequest(`/api/reviews/documents/${documentId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      }, token);
      setMessage("资料已驳回，提交人修改后可以再次提交审核。");
      setRejectReason((current) => {
        const next = { ...current };
        delete next[documentId];
        return next;
      });
      await Promise.all([loadReviews(token), loadMyDocuments(token)]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "驳回资料失败");
    } finally {
      setReviewActionId("");
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;
    if (!selectedFile) {
      setFile(null);
      return;
    }
    const extension = selectedFile.name.slice(selectedFile.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setFile(null);
      event.target.value = "";
      setMessage("暂不支持这种文件类型，请选择 PDF、DOCX、PPTX、XLSX、TXT 或 Markdown 文件");
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      event.target.value = "";
      setMessage("文件大小不能超过 50 MB");
      return;
    }
    setFile(selectedFile);
    setMessage("");
  }

  function logout() {
    window.localStorage.removeItem("platform_token");
    setToken("");
    setUser(null);
    setDocuments([]);
    setMyDocuments([]);
    setReviews([]);
  }

  if (!user) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <p className="eyebrow">内部资料平台</p>
          <h1>{authMode === "login" ? "单位业务资料共享与检索" : "注册内部资料平台账号"}</h1>
          <p className="muted">{authMode === "login" ? "面向单位或课题组内部使用，按部门和保密等级控制访问。" : "请输入管理员发给你的邀请码完成注册。注册后可直接登录使用。"}</p>
          {authMode === "login" ? <form onSubmit={handleLogin} className="stack">
            <label>邮箱<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" /></label>
            <label>密码<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" /></label>
            <div className="form-actions">
              <button type="submit" disabled={loading}>{loading ? "登录中…" : "登录"}</button>
              <button type="button" className="secondary" onClick={() => { setAuthMode("register"); setMessage(""); }}>使用邀请码注册</button>
            </div>
          </form> : <form onSubmit={handleRegister} className="stack">
            <label>邀请码<input value={registerToken} onChange={(event) => setRegisterToken(event.target.value)} placeholder="粘贴管理员发来的邀请码" /></label>
            <label>设置密码<input value={registerPassword} onChange={(event) => setRegisterPassword(event.target.value)} type="password" placeholder="至少 6 位" /></label>
            <label>确认密码<input value={registerPasswordConfirm} onChange={(event) => setRegisterPasswordConfirm(event.target.value)} type="password" /></label>
            <div className="form-actions">
              <button type="submit" disabled={registerLoading}>{registerLoading ? "注册中…" : "注册并登录"}</button>
              <button type="button" className="secondary" onClick={() => { setAuthMode("login"); setMessage(""); }}>返回登录</button>
            </div>
          </form>}
          {message && <p className="notice error" role="alert">{message}</p>}
          <p className="hint">内部平台不开放公共注册，邀请码由管理员在个人信息中生成。</p>
        </section>
      </main>
    );
  }

  const isAdmin = isAdminRole(user.role);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><p className="eyebrow">内部资料平台</p><h1>业务资料库</h1></div>
        <div className="user-box"><span>{user.name} · {roleLabels[user.role] ?? user.role}</span><button type="button" className="secondary" onClick={logout}>退出</button></div>
      </header>

      <nav className="section-tabs" aria-label="资料功能">
        <button type="button" className={activeSection === "submit" ? "section-tab active" : "section-tab"} onClick={() => setActiveSection("submit")}>资料提交</button>
        <button type="button" className={activeSection === "published" ? "section-tab active" : "section-tab"} onClick={() => setActiveSection("published")}>已发布的资料 <span className="tab-count">{documents.length}</span></button>
        <button type="button" className={activeSection === "profile" ? "section-tab active" : "section-tab"} onClick={() => openProfile()}>个人信息</button>
      </nav>

      {message && <p className="notice" role="status">{message}</p>}

      {activeSection === "profile" ? <section className="profile-layout">
        <aside className="panel profile-summary">
          <div className="profile-avatar">{user.name.slice(0, 1)}</div>
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
          <div className="profile-facts"><span>{roleLabels[user.role] ?? user.role}</span><span>{securityLabels[user.security_level] ?? user.security_level}</span></div>
          <div className="profile-tabs">
            <button type="button" className={profileSection === "overview" ? "profile-tab active" : "profile-tab"} onClick={() => openProfile("overview")}>个人资料</button>
            {isAdmin && <button type="button" className={profileSection === "invitations" ? "profile-tab active" : "profile-tab"} onClick={() => openProfile("invitations")}>生成邀请码</button>}
          </div>
        </aside>
        <div className="profile-content">
          {profileSection === "overview" ? <>
            <section className="panel"><div className="panel-heading"><div><h2>个人资料</h2><p className="panel-subtitle">修改昵称后，系统顶部和资料审核记录会使用新的名称。</p></div></div><form onSubmit={handleProfileSave} className="profile-form"><label>昵称<input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={120} /></label><label>登录邮箱<input value={user.email} disabled /></label><button type="submit" disabled={profileSaving}>{profileSaving ? "保存中…" : "保存个人信息"}</button></form></section>
            <section className="panel"><div className="panel-heading"><div><h2>我提交过的资料</h2><p className="panel-subtitle">这里展示你创建过的全部资料，包括草稿、待审核和已发布资料。</p></div><span>{profileLoading ? "加载中…" : `${myDocuments.length} 条`}</span></div>{myDocuments.length === 0 ? <p className="muted">你还没有提交过资料。</p> : <div className="document-list">{myDocuments.map((item) => <article className="my-document-card" key={item.id}><div className="document-main"><h3>{item.title}</h3><p>{item.filename}</p><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>{statusLabels[item.status] ?? item.status}</span><span>V{item.version ?? "-"}</span></div></div><div className="my-document-actions"><time>{formatDate(item.updated_at)}</time>{item.security_level === "important" && item.status === "published" && <button type="button" className="secondary" onClick={() => handleDownloadApproval(item)} disabled={approvalActionId === item.id}>{approvalActionId === item.id ? "处理中…" : item.download_approved ? "取消下载授权" : "允许下载"}</button>}</div></article>)}</div>}</section>
          </> : <section className="panel"><div className="panel-heading"><div><h2>生成邀请码</h2><p className="panel-subtitle">为单位内部成员生成一次性注册链接。邀请码有效期为 7 天，使用一次后失效。</p></div></div><form onSubmit={handleCreateInvitation} className="profile-form invite-form"><label>成员姓名<input value={inviteName} onChange={(event) => setInviteName(event.target.value)} placeholder="例如：张三" /></label><label>成员邮箱<input value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} type="email" placeholder="例如：zhangsan@example.com" /></label><label>所属部门<select value={inviteDepartmentId} onChange={(event) => setInviteDepartmentId(event.target.value)}><option value="">不指定部门</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><label>账号角色<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="member">普通成员</option><option value="department_admin">部门管理员</option>{user.role === "system_admin" && <option value="system_admin">系统管理员</option>}</select></label><label>保密等级<select value={inviteSecurityLevel} onChange={(event) => setInviteSecurityLevel(event.target.value)}>{Object.entries(securityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button type="submit" disabled={inviteLoading}>{inviteLoading ? "生成中…" : "生成邀请码"}</button></form>{generatedInvite && <div className="invite-result"><strong>注册链接已生成</strong><p>请复制下面的链接发送给成员。成员打开链接后会自动进入注册页面。</p><div className="invite-link-row"><input value={generatedInvite.inviteUrl} readOnly /><button type="button" className="secondary" onClick={copyInviteUrl}>复制链接</button></div><p className="hint">邀请码：{generatedInvite.token}<br />有效期至：{formatDate(generatedInvite.expires_at)}</p></div>}</section>}
        </div>
      </section> : activeSection === "published" ? <section className="panel published-panel">
        <div className="panel-heading published-heading"><div><h2>已发布的资料</h2><p className="panel-subtitle">普通资料对单位成员公开，内部资料限同部门访问，重要资料可查看，下载需发布人授权。</p></div><span>{documents.length} 条</span></div>
        <form onSubmit={handleSearch} className="search-form published-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、说明或文档正文" /><select value={securityFilter} onChange={handleSecurityFilterChange} aria-label="按保密等级筛选"><option value="">全部等级</option>{Object.entries(securityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button type="submit">检索</button></form>
        {documents.length === 0 ? <p className="muted">暂无可访问资料。审核通过的资料会出现在这里。</p> : <div className="document-list">{documents.map((item) => <article className="document-card" key={item.id}><div className="document-main"><h3>{item.title}</h3><p>{item.filename}</p><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>V{item.version ?? "-"}</span></div>{item.publisher && <div className="publisher-info"><div className="publisher-avatar">{item.publisher.name.slice(0, 1)}</div><div className="publisher-details"><strong>发布人</strong><span>{item.publisher.name}</span><small>{item.publisher.department_names.length > 0 ? item.publisher.department_names.join("、") : "未设置部门"} · {item.publisher.email}</small></div></div>}{expandedDescriptions[item.id] && <div className="document-description"><strong>资料说明</strong><p>{item.description?.trim() || "该资料暂未填写说明。"}</p></div>}{item.security_level === "important" && !item.download_approved && item.owner_id !== user.id && !isAdmin && <p className="download-hint">等待发布人授权下载</p>}</div><div className="document-actions"><button type="button" className="secondary description-button" onClick={() => toggleDescription(item.id)}>{expandedDescriptions[item.id] ? "收起资料说明" : "查看资料说明"}</button><button type="button" className="secondary download-button" onClick={() => handleDownload(item)} disabled={downloadingId === item.id || (item.security_level === "important" && !item.download_approved && item.owner_id !== user.id && !isAdmin)}>{downloadingId === item.id ? "下载中…" : item.security_level === "important" && !item.download_approved && item.owner_id !== user.id && !isAdmin ? "等待授权" : "下载"}</button></div></article>)}</div>}
      </section> : <div className="submit-section">
        {isAdmin && <section className="panel review-panel"><div className="panel-heading"><div><h2>管理员审核</h2><p className="panel-subtitle">提交人上传的资料会先进入待审核状态，审核通过后才会公开检索。</p></div><span>{reviewLoading ? "加载中…" : `${reviews.length} 条待审核`}</span></div>{reviews.length === 0 ? <p className="muted">当前没有待审核资料。</p> : <div className="review-list">{reviews.map((item) => <article className="review-card" key={item.id}><div className="review-info"><h3>{item.title}</h3><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>提交于 {formatDate(item.updated_at)}</span></div></div><div className="review-actions"><div className="review-buttons"><button type="button" onClick={() => handleApprove(item.id)} disabled={reviewActionId === item.id}>{reviewActionId === item.id ? "处理中…" : "审核通过"}</button><button type="button" className="danger" onClick={() => handleReject(item.id)} disabled={reviewActionId === item.id || !rejectReason[item.id]?.trim()}>驳回</button></div><input value={rejectReason[item.id] ?? ""} onChange={(event) => setRejectReason((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="驳回时填写理由" aria-label={`${item.title}的驳回理由`} /></div></article>)}</div>}</section>}
        <section className="panel upload-panel"><h2>资料提交</h2><p className="muted">选择文件并点击上传后，系统会自动提交审核，不需要再次点击提交审核按钮。</p><form onSubmit={handleUpload} className="stack"><label>资料标题<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：采购审批流程" /></label><label>业务分类<input value={category} onChange={(event) => setCategory(event.target.value)} /></label><label>资料描述<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="介绍资料的用途、适用范围或主要内容" rows={4} /></label><label>保密等级<select value={securityLevel} onChange={(event) => setSecurityLevel(event.target.value)}>{Object.entries(securityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>文件<input ref={fileInputRef} type="file" accept=".pdf,.docx,.pptx,.xlsx,.txt,.md" onChange={handleFileChange} />{file && <span className="file-name">已选择：{file.name}</span>}</label><button type="submit" disabled={uploading}>{uploading ? "上传并提交中…" : "上传并提交审核"}</button></form></section>
      </div>}
    </main>
  );
}
