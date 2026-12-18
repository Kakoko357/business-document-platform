"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md"];

type User = { name: string; email: string; role: string; security_level: string };
type DocumentItem = {
  id: string;
  title: string;
  filename: string;
  category: string;
  security_level: string;
  status: string;
  version: number | null;
  processing_status: string | null;
};
type ReviewItem = {
  id: string;
  title: string;
  category: string;
  security_level: string;
  owner_id: string;
  updated_at: string;
};
type Section = "submit" | "published";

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
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("change-me-now");
  const [activeSection, setActiveSection] = useState<Section>("published");
  const [query, setQuery] = useState("");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("综合事务");
  const [securityLevel, setSecurityLevel] = useState("ordinary");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewActionId, setReviewActionId] = useState("");
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedToken = window.localStorage.getItem("platform_token");
    if (!savedToken) return;
    setToken(savedToken);
    apiRequest("/api/auth/me", {}, savedToken)
      .then(async (activeUser) => {
        setUser(activeUser);
        try {
          await loadDocuments(savedToken);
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

  async function loadDocuments(activeToken = token, activeQuery = query) {
    if (!activeToken) return;
    const data = await apiRequest(`/api/search?q=${encodeURIComponent(activeQuery)}`, {}, activeToken);
    setDocuments(data.items);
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
      setToken(data.access_token);
      setUser(data.user);
      window.localStorage.setItem("platform_token", data.access_token);
      await loadDocuments(data.access_token);
      if (isAdminRole(data.user.role)) await loadReviews(data.access_token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    try {
      await loadDocuments(token, query);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "检索失败");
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
    form.append("security_level", securityLevel);
    form.append("file", file);
    setUploading(true);
    try {
      const data = await apiRequest("/api/documents", { method: "POST", body: form }, token);
      await apiRequest(`/api/reviews/documents/${data.id}/submit`, { method: "POST" }, token);
      setTitle("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setActiveSection("submit");
      setMessage(`资料“${data.title}”上传成功，已自动提交审核。审核通过后会出现在已发布资料中。`);
      if (user && isAdminRole(user.role)) await loadReviews(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "上传或提交审核失败");
    } finally {
      setUploading(false);
    }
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

  async function handleApprove(documentId: string) {
    setReviewActionId(documentId);
    setMessage("");
    try {
      await apiRequest(`/api/reviews/documents/${documentId}/approve`, { method: "POST" }, token);
      setMessage("资料已审核通过，并已发布到资料库。");
      await Promise.all([loadReviews(token), loadDocuments(token, query)]);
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
      await loadReviews(token);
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
    setReviews([]);
  }

  if (!user) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <p className="eyebrow">内部资料平台</p>
          <h1>单位业务资料共享与检索</h1>
          <p className="muted">面向单位或课题组内部使用，按部门和保密等级控制访问。</p>
          <form onSubmit={handleLogin} className="stack">
            <label>邮箱<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" /></label>
            <label>密码<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" /></label>
            <button type="submit" disabled={loading}>{loading ? "登录中…" : "登录"}</button>
          </form>
          {message && <p className="notice error" role="alert">{message}</p>}
          <p className="hint">首次部署请先运行 scripts/seed_demo_data.py 创建示例管理员。</p>
        </section>
      </main>
    );
  }

  const isAdmin = isAdminRole(user.role);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><p className="eyebrow">内部资料平台</p><h1>业务资料库</h1></div>
        <div className="user-box"><span>{user.name} · {user.role}</span><button type="button" className="secondary" onClick={logout}>退出</button></div>
      </header>

      <nav className="section-tabs" aria-label="资料功能">
        <button type="button" className={activeSection === "submit" ? "section-tab active" : "section-tab"} onClick={() => setActiveSection("submit")}>资料提交</button>
        <button type="button" className={activeSection === "published" ? "section-tab active" : "section-tab"} onClick={() => setActiveSection("published")}>已发布的资料 <span className="tab-count">{documents.length}</span></button>
      </nav>

      {message && <p className="notice" role="status">{message}</p>}

      {activeSection === "published" ? <section className="panel published-panel">
        <div className="panel-heading published-heading"><div><h2>已发布的资料</h2><p className="panel-subtitle">只能看到当前账号所属部门和保密等级允许访问的资料。</p></div><span>{documents.length} 条</span></div>
        <form onSubmit={handleSearch} className="search-form published-search">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、说明或文档正文" />
          <button type="submit">检索</button>
        </form>
        {documents.length === 0 ? <p className="muted">暂无可访问资料。审核通过的资料会出现在这里。</p> : <div className="document-list">{documents.map((item) => <article className="document-card" key={item.id}><div className="document-main"><h3>{item.title}</h3><p>{item.filename}</p><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>V{item.version ?? "-"}</span></div></div><button type="button" className="secondary download-button" onClick={() => handleDownload(item)} disabled={downloadingId === item.id}>{downloadingId === item.id ? "下载中…" : "下载"}</button></article>)}</div>}
      </section> : <div className="submit-section">
        {isAdmin && <section className="panel review-panel">
          <div className="panel-heading"><div><h2>管理员审核</h2><p className="panel-subtitle">提交人上传的资料会先进入待审核状态，审核通过后才会公开检索。</p></div><span>{reviewLoading ? "加载中…" : `${reviews.length} 条待审核`}</span></div>
          {reviews.length === 0 ? <p className="muted">当前没有待审核资料。</p> : <div className="review-list">{reviews.map((item) => <article className="review-card" key={item.id}>
            <div className="review-info"><h3>{item.title}</h3><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>提交于 {formatDate(item.updated_at)}</span></div></div>
            <div className="review-actions"><div className="review-buttons"><button type="button" onClick={() => handleApprove(item.id)} disabled={reviewActionId === item.id}>{reviewActionId === item.id ? "处理中…" : "审核通过"}</button><button type="button" className="danger" onClick={() => handleReject(item.id)} disabled={reviewActionId === item.id || !rejectReason[item.id]?.trim()}>驳回</button></div><input value={rejectReason[item.id] ?? ""} onChange={(event) => setRejectReason((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="驳回时填写理由" aria-label={`${item.title}的驳回理由`} /></div>
          </article>)}</div>}
        </section>}

        <section className="panel upload-panel"><h2>资料提交</h2><p className="muted">选择文件并点击上传后，系统会自动提交审核，不需要再次点击提交审核按钮。</p>
          <form onSubmit={handleUpload} className="stack">
            <label>资料标题<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：采购审批流程" /></label>
            <label>业务分类<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
            <label>保密等级<select value={securityLevel} onChange={(event) => setSecurityLevel(event.target.value)}>{Object.entries(securityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>文件<input ref={fileInputRef} type="file" accept=".pdf,.docx,.pptx,.xlsx,.txt,.md" onChange={handleFileChange} />{file && <span className="file-name">已选择：{file.name}</span>}</label>
            <button type="submit" disabled={uploading}>{uploading ? "上传并提交中…" : "上传并提交审核"}</button>
          </form>
        </section>
      </div>}
    </main>
  );
}
