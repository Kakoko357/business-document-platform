"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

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

async function apiRequest(path: string, options: RequestInit = {}, token = "") {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail ?? "请求失败");
  return data;
}

const securityLabels: Record<string, string> = {
  ordinary: "普通",
  internal: "内部",
  important: "重要",
  confidential: "机密",
};

export default function HomePage() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("change-me-now");
  const [query, setQuery] = useState("");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("综合事务");
  const [securityLevel, setSecurityLevel] = useState("ordinary");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const savedToken = window.localStorage.getItem("platform_token");
    if (!savedToken) return;
    setToken(savedToken);
    apiRequest("/api/auth/me", {}, savedToken).then(setUser).catch(() => window.localStorage.removeItem("platform_token"));
  }, []);

  async function loadDocuments(activeToken = token, activeQuery = query) {
    if (!activeToken) return;
    const data = await apiRequest(`/api/search?q=${encodeURIComponent(activeQuery)}`, {}, activeToken);
    setDocuments(data.items);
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
    if (!file || !title.trim()) {
      setMessage("请填写资料标题并选择文件");
      return;
    }
    const form = new FormData();
    form.append("title", title.trim());
    form.append("category", category);
    form.append("security_level", securityLevel);
    form.append("file", file);
    try {
      await apiRequest("/api/documents", { method: "POST", body: form }, token);
      setTitle("");
      setFile(null);
      setMessage("资料已上传，等待审核后可被检索");
      await loadDocuments();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "上传失败");
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  function logout() {
    window.localStorage.removeItem("platform_token");
    setToken("");
    setUser(null);
    setDocuments([]);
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
            <button disabled={loading}>{loading ? "登录中…" : "登录"}</button>
          </form>
          {message && <p className="notice error">{message}</p>}
          <p className="hint">首次部署请先运行 scripts/seed_demo_data.py 创建示例管理员。</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><p className="eyebrow">内部资料平台</p><h1>业务资料库</h1></div>
        <div className="user-box"><span>{user.name} · {user.role}</span><button className="secondary" onClick={logout}>退出</button></div>
      </header>
      <section className="toolbar">
        <form onSubmit={handleSearch} className="search-form">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、说明或文档正文" />
          <button>检索</button>
        </form>
        <span className="badge">保密等级：{securityLabels[user.security_level] ?? user.security_level}</span>
      </section>
      {message && <p className="notice">{message}</p>}
      <div className="content-grid">
        <section className="panel"><div className="panel-heading"><h2>已发布资料</h2><span>{documents.length} 条</span></div>
          {documents.length === 0 ? <p className="muted">暂无可访问资料。上传后提交审核，审核通过才会出现在这里。</p> : <div className="document-list">{documents.map((item) => <article className="document-card" key={item.id}><div><h3>{item.title}</h3><p>{item.filename}</p></div><div className="document-meta"><span>{item.category}</span><span>{securityLabels[item.security_level] ?? item.security_level}</span><span>V{item.version ?? "-"}</span></div></article>)}</div>}
        </section>
        <section className="panel"><h2>上传资料</h2><p className="muted">默认共享给你的所属部门，管理员可进一步调整范围。</p>
          <form onSubmit={handleUpload} className="stack"><label>资料标题<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：采购审批流程" /></label><label>业务分类<input value={category} onChange={(event) => setCategory(event.target.value)} /></label><label>保密等级<select value={securityLevel} onChange={(event) => setSecurityLevel(event.target.value)}>{Object.entries(securityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>文件<input type="file" accept=".pdf,.docx,.pptx,.xlsx,.txt,.md" onChange={handleFileChange} /></label><button>上传资料</button></form>
        </section>
      </div>
    </main>
  );
}
